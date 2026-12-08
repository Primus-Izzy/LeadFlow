# LeadFlow

**Author:** [Isreal Oyarinde](https://github.com/Primus-Izzy)

A lightweight CRM in Google Sheets: track leads through your sales pipeline, send personalized follow-up emails automatically, and see your pipeline value and win rate.

Repository: https://github.com/Primus-Izzy/LeadFlow · Website: https://primus-izzy.github.io/LeadFlow/

## Features

- **Leads sheet**: add leads from the sidebar (name, email, phone, company, job title, source, stage, deal value, probability, expected close date, owner, tags, notes) or type them straight into the Leads sheet. Every lead gets a readable ID (`LEAD-0001`); emails are checked and duplicates are refused. Text such as phone numbers (`+1 555 0100`) is stored exactly as typed.
- **Lead details**: click a lead to edit it, move it to another stage, see its history (created, changes with old and new values, stage moves, emails) and email it, optionally starting from a template.
- **Pipeline view**: every stage with its leads and total value; move a lead with its stage menu.
- **Customizable pipeline**: your own open stages (Closed Won and Closed Lost are always there), lead sources and currency.
- **Dashboard**: open leads, pipeline value (open deals), probability-weighted forecast, win rate (won ÷ won + lost), average won deal, average days from created to won, and breakdowns by stage, source and owner, plus recent activity.
- **Email templates**: one template per stage with placeholders `{firstName}`, `{lastName}`, `{fullName}`, `{company}`, `{jobTitle}`, `{email}`, `{phone}`, `{stage}`, `{source}`, `{value}` and `{owner}`. Every occurrence is filled in, and a fallback can follow a bar: `{firstName|there}`. Unknown placeholders are refused when you save, so typos are not sent. Templates are kept in an **Email Templates** sheet.
- **Automatic follow-ups (off by default, opt-in)**: when automation is on and a lead enters a stage that has a template (new leads count as entering their first stage), the personalized email is queued in an **Email Queue** sheet and sent from your account after the template's delay, by a trigger that checks every 1 to 12 hours. Turning automation on is a confirmed, deliberate step: it approves the lead addresses in the sheet at that moment (stored in your own user properties, not in the shared spreadsheet, so another editor cannot switch sending on or widen the list), and each run sends at most the cap you choose (default 25, hard limit 50). An email queued for an address you have not approved is **held**, not sent, until you click **Approve current lead addresses**, which also releases it. Emails for leads that have moved to another stage meanwhile are cancelled, failures are recorded with the reason, the daily email quota is respected, and every send, hold and failure is written to the Activities sheet together with who queued it and who authorized sending.
- **Activity log**: an **Activities** sheet records lead changes, stage moves and emails.

## Install

**Google Workspace Marketplace:** coming soon.

### Try it from source

**(a) Without any tools**

1. Create a new Google Sheets spreadsheet.
2. Open **Extensions > Apps Script**.
3. In **Project Settings** (gear icon), tick **Show "appsscript.json" manifest file in editor**.
4. For each file in [`src/`](src/), create a file with the same name in the editor (script files for `.gs`, HTML files for `.html`) and paste its contents. Replace the contents of `appsscript.json` with [`src/appsscript.json`](src/appsscript.json). The files are `Code.gs`, `Sidebar.html` and `appsscript.json`.
5. Name the project **LeadFlow** (click "Untitled project" at the top), save, then reload the spreadsheet. The menu appears under **Extensions > LeadFlow** (a script pasted into a spreadsheet shows its menu under the project's name).

**(b) With clasp**

1. Turn on the Apps Script API at https://script.google.com/home/usersettings (once).
2. In this folder run:
   ```bash
   npm install
   npm run deploy -- login
   npm run deploy -- setup
   npm run deploy -- push
   ```
3. In the Apps Script editor (`npm run deploy -- open`), choose **Deploy > Test deployments > Install**, then open any spreadsheet and use **Extensions > LeadFlow**.

## Usage

1. **Extensions > LeadFlow > Settings**: list your open pipeline stages in order (for example New, Qualified, Proposal, Negotiation), your lead sources, the currency and the name your emails are sent under. The optional "Queue follow-up emails when a lead changes stage" box queues emails in the Email Queue sheet without sending anything.
2. **Extensions > LeadFlow > Add New Lead** opens the lead form. Enter at least a first or last name, choose the source and stage, add the deal value and, if you know it, the probability of winning (leave it empty to use the stage default), then click **Save lead**. The lead appears in the Leads sheet and the list.
3. In the **Leads** tab, search by name, email, company or phone, or filter by stage. Click a lead to edit it, change its stage or email it; its history is shown below.
4. **Extensions > LeadFlow > Pipeline View** shows each stage with its leads and total value. Choose another stage in a lead's menu to move it; moving a lead to Closed Won or Closed Lost records the close date.
5. **Extensions > LeadFlow > Email Templates**: pick a stage, write a subject and message with placeholders, set the delay in hours and click **Save template**. Use **Edit** and **Delete** on saved templates. Then choose how often to check and the maximum emails per run, and click **Turn on** for automatic follow-ups: read the confirmation, which says that LeadFlow will send from your account without asking again and that the addresses currently in the sheet are approved. Leads you add afterwards are queued but held until you click **Approve current lead addresses**. The **Queue** box shows what is scheduled, sent, failed and held; **Send due emails now** sends due emails without waiting for the next check (with the same approvals and cap).
6. **Extensions > LeadFlow > Open Dashboard** shows the pipeline figures, breakdowns and recent activity.

How the figures are calculated: **Pipeline value** is the total deal value of open leads (not won or lost). **Weighted forecast** multiplies each open deal by its probability; a lead without a probability uses its stage's default, spread evenly over your open stages (with four stages: 20%, 40%, 60%, 80%). **Win rate** is won ÷ (won + lost). **Average days to win** uses the Created and Closed dates of won leads.

Automatic follow-ups are sent from the account of the person who turned them on, by a trigger that belongs to that person and this spreadsheet; the approval is stored per person and per spreadsheet. If that person loses access, turn automation off and on again from another account. Emails count against that account's daily Apps Script email quota (about 100 recipients a day for consumer accounts); emails over the quota wait for a later check.

## Permissions

| Scope | Why |
|---|---|
| `https://www.googleapis.com/auth/spreadsheets.currentonly` | Read and write the Leads, Activities, Email Templates and Email Queue sheets of the spreadsheet where you use the add-on. No other spreadsheet is accessed. |
| `https://www.googleapis.com/auth/script.container.ui` | Show the LeadFlow menu, sidebar and help inside Google Sheets. |
| `https://www.googleapis.com/auth/script.send_mail` | Send follow-up emails and emails you write to your leads, from your account, only to the leads' addresses (automated mail only to addresses you approved). This is the narrow mail scope: LeadFlow never reads your Gmail and needs no restricted scope. |
| `https://www.googleapis.com/auth/script.scriptapp` | Create and remove the time-driven trigger that sends queued follow-up emails while automatic follow-ups are on. |
| `https://www.googleapis.com/auth/userinfo.email` | Record your email address as the owner of new leads, in the activity log, and as the sender of automatic follow-ups. |

## Privacy

Your data stays in your Google account: leads, activities, templates and queued emails are stored in your spreadsheet, and settings in the spreadsheet's document properties. Your approval for automated sending (who enabled it, when, the cap and the approved addresses) is stored in your user properties for this script, visible only to your account. Emails are sent through Google's Apps Script mail service from your account, only to the email addresses of your leads. LeadFlow calls no external services, loads no third-party scripts, fonts or trackers, and collects no analytics.

## Development

```bash
npm install
npm test          # static checks, runtime smoke tests and unit tests (node:test)
npm run test:ui   # renders the sidebar in headless Chromium (needs: npx playwright install chromium)
npm run check     # readable static-check report
```

Layout:

- `src/`: the add-on (Apps Script server code `Code.gs`, `Sidebar.html`, `appsscript.json`)
- `test/`: unit tests (`leadflow.test.mjs`) and the generic static and smoke tests
- `test-ui/`: browser tests: the generic page test and `leadflow-flows.test.mjs`, which drives leads, pipeline, templates, follow-ups, dashboard and settings with realistic data
- `tools/`: the Apps Script mock runtime, static checker, browser harness and clasp deploy helper

See [TESTING.md](TESTING.md) for the test report and [CHANGELOG.md](CHANGELOG.md) for changes.

## Contributing

Issues and pull requests are welcome on GitHub: https://github.com/Primus-Izzy/LeadFlow. Please run `npm test` and `npm run test:ui` before opening a pull request.

## License

MIT, see [LICENSE](LICENSE).
