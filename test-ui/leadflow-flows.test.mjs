// Browser test of LeadFlow's main flows with realistic data (the generic ui.test.mjs only sees an
// empty spreadsheet): add and edit leads, search and filter, move a lead in the pipeline, write,
// edit and delete an email template, turn on automatic follow-ups, send the queued email and an
// email by hand, read the dashboard and change the settings. google.script.run is wired to the
// real server code running in tools/gas-mock.
//
// Requires Playwright with Chromium: npx playwright install chromium
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createAddonRuntime } from '../tools/gas-mock/index.mjs';
import { loadPlaywright } from '../tools/ui-harness.mjs';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const pw = loadPlaywright();

function bridgeScript(serverFunctions) {
  return `(() => {
    const names = ${JSON.stringify(serverFunctions)};
    window.__pending = 0;
    const runner = (success, failure) => {
      const r = { withSuccessHandler: fn => runner(fn, failure), withFailureHandler: fn => runner(success, fn), withUserObject: () => r };
      for (const name of names) {
        r[name] = (...args) => {
          window.__pending++;
          window.__gasCall(name, JSON.stringify(args)).then(raw => {
            const res = JSON.parse(raw);
            setTimeout(() => {
              window.__pending--;
              if (res.ok) { if (success) success(res.value); }
              else if (failure) failure(new Error(res.error));
              else console.error('google.script.run.' + name + ' failed without a failure handler: ' + res.error);
            }, 0);
          });
        };
      }
      return r;
    };
    window.google = { script: { run: runner(null, null), host: { close() {}, setHeight() {}, setWidth() {} } } };
  })();`;
}

async function openUi(browser, rt, ui) {
  const page = await browser.newPage({ viewport: { width: 300, height: 1100 } });
  const errors = [];
  page.on('pageerror', error => errors.push(`${error.name}: ${error.message}`));
  page.on('console', message => message.type() === 'error' && errors.push(message.text()));
  page.on('dialog', dialog => {
    (globalThis.__leadflowDialogs ||= []).push(dialog.message());
    dialog.accept();
  });
  await page.route('**/*', route => (/^(data:|about:blank)/.test(route.request().url()) ? route.continue() : route.abort()));
  await page.exposeBinding('__gasCall', async (_source, name, json) => {
    try {
      const value = rt.callFromClient(name, ...JSON.parse(json));
      for (const problem of rt.state.clientProblems.splice(0)) errors.push(`unsendable return value from ${problem.fn}(): ${problem.problems.join('; ')}`);
      return JSON.stringify({ ok: true, value: value === undefined ? null : value });
    } catch (error) {
      return JSON.stringify({ ok: false, error: String(error.message) });
    }
  });
  const html = ui.html.replace(/<head[^>]*>/i, head => `${head}<script>${bridgeScript(rt.functionNames().filter(n => !n.endsWith('_')))}</script>`);
  await page.setContent(html, { waitUntil: 'load' });
  await settle(page);
  return { page, errors };
}

async function settle(page) {
  await page.waitForTimeout(50);
  for (let i = 0; i < 200 && (await page.evaluate(() => window.__pending)); i++) await page.waitForTimeout(25);
  await page.waitForTimeout(50);
}

const rowsOf = (rt, name) => {
  const [headers, ...rows] = rt.values(name);
  return rows.map(row => Object.fromEntries(headers.map((h, i) => [h, row[i]])));
};

test('leads, pipeline, templates, follow-ups, dashboard and settings work in the browser', { skip: !pw && 'playwright is not installed', timeout: 180000 }, async () => {
  const rt = createAddonRuntime(SRC, {
    spreadsheet: { name: 'Sales 2027', sheets: { Notes: [['Pipeline notes']] } },
    timeZone: 'America/New_York',
    user: { email: 'rep@shop.example' },
  });
  rt.call('addNewLeadDialog');
  const browser = await pw.chromium.launch();
  try {
    const { page, errors } = await openUi(browser, rt, rt.lastUi());
    const click = async selector => {
      await page.click(selector);
      await settle(page);
    };
    const fillLead = async lead => {
      for (const [id, value] of Object.entries(lead)) {
        if (id === 'lead-source' || id === 'lead-stage') await page.selectOption(`#${id}`, value);
        else await page.fill(`#${id}`, value);
      }
    };

    // The menu item opened the Leads tab with the new-lead form.
    assert.ok(await page.isVisible('#lead-form'));
    assert.equal(await page.textContent('#lead-form-title'), 'New lead');
    await fillLead({ 'lead-first-name': 'Ana', 'lead-last-name': 'Silva', 'lead-email': 'ana@acme.example', 'lead-phone': '+1 555 0100', 'lead-company': 'Acme', 'lead-source': 'Referral', 'lead-stage': 'New', 'lead-value': '12000' });
    assert.equal(await page.getAttribute('#lead-probability', 'placeholder'), 'Default 20');
    await click('#lead-save-btn');
    await click('#add-lead-btn');
    await fillLead({ 'lead-first-name': 'Ben', 'lead-last-name': 'Ode', 'lead-email': 'ben@globex.example', 'lead-company': 'Globex', 'lead-source': 'Website', 'lead-stage': 'Qualified', 'lead-value': '5000', 'lead-probability': '60' });
    await click('#lead-save-btn');
    await click('#add-lead-btn');
    await fillLead({ 'lead-first-name': '<img src=x onerror=alert(1)>', 'lead-company': 'Mallory & Co' });
    await click('#lead-save-btn');
    assert.equal(rowsOf(rt, 'Leads').length, 3);
    assert.equal(rowsOf(rt, 'Leads')[0].Phone, '+1 555 0100');
    assert.equal(await page.locator('#leads-list .lead-card').count(), 3);
    assert.equal(await page.locator('#leads-list img').count(), 0, 'names are shown as text');

    // Search and stage chips.
    await page.fill('#lead-search', 'globex');
    assert.equal(await page.locator('#leads-list .lead-card').count(), 1);
    await page.fill('#lead-search', '');
    await page.dispatchEvent('#lead-search', 'input');
    await click('#stage-chips .chip[data-stage="Qualified"]');
    assert.equal(await page.locator('#leads-list .lead-card').count(), 1);
    await click('#stage-chips .chip[data-stage=""]');
    assert.equal(await page.locator('#leads-list .lead-card').count(), 3);

    // Edit Ana: new value and stage.
    await click('#leads-list .lead-card:has-text("Ana Silva")');
    assert.equal(await page.textContent('#lead-form-title'), 'Ana Silva (LEAD-0001)');
    assert.equal(await page.inputValue('#lead-value'), '12000');
    await page.fill('#lead-value', '15000');
    await page.selectOption('#lead-stage', 'Proposal');
    await click('#lead-save-btn');
    const ana = rowsOf(rt, 'Leads')[0];
    assert.deepEqual([ana.Stage, ana['Deal Value']], ['Proposal', 15000]);
    assert.match(await page.textContent('#lead-activities'), /Moved from New to Proposal/);

    // Emails tab: write a template, edit it, turn on automatic follow-ups.
    await click('[data-tab="email"]');
    assert.match(await page.textContent('#automation-status'), /Off/);
    await page.selectOption('#template-stage', 'Proposal');
    await page.fill('#template-name', 'Proposal follow-up');
    await page.fill('#template-subject', 'Your proposal, {firstName}');
    await page.fill('#template-body', 'Hi {firstName|there},\n\nHere is the proposal for {company} ({value}).');
    await page.fill('#template-delay', '0');
    await click('#template-save-btn');
    assert.match(await page.textContent('#email-templates-list'), /Proposal · Proposal follow-up/);
    await click('#email-templates-list button:has-text("Edit")');
    assert.equal(await page.inputValue('#template-subject'), 'Your proposal, {firstName}');
    await page.fill('#template-subject', 'Proposal for {company}, {firstName}');
    await click('#template-save-btn');
    assert.deepEqual(rowsOf(rt, 'Email Templates').map(r => r.Subject), ['Proposal for {company}, {firstName}']);
    await page.selectOption('#check-interval', '2');
    await click('#automation-btn');
    assert.match(await page.textContent('#automation-status'), /On: due emails are sent every 2 hours from rep@shop\.example/);
    assert.equal(rt.state.triggers.length, 1);
    // Turning it on is a confirmed opt-in that approves the addresses in the sheet and caps each run.
    assert.match(globalThis.__leadflowDialogs.at(-1), /Enable automated email sending\?[\s\S]*at most 25 recipients per run[\s\S]*currently in the sheet/);
    assert.match(await page.textContent('#automation-details'), /Approved addresses: 2\. Cap: 25 emails per run \(limit 50\)/);
    assert.equal(await page.isDisabled('#approve-btn'), false);

    // Pipeline: move Ben to Proposal, which queues the Proposal email.
    await click('[data-tab="pipeline"]');
    assert.match(await page.textContent('#pipeline-stages'), /Proposal 1\s*\$15,000\.00/);
    await page.selectOption('#pipeline-stages select[data-lead-id="LEAD-0002"]', 'Proposal');
    await settle(page);
    assert.match(await page.textContent('#pipeline-stages'), /Proposal 2\s*\$20,000\.00/);
    assert.deepEqual(rowsOf(rt, 'Email Queue').map(q => [q.To, q.Subject, q.Status]), [['ben@globex.example', 'Proposal for Globex, Ben', 'Scheduled']]);

    // Send the due email from the Emails tab.
    await click('[data-tab="email"]');
    assert.match(await page.textContent('#queue-summary'), /1 scheduled \(1 due now\)/);
    await click('#send-due-btn');
    assert.equal(rt.state.emails.length, 1);
    assert.match(rt.state.emails[0].body, /Here is the proposal for Globex \(\$5,000\.00\)\./);
    assert.match(await page.textContent('#queue-summary'), /0 scheduled, 1 sent/);

    await click('#approve-btn');
    assert.match(await page.textContent('#status-message'), /Approved 2 addresses for automated sending/);

    // Email Ana by hand from her lead, using the template.
    await click('[data-tab="leads"]');
    await click('#leads-list .lead-card:has-text("Ana Silva")');
    await click('#lead-preview-btn');
    assert.equal(await page.inputValue('#lead-email-subject'), 'Proposal for Acme, Ana');
    await click('#lead-send-btn');
    assert.deepEqual(rt.state.emails.map(m => [m.service, m.to]), [['MailApp', 'ben@globex.example'], ['MailApp', 'ana@acme.example']]);
    assert.match(await page.textContent('#lead-activities'), /Email Sent/);

    // Dashboard.
    await click('[data-tab="dashboard"]');
    assert.equal(await page.textContent('#open-leads'), '3');
    assert.equal(await page.textContent('#pipeline-value'), '$20,000.00');
    // 15000 x 60% (Proposal default) + 5000 x 60% (entered) + 0 x 20%.
    assert.equal(await page.textContent('#weighted-value'), '$12,000.00');
    assert.equal(await page.textContent('#win-rate'), '–');
    assert.match(await page.textContent('#activities-list'), /Email Sent · Ana Silva/);
    assert.match(await page.textContent('#source-breakdown'), /Referral\s*1 lead/);

    // Settings: a new stage and currency.
    await click('[data-tab="settings"]');
    // Sending is on, so the queue-only checkbox is checked and locked.
    assert.equal(await page.isChecked('#settings-queue-emails'), true);
    assert.equal(await page.isDisabled('#settings-queue-emails'), true);
    await page.fill('#settings-stages', 'New\nDemo\nQualified\nProposal\nNegotiation');
    await page.selectOption('#settings-currency', 'EUR');
    await click('#settings-save-btn');
    await click('[data-tab="leads"]');
    assert.equal(await page.locator('#stage-chips .chip[data-stage="Demo"]').count(), 1);
    assert.match(await page.textContent('#leads-list'), /€15,000\.00/);

    // Delete the template.
    await click('[data-tab="email"]');
    await click('#email-templates-list button:has-text("Delete")');
    assert.match(await page.textContent('#email-templates-list'), /No templates yet/);
    assert.equal(rowsOf(rt, 'Email Templates').length, 0);

    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
