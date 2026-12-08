/**
 * LeadFlow - Google Sheets CRM and Lead Management Add-on
 * Author: Isreal Oyarinde
 * 
 * A comprehensive CRM solution that allows users to:
 * - Track and manage leads with detailed contact information
 * - Visualize and manage sales pipelines with customizable stages
 * - Automate follow-up emails and reminders
 * - Generate sales reports and analytics
 * - Schedule and track activities with leads
 */

const LEADFLOW_VERSION = '1.1.0';
const LEADS_SHEET_NAME = 'Leads';
const ACTIVITIES_SHEET_NAME = 'Activities';
const TEMPLATES_SHEET_NAME = 'Email Templates';
const QUEUE_SHEET_NAME = 'Email Queue';
const SETTINGS_KEY = 'LF_settings';
const WON_STAGE = 'Closed Won';
const LOST_STAGE = 'Closed Lost';
const DEFAULT_STAGES = ['New', 'Qualified', 'Proposal', 'Negotiation'];
const DEFAULT_SOURCES = ['Website', 'Referral', 'Cold Call', 'Social Media', 'Email Campaign', 'Trade Show', 'Other'];
const CHECK_INTERVALS = [1, 2, 4, 6, 8, 12];
const SCHEDULER_HANDLER = 'sendScheduledEmails';
const SIDEBAR_TABS = ['dashboard', 'leads', 'pipeline', 'email', 'settings'];
const EMAIL_PATTERN = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
/** Hard ceiling on messages one automated run may send. */
const LF_MAX_SENDS_PER_RUN = 50;
/** Default per-run cap offered in the sidebar. */
const LF_DEFAULT_SENDS_PER_RUN = 25;
/** User Property prefix holding the owner's deliberate opt-in to automated sending (one per spreadsheet). */
const LF_AUTH_KEY = 'LF_autoSendAuthorization';
/** A User Property value holds about 9 KB; the approved addresses are stored in chunks under it. */
const LF_AUTH_CHUNK_CHARS = 8000;
/** Most addresses one opt-in can approve (about 250 KB of the 500 KB User Properties quota). */
const LF_MAX_APPROVED_RECIPIENTS = 5000;

/**
 * Leads sheet columns. `header` is written into new sheets; `aliases` are the names used by
 * version 1.0 (and common hand-typed names), which are still recognised.
 */
const LEAD_COLUMNS = [
  { key: 'id', header: 'Lead ID', aliases: ['id'], width: 90 },
  { key: 'firstName', header: 'First Name', aliases: ['firstName'], width: 110 },
  { key: 'lastName', header: 'Last Name', aliases: ['lastName'], width: 110 },
  { key: 'email', header: 'Email', aliases: ['email'], width: 200 },
  { key: 'phone', header: 'Phone', aliases: ['phone'], width: 120 },
  { key: 'company', header: 'Company', aliases: ['company'], width: 150 },
  { key: 'jobTitle', header: 'Job Title', aliases: ['jobTitle'], width: 130 },
  { key: 'source', header: 'Source', aliases: ['leadSource', 'Lead Source'], width: 110 },
  { key: 'stage', header: 'Stage', aliases: ['stage'], width: 110 },
  { key: 'value', header: 'Deal Value', aliases: ['value', 'Value'], money: true, width: 100 },
  { key: 'probability', header: 'Probability (%)', aliases: ['probability', 'Probability'], format: '0', width: 105 },
  { key: 'expectedCloseDate', header: 'Expected Close', aliases: ['expectedCloseDate', 'Expected Close Date'], format: 'yyyy-mm-dd', width: 110 },
  { key: 'notes', header: 'Notes', aliases: ['notes'], width: 220 },
  { key: 'owner', header: 'Owner', aliases: ['assignedTo', 'Assigned To'], width: 180 },
  { key: 'created', header: 'Created', aliases: ['createdDate', 'Created Date'], format: 'yyyy-mm-dd hh:mm', width: 130 },
  { key: 'lastActivity', header: 'Last Activity', aliases: ['lastActivity'], format: 'yyyy-mm-dd hh:mm', width: 130 },
  { key: 'tags', header: 'Tags', aliases: ['tags'], width: 120 },
  { key: 'closedDate', header: 'Closed', aliases: ['closedDate', 'Closed Date'], format: 'yyyy-mm-dd', width: 100 },
];

const ACTIVITY_COLUMNS = [
  { key: 'id', header: 'Activity ID', aliases: ['id'], width: 100 },
  { key: 'leadId', header: 'Lead ID', aliases: ['leadId'], width: 90 },
  { key: 'type', header: 'Type', aliases: ['type'], width: 120 },
  { key: 'description', header: 'Description', aliases: ['description'], width: 360 },
  { key: 'user', header: 'User', aliases: ['user'], width: 180 },
  { key: 'timestamp', header: 'Timestamp', aliases: ['timestamp'], format: 'yyyy-mm-dd hh:mm', width: 130 },
];

const TEMPLATE_COLUMNS = [
  { key: 'stage', header: 'Stage', width: 110 },
  { key: 'name', header: 'Template Name', width: 160 },
  { key: 'subject', header: 'Subject', width: 240 },
  { key: 'body', header: 'Body', width: 420 },
  { key: 'delayHours', header: 'Delay (hours)', format: '0', width: 95 },
  { key: 'updated', header: 'Updated', format: 'yyyy-mm-dd hh:mm', width: 130 },
];

const QUEUE_COLUMNS = [
  { key: 'id', header: 'Email ID', width: 100 },
  { key: 'leadId', header: 'Lead ID', width: 90 },
  { key: 'to', header: 'To', width: 200 },
  { key: 'subject', header: 'Subject', width: 240 },
  { key: 'body', header: 'Body', width: 320 },
  { key: 'stage', header: 'Stage', width: 110 },
  { key: 'sendAfter', header: 'Send After', format: 'yyyy-mm-dd hh:mm', width: 130 },
  { key: 'status', header: 'Status', width: 90 },
  { key: 'sentAt', header: 'Sent At', format: 'yyyy-mm-dd hh:mm', width: 130 },
  { key: 'note', header: 'Note', width: 260 },
  { key: 'queuedBy', header: 'Queued By', width: 180 },
];

/** Placeholders available in email templates; values come from the lead. */
const PLACEHOLDERS = {
  firstname: lead => lead.firstName,
  lastname: lead => lead.lastName,
  fullname: lead => fullName_(lead),
  company: lead => lead.company,
  jobtitle: lead => lead.jobTitle,
  email: lead => lead.email,
  phone: lead => lead.phone,
  stage: lead => lead.stage,
  source: lead => lead.source,
  owner: lead => lead.owner,
  assignedto: lead => lead.owner,
  value: (lead, settings) => (lead.value ? formatMoney_(lead.value, currencyInfo_(settings.currency)) : ''),
};

const CURRENCIES = {
  USD: { symbol: '$', decimals: 2 },
  EUR: { symbol: '€', decimals: 2 },
  GBP: { symbol: '£', decimals: 2 },
  CAD: { symbol: 'CA$', decimals: 2 },
  AUD: { symbol: 'A$', decimals: 2 },
  NZD: { symbol: 'NZ$', decimals: 2 },
  CHF: { symbol: 'CHF ', decimals: 2 },
  JPY: { symbol: '¥', decimals: 0 },
  INR: { symbol: '₹', decimals: 2 },
  SGD: { symbol: 'S$', decimals: 2 },
  ZAR: { symbol: 'R', decimals: 2 },
  NGN: { symbol: '₦', decimals: 2 },
  KES: { symbol: 'KSh ', decimals: 2 },
  BRL: { symbol: 'R$', decimals: 2 },
  MXN: { symbol: 'MX$', decimals: 2 },
  SEK: { symbol: 'SEK ', decimals: 2 },
};

// ---------------------------------------------------------------------------
// Menu, sidebar, help
// ---------------------------------------------------------------------------

function onInstall(e) {
  onOpen(e);
}

/**
 * Builds the add-on menu. Runs in AuthMode.NONE too, so it only builds the menu.
 * @param {GoogleAppsScript.Events.SheetsOnOpen} e
 */
function onOpen(e) {
  const ui = SpreadsheetApp.getUi();
  ui.createAddonMenu()
    .addItem('📊 Open Dashboard', 'showSidebar')
    .addSeparator()
    .addItem('👤 Add New Lead', 'addNewLeadDialog')
    .addItem('🏢 Pipeline View', 'showPipelineView')
    .addItem('✉️ Email Templates', 'emailTemplatesDialog')
    .addSeparator()
    .addItem('⚙️ Settings', 'showSettings')
    .addItem('❓ Help', 'showHelp')
    .addToUi();
}

/** Opens the sidebar on the Dashboard tab. */
function showSidebar() {
  openSidebar_('dashboard', false);
}

/** Opens the sidebar on the Leads tab with the new-lead form. */
function addNewLeadDialog() {
  openSidebar_('leads', true);
}

/** Opens the sidebar on the Pipeline tab. */
function showPipelineView() {
  openSidebar_('pipeline', false);
}

/** Opens the sidebar on the Emails tab. */
function emailTemplatesDialog() {
  openSidebar_('email', false);
}

/** Opens the sidebar on the Settings tab. */
function showSettings() {
  openSidebar_('settings', false);
}

function openSidebar_(tab, newLead) {
  const template = HtmlService.createTemplateFromFile('Sidebar');
  template.initialTab = SIDEBAR_TABS.indexOf(tab) >= 0 ? tab : 'dashboard';
  template.openNewLead = newLead ? 'yes' : 'no';
  SpreadsheetApp.getUi().showSidebar(template.evaluate().setTitle('LeadFlow CRM'));
}

function showHelp() {
  const ui = SpreadsheetApp.getUi();
  ui.alert(
    'LeadFlow Help',
    [
      'LeadFlow ' + LEADFLOW_VERSION + ' keeps your leads and sales pipeline in this spreadsheet.',
      '',
      '• Add New Lead: enter the contact, company, stage, deal value and probability. Leads are stored in the Leads sheet.',
      '• Leads tab: search, filter by stage and click a lead to edit it, move it to another stage, see its history or email it.',
      '• Pipeline View: the leads in each stage with their total value; move a lead with its stage menu.',
      '• Email Templates: write one template per stage (placeholders such as {firstName} or {company}) and turn on automatic follow-ups. Turning them on is a deliberate opt-in: you approve the lead addresses currently in the sheet, and only those receive mail from your account (at most 25 per run by default, 50 at most). When a lead enters that stage, the email is queued in the Email Queue sheet and sent after the delay you set; mail to an address you have not approved is held until you approve it.',
      '• Settings: your pipeline stages, lead sources, currency, sender name and queue-only mode.',
      '',
      'Click "Open Dashboard" to get started!',
    ].join('\n'),
    ui.ButtonSet.OK
  );
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * Everything the sidebar needs when it opens.
 * @return {Object}
 */
function getSidebarData() {
  const settings = readSettings_();
  const tz = getTimeZone_();
  return {
    settings: clientSettings_(settings),
    today: Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd'),
    userEmail: currentUserEmail_(),
  };
}

// ---------------------------------------------------------------------------
// Leads
// ---------------------------------------------------------------------------

/**
 * Add a new lead to the system.
 * @param {Object} leadData firstName, lastName, email, phone, company, jobTitle, leadSource,
 *     stage, value, probability, expectedCloseDate, notes, assignedTo, tags
 * @return {{success: boolean, lead: Object, message: string, emailScheduled: boolean}}
 */
function addLead(leadData) {
  const settings = readSettings_();
  const input = normalizeLeadInput_(leadData || {}, settings, null);
  return withDocumentLock_(() => {
    const table = readLeads_();
    checkDuplicateEmail_(table.leads, input.email, null);
    const now = new Date();
    const lead = Object.assign({}, input, {
      id: nextId_('LEAD-', 4, table.leads.map(existing => existing.id)),
      owner: input.owner || currentUserEmail_(),
      created: now,
      lastActivity: now,
      closedDate: isClosedStage_(input.stage) ? now : null,
    });
    const row = appendRows_(table, [leadRow_(table.cols, lead)], LEAD_COLUMNS, settings)[0];
    logActivities_([[lead.id, 'Lead Created', 'New lead added: ' + fullName_(lead) + (lead.company ? ' (' + lead.company + ')' : '')]]);
    const emailScheduled = queueStageEmail_(lead, settings);
    const saved = readLeads_().leads.filter(candidate => candidate.row === row)[0];
    return {
      success: true,
      lead: toClientLead_(saved, settings),
      emailScheduled,
      message: 'Lead ' + fullName_(lead) + ' added' + (emailScheduled ? '; the ' + lead.stage + ' email is scheduled.' : '.'),
    };
  });
}

/**
 * Update an existing lead. Fields that are left out keep their value. Moving the lead to another
 * stage logs the change, records the close date for won or lost deals, cancels queued emails of
 * the old stage and, when automation is on, schedules the new stage's email.
 * @param {string} leadId
 * @param {Object} updateData same fields as addLead
 * @return {{success: boolean, lead: Object, message: string, changes: Array<string>, emailScheduled: boolean}}
 */
function updateLead(leadId, updateData) {
  const settings = readSettings_();
  return withDocumentLock_(() => {
    const table = readLeads_();
    const current = findLead_(table, leadId);
    const input = normalizeLeadInput_(updateData || {}, settings, current);
    checkDuplicateEmail_(table.leads, input.email, current.id);
    const changes = [];
    const updates = {};
    ['firstName', 'lastName', 'email', 'phone', 'company', 'jobTitle', 'source', 'stage', 'value', 'probability', 'expectedCloseDate', 'notes', 'owner', 'tags'].forEach(key => {
      const before = comparable_(current[key]);
      const after = comparable_(input[key]);
      if (before !== after) {
        updates[key] = input[key];
        changes.push(fieldLabel_(key) + ': ' + (before === '' ? '(empty)' : before) + ' → ' + (after === '' ? '(empty)' : after));
      }
    });
    const stageChanged = updates.stage !== undefined;
    if (!changes.length) {
      return { success: true, lead: toClientLead_(current, settings), changes: [], emailScheduled: false, message: 'Nothing changed.' };
    }
    const now = new Date();
    const cells = Object.assign({}, updates, { lastActivity: now });
    if (cells.expectedCloseDate !== undefined) cells.expectedCloseDate = cells.expectedCloseDate ? Utilities.parseDate(cells.expectedCloseDate, getTimeZone_(), 'yyyy-MM-dd') : '';
    if (cells.probability === null) cells.probability = '';
    if (stageChanged) cells.closedDate = isClosedStage_(input.stage) ? now : '';
    writeCells_(table.sheet, table.cols, current.row, cells, LEAD_COLUMNS, settings);

    const merged = Object.assign({}, current, input);
    const activities = [[current.id, 'Lead Updated', changes.join('; ')]];
    if (stageChanged) activities.push([current.id, 'Stage Changed', 'Moved from ' + current.stage + ' to ' + input.stage]);
    logActivities_(activities);
    let emailScheduled = false;
    if (stageChanged) {
      cancelQueuedEmails_(current.id, input.stage, 'Lead moved to ' + input.stage);
      emailScheduled = queueStageEmail_(merged, settings);
    }
    const saved = readLeads_().leads.filter(candidate => candidate.row === current.row)[0];
    return {
      success: true,
      lead: toClientLead_(saved, settings),
      changes,
      emailScheduled,
      message: stageChanged ? fullName_(merged) + ' moved to ' + input.stage + (emailScheduled ? '; the ' + input.stage + ' email is scheduled.' : '.') : 'Lead updated.',
    };
  });
}

/**
 * Move lead to a different pipeline stage.
 * @param {string} leadId
 * @param {string} newStage
 */
function updateLeadStage(leadId, newStage) {
  return updateLead(leadId, { stage: newStage });
}

/**
 * Get all leads (newest first) with optional filtering. Rows typed into the sheet without an
 * ID get one, so they can be edited from the sidebar.
 * @param {{stage: string, source: string, owner: string, search: string}} filters
 * @return {{success: boolean, leads: Array<Object>, totalCount: number}}
 */
function getLeads(filters) {
  const options = filters || {};
  const settings = readSettings_();
  const table = withDocumentLock_(() => assignMissingIds_(readLeads_()));
  const search = String(options.search || '').trim().toLowerCase();
  const stage = String(options.stage || '').trim().toLowerCase();
  const source = String(options.leadSource || options.source || '').trim().toLowerCase();
  const owner = String(options.assignedTo || options.owner || '').trim().toLowerCase();
  const leads = table.leads
    .filter(lead => !stage || lead.stage.toLowerCase() === stage)
    .filter(lead => !source || lead.source.toLowerCase() === source)
    .filter(lead => !owner || lead.owner.toLowerCase() === owner)
    .filter(lead => !search || [lead.firstName, lead.lastName, lead.email, lead.company, lead.phone, lead.tags].join(' ').toLowerCase().indexOf(search) >= 0)
    .sort((a, b) => (b.lastActivityTime - a.lastActivityTime) || b.row - a.row)
    .map(lead => toClientLead_(lead, settings));
  return { success: true, leads, totalCount: leads.length };
}

/**
 * Activities of one lead, newest first.
 * @param {string} leadId
 * @return {{success: boolean, activities: Array<Object>}}
 */
function getLeadActivities(leadId) {
  const wanted = String(leadId || '').trim();
  return { success: true, activities: readActivities_().filter(activity => activity.leadId === wanted).slice(0, 50) };
}

/**
 * The most recent activities across all leads, with the lead's name.
 * @param {number} limit
 * @return {{success: boolean, activities: Array<Object>}}
 */
function getRecentActivities(limit) {
  const count = Math.min(Math.max(Number(limit) || 10, 1), 50);
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ACTIVITIES_SHEET_NAME);
  if (!sheet) return { success: true, activities: [] };
  const names = {};
  const leadsSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LEADS_SHEET_NAME);
  if (leadsSheet) {
    readLeads_().leads.forEach(lead => {
      names[lead.id] = fullName_(lead);
    });
  }
  return {
    success: true,
    activities: readActivities_()
      .slice(0, count)
      .map(activity => Object.assign(activity, { leadName: names[activity.leadId] || '' })),
  };
}

// ---------------------------------------------------------------------------
// Analytics
// ---------------------------------------------------------------------------

/**
 * Pipeline figures: open pipeline value and probability-weighted forecast, won and lost deals,
 * win rate, average deal size and sales cycle, and breakdowns by stage, source and owner.
 * @return {{success: boolean, analytics: Object, timestamp: string}}
 */
function generatePipelineAnalytics() {
  const settings = readSettings_();
  const currency = currencyInfo_(settings.currency);
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LEADS_SHEET_NAME);
  const leads = sheet ? readLeads_().leads : [];
  const stageOrder = allStages_(settings);
  const stages = {};
  stageOrder.forEach(name => {
    stages[name.toLowerCase()] = { name, count: 0, value: 0, weighted: 0, open: !isClosedStage_(name) };
  });
  const sources = {};
  const owners = {};
  const totals = { totalLeads: leads.length, openLeads: 0, wonCount: 0, lostCount: 0, pipelineValue: 0, weightedPipelineValue: 0, wonValue: 0 };
  const cycleDays = [];

  leads.forEach(lead => {
    const key = lead.stage.toLowerCase();
    if (!stages[key]) stages[key] = { name: lead.stage || '(no stage)', count: 0, value: 0, weighted: 0, open: !isClosedStage_(lead.stage) };
    const stage = stages[key];
    stage.count++;
    stage.value += lead.value;
    const source = lead.source || 'Unknown';
    if (!sources[source.toLowerCase()]) sources[source.toLowerCase()] = { name: source, count: 0, won: 0 };
    sources[source.toLowerCase()].count++;
    const owner = lead.owner || 'Unassigned';
    if (!owners[owner.toLowerCase()]) owners[owner.toLowerCase()] = { name: owner, open: 0, won: 0, wonValue: 0 };

    if (sameStage_(lead.stage, WON_STAGE)) {
      totals.wonCount++;
      totals.wonValue += lead.value;
      sources[source.toLowerCase()].won++;
      owners[owner.toLowerCase()].won++;
      owners[owner.toLowerCase()].wonValue += lead.value;
      if (lead.createdTime && lead.closedTime && lead.closedTime >= lead.createdTime) {
        cycleDays.push((lead.closedTime - lead.createdTime) / 86400000);
      }
    } else if (sameStage_(lead.stage, LOST_STAGE)) {
      totals.lostCount++;
    } else {
      const probability = effectiveProbability_(lead, settings);
      totals.openLeads++;
      totals.pipelineValue += lead.value;
      totals.weightedPipelineValue += (lead.value * probability) / 100;
      stage.weighted += (lead.value * probability) / 100;
      owners[owner.toLowerCase()].open++;
    }
  });

  const closed = totals.wonCount + totals.lostCount;
  const analytics = {
    totalLeads: totals.totalLeads,
    openLeads: totals.openLeads,
    wonCount: totals.wonCount,
    lostCount: totals.lostCount,
    pipelineValue: roundTo_(totals.pipelineValue, currency.decimals),
    weightedPipelineValue: roundTo_(totals.weightedPipelineValue, currency.decimals),
    wonValue: roundTo_(totals.wonValue, currency.decimals),
    winRate: closed ? roundTo_((totals.wonCount / closed) * 100, 1) : null,
    averageDealSize: totals.wonCount ? roundTo_(totals.wonValue / totals.wonCount, currency.decimals) : 0,
    averageSalesCycleDays: cycleDays.length ? roundTo_(cycleDays.reduce((sum, days) => sum + days, 0) / cycleDays.length, 1) : null,
    stages: Object.keys(stages).map(key => {
      const stage = stages[key];
      return { name: stage.name, count: stage.count, value: roundTo_(stage.value, currency.decimals), weighted: roundTo_(stage.weighted, currency.decimals), open: stage.open };
    }),
    sources: Object.keys(sources)
      .map(key => sources[key])
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    owners: Object.keys(owners)
      .map(key => Object.assign({}, owners[key], { wonValue: roundTo_(owners[key].wonValue, currency.decimals) }))
      .sort((a, b) => b.wonValue - a.wonValue || b.open - a.open || a.name.localeCompare(b.name)),
    currency,
  };
  return { success: true, analytics, timestamp: new Date().toISOString() };
}

/** The lead's probability, or the default of its stage when none is entered. */
function effectiveProbability_(lead, settings) {
  if (lead.probability !== null && lead.probability !== '' && isFinite(lead.probability)) return Number(lead.probability);
  return stageProbability_(lead.stage, settings);
}

/** Default probability of an open stage: spread evenly by position (4 stages: 20, 40, 60, 80). */
function stageProbability_(stage, settings) {
  if (sameStage_(stage, WON_STAGE)) return 100;
  if (sameStage_(stage, LOST_STAGE)) return 0;
  const index = settings.stages.map(name => name.toLowerCase()).indexOf(String(stage || '').toLowerCase());
  if (index < 0) return 0;
  return Math.round((100 * (index + 1)) / (settings.stages.length + 1));
}

// ---------------------------------------------------------------------------
// Email templates and automation
// ---------------------------------------------------------------------------

/**
 * Templates, automation status, queue summary and the available placeholders.
 * @return {Object}
 */
function getEmailSetup() {
  const settings = readSettings_();
  migrateLegacyTemplates_(settings);
  return {
    templates: readTemplates_().map(template => ({
      stage: template.stage,
      name: template.name,
      subject: template.subject,
      body: template.body,
      delayHours: template.delayHours,
    })),
    stages: allStages_(settings),
    placeholders: ['{firstName}', '{lastName}', '{fullName}', '{company}', '{jobTitle}', '{email}', '{phone}', '{stage}', '{source}', '{value}', '{owner}'],
    automation: automationStatus_(settings),
    queue: queueSummary_(),
    quota: MailApp.getRemainingDailyQuota(),
  };
}

/**
 * Saves the email template of a stage (one template per stage).
 * @param {{stage: string, name: string, subject: string, body: string, delayHours: number}} template
 * @return {{success: boolean, message: string}}
 */
function saveEmailTemplate(template) {
  const data = template || {};
  const settings = readSettings_();
  const stage = canonicalStage_(data.stage, settings);
  if (!stage) {
    throw new Error('Choose the stage that sends this email.');
  }
  const name = cleanText_(data.name, 100) || stage + ' follow-up';
  const subject = cleanText_(data.subject, 250);
  const body = cleanText_(data.body, 20000, true);
  if (!subject || !body) {
    throw new Error('Enter a subject and a message.');
  }
  const unknown = unknownPlaceholders_(subject + '\n' + body);
  if (unknown.length) {
    throw new Error('Unknown placeholder' + (unknown.length > 1 ? 's ' : ' ') + unknown.join(', ') + '. Use ' + Object.keys(PLACEHOLDERS).filter(key => key !== 'assignedto').map(key => '{' + placeholderName_(key) + '}').join(', ') + '.');
  }
  const delayText = String(isBlank_(data.delayHours) ? 24 : data.delayHours).trim();
  if (!/^\d{1,3}$/.test(delayText) || Number(delayText) > 720) {
    throw new Error('The delay must be a whole number of hours from 0 to 720 (30 days).');
  }
  return withDocumentLock_(() => {
    const table = getTemplatesTable_();
    const existing = readTemplates_(table).filter(candidate => sameStage_(candidate.stage, stage))[0];
    const values = { stage, name, subject, body, delayHours: Number(delayText), updated: new Date() };
    if (existing) {
      writeCells_(table.sheet, table.cols, existing.row, values, TEMPLATE_COLUMNS, settings);
    } else {
      appendRows_(table, [mapRow_(table.cols, values)], TEMPLATE_COLUMNS, settings);
    }
    return { success: true, message: 'Template for "' + stage + '" saved.' };
  });
}

/**
 * Deletes the email template of a stage.
 * @param {string} stage
 * @return {{success: boolean, message: string}}
 */
function deleteEmailTemplate(stage) {
  return withDocumentLock_(() => {
    const table = getTemplatesTable_();
    const existing = readTemplates_(table).filter(candidate => sameStage_(candidate.stage, stage))[0];
    if (!existing) {
      throw new Error('There is no template for "' + stage + '".');
    }
    deleteSheetRow_(table.sheet, existing.row);
    return { success: true, message: 'Template for "' + existing.stage + '" deleted.' };
  });
}

/**
 * Turns automatic follow-up emails on or off. Automated sending is off by default and only turns
 * on through a deliberate, confirmed action by the account that will send the mail: that account
 * approves the lead addresses in the sheet at that moment, and a time-driven trigger then sends
 * the queued emails whose time has come, to approved addresses only, at most `maxPerRun` per run.
 * @param {{enabled: boolean, checkInterval: number, confirmAutomatedSending: boolean, maxPerRun: number}} config
 * @return {{success: boolean, message: string, automation: Object}}
 */
function setupAutomatedFollowUps(config) {
  const options = config || {};
  const settings = readSettings_();
  const interval = Number(isBlank_(options.checkInterval) ? settings.checkInterval : options.checkInterval);
  if (CHECK_INTERVALS.indexOf(interval) < 0) {
    throw new Error('Check for due emails every 1, 2, 4, 6, 8 or 12 hours.');
  }
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (options.enabled === true) {
    if (options.confirmAutomatedSending !== true) {
      throw new Error('Automated sending was not confirmed. Nothing was enabled.');
    }
    if (!readTemplates_().length) {
      throw new Error('Save at least one email template before turning on automatic follow-ups.');
    }
    const approved = getApprovableRecipients_();
    if (!approved.length) {
      throw new Error('No valid lead email addresses to approve. Add leads with valid emails before enabling automated sending.');
    }
    const maxPerRun = clampMaxPerRun_(options.maxPerRun);
    removeSchedulerTriggers_(spreadsheet);
    const trigger = ScriptApp.newTrigger(SCHEDULER_HANDLER).timeBased().everyHours(interval).create();
    saveAutoSendAuthorization_({
      enabledBy: currentUserEmail_(),
      enabledAt: new Date().toISOString(),
      approvedAt: new Date().toISOString(),
      maxPerRun,
      approvedRecipients: approved,
      triggerId: trigger.getUniqueId(),
    });
    settings.autoSend = true;
    settings.queueEmails = true;
    settings.automationOwner = currentUserEmail_();
  } else {
    removeSchedulerTriggers_(spreadsheet);
    clearAutoSendAuthorization_();
    settings.autoSend = false;
    settings.queueEmails = false;
    settings.automationOwner = '';
  }
  settings.checkInterval = interval;
  writeSettings_(settings);
  const status = automationStatus_(settings);
  return {
    success: true,
    message: settings.autoSend
      ? 'Automatic follow-ups are on for ' + status.approvedCount + ' approved address' + (status.approvedCount === 1 ? '' : 'es') + ' (at most ' + status.maxPerRun + ' emails per run). Due emails are sent every ' + interval + ' hour' + (interval === 1 ? '' : 's') + '.'
      : 'Automatic follow-ups are off. Queued emails stay in the Email Queue sheet.',
    automation: status,
  };
}

/**
 * Re-approves the lead addresses currently in the sheet, so newly added leads can receive
 * automated follow-ups, and releases held emails whose address is now approved. Needs the same
 * explicit confirmation as turning automation on.
 * @param {boolean} confirmed must be true
 * @return {{success: boolean, message: string, approvedCount: number, released: number, automation: Object}}
 */
function refreshApprovedRecipients(confirmed) {
  const authorization = readAutoSendAuthorization_();
  if (!authorization) {
    throw new Error('Automated sending is not enabled on this account.');
  }
  if (confirmed !== true) {
    throw new Error('Approval was not confirmed. The recipient list is unchanged.');
  }
  const settings = readSettings_();
  authorization.approvedRecipients = getApprovableRecipients_();
  authorization.approvedAt = new Date().toISOString();
  saveAutoSendAuthorization_(authorization);
  const released = withDocumentLock_(() => releaseHeldEmails_(authorization, settings));
  return {
    success: true,
    message: 'Approved ' + authorization.approvedRecipients.length + ' address' + (authorization.approvedRecipients.length === 1 ? '' : 'es') + ' for automated sending' + (released ? '; ' + released + ' held email' + (released === 1 ? ' is' : 's are') + ' scheduled again.' : '.'),
    approvedCount: authorization.approvedRecipients.length,
    released,
    automation: automationStatus_(settings),
  };
}

/**
 * Time-driven trigger: sends the queued emails that are due, under the authorization of the
 * account that runs it. Sends nothing without that authorization, and removes itself (and the
 * authorization) when automatic follow-ups were turned off.
 * @param {Object} e trigger event
 */
function sendScheduledEmails(e) {
  const settings = readSettings_();
  if (!settings.autoSend) {
    removeSchedulerTriggers_(SpreadsheetApp.getActiveSpreadsheet());
    clearAutoSendAuthorization_();
    return { sent: 0, failed: 0, cancelled: 0, held: 0, waiting: 0 };
  }
  const authorization = readAutoSendAuthorization_();
  if (!authorization) {
    console.warn('sendScheduledEmails ran with no stored authorization - no email was sent.');
    return { sent: 0, failed: 0, cancelled: 0, held: 0, waiting: 0, error: 'Automated sending is not authorized.' };
  }
  return processEmailQueue_(settings, authorization);
}

/**
 * Sends the queued emails that are due now (the button in the Emails tab). Uses the same
 * authorization, approved addresses and per-run cap as the trigger.
 * @return {{sent: number, failed: number, cancelled: number, held: number, waiting: number}}
 */
function sendDueEmailsNow() {
  const authorization = readAutoSendAuthorization_();
  if (!authorization) {
    throw new Error('Turn on automatic follow-ups first: that is where you approve the addresses LeadFlow may email from your account.');
  }
  return processEmailQueue_(readSettings_(), authorization);
}

/**
 * The template of a stage, personalized for a lead, to review before sending it.
 * @param {string} leadId
 * @param {string} stage
 * @return {{to: string, subject: string, body: string}}
 */
function previewLeadEmail(leadId, stage) {
  const settings = readSettings_();
  const lead = findLead_(readLeads_(), leadId);
  const template = readTemplates_().filter(candidate => sameStage_(candidate.stage, stage))[0];
  if (!template) {
    throw new Error('There is no email template for "' + stage + '". Create one in the Emails tab.');
  }
  return { to: lead.email, subject: personalize_(template.subject, lead, settings), body: personalize_(template.body, lead, settings) };
}

/**
 * Sends an email to a lead now (placeholders are filled in) and logs it.
 * @param {string} leadId
 * @param {string} subject
 * @param {string} body
 * @return {{success: boolean, to: string, message: string}}
 */
function sendLeadEmail(leadId, subject, body) {
  const settings = readSettings_();
  const cleanSubject = cleanText_(subject, 250);
  const cleanBody = cleanText_(body, 20000, true);
  if (!cleanSubject || !cleanBody) {
    throw new Error('Enter a subject and a message.');
  }
  const unknown = unknownPlaceholders_(cleanSubject + '\n' + cleanBody);
  if (unknown.length) {
    throw new Error('Unknown placeholder' + (unknown.length > 1 ? 's ' : ' ') + unknown.join(', ') + '.');
  }
  return withDocumentLock_(() => {
    const table = readLeads_();
    const lead = findLead_(table, leadId);
    if (!EMAIL_PATTERN.test(lead.email)) {
      throw new Error(fullName_(lead) + ' has no valid email address.');
    }
    if (MailApp.getRemainingDailyQuota() < 1) {
      throw new Error('Your daily email quota for Apps Script is used up. Try again tomorrow.');
    }
    MailApp.sendEmail(lead.email, personalize_(cleanSubject, lead, settings), personalize_(cleanBody, lead, settings), mailOptions_(settings));
    writeCells_(table.sheet, table.cols, lead.row, { lastActivity: new Date() }, LEAD_COLUMNS, settings);
    logActivities_([[lead.id, 'Email Sent', 'Email "' + personalize_(cleanSubject, lead, settings) + '" sent to ' + lead.email]]);
    return { success: true, to: lead.email, message: 'Email sent to ' + lead.email + '.' };
  });
}

function processEmailQueue_(settings, authorization) {
  return withDocumentLock_(() => {
    const result = { sent: 0, failed: 0, cancelled: 0, held: 0, waiting: 0 };
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(QUEUE_SHEET_NAME);
    if (!sheet || sheet.getLastRow() < 2) return result;
    const queue = getQueueTable_();
    const rows = readQueue_(queue);
    const now = new Date();
    const due = rows.filter(row => row.status === 'Scheduled' && row.sendAfterTime && row.sendAfterTime <= now.getTime());
    if (!due.length) return result;
    const approved = approvedLookup_(authorization);
    const maxPerRun = clampMaxPerRun_(authorization.maxPerRun);
    const leadsTable = readLeads_();
    const leadsById = {};
    leadsTable.leads.forEach(lead => {
      leadsById[lead.id] = lead;
    });
    let quota = MailApp.getRemainingDailyQuota();
    const activities = [];
    const touched = {};
    due.forEach(row => {
      const lead = leadsById[row.leadId];
      const update = {};
      if (!lead) {
        update.status = 'Cancelled';
        update.note = 'The lead no longer exists.';
        result.cancelled++;
      } else if (!sameStage_(lead.stage, row.stage)) {
        update.status = 'Cancelled';
        update.note = 'The lead moved to ' + lead.stage + ' before the email was due.';
        result.cancelled++;
      } else if (!EMAIL_PATTERN.test(lead.email)) {
        update.status = 'Failed';
        update.note = 'The lead has no valid email address.';
        result.failed++;
      } else if (!approved[lead.email.toLowerCase()]) {
        update.status = 'Held';
        update.note = 'Held: ' + lead.email + ' was not on the approved list when automated sending was enabled. Approve current lead addresses in the Emails tab to release it.';
        activities.push([lead.id, 'Email Held', 'Held "' + row.subject + '" to ' + lead.email + ' (queued by ' + (row.queuedBy || 'unknown') + '): the address is not approved for automated sending.']);
        result.held++;
      } else if (result.sent >= maxPerRun) {
        update.note = 'Waiting: this run already sent its maximum of ' + maxPerRun + ' emails; the rest follows on a later run.';
        result.waiting++;
      } else if (quota < 1) {
        update.note = 'Waiting: the daily email quota is used up; it will be sent on a later run.';
        result.waiting++;
      } else {
        try {
          MailApp.sendEmail(lead.email, row.subject, row.body, mailOptions_(settings));
          quota--;
          update.status = 'Sent';
          update.sentAt = new Date();
          update.note = lead.email === row.to ? '' : 'Sent to the lead\'s current address ' + lead.email + '.';
          if (lead.email !== row.to) update.to = lead.email;
          activities.push([lead.id, 'Email Sent', 'Follow-up "' + row.subject + '" sent to ' + lead.email + ' (queued by ' + (row.queuedBy || 'unknown') + ', authorized by ' + (authorization.enabledBy || 'unknown') + ')']);
          touched[lead.row] = true;
          result.sent++;
        } catch (error) {
          update.status = 'Failed';
          update.note = String(error && error.message ? error.message : error).slice(0, 300);
          activities.push([lead.id, 'Email Failed', 'Follow-up "' + row.subject + '" could not be sent: ' + update.note]);
          result.failed++;
        }
      }
      writeCells_(queue.sheet, queue.cols, row.row, update, QUEUE_COLUMNS, settings);
    });
    Object.keys(touched).forEach(row => writeCells_(leadsTable.sheet, leadsTable.cols, Number(row), { lastActivity: new Date() }, LEAD_COLUMNS, settings));
    logActivities_(activities);
    return result;
  });
}

/** Held emails whose lead's address is now approved go back to Scheduled. Returns how many. */
function releaseHeldEmails_(authorization, settings) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(QUEUE_SHEET_NAME);
  if (!sheet || sheet.getLastRow() < 2) return 0;
  const queue = getQueueTable_();
  const approved = approvedLookup_(authorization);
  const leadsById = {};
  readLeads_().leads.forEach(lead => {
    leadsById[lead.id] = lead;
  });
  let released = 0;
  readQueue_(queue)
    .filter(row => row.status === 'Held')
    .forEach(row => {
      const lead = leadsById[row.leadId];
      if (!lead || !approved[lead.email.toLowerCase()]) return;
      writeCells_(queue.sheet, queue.cols, row.row, { status: 'Scheduled', note: 'Released: the address was approved.' }, QUEUE_COLUMNS, settings);
      released++;
    });
  return released;
}

/** The distinct valid lead addresses in the sheet right now: the set approved by an opt-in. */
function getApprovableRecipients_() {
  const seen = {};
  const approved = [];
  readLeads_().leads.forEach(lead => {
    const email = String(lead.email || '').trim().toLowerCase();
    if (!email || !EMAIL_PATTERN.test(email) || seen[email]) return;
    seen[email] = true;
    approved.push(email);
  });
  if (approved.length > LF_MAX_APPROVED_RECIPIENTS) {
    throw new Error('LeadFlow can approve at most ' + LF_MAX_APPROVED_RECIPIENTS + ' addresses for automated sending; this sheet has ' + approved.length + '.');
  }
  return approved;
}

function approvedLookup_(authorization) {
  const lookup = {};
  (authorization.approvedRecipients || []).forEach(address => {
    lookup[String(address).trim().toLowerCase()] = true;
  });
  return lookup;
}

function clampMaxPerRun_(value) {
  return Math.min(Math.max(parseInt(value, 10) || LF_DEFAULT_SENDS_PER_RUN, 1), LF_MAX_SENDS_PER_RUN);
}

// The opt-in lives in User Properties, so it belongs to the person who enabled it (time-driven
// triggers run as their creator, so the trigger sees it) and no other editor of the spreadsheet
// can forge it by editing sheet data or Document Properties. One authorization per spreadsheet:
// enabling it in another spreadsheet does not replace this one.
function authorizationKey_() {
  return LF_AUTH_KEY + '_' + SpreadsheetApp.getActiveSpreadsheet().getId();
}

/** The stored authorization of the current account for this spreadsheet, or null. */
function readAutoSendAuthorization_() {
  try {
    const properties = PropertiesService.getUserProperties();
    const key = authorizationKey_();
    const meta = parseJson_(properties.getProperty(key), null);
    if (!meta || typeof meta !== 'object') return null;
    let text = '';
    for (let i = 0; i < Number(meta.chunks || 0); i++) {
      text += properties.getProperty(key + '_r' + i) || '';
    }
    const recipients = parseJson_(text, []);
    return Object.assign({}, meta, { approvedRecipients: Array.isArray(recipients) ? recipients : [] });
  } catch (error) {
    console.error('Error reading automated send authorization:', error);
    return null;
  }
}

function saveAutoSendAuthorization_(authorization) {
  const properties = PropertiesService.getUserProperties();
  const key = authorizationKey_();
  const text = JSON.stringify(authorization.approvedRecipients || []);
  const chunks = [];
  for (let i = 0; i < text.length; i += LF_AUTH_CHUNK_CHARS) chunks.push(text.slice(i, i + LF_AUTH_CHUNK_CHARS));
  const meta = Object.assign({}, authorization, { chunks: chunks.length });
  delete meta.approvedRecipients;
  clearAutoSendAuthorization_();
  chunks.forEach((chunk, index) => properties.setProperty(key + '_r' + index, chunk));
  properties.setProperty(key, JSON.stringify(meta));
}

function clearAutoSendAuthorization_() {
  const properties = PropertiesService.getUserProperties();
  const key = authorizationKey_();
  const meta = parseJson_(properties.getProperty(key), null);
  for (let i = 0; i < Number((meta && meta.chunks) || 0); i++) properties.deleteProperty(key + '_r' + i);
  properties.deleteProperty(key);
}

/** Queues the template of the lead's stage when automatic follow-ups are on. */
function queueStageEmail_(lead, settings) {
  if (!(settings.queueEmails || settings.autoSend) || !EMAIL_PATTERN.test(lead.email || '')) return false;
  const template = readTemplates_().filter(candidate => sameStage_(candidate.stage, lead.stage))[0];
  if (!template) return false;
  const queue = getQueueTable_();
  const existingIds = readQueue_(queue).map(row => row.id);
  const sendAfter = new Date(Date.now() + template.delayHours * 3600000);
  const values = {
    id: nextId_('MAIL-', 5, existingIds),
    leadId: lead.id,
    to: lead.email,
    subject: personalize_(template.subject, lead, settings),
    body: personalize_(template.body, lead, settings),
    stage: template.stage,
    sendAfter,
    status: 'Scheduled',
    sentAt: '',
    note: '',
    queuedBy: currentUserEmail_(),
  };
  appendRows_(queue, [mapRow_(queue.cols, values)], QUEUE_COLUMNS, settings);
  logActivities_([[lead.id, 'Email Scheduled', 'Follow-up "' + values.subject + '" scheduled for ' + Utilities.formatDate(sendAfter, getTimeZone_(), 'yyyy-MM-dd HH:mm')]]);
  return true;
}

/** Cancels queued emails of a lead that belong to another stage. */
function cancelQueuedEmails_(leadId, keepStage, reason) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(QUEUE_SHEET_NAME);
  if (!sheet || sheet.getLastRow() < 2) return;
  const queue = getQueueTable_();
  readQueue_(queue)
    .filter(row => row.leadId === leadId && row.status === 'Scheduled' && !sameStage_(row.stage, keepStage))
    .forEach(row => writeCells_(queue.sheet, queue.cols, row.row, { status: 'Cancelled', note: reason }, QUEUE_COLUMNS, null));
}

function queueSummary_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(QUEUE_SHEET_NAME);
  const summary = { scheduled: 0, due: 0, sent: 0, failed: 0, held: 0, nextSendAfter: '' };
  if (!sheet || sheet.getLastRow() < 2) return summary;
  const tz = getTimeZone_();
  const now = Date.now();
  let next = null;
  readQueue_(getQueueTable_()).forEach(row => {
    if (row.status === 'Scheduled') {
      summary.scheduled++;
      if (row.sendAfterTime && row.sendAfterTime <= now) summary.due++;
      if (row.sendAfterTime && (next === null || row.sendAfterTime < next)) next = row.sendAfterTime;
    } else if (row.status === 'Sent') {
      summary.sent++;
    } else if (row.status === 'Failed') {
      summary.failed++;
    } else if (row.status === 'Held') {
      summary.held++;
    }
  });
  if (next !== null) summary.nextSendAfter = Utilities.formatDate(new Date(next), tz, 'yyyy-MM-dd HH:mm');
  return summary;
}

function automationStatus_(settings) {
  const triggers = ScriptApp.getUserTriggers(SpreadsheetApp.getActiveSpreadsheet()).filter(trigger => trigger.getHandlerFunction() === SCHEDULER_HANDLER);
  const authorization = readAutoSendAuthorization_();
  return {
    enabled: settings.autoSend,
    queueEmails: settings.queueEmails,
    checkInterval: settings.checkInterval,
    owner: settings.automationOwner,
    runsForYou: triggers.length > 0,
    authorized: !!authorization,
    enabledBy: authorization ? authorization.enabledBy || '' : '',
    approvedCount: authorization ? authorization.approvedRecipients.length : 0,
    maxPerRun: authorization ? clampMaxPerRun_(authorization.maxPerRun) : LF_DEFAULT_SENDS_PER_RUN,
    hardCapPerRun: LF_MAX_SENDS_PER_RUN,
  };
}

function removeSchedulerTriggers_(spreadsheet) {
  // Only this user's trigger for this spreadsheet; the same user's other spreadsheets keep theirs.
  ScriptApp.getUserTriggers(spreadsheet)
    .filter(trigger => trigger.getHandlerFunction() === SCHEDULER_HANDLER)
    .forEach(trigger => ScriptApp.deleteTrigger(trigger));
}

function mailOptions_(settings) {
  return settings.senderName ? { name: settings.senderName } : {};
}

/**
 * Fills in {placeholders} with the lead's values. Every occurrence is replaced; a fallback can be
 * given after a bar, e.g. {firstName|there}. Unknown placeholders are left as they are.
 */
function personalize_(text, lead, settings) {
  return String(text || '').replace(/\{\s*([A-Za-z0-9_]+)\s*(?:\|([^{}]*))?\}/g, (match, key, fallback) => {
    const getter = PLACEHOLDERS[key.toLowerCase()];
    if (!getter) return match;
    const raw = getter(lead, settings);
    const value = String(raw === undefined || raw === null ? '' : raw).trim();
    return value || (fallback === undefined ? '' : fallback);
  });
}

function unknownPlaceholders_(text) {
  const unknown = [];
  String(text || '').replace(/\{\s*([A-Za-z0-9_]+)\s*(?:\|[^{}]*)?\}/g, (match, key) => {
    if (!PLACEHOLDERS[key.toLowerCase()] && unknown.indexOf(match) < 0) unknown.push(match);
    return match;
  });
  return unknown;
}

function placeholderName_(key) {
  return { firstname: 'firstName', lastname: 'lastName', fullname: 'fullName', jobtitle: 'jobTitle' }[key] || key;
}

/** Moves templates kept in the settings by version 1.0 into the Email Templates sheet, once. */
function migrateLegacyTemplates_(settings) {
  const legacy = settings.legacyStageEmails;
  if (!legacy || typeof legacy !== 'object' || !Object.keys(legacy).length) return;
  withDocumentLock_(() => {
    const table = getTemplatesTable_();
    const existing = readTemplates_(table);
    const rows = [];
    Object.keys(legacy).forEach(stage => {
      const template = legacy[stage] || {};
      if (!template.subject || !template.body || existing.some(candidate => sameStage_(candidate.stage, stage))) return;
      rows.push(mapRow_(table.cols, { stage, name: template.name || stage, subject: template.subject, body: template.body, delayHours: Math.max(0, Math.round(Number(template.delayHours) || 24)), updated: new Date() }));
    });
    if (rows.length) appendRows_(table, rows, TEMPLATE_COLUMNS, settings);
    delete settings.legacyStageEmails;
    writeSettings_(settings);
  });
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

/** Get LeadFlow settings (plain values for the sidebar). */
function getLeadFlowSettings() {
  return clientSettings_(readSettings_());
}

/**
 * Save LeadFlow settings: pipeline stages, lead sources, currency, sender name and whether
 * follow-ups are queued. Automatic sending is turned on and off with setupAutomatedFollowUps.
 * @param {{stages: (string|Array<string>), sources: (string|Array<string>), currency: string, senderName: string, queueEmails: boolean}} input
 * @return {{success: boolean, message: string, settings: Object}}
 */
function saveLeadFlowSettings(input) {
  const data = input || {};
  const settings = readSettings_();
  if (data.stages !== undefined || data.defaultStages !== undefined) {
    const stages = normalizeList_(data.stages !== undefined ? data.stages : data.defaultStages, 'stage', 20).filter(stage => !isClosedStage_(stage));
    if (!stages.length) {
      throw new Error('Enter at least one open pipeline stage (Closed Won and Closed Lost are always there).');
    }
    settings.stages = stages;
  }
  if (data.sources !== undefined || data.defaultSources !== undefined) {
    settings.sources = normalizeList_(data.sources !== undefined ? data.sources : data.defaultSources, 'source', 50);
  }
  if (data.currency !== undefined) {
    const currency = String(data.currency).trim().toUpperCase();
    if (!CURRENCIES[currency]) {
      throw new Error('Choose one of the listed currencies.');
    }
    settings.currency = currency;
  }
  if (data.senderName !== undefined) {
    settings.senderName = cleanText_(data.senderName, 100);
  }
  // Queue-only mode: follow-ups are queued when a lead changes stage but nothing is sent until
  // automatic sending is turned on (and confirmed) in the Emails tab. The owner's version
  // called this flag `autoEmailEnabled`, which is still accepted. It can never switch sending on.
  const queueInput = data.queueEmails !== undefined ? data.queueEmails : data.autoEmailEnabled;
  if (queueInput !== undefined && !settings.autoSend) {
    settings.queueEmails = queueInput === true;
  }
  writeSettings_(settings);
  return { success: true, message: 'Settings saved.', settings: clientSettings_(settings) };
}

function readSettings_() {
  const raw = parseJson_(PropertiesService.getDocumentProperties().getProperty(SETTINGS_KEY), {});
  const data = raw && typeof raw === 'object' ? raw : {};
  const listOf = value => (Array.isArray(value) ? value.map(item => String(item).trim()).filter(Boolean) : null);
  const stages = (listOf(data.stages) || listOf(data.defaultStages) || DEFAULT_STAGES).filter(stage => !isClosedStage_(stage));
  return {
    stages: stages.length ? stages : DEFAULT_STAGES.slice(),
    sources: listOf(data.sources) || listOf(data.defaultSources) || DEFAULT_SOURCES.slice(),
    currency: CURRENCIES[data.currency] ? data.currency : 'USD',
    senderName: typeof data.senderName === 'string' ? data.senderName : '',
    // In version 1.0 and the owner's August version `autoEmailEnabled` only meant "queue emails".
    queueEmails: data.queueEmails === true || data.autoEmailEnabled === true,
    autoSend: data.autoSend === true,
    checkInterval: CHECK_INTERVALS.indexOf(Number(data.checkInterval)) >= 0 ? Number(data.checkInterval) : 1,
    automationOwner: typeof data.automationOwner === 'string' ? data.automationOwner : '',
    legacyStageEmails: data.stageEmails && typeof data.stageEmails === 'object' ? data.stageEmails : null,
  };
}

function writeSettings_(settings) {
  const stored = {
    stages: settings.stages,
    sources: settings.sources,
    currency: settings.currency,
    senderName: settings.senderName,
    queueEmails: settings.queueEmails,
    autoSend: settings.autoSend,
    checkInterval: settings.checkInterval,
    automationOwner: settings.automationOwner,
  };
  if (settings.legacyStageEmails) stored.stageEmails = settings.legacyStageEmails;
  PropertiesService.getDocumentProperties().setProperty(SETTINGS_KEY, JSON.stringify(stored));
}

function clientSettings_(settings) {
  const currency = currencyInfo_(settings.currency);
  return {
    stages: settings.stages,
    allStages: allStages_(settings),
    stageProbabilities: settings.stages.map(stage => stageProbability_(stage, settings)),
    sources: settings.sources,
    currency: settings.currency,
    currencySymbol: currency.symbol,
    currencyDecimals: currency.decimals,
    currencies: Object.keys(CURRENCIES),
    senderName: settings.senderName,
    autoEmailEnabled: settings.autoSend,
    queueEmails: settings.queueEmails,
    checkInterval: settings.checkInterval,
    checkIntervals: CHECK_INTERVALS,
    automationOwner: settings.automationOwner,
  };
}

function allStages_(settings) {
  return settings.stages.concat([WON_STAGE, LOST_STAGE]);
}

function canonicalStage_(stage, settings) {
  const wanted = String(stage || '').trim().toLowerCase();
  return allStages_(settings).filter(name => name.toLowerCase() === wanted)[0] || '';
}

function isClosedStage_(stage) {
  return sameStage_(stage, WON_STAGE) || sameStage_(stage, LOST_STAGE);
}

function sameStage_(a, b) {
  return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
}

function normalizeList_(value, label, max) {
  const list = Array.isArray(value) ? value : String(isBlank_(value) ? '' : value).split(/\r?\n/);
  const seen = {};
  const items = [];
  list.forEach(item => {
    const text = cleanText_(item, 60);
    if (text && !seen[text.toLowerCase()]) {
      seen[text.toLowerCase()] = true;
      items.push(text);
    }
  });
  if (items.length > max) {
    throw new Error('Use at most ' + max + ' ' + label + 's.');
  }
  return items;
}

// ---------------------------------------------------------------------------
// Reading and writing the sheets
// ---------------------------------------------------------------------------

function getLeadsTable_() {
  return ensureTable_(LEADS_SHEET_NAME, LEAD_COLUMNS, cols => cols.id !== undefined || (cols.firstName !== undefined && cols.stage !== undefined), '#1a73e8');
}

function getActivitiesTable_() {
  return ensureTable_(ACTIVITIES_SHEET_NAME, ACTIVITY_COLUMNS, cols => cols.leadId !== undefined && cols.type !== undefined, '#5f6368');
}

function getTemplatesTable_() {
  return ensureTable_(TEMPLATES_SHEET_NAME, TEMPLATE_COLUMNS, cols => cols.stage !== undefined && cols.subject !== undefined && cols.body !== undefined, '#188038');
}

function getQueueTable_() {
  return ensureTable_(QUEUE_SHEET_NAME, QUEUE_COLUMNS, cols => cols.leadId !== undefined && cols.status !== undefined && cols.sendAfter !== undefined, '#e37400');
}

/** Reads every lead of the Leads sheet. A lead without a stage counts as being in the first stage. */
function readLeads_() {
  const table = getLeadsTable_();
  const tz = getTimeZone_();
  const firstStage = readSettings_().stages[0];
  const values = table.sheet.getDataRange().getValues();
  table.leads = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    const get = key => (table.cols[key] === undefined || table.cols[key] >= row.length ? '' : row[table.cols[key]]);
    const lead = {
      row: i + 1,
      id: cellText_(get('id')),
      firstName: cellText_(get('firstName')),
      lastName: cellText_(get('lastName')),
      email: cellText_(get('email')),
      phone: cellText_(get('phone')),
      company: cellText_(get('company')),
      jobTitle: cellText_(get('jobTitle')),
      source: cellText_(get('source')),
      stage: cellText_(get('stage')) || firstStage,
      value: Math.max(0, finiteOr_(cellNumber_(get('value')), 0)),
      probability: isBlank_(get('probability')) ? null : clampProbability_(cellNumber_(get('probability'))),
      expectedCloseDate: cellDay_(get('expectedCloseDate'), tz),
      notes: cellText_(get('notes')),
      owner: cellText_(get('owner')),
      tags: cellText_(get('tags')),
      createdTime: cellTime_(get('created')),
      lastActivityTime: cellTime_(get('lastActivity')),
      closedTime: cellTime_(get('closedDate')),
    };
    if (!lead.id && !lead.firstName && !lead.lastName && !lead.email && !lead.company) continue;
    table.leads.push(lead);
  }
  return table;
}

/** Gives an ID to leads typed into the sheet without one. */
function assignMissingIds_(table) {
  const used = table.leads.map(lead => lead.id).filter(Boolean);
  table.leads
    .filter(lead => !lead.id)
    .forEach(lead => {
      lead.id = nextId_('LEAD-', 4, used);
      used.push(lead.id);
      table.sheet.getRange(lead.row, table.cols.id + 1).setValue(lead.id);
    });
  return table;
}

function findLead_(table, leadId) {
  const wanted = String(leadId || '').trim();
  const lead = wanted ? table.leads.filter(candidate => candidate.id === wanted)[0] : null;
  if (!lead) {
    throw new Error('That lead was not found. It may have been deleted from the Leads sheet; click Refresh.');
  }
  return lead;
}

function checkDuplicateEmail_(leads, email, ownId) {
  if (!email) return;
  const duplicate = leads.filter(lead => lead.id !== ownId && lead.email.toLowerCase() === email.toLowerCase())[0];
  if (duplicate) {
    throw new Error('A lead with the email ' + email + ' already exists: ' + fullName_(duplicate) + ' (' + duplicate.id + ', ' + duplicate.stage + '). Update that lead instead.');
  }
}

/** Validates lead fields from the sidebar. Fields left out keep the current lead's values. */
function normalizeLeadInput_(data, settings, current) {
  const pick = (key, alias) => {
    if (data[key] !== undefined && data[key] !== null) return data[key];
    if (alias && data[alias] !== undefined && data[alias] !== null) return data[alias];
    return current ? current[key] : '';
  };
  const firstName = cleanText_(pick('firstName'), 100);
  const lastName = cleanText_(pick('lastName'), 100);
  if (!firstName && !lastName) {
    throw new Error('Enter the lead\'s first or last name.');
  }
  const email = cleanText_(pick('email'), 200);
  if (email && !EMAIL_PATTERN.test(email)) {
    throw new Error('"' + email + '" is not a valid email address.');
  }
  const stageInput = pick('stage') || (current ? current.stage : settings.stages[0]);
  const stage = canonicalStage_(stageInput, settings);
  if (!stage) {
    throw new Error('Unknown stage "' + stageInput + '". Use one of: ' + allStages_(settings).join(', ') + '.');
  }
  const valueText = String(isBlank_(pick('value')) ? 0 : pick('value')).trim().replace(/,/g, '');
  const value = /^\d*\.?\d+$/.test(valueText) ? Number(valueText) : NaN;
  if (!isFinite(value) || value < 0 || value > 1e12) {
    throw new Error('Enter the deal value as a number of 0 or more.');
  }
  const probabilityInput = pick('probability');
  let probability = null;
  if (!isBlank_(probabilityInput) && String(probabilityInput).trim() !== '') {
    const text = String(probabilityInput).trim().replace(/%$/, '');
    probability = /^\d{1,3}(\.\d+)?$/.test(text) ? Number(text) : NaN;
    if (!isFinite(probability) || probability > 100) {
      throw new Error('Enter the probability as a percentage from 0 to 100, or leave it empty to use the stage default.');
    }
  }
  const closeInput = pick('expectedCloseDate');
  const expectedCloseDate = isBlank_(closeInput) || String(closeInput).trim() === '' ? '' : requireDay_(closeInput, 'expected close date');
  return {
    firstName,
    lastName,
    email,
    phone: cleanText_(pick('phone'), 50),
    company: cleanText_(pick('company'), 150),
    jobTitle: cleanText_(pick('jobTitle'), 100),
    source: cleanText_(pick('source', 'leadSource'), 100),
    stage,
    value,
    probability,
    expectedCloseDate,
    notes: cleanText_(pick('notes'), 5000, true),
    owner: cleanText_(pick('owner', 'assignedTo'), 200),
    tags: cleanText_(pick('tags'), 200),
  };
}

/** Row values for a lead in the sheet's column order. */
function leadRow_(cols, lead) {
  const tz = getTimeZone_();
  return mapRow_(cols, {
    id: lead.id,
    firstName: lead.firstName,
    lastName: lead.lastName,
    email: lead.email,
    phone: lead.phone,
    company: lead.company,
    jobTitle: lead.jobTitle,
    source: lead.source,
    stage: lead.stage,
    value: lead.value,
    probability: lead.probability === null ? '' : lead.probability,
    expectedCloseDate: lead.expectedCloseDate ? Utilities.parseDate(lead.expectedCloseDate, tz, 'yyyy-MM-dd') : '',
    notes: lead.notes,
    owner: lead.owner,
    created: lead.created,
    lastActivity: lead.lastActivity,
    tags: lead.tags,
    closedDate: lead.closedDate || '',
  });
}

function toClientLead_(lead, settings) {
  const tz = getTimeZone_();
  const stamp = time => (time ? Utilities.formatDate(new Date(time), tz, 'yyyy-MM-dd HH:mm') : '');
  return {
    id: lead.id,
    firstName: lead.firstName,
    lastName: lead.lastName,
    fullName: fullName_(lead),
    email: lead.email,
    phone: lead.phone,
    company: lead.company,
    jobTitle: lead.jobTitle,
    source: lead.source,
    leadSource: lead.source,
    stage: lead.stage,
    value: lead.value,
    probability: lead.probability,
    effectiveProbability: effectiveProbability_(lead, settings),
    expectedCloseDate: lead.expectedCloseDate,
    notes: lead.notes,
    owner: lead.owner,
    assignedTo: lead.owner,
    tags: lead.tags,
    created: stamp(lead.createdTime),
    lastActivity: stamp(lead.lastActivityTime),
    closedDate: lead.closedTime ? Utilities.formatDate(new Date(lead.closedTime), tz, 'yyyy-MM-dd') : '',
  };
}

function readActivities_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ACTIVITIES_SHEET_NAME);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const table = getActivitiesTable_();
  const tz = getTimeZone_();
  const values = table.sheet.getDataRange().getValues();
  const activities = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    const get = key => (table.cols[key] === undefined || table.cols[key] >= row.length ? '' : row[table.cols[key]]);
    const time = cellTime_(get('timestamp'));
    if (!cellText_(get('leadId')) && !cellText_(get('type'))) continue;
    activities.push({
      id: cellText_(get('id')),
      leadId: cellText_(get('leadId')),
      type: cellText_(get('type')),
      description: cellText_(get('description')),
      user: cellText_(get('user')),
      timestamp: time ? Utilities.formatDate(new Date(time), tz, 'yyyy-MM-dd HH:mm') : '',
      time: time || 0,
      row: i + 1,
    });
  }
  return activities.sort((a, b) => b.time - a.time || b.row - a.row).map(activity => {
    delete activity.time;
    delete activity.row;
    return activity;
  });
}

/** Appends activity rows [leadId, type, description] in one write. */
function logActivities_(entries) {
  if (!entries.length) return;
  const table = getActivitiesTable_();
  const ids = table.sheet.getLastRow() > 1 ? table.sheet.getRange(2, table.cols.id + 1, table.sheet.getLastRow() - 1, 1).getValues().map(row => String(row[0])) : [];
  const user = currentUserEmail_();
  const now = new Date();
  const rows = entries.map(entry => {
    const id = nextId_('ACT-', 5, ids);
    ids.push(id);
    return mapRow_(table.cols, { id, leadId: entry[0], type: entry[1], description: entry[2], user, timestamp: now });
  });
  appendRows_(table, rows, ACTIVITY_COLUMNS, null);
}

function readTemplates_(table) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(TEMPLATES_SHEET_NAME);
  if (!table && (!sheet || sheet.getLastRow() < 2)) return [];
  const source = table || getTemplatesTable_();
  const values = source.sheet.getDataRange().getValues();
  const templates = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    const get = key => (source.cols[key] === undefined || source.cols[key] >= row.length ? '' : row[source.cols[key]]);
    const stage = cellText_(get('stage'));
    if (!stage) continue;
    const delay = cellNumber_(get('delayHours'));
    templates.push({
      row: i + 1,
      stage,
      name: cellText_(get('name')),
      subject: cellText_(get('subject')),
      body: isBlank_(get('body')) ? '' : String(get('body')),
      delayHours: isFinite(delay) && delay >= 0 ? Math.min(Math.round(delay), 720) : 24,
    });
  }
  return templates;
}

function readQueue_(table) {
  const values = table.sheet.getDataRange().getValues();
  const rows = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    const get = key => (table.cols[key] === undefined || table.cols[key] >= row.length ? '' : row[table.cols[key]]);
    if (!cellText_(get('id')) && !cellText_(get('leadId'))) continue;
    rows.push({
      row: i + 1,
      id: cellText_(get('id')),
      leadId: cellText_(get('leadId')),
      to: cellText_(get('to')),
      subject: cellText_(get('subject')),
      body: isBlank_(get('body')) ? '' : String(get('body')),
      stage: cellText_(get('stage')),
      sendAfterTime: cellTime_(get('sendAfter')),
      status: cellText_(get('status')),
      queuedBy: cellText_(get('queuedBy')),
    });
  }
  return rows;
}

/**
 * Returns {sheet, cols} for a sheet with the given columns. Creates the sheet with headers when it
 * is missing or empty; in an existing sheet adds missing columns after the last used column.
 * Never clears existing data.
 */
function ensureTable_(name, columns, isRecognised, headerColor) {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = spreadsheet.getSheetByName(name);
  if (!sheet) {
    try {
      sheet = spreadsheet.insertSheet(name);
    } catch (error) {
      sheet = spreadsheet.getSheetByName(name);
      if (!sheet) throw error;
    }
  }
  if (sheet.getLastRow() === 0 && sheet.getLastColumn() === 0) {
    const headers = columns.map(column => column.header);
    ensureColumnCapacity_(sheet, headers.length);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground(headerColor).setFontColor('#ffffff');
    sheet.setFrozenRows(1);
    const cols = mapColumns_(headers, columns);
    columns.forEach(column => sheet.setColumnWidth(cols[column.key] + 1, column.width));
    return { sheet, cols };
  }
  const lastColumn = Math.max(sheet.getLastColumn(), 1);
  const headers = sheet.getRange(1, 1, 1, lastColumn).getDisplayValues()[0];
  let cols = mapColumns_(headers, columns);
  if (!isRecognised(cols)) {
    throw new Error('A sheet named "' + name + '" already exists but does not look like a LeadFlow sheet. Rename that sheet, then try again.');
  }
  const missing = columns.filter(column => cols[column.key] === undefined);
  if (missing.length) {
    ensureColumnCapacity_(sheet, lastColumn + missing.length);
    sheet
      .getRange(1, lastColumn + 1, 1, missing.length)
      .setValues([missing.map(column => column.header)])
      .setFontWeight('bold');
    cols = mapColumns_(headers.concat(missing.map(column => column.header)), columns);
  }
  return { sheet, cols };
}

function mapColumns_(headers, columns) {
  const normalized = headers.map(header => String(header || '').trim().toLowerCase());
  const cols = {};
  columns.forEach(column => {
    const names = [column.header].concat(column.aliases || []).map(text => text.toLowerCase());
    for (let i = 0; i < normalized.length; i++) {
      if (names.indexOf(normalized[i]) >= 0) {
        cols[column.key] = i;
        break;
      }
    }
  });
  return cols;
}

/** A row array for the sheet from {key: value}; text is protected from becoming formulas. */
function mapRow_(cols, values) {
  const width = Math.max.apply(
    null,
    Object.keys(cols).map(key => cols[key] + 1)
  );
  const row = [];
  for (let i = 0; i < width; i++) row.push('');
  Object.keys(values).forEach(key => {
    if (cols[key] !== undefined) row[cols[key]] = cellValue_(values[key]);
  });
  return row;
}

function cellValue_(value) {
  if (value === null || value === undefined) return '';
  return typeof value === 'string' ? sheetText_(value) : value;
}

/** Appends rows in one write, growing the sheet when needed. Returns the row numbers. */
function appendRows_(table, rows, columns, settings) {
  const sheet = table.sheet;
  const width = rows[0].length;
  const first = Math.max(sheet.getLastRow(), 1) + 1;
  const maxRows = sheet.getMaxRows();
  if (first + rows.length - 1 > maxRows) sheet.insertRowsAfter(maxRows, first + rows.length - 1 - maxRows);
  sheet.getRange(first, 1, rows.length, width).setValues(rows);
  formatRows_(sheet, table.cols, columns, first, rows.length, settings);
  return rows.map((row, index) => first + index);
}

/** Writes single cells of a row (other columns are left untouched). */
function writeCells_(sheet, cols, row, values, columns, settings) {
  Object.keys(values).forEach(key => {
    if (cols[key] !== undefined) sheet.getRange(row, cols[key] + 1).setValue(cellValue_(values[key]));
  });
  formatRows_(sheet, cols, columns.filter(column => values[column.key] !== undefined), row, 1, settings);
}

function formatRows_(sheet, cols, columns, firstRow, rowCount, settings) {
  const money = moneyFormat_(currencyInfo_(settings ? settings.currency : readSettings_().currency));
  columns.forEach(column => {
    const format = column.money ? money : column.format;
    if (format && cols[column.key] !== undefined) sheet.getRange(firstRow, cols[column.key] + 1, rowCount, 1).setNumberFormat(format);
  });
}

function deleteSheetRow_(sheet, row) {
  if (sheet.getMaxRows() > Math.max(sheet.getFrozenRows(), 1) + 1) {
    sheet.deleteRow(row);
  } else {
    sheet.getRange(row, 1, 1, sheet.getMaxColumns()).clearContent();
  }
}

function ensureColumnCapacity_(sheet, lastColumnNeeded) {
  const maxColumns = sheet.getMaxColumns();
  if (lastColumnNeeded > maxColumns) sheet.insertColumnsAfter(maxColumns, lastColumnNeeded - maxColumns);
}

/** Next ID like LEAD-0007: one more than the highest number already used with that prefix. */
function nextId_(prefix, digits, existing) {
  let max = 0;
  existing.forEach(id => {
    const match = new RegExp('^' + prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\d+)$').exec(String(id || '').trim());
    if (match) max = Math.max(max, Number(match[1]));
  });
  return prefix + String(max + 1).padStart(digits, '0');
}

/**
 * Text for a cell that stays text: values starting with = + - @ would become formulas (a phone
 * number such as +1 555 0100 breaks), and text that looks like a number or date (0123 456,
 * 06/15) would be converted, so they get a leading apostrophe.
 */
function sheetText_(value) {
  const text = String(value === undefined || value === null ? '' : value);
  if (/^[=+\-@']/.test(text) || /^\s*[\d.,\s()]+%?\s*$/.test(text) || /^\s*\d{1,4}[/.-]\d{1,2}([/.-]\d{1,4})?\b/.test(text) || /^\s*(true|false)\s*$/i.test(text)) {
    return "'" + text;
  }
  return text;
}

/** Runs fn while holding this spreadsheet's lock, so two people cannot change the sheets at once. */
function withDocumentLock_(fn) {
  const lock = LockService.getDocumentLock() || LockService.getUserLock();
  if (!lock.tryLock(30000)) {
    throw new Error('LeadFlow is busy with another change in this spreadsheet. Please try again in a moment.');
  }
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

// ---------------------------------------------------------------------------
// Values, dates and money
// ---------------------------------------------------------------------------

function getTimeZone_() {
  return SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone() || Session.getScriptTimeZone();
}

function currentUserEmail_() {
  try {
    return Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail() || '';
  } catch (error) {
    return '';
  }
}

function fullName_(lead) {
  return [lead.firstName, lead.lastName].filter(Boolean).join(' ') || lead.company || lead.email || lead.id || '(no name)';
}

function fieldLabel_(key) {
  const column = LEAD_COLUMNS.filter(candidate => candidate.key === key)[0];
  return column ? column.header : key;
}

/** A value as text for comparing old and new lead values. */
function comparable_(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(roundTo_(value, 6));
  return String(value).trim();
}

function isBlank_(value) {
  return value === '' || value === null || value === undefined;
}

function isDateValue_(value) {
  return Object.prototype.toString.call(value) === '[object Date]' && !isNaN(value.getTime());
}

function finiteOr_(value, fallback) {
  return isFinite(value) ? value : fallback;
}

function clampProbability_(value) {
  return isFinite(value) ? Math.min(Math.max(value, 0), 100) : null;
}

function cellText_(value) {
  if (isBlank_(value)) return '';
  if (isDateValue_(value)) return Utilities.formatDate(value, getTimeZone_(), 'yyyy-MM-dd');
  return String(value).trim();
}

/** A number from a cell: numbers, or text such as "5000", "5,000.50", "$5,000" or "40%". */
function cellNumber_(value) {
  if (typeof value === 'number') return isFinite(value) ? value : NaN;
  if (typeof value !== 'string') return NaN;
  let text = value.replace(/\s/g, '').replace(/%$/, '');
  const negative = /^-/.test(text);
  text = text.replace(/^-/, '').replace(/^[^\d.]+/, '');
  if (/^\d+(\.\d+)?$/.test(text)) return (negative ? -1 : 1) * Number(text);
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(text)) return (negative ? -1 : 1) * Number(text.replace(/,/g, ''));
  return NaN;
}

/** Milliseconds of a date cell, or of an ISO timestamp written by version 1.0; 0 when empty. */
function cellTime_(value) {
  if (isDateValue_(value)) return value.getTime();
  const text = String(isBlank_(value) ? '' : value).trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?Z$/.exec(text);
  if (iso) return Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), Number(iso[4]), Number(iso[5]), Number(iso[6] || 0));
  return 0;
}

function cellDay_(value, tz) {
  if (isDateValue_(value)) return Utilities.formatDate(value, tz, 'yyyy-MM-dd');
  const text = String(isBlank_(value) ? '' : value).trim();
  if (isValidDayText_(text)) return text;
  const time = cellTime_(text);
  return time ? Utilities.formatDate(new Date(time), tz, 'yyyy-MM-dd') : '';
}

function isValidDayText_(text) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2999 || month < 1 || month > 12 || day < 1) return false;
  return day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function requireDay_(value, label) {
  const text = String(isBlank_(value) ? '' : value).trim();
  if (!isValidDayText_(text)) {
    throw new Error('Enter a valid ' + label + ' (YYYY-MM-DD).');
  }
  return text;
}

/** Trimmed text with a length limit; line breaks are kept only when multiline is true. */
function cleanText_(value, maxLength, multiline) {
  let text = String(isBlank_(value) ? '' : value);
  text = multiline ? text.replace(/\r\n?/g, '\n') : text.replace(/[\r\n\t]+/g, ' ');
  return text.trim().slice(0, maxLength);
}

function parseJson_(text, fallback) {
  if (!text) return fallback;
  try {
    const parsed = JSON.parse(text);
    return parsed === null || parsed === undefined ? fallback : parsed;
  } catch (error) {
    return fallback;
  }
}

function currencyInfo_(code) {
  const known = CURRENCIES[code] || CURRENCIES.USD;
  return { code: CURRENCIES[code] ? code : 'USD', symbol: known.symbol, decimals: known.decimals };
}

/** Rounds half away from zero to `decimals` places, ignoring binary floating point noise. */
function roundTo_(value, decimals) {
  const number = Number(value);
  if (!isFinite(number)) return 0;
  const factor = Math.pow(10, decimals);
  const scaled = Number((Math.abs(number) * factor).toFixed(6));
  return (number < 0 ? -1 : 1) * (Math.round(scaled) / factor);
}

function formatMoney_(amount, currency) {
  const rounded = roundTo_(amount, currency.decimals);
  const parts = Math.abs(rounded).toFixed(currency.decimals).split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (rounded < 0 ? '-' : '') + currency.symbol + parts.join('.');
}

function moneyFormat_(currency) {
  return '"' + currency.symbol.replace(/"/g, '') + '"#,##0' + (currency.decimals ? '.' + '0'.repeat(currency.decimals) : '');
}
