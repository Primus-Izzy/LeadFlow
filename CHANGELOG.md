# Changelog

## 1.1.0 - 2026-12-08

### Fixed

- The **Edit** and **Delete** buttons of saved email templates called `editTemplate()` and `deleteTemplate()`, which did not exist.
- Stage-based follow-up emails could never be sent: nothing in the sidebar changed a lead's stage, so the code that schedules them never ran. New leads never received the email of their first stage.
- Placeholders were replaced only once (`Hi {firstName} ... {firstName}` kept the second one), `{assignedTo}` worked only in the body, and empty fields were filled in as "undefined".
- The email queue and the templates were kept in single document properties, which hold at most 9 KB: after a few emails or a long template, saving failed with "Argument too large" and emails were silently never scheduled.
- Queued emails were sent even when the lead had meanwhile moved to another stage or been deleted, and the daily email quota was not checked.
- The Settings tab's "Enable automated email follow-ups" checkbox switched the setting without creating or removing the trigger, so LeadFlow could show "Enabled" while nothing was sent (or keep sending after "disable"). A check interval of 3, 5, 7 ... hours failed, because Apps Script only allows 1, 2, 4, 6, 8 or 12.
- Turning automatic follow-ups on or off deleted the user's LeadFlow triggers in all their other spreadsheets.
- Pipeline value included won deals; the conversion rate was shown without a % sign; "sales velocity" and "monthly trends" were always empty.
- Custom pipeline stages and lead sources were saved but never used: the forms, filters, pipeline and analytics always used the built-in lists, and leads in other stages were invisible in the pipeline.
- "Recent Activities" showed the first five leads of the sheet instead of recent activities.
- After filtering the leads by a stage (for example from the pipeline), "All" kept showing only that stage.
- Tab switching and the stage filters relied on the global `event` object; opening the leads of a stage from the pipeline highlighted the wrong element, and failed with a TypeError for stages without a filter chip.
- Clicking a lead only showed "Selected"; there was no way to view, edit or move a lead.
- The Add New Lead, Pipeline View, Email Templates and Settings menu items all opened the dashboard.
- Phone numbers such as `+1 555 0100` and other text starting with `=`, `+`, `-` or `@` were turned into formulas (or errors); text that looked like a number lost its leading zeros. Lead names, companies and template subjects were inserted into the sidebar without escaping.
- Lead data reached the sidebar with date cells, which `google.script.run` delivers as `null`.
- Invalid emails, negative deal values, probabilities over 100, unknown stages and duplicate leads were accepted; a deal value of 0 was stored as an empty cell.
- Time stamps were stored as UTC text instead of dates.
- The six tabs did not fit the 300 px sidebar; icon fonts showed as words when they did not load.

- Automated email could be queued and sent by any editor of the spreadsheet for any address: templates and the queue lived where every editor could change them, and sending needed no consent.
- Editing a lead rewrote the whole row: text starting with `=` could become a live formula on edit, and formulas or dates typed into the row were replaced by their values.

### Added

- Automatic sending is an explicit, confirmed opt-in. It approves the lead addresses in the sheet at that moment (stored in the user's own user properties, per spreadsheet), only approved addresses receive automated mail, each run is capped (default 25, at most 50), mail for any other address is held until **Approve current lead addresses** is clicked (which releases it), and every send, hold and failure is written to the Activities sheet with who queued it and who authorized sending.
- Queue-only mode: a Settings checkbox that queues follow-up emails without sending them.
- The Email Queue sheet records who queued each email ("Queued By").

- Lead editor in the sidebar: change any field and the stage, see the lead's history and email the lead (optionally from a template, with placeholders filled in).
- Pipeline view with every stage's leads and total value, and a stage menu on each lead to move it.
- Dashboard figures: probability-weighted forecast (stage defaults for leads without a probability), win rate, average won deal, average days from created to won, and breakdowns by stage, source and owner.
- Email Templates and Email Queue sheets: templates per stage with a delay in hours, placeholders `{fullName}`, `{email}`, `{phone}`, `{stage}`, `{source}`, `{value}`, `{owner}` and fallbacks (`{firstName|there}`), unknown placeholders refused; queued emails with status, sent time and notes; **Send due emails now**.
- Settings: currency and email sender name; the Closed column (close date of won and lost leads).
- Unit tests (`test/leadflow.test.mjs`), a browser test of the main flows (`test-ui/leadflow-flows.test.mjs`), README, test report and Marketplace listing data.

### Changed

- Emails are sent with `MailApp` (scope `script.send_mail`) instead of `GmailApp`, which needed full access to Gmail (`https://mail.google.com/`, a restricted scope). The manifest time zone is `Etc/UTC`; dates are shown in the spreadsheet's time zone.
- Lead IDs are readable and sequential (`LEAD-0001`, one more than the highest existing number); IDs from version 1.0 are kept, and leads typed into the sheet without an ID get one.
- New sheets get readable headers (First Name, Deal Value, ...); sheets created by version 1.0 keep their headers and gain the new columns at the end.
- Templates saved by version 1.0 move into the Email Templates sheet automatically.
- Automatic follow-ups are turned on and off only from the Emails tab, which creates or removes the trigger for this spreadsheet and the current user; a trigger left running after automation was turned off removes itself.
- The sidebar fits the 300 px sidebar width, uses five tabs (the analytics are part of the dashboard), shows messages where they can be seen, and loads no external fonts or icon fonts.
- Changes are protected with a document lock; sheets are read in one go and rows written in batches.
- Internal helper functions are private (not callable from the browser).

### Removed

- The unused `getCurrentSheetInfo` function.

## 1.0.0

- Original release.
