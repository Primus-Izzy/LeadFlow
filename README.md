# LeadFlow

**Author:** [Isreal Oyarinde](https://github.com/Primus-Izzy)

## 1. Summary

LeadFlow is a lightweight CRM and lead management system built directly within Google Sheets. It empowers sales teams and individuals to efficiently track leads, manage sales pipelines, and automate follow-up tasks. This add-on provides a cost-effective and customizable solution for nurturing leads from initial contact to conversion, all within the familiar spreadsheet environment.

## 2. Core Features

*   **Lead Tracking:**
    *   Capture and organize lead information (contact details, source, status, notes).
    *   Maintain a comprehensive database of all your leads.
*   **Sales Pipeline Management:**
    *   Visualize your sales pipeline with customizable stages (e.g., Prospect, Qualified, Proposal, Negotiation, Closed Won/Lost).
    *   Easily move leads through the pipeline as their status changes.
*   **Automated Follow-ups:**
    *   Set up automated email reminders for follow-up tasks.
    *   Send personalized emails to leads based on their pipeline stage.
    *   **Off by default.** Automated sending only starts after an explicit, confirmed opt-in on the Email Templates tab. That opt-in is stored against the account that granted it (User Properties), not in the shared spreadsheet, so another editor cannot switch sending on. Enabling it approves the lead addresses present at that moment; messages queued afterwards for any other address are held rather than sent until you approve them. Each run is capped (default 25, hard limit 50 messages), every recipient address is validated, and every send, hold, and failure is written to the Activities sheet along with the account that queued the message.
*   **Reporting & Analytics:**
    *   Generate reports on lead conversion rates, pipeline velocity, and sales forecasting.
    *   Visualize key sales metrics with charts and dashboards.

## 3. Technical Stack

*   **Backend:** Google Apps Script, leveraging the `GmailApp` for email automation and time-driven triggers for scheduled tasks.
*   **Frontend:** A sidebar built with HTML Service for managing lead details and configuring automation rules. The pipeline visualization will be primarily within the Google Sheet itself.
*   **Data Storage:** All lead and pipeline data will be stored in the user's Google Sheet.

## 4. Implementation Roadmap

### Phase 1: Core Lead Tracking (MVP)
*   Implement the core functionality of tracking leads with essential details.
*   Create a simple sidebar UI for adding and editing lead information.

### Phase 2: Sales Pipeline Visualization
*   Set up the sales pipeline stages within the Google Sheet.
*   Implement features to easily update lead stages.

### Phase 3: Automated Follow-ups
*   Add the automated email follow-up feature.
*   Allow users to define email templates and trigger conditions.

### Phase 4: Reporting & Dashboards
*   Develop reports and dashboards to provide insights into lead performance and pipeline health.

## 5. Market and Competition

*   **Target Audience:** Small businesses, startups, sales teams, and individual sales professionals.
*   **Key Competitors:** Dedicated CRM software like HubSpot, Salesforce, Zoho CRM. Many Google Sheets templates for sales pipelines exist.
*   **Competitive Advantage:**
    *   **Cost-Effective:** A free alternative to expensive CRM solutions.
    *   **Customizable:** Highly adaptable to specific sales workflows due to its Google Sheets foundation.
    *   **Integration:** Seamlessly integrated with Google Sheets and Gmail.

## 6. Go-To-Market Strategy

*   **Positioning:** "Your sales pipeline, simplified and automated in Google Sheets."
*   **Distribution:** Publish on the Google Workspace Marketplace.
*   **Content:** Create tutorials on effective lead management strategies and how LeadFlow can streamline the sales process.

## 7. Technical Feasibility and Quotas

*   The application is technically feasible using Google Apps Script.
*   **Quotas to consider:**
    *   **Email quota:** The number of emails that can be sent per day is limited.
    *   **Script runtime:** Processing very large lead databases could be slow.
*   **Important Considerations:**
    *   The add-on will not replace a full-fledged enterprise CRM but serves as an excellent solution for basic to intermediate needs.
    *   The user interface should be designed to be as clear and simple as possible.
