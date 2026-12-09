# Publishing LeadFlow on the Google Workspace Marketplace

This guide takes LeadFlow from this repository to a public listing on the
[Google Workspace Marketplace](https://workspace.google.com/marketplace). Steps 1 to 3 are done once
per Google account; the rest once per add-on. Google's reference:
[Publish an add-on](https://developers.google.com/workspace/add-ons/how-tos/publish-add-on-overview),
[Configure the Marketplace SDK](https://developers.google.com/workspace/marketplace/enable-configure-sdk),
[Create a store listing](https://developers.google.com/workspace/marketplace/create-listing).

**OAuth verification needed:** yes, sensitive-scope verification (free; Google asks for a demo video and it typically takes up to about 10 days).
Check the classification Google shows for each scope on the consent screen's Data Access page; it is authoritative.

## 1. Prepare your computer (once)

1. Install [Node.js](https://nodejs.org) 22 or later and [Git](https://git-scm.com).
2. Turn on the Apps Script API for your Google account: <https://script.google.com/home/usersettings>.
3. In this folder: `npm install`, then `npm run deploy -- login` (opens a browser to sign in).

## 2. Website and domain (once for all add-ons)

The listing needs a homepage, privacy policy, terms of service and support URL. They are already
written for LeadFlow and served by GitHub Pages:

| Page | URL |
|---|---|
| Homepage | https://primus-izzy.github.io/LeadFlow/ |
| Privacy policy | https://primus-izzy.github.io/LeadFlow/privacy.html |
| Terms of service | https://primus-izzy.github.io/LeadFlow/terms.html |
| Support | https://github.com/Primus-Izzy/LeadFlow/issues |

They are published from the `Primus-Izzy.github.io` repository (Settings > Pages > Deploy from
branch `main`, folder `/`). For the OAuth consent screen, Google must see that you own the domain:
in [Google Search Console](https://search.google.com/search-console) add the URL-prefix property
`https://primus-izzy.github.io/`, choose *HTML file* verification, and put the downloaded file in `publish/site-extra/` of
the GSheet-Addons repository (the website is rebuilt from that repository each time it is published,
so a file committed straight to `Primus-Izzy.github.io` would be removed). Once the website has been
published again with the file, press Verify. One verification covers all add-ons.

## 3. Create the Apps Script project

```bash
npm run deploy -- setup
npm run deploy -- push
```

`setup` creates a standalone Apps Script project called "LeadFlow" and writes `.clasp.json`
(keep it; it is ignored by git). To try the add-on before publishing: `npm run deploy -- open`, then
in the Apps Script editor **Deploy > Test deployments > Install**, open any spreadsheet and use
**Extensions > LeadFlow**.

## 4. Google Cloud project

1. In the [Google Cloud console](https://console.cloud.google.com/projectcreate) create a project
   named `leadflow`. Note its **project number** (Dashboard).
   Publishing needs this *standard* project; the default one Apps Script creates cannot be used.
2. In the Apps Script editor: **Project Settings > Google Cloud Platform (GCP) Project > Change
   project**, paste the project number, and confirm.

## 5. OAuth consent screen (Google Auth Platform)

In the Cloud console open **Google Auth Platform** (formerly *OAuth consent screen*):

- **Branding**: App name `LeadFlow` (50 characters max, must not contain "Google"); user support
  email; app logo `docs/assets/logo-120.png`; app homepage, privacy policy and terms links from the
  table above; authorized domain `primus-izzy.github.io`; developer contact email.
- **Audience**: User type **External**, then **Publish app** so the status is *In production* (an app
  left in *Testing* or set to *Internal* is a common rejection reason).
- **Data access**: add exactly these scopes (the same list as `src/appsscript.json`):

| Scope | What users see | Justification to paste |
|---|---|---|
| `https://www.googleapis.com/auth/spreadsheets.currentonly` | View and manage the spreadsheet you use the add-on in | Reads and writes the Leads, Activities, Email Templates and Email Queue sheets of the spreadsheet where the add-on is used. No other spreadsheet is accessed. |
| `https://www.googleapis.com/auth/script.container.ui` | Display and run third-party web content in prompts and sidebars inside Google applications | Shows the LeadFlow menu, sidebar and help inside Google Sheets. |
| `https://www.googleapis.com/auth/script.send_mail` | Send email as you | Sends follow-up emails and emails the user writes to leads, from the user's account, only to the leads' email addresses (automated mail only to addresses the user approved). This is the narrow mail scope; the add-on never reads Gmail. |
| `https://www.googleapis.com/auth/script.scriptapp` | Allow the add-on to run when you are not present (triggers) | Creates and removes the time-driven trigger that sends queued follow-up emails while the user has automatic follow-ups turned on. |
| `https://www.googleapis.com/auth/userinfo.email` | See your primary Google Account email address | Records the user's email address as the owner of new leads, in the activity log, and as the sender of automatic follow-ups. |

- **Verification**: submit the app for verification. Record a short screen video (unlisted YouTube
  link) that shows installing LeadFlow, the consent screen with the scopes above, and each feature
  that uses them.
  You can configure the Marketplace listing while verification is pending, but cannot publish until
  it is approved.

## 6. Google Workspace Marketplace SDK

1. **APIs & Services > Library**: enable **Google Workspace Marketplace SDK**.
2. Create a version to publish:
   ```bash
   npm run deploy -- release "LeadFlow 1.1.0"
   ```
   It prints the **Script ID** and **version number**.
3. Marketplace SDK > **App Configuration**:
   - App visibility: **Public**. This choice is permanent.
   - Installation settings: Individual + Admin install.
   - App integration: **Google Workspace add-on > Editor add-on > Sheets add-on**: enter the Script
     ID and the version number.
   - OAuth scopes: the same scopes as in step 5.
   - Developer information: name, website `https://primus-izzy.github.io/LeadFlow/`, email.
4. Marketplace SDK > **Store Listing**:

| Field | Value |
|---|---|
| App name | LeadFlow |
| Short description (200 characters max) | Track leads through your sales pipeline, send personalized follow-up emails automatically when leads change stage, and see pipeline value, forecast and win rate. |
| Detailed description | the `description` text in `marketplace.json` (copy below) |
| Category | Sales & CRM |
| Application icon 128x128 | `docs/assets/icon-128.png` |
| Application icon 32x32 | `docs/assets/icon-32.png` |
| Card banner 220x140 | `docs/assets/banner-220x140.png` |
| Screenshots (1280x800) | `docs/assets/screenshot-1.png`; add real screenshots from your own spreadsheets too |
| Terms of service URL | https://primus-izzy.github.io/LeadFlow/terms.html |
| Privacy policy URL | https://primus-izzy.github.io/LeadFlow/privacy.html |
| Support URL | https://github.com/Primus-Izzy/LeadFlow/issues |

Detailed description to paste:

```text
LeadFlow turns a Google Sheets spreadsheet into a lightweight CRM. Add leads from the sidebar with their contact details, company, source, stage, deal value and probability, or type them into the Leads sheet. Every lead gets a readable ID, emails are checked and duplicates are refused.

Click a lead to edit it, move it to another stage, see its full history and email it. The pipeline view lists every stage with its leads and total value, and you move a lead with its stage menu. Stages, lead sources and the currency are yours to choose.

Write one email template per stage with placeholders such as {firstName}, {company} or {value}, with fallbacks like {firstName|there}. Turn on automatic follow-ups and, whenever a lead enters a stage that has a template, the personalized email is queued and sent from your account after the delay you set. Automatic sending is off until you confirm it: you approve the lead addresses in the sheet, only those receive automated mail, each run is capped, and anything else is held for your approval. Emails for leads that have moved on are cancelled, and you can review queued emails in the Email Queue sheet before they go out.

The dashboard shows open leads, pipeline value, a probability-weighted forecast, win rate, average won deal and days to win, with breakdowns by stage, source and owner and the latest activity.

Your data stays in your spreadsheet. LeadFlow only accesses the spreadsheet you use it in, sends email only to your leads, and calls no outside services.

Features:
- Leads sheet with readable IDs, validation and duplicate detection
- Lead editor with stage changes, history and one-click emails
- Pipeline view with leads and total value per stage
- Custom stages, lead sources and currency
- Email templates per stage with placeholders and fallbacks
- Automatic follow-up emails queued when leads change stage, off until you confirm and approve recipients
- Email Queue sheet to review follow-ups; mail to unapproved addresses is held, with a per-run cap of 50 at most
- Dashboard with pipeline value, weighted forecast, win rate and days to win
- Breakdowns by stage, source and owner, and an activity log

How to use:
1. Open a spreadsheet and choose Extensions > LeadFlow > Settings to set your pipeline stages, lead sources and currency.
2. Choose Extensions > LeadFlow > Add New Lead, fill in the lead and click Save lead.
3. In the Leads tab, click a lead to edit it, move it to another stage or email it; use Pipeline View to see every stage.
4. Open Extensions > LeadFlow > Email Templates, write a template for a stage, then turn on automatic follow-ups and confirm: the lead addresses in the sheet are approved for automated mail from your account (use Approve current lead addresses after adding leads).
5. Check Extensions > LeadFlow > Open Dashboard for your pipeline value, forecast and win rate.

LeadFlow is free and open source: https://github.com/Primus-Izzy/LeadFlow
```

5. Press **Publish**. Google reviews the listing (and the OAuth verification if needed) and emails
   you the result.

## 7. Releasing updates

```bash
npm test && npm run test:ui
npm run deploy -- release "What changed"
```

Then change the version number on the Marketplace SDK **App Configuration** page and save. Do not
create a new *deployment* for updates; editor add-ons are published by version number.
