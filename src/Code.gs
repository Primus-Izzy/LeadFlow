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

/** Hard ceiling on messages one automated run may send */
const LF_MAX_SENDS_PER_RUN = 50;
/** Default per-run cap offered in the UI */
const LF_DEFAULT_SENDS_PER_RUN = 25;
/** Queue entries retained after they reach a final state */
const LF_QUEUE_RETENTION_DAYS = 30;
/** Maximum queue entries kept in Document Properties */
const LF_MAX_QUEUE_SIZE = 200;
/** Document Properties allow ~9KB per value; stay under it */
const LF_MAX_QUEUE_BYTES = 8000;
/** User Property holding the owner's deliberate opt-in to automated sending */
const LF_AUTH_KEY = 'LF_autoSendAuthorization';

function onInstall(e) {
  onOpen(e);
}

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

function showSidebar() {
  const html = HtmlService.createHtmlOutputFromFile('Sidebar')
    .setTitle('LeadFlow CRM')
    .setWidth(380);
  SpreadsheetApp.getUi().showSidebar(html);
}

function addNewLeadDialog() {
  showSidebar();
}

function showPipelineView() {
  showSidebar();
}

function emailTemplatesDialog() {
  showSidebar();
}

function showSettings() {
  showSidebar();
}

function showHelp() {
  const ui = SpreadsheetApp.getUi();
  ui.alert(
    'LeadFlow Help',
    'LeadFlow helps you manage leads and sales pipelines directly in Google Sheets.\n\n' +
    '• Use "Add New Lead" to capture lead information\n' +
    '• Use "Pipeline View" to manage your sales stages\n' +
    '• Set up automated follow-up emails and reminders\n' +
    '• Generate reports to track your sales performance\n\n' +
    'Click "Open Dashboard" to get started!',
    ui.ButtonSet.OK
  );
}

/**
 * Add a new lead to the system
 */
function addLead(leadData) {
  try {
    const sheet = getOrCreateLeadsSheet();
    
    const lead = {
      id: generateLeadId(),
      firstName: leadData.firstName || '',
      lastName: leadData.lastName || '',
      email: leadData.email || '',
      phone: leadData.phone || '',
      company: leadData.company || '',
      jobTitle: leadData.jobTitle || '',
      leadSource: leadData.leadSource || 'Unknown',
      stage: leadData.stage || 'New',
      value: leadData.value || 0,
      probability: leadData.probability || 0,
      expectedCloseDate: leadData.expectedCloseDate || '',
      notes: leadData.notes || '',
      assignedTo: leadData.assignedTo || Session.getActiveUser().getEmail(),
      createdDate: new Date().toISOString(),
      lastActivity: new Date().toISOString(),
      tags: leadData.tags || ''
    };
    
    const headers = getLeadHeaders();
    const values = headers.map(header => lead[header] || '');
    
    sheet.appendRow(sanitizeRowValues_(values));
    
    logActivity(lead.id, 'Lead Created', `New lead added: ${lead.firstName} ${lead.lastName}`);
    
    return {
      success: true,
      lead: lead,
      message: `Lead ${lead.firstName} ${lead.lastName} added successfully`
    };
    
  } catch (error) {
    console.error('Error adding lead:', error);
    return { success: false, error: error.toString() };
  }
}

/**
 * Update an existing lead
 */
function updateLead(leadId, updateData) {
  try {
    const sheet = getOrCreateLeadsSheet();
    const data = sheet.getDataRange().getValues();
    const headers = data[0];
    
    const idIndex = headers.indexOf('id');
    if (idIndex === -1) {
      return { success: false, error: 'Lead ID column not found' };
    }
    
    const leadRowIndex = data.findIndex(row => row[idIndex] === leadId);
    if (leadRowIndex === -1) {
      return { success: false, error: 'Lead not found' };
    }
    
    const originalLead = {};
    headers.forEach((header, index) => {
      originalLead[header] = data[leadRowIndex][index];
    });
    
    const updatedLead = { ...originalLead, ...updateData };
    updatedLead.lastActivity = new Date().toISOString();
    
    // One batched write instead of one API call per column
    const rowValues = headers.map(header => {
      const value = updatedLead[header];
      return (value === undefined || value === null) ? '' : value;
    });
    sheet.getRange(leadRowIndex + 1, 1, 1, headers.length).setValues([rowValues]);

    const changes = [];
    Object.keys(updateData).forEach(key => {
      if (originalLead[key] !== updateData[key]) {
        changes.push(`${key}: ${originalLead[key]} → ${updateData[key]}`);
      }
    });
    
    if (changes.length > 0) {
      logActivity(leadId, 'Lead Updated', changes.join(', '));
    }
    
    return {
      success: true,
      lead: updatedLead,
      message: 'Lead updated successfully'
    };
    
  } catch (error) {
    console.error('Error updating lead:', error);
    return { success: false, error: error.toString() };
  }
}

/**
 * Get all leads with optional filtering
 */
function getLeads(filters = {}) {
  try {
    const sheet = getOrCreateLeadsSheet();
    const data = sheet.getDataRange().getValues();
    
    if (data.length <= 1) {
      return { success: true, leads: [], totalCount: 0 };
    }
    
    const headers = data[0];
    const leads = [];
    
    for (let i = 1; i < data.length; i++) {
      const lead = {};
      headers.forEach((header, index) => {
        lead[header] = data[i][index];
      });
      
      let includeInResults = true;
      
      if (filters.stage && lead.stage !== filters.stage) {
        includeInResults = false;
      }
      
      if (filters.assignedTo && lead.assignedTo !== filters.assignedTo) {
        includeInResults = false;
      }
      
      if (filters.leadSource && lead.leadSource !== filters.leadSource) {
        includeInResults = false;
      }
      
      if (filters.search) {
        const searchTerm = filters.search.toLowerCase();
        const searchFields = [lead.firstName, lead.lastName, lead.email, lead.company].join(' ').toLowerCase();
        if (!searchFields.includes(searchTerm)) {
          includeInResults = false;
        }
      }
      
      if (includeInResults) {
        leads.push(lead);
      }
    }
    
    return {
      success: true,
      leads: leads,
      totalCount: leads.length
    };
    
  } catch (error) {
    console.error('Error getting leads:', error);
    return { success: false, error: error.toString() };
  }
}

/**
 * Move lead to different pipeline stage
 */
function updateLeadStage(leadId, newStage) {
  try {
    const result = updateLead(leadId, { 
      stage: newStage,
      lastActivity: new Date().toISOString()
    });
    
    if (result.success) {
      logActivity(leadId, 'Stage Changed', `Moved to ${newStage}`);
      
      const settings = getLeadFlowSettings();
      if (settings.autoEmailEnabled && settings.stageEmails[newStage]) {
        const lead = result.lead;
        scheduleFollowUpEmail(lead, settings.stageEmails[newStage]);
      }
    }
    
    return result;
    
  } catch (error) {
    console.error('Error updating lead stage:', error);
    return { success: false, error: error.toString() };
  }
}

/**
 * Generate pipeline analytics
 */
function generatePipelineAnalytics() {
  try {
    const leadsResult = getLeads();
    if (!leadsResult.success) {
      return leadsResult;
    }
    
    const leads = leadsResult.leads;
    const analytics = {
      totalLeads: leads.length,
      stageDistribution: {},
      sourceDistribution: {},
      conversionRates: {},
      totalPipelineValue: 0,
      averageDealSize: 0,
      salesVelocity: 0,
      topPerformers: {},
      monthlyTrends: {}
    };
    
    const stages = ['New', 'Qualified', 'Proposal', 'Negotiation', 'Closed Won', 'Closed Lost'];
    stages.forEach(stage => {
      analytics.stageDistribution[stage] = 0;
    });
    
    let totalValue = 0;
    let closedWonCount = 0;
    let closedWonValue = 0;
    
    leads.forEach(lead => {
      const stage = lead.stage || 'New';
      const value = parseFloat(lead.value) || 0;
      const source = lead.leadSource || 'Unknown';
      const assignedTo = lead.assignedTo || 'Unassigned';
      
      analytics.stageDistribution[stage] = (analytics.stageDistribution[stage] || 0) + 1;
      analytics.sourceDistribution[source] = (analytics.sourceDistribution[source] || 0) + 1;
      
      if (stage !== 'Closed Lost') {
        totalValue += value;
      }
      
      if (stage === 'Closed Won') {
        closedWonCount++;
        closedWonValue += value;
        
        if (!analytics.topPerformers[assignedTo]) {
          analytics.topPerformers[assignedTo] = { deals: 0, value: 0 };
        }
        analytics.topPerformers[assignedTo].deals++;
        analytics.topPerformers[assignedTo].value += value;
      }
    });
    
    analytics.totalPipelineValue = totalValue;
    analytics.averageDealSize = closedWonCount > 0 ? closedWonValue / closedWonCount : 0;
    
    const totalClosed = analytics.stageDistribution['Closed Won'] + analytics.stageDistribution['Closed Lost'];
    if (totalClosed > 0) {
      analytics.conversionRates.overall = (analytics.stageDistribution['Closed Won'] / totalClosed * 100).toFixed(1);
    }
    
    return {
      success: true,
      analytics: analytics,
      timestamp: new Date().toISOString()
    };
    
  } catch (error) {
    console.error('Error generating pipeline analytics:', error);
    return { success: false, error: error.toString() };
  }
}

/**
 * Validates a single recipient address
 */
function isValidEmailAddress_(email) {
  return /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(String(email || '').trim());
}

/**
 * Reads the automated-send authorization.
 *
 * It lives in User Properties, so it belongs to the person who enabled it —
 * time-driven triggers run as their creator, so the trigger sees it — and no
 * other editor of the spreadsheet can forge it by editing sheet data or
 * Document Properties.
 */
function getAutoSendAuthorization() {
  try {
    const raw = PropertiesService.getUserProperties().getProperty(LF_AUTH_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    console.error('Error reading automated send authorization:', error);
    return null;
  }
}

function saveAutoSendAuthorization_(authorization) {
  PropertiesService.getUserProperties().setProperty(LF_AUTH_KEY, JSON.stringify(authorization));
}

function clearAutoSendAuthorization_() {
  PropertiesService.getUserProperties().deleteProperty(LF_AUTH_KEY);
}

/**
 * The distinct lead addresses currently in the sheet — the set the owner
 * approves when they switch automated sending on.
 */
function getApprovableRecipients_() {
  const result = getLeads();
  if (!result.success) return [];

  const seen = {};
  const approved = [];
  result.leads.forEach(lead => {
    const email = String(lead.email || '').trim().toLowerCase();
    if (!email || !isValidEmailAddress_(email) || seen[email]) return;
    seen[email] = true;
    approved.push(email);
  });

  return approved;
}

/**
 * Schedule follow-up email for a lead
 */
function scheduleFollowUpEmail(lead, emailTemplate) {
  try {
    if (!lead.email || !emailTemplate) {
      return { success: false, error: 'Email or template missing' };
    }

    if (!isValidEmailAddress_(lead.email)) {
      return { success: false, error: 'Lead has an invalid email address: ' + lead.email };
    }

    const personalizedSubject = emailTemplate.subject
      .replace('{firstName}', lead.firstName)
      .replace('{lastName}', lead.lastName)
      .replace('{company}', lead.company);
    
    const personalizedBody = emailTemplate.body
      .replace('{firstName}', lead.firstName)
      .replace('{lastName}', lead.lastName)
      .replace('{company}', lead.company)
      .replace('{jobTitle}', lead.jobTitle)
      .replace('{assignedTo}', lead.assignedTo);
    
    const scheduledTime = new Date();
    scheduledTime.setHours(scheduledTime.getHours() + (emailTemplate.delayHours || 24));
    
    const emailData = {
      leadId: lead.id,
      to: String(lead.email).trim(),
      subject: personalizedSubject,
      body: personalizedBody,
      scheduledTime: scheduledTime.toISOString(),
      status: 'Scheduled',
      queuedBy: Session.getActiveUser().getEmail(),
      createdDate: new Date().toISOString()
    };

    saveScheduledEmail(emailData);
    
    logActivity(lead.id, 'Email Scheduled', `Follow-up email scheduled for ${scheduledTime.toLocaleDateString()}`);
    
    return {
      success: true,
      message: `Follow-up email scheduled for ${lead.firstName} ${lead.lastName}`,
      scheduledTime: scheduledTime.toISOString()
    };
    
  } catch (error) {
    console.error('Error scheduling follow-up email:', error);
    return { success: false, error: error.toString() };
  }
}

/**
 * Send scheduled emails (triggered function).
 *
 * Sends nothing unless the account running the trigger has an explicit stored
 * authorization, and only to addresses that were approved when it was granted.
 */
function sendScheduledEmails() {
  try {
    const authorization = getAutoSendAuthorization();

    if (!authorization) {
      console.warn('sendScheduledEmails ran with no stored authorization — no email was sent.');
      return { success: false, sent: 0, error: 'Automated sending is not authorized.' };
    }

    const approved = {};
    (authorization.approvedRecipients || []).forEach(address => {
      approved[String(address).trim().toLowerCase()] = true;
    });

    const maxPerRun = Math.min(
      Math.max(parseInt(authorization.maxPerRun, 10) || LF_DEFAULT_SENDS_PER_RUN, 1),
      LF_MAX_SENDS_PER_RUN
    );

    const scheduledEmails = getScheduledEmails();
    const now = new Date();
    let sentCount = 0;
    let heldCount = 0;
    let failedCount = 0;
    let changed = false;

    for (let i = 0; i < scheduledEmails.length; i++) {
      const email = scheduledEmails[i];

      if (email.status !== 'Scheduled') continue;
      if (new Date(email.scheduledTime) > now) continue;
      if (sentCount >= maxPerRun) break;

      const recipient = String(email.to || '').trim();
      email.updatedDate = new Date().toISOString();
      changed = true;

      if (!isValidEmailAddress_(recipient)) {
        email.status = 'Failed';
        email.error = 'Invalid recipient address';
        failedCount++;
        logActivity(email.leadId, 'Email Blocked', `Invalid recipient address: ${recipient}`);
        continue;
      }

      if (!approved[recipient.toLowerCase()]) {
        email.status = 'Held';
        email.error = 'Recipient was not on the approved list when automated sending was enabled.';
        heldCount++;
        logActivity(email.leadId, 'Email Held',
          `Held message to ${recipient} (queued by ${email.queuedBy || 'unknown'}): recipient not approved for automated sending.`);
        continue;
      }

      try {
        GmailApp.sendEmail(recipient, email.subject, email.body);
        email.status = 'Sent';
        email.sentDate = new Date().toISOString();
        sentCount++;
        logActivity(email.leadId, 'Email Sent',
          `Follow-up sent to ${recipient} (queued by ${email.queuedBy || 'unknown'}, authorized by ${authorization.enabledBy || 'unknown'})`);
      } catch (emailError) {
        console.error('Failed to send scheduled email:', emailError);
        email.status = 'Failed';
        email.error = emailError.toString();
        failedCount++;
        logActivity(email.leadId, 'Email Failed', `Failed to send email to ${recipient}: ${emailError.toString()}`);
      }
    }

    if (changed) {
      saveScheduledEmails_(scheduledEmails);
    }

    if (sentCount > 0 || heldCount > 0 || failedCount > 0) {
      console.log(`Automated run: sent ${sentCount}, held ${heldCount}, failed ${failedCount} (cap ${maxPerRun}/run)`);
    }

    return { success: true, sent: sentCount, held: heldCount, failed: failedCount };

  } catch (error) {
    console.error('Error sending scheduled emails:', error);
    return { success: false, sent: 0, error: error.toString() };
  }
}

/**
 * Set up automated follow-ups
 */
function setupAutomatedFollowUps(config) {
  try {
    deleteExistingTriggers('sendScheduledEmails');

    if (config && config.enabled) {
      // Automated sending is off by default and only turns on through a
      // deliberate, confirmed action by the account that will send the mail.
      if (config.confirmAutomatedSending !== true) {
        return {
          success: false,
          error: 'Automated sending was not confirmed. Nothing was enabled.'
        };
      }

      const approvedRecipients = getApprovableRecipients_();
      if (approvedRecipients.length === 0) {
        return {
          success: false,
          error: 'No valid lead email addresses to approve. Add leads with valid emails before enabling automated sending.'
        };
      }

      const maxPerRun = Math.min(
        Math.max(parseInt(config.maxPerRun, 10) || LF_DEFAULT_SENDS_PER_RUN, 1),
        LF_MAX_SENDS_PER_RUN
      );

      const trigger = ScriptApp.newTrigger('sendScheduledEmails')
        .timeBased()
        .everyHours(config.checkInterval || 1)
        .create();

      saveAutoSendAuthorization_({
        enabledBy: Session.getActiveUser().getEmail(),
        enabledAt: new Date().toISOString(),
        maxPerRun: maxPerRun,
        approvedRecipients: approvedRecipients,
        triggerId: trigger.getUniqueId()
      });

      const settings = getLeadFlowSettings();
      settings.autoEmailEnabled = true;
      settings.checkInterval = config.checkInterval || 1;
      settings.stageEmails = config.stageEmails || settings.stageEmails || {};
      settings.triggerId = trigger.getUniqueId();

      saveLeadFlowSettings(settings);

      return {
        success: true,
        message: `Automated follow-ups enabled for ${approvedRecipients.length} approved recipients (max ${maxPerRun} per run)`,
        triggerId: trigger.getUniqueId(),
        approvedCount: approvedRecipients.length,
        maxPerRun: maxPerRun
      };
    } else {
      clearAutoSendAuthorization_();

      const settings = getLeadFlowSettings();
      settings.autoEmailEnabled = false;
      settings.triggerId = null;
      saveLeadFlowSettings(settings);

      return {
        success: true,
        message: 'Automated follow-ups disabled'
      };
    }

  } catch (error) {
    console.error('Error setting up automated follow-ups:', error);
    return { success: false, error: error.toString() };
  }
}

/**
 * Re-approves the lead addresses currently in the sheet so newly added leads
 * can receive automated follow-ups. Requires the same explicit confirmation.
 */
function refreshApprovedRecipients(confirmed) {
  try {
    const authorization = getAutoSendAuthorization();
    if (!authorization) {
      return { success: false, error: 'Automated sending is not enabled on this account.' };
    }
    if (confirmed !== true) {
      return { success: false, error: 'Approval was not confirmed. The recipient list is unchanged.' };
    }

    authorization.approvedRecipients = getApprovableRecipients_();
    authorization.approvedAt = new Date().toISOString();
    saveAutoSendAuthorization_(authorization);

    return {
      success: true,
      message: `Approved ${authorization.approvedRecipients.length} recipients for automated sending`,
      approvedCount: authorization.approvedRecipients.length
    };
  } catch (error) {
    console.error('Error refreshing approved recipients:', error);
    return { success: false, error: error.toString() };
  }
}

/**
 * Automation status for the sidebar: who authorized sending, the approved
 * recipient count, the per-run cap, and the current queue breakdown.
 */
function getAutomationStatus() {
  try {
    const authorization = getAutoSendAuthorization();
    const emails = getScheduledEmails();
    const counts = { Scheduled: 0, Sent: 0, Failed: 0, Held: 0 };

    emails.forEach(email => {
      const status = email.status || 'Scheduled';
      counts[status] = (counts[status] || 0) + 1;
    });

    return {
      success: true,
      authorized: !!authorization,
      enabledBy: authorization ? authorization.enabledBy : '',
      enabledAt: authorization ? authorization.enabledAt : '',
      approvedCount: authorization ? (authorization.approvedRecipients || []).length : 0,
      maxPerRun: authorization ? authorization.maxPerRun : 0,
      hardCapPerRun: LF_MAX_SENDS_PER_RUN,
      queue: counts,
      queueSize: emails.length,
      queueLimit: LF_MAX_QUEUE_SIZE
    };
  } catch (error) {
    console.error('Error getting automation status:', error);
    return { success: false, error: error.toString() };
  }
}

/**
 * Log activity for a lead
 */
function logActivity(leadId, activityType, description) {
  try {
    const sheet = getOrCreateActivitiesSheet();
    
    const activity = [
      generateActivityId(),
      leadId,
      activityType,
      description,
      Session.getActiveUser().getEmail(),
      new Date().toISOString()
    ];
    
    sheet.appendRow(activity);
    
  } catch (error) {
    console.error('Error logging activity:', error);
  }
}

/**
 * Get activities for a specific lead
 */
function getLeadActivities(leadId) {
  try {
    const sheet = getOrCreateActivitiesSheet();
    const data = sheet.getDataRange().getValues();
    
    if (data.length <= 1) {
      return { success: true, activities: [] };
    }
    
    const activities = [];
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      if (row[1] === leadId) {
        activities.push({
          id: row[0],
          leadId: row[1],
          type: row[2],
          description: row[3],
          user: row[4],
          timestamp: row[5]
        });
      }
    }
    
    activities.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    
    return {
      success: true,
      activities: activities
    };
    
  } catch (error) {
    console.error('Error getting lead activities:', error);
    return { success: false, error: error.toString() };
  }
}

/**
 * Get or create leads sheet with proper headers
 */
function getOrCreateLeadsSheet() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = spreadsheet.getSheetByName('Leads');
  
  if (!sheet) {
    sheet = spreadsheet.insertSheet('Leads');
    const headers = getLeadHeaders();
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  
  return sheet;
}

/**
 * Get or create activities sheet
 */
function getOrCreateActivitiesSheet() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = spreadsheet.getSheetByName('Activities');
  
  if (!sheet) {
    sheet = spreadsheet.insertSheet('Activities');
    const headers = ['id', 'leadId', 'type', 'description', 'user', 'timestamp'];
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  
  return sheet;
}

/**
 * Get lead data headers
 */
function getLeadHeaders() {
  return [
    'id', 'firstName', 'lastName', 'email', 'phone', 'company', 'jobTitle',
    'leadSource', 'stage', 'value', 'probability', 'expectedCloseDate',
    'notes', 'assignedTo', 'createdDate', 'lastActivity', 'tags'
  ];
}

/**
 * Generate unique lead ID
 */
function generateLeadId() {
  return 'LEAD_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
}

/**
 * Generate unique activity ID
 */
function generateActivityId() {
  return 'ACT_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
}

/**
 * Get LeadFlow settings
 */
function getLeadFlowSettings() {
  try {
    const defaultSettings = {
      autoEmailEnabled: false,
      checkInterval: 1,
      stageEmails: {},
      defaultStages: ['New', 'Qualified', 'Proposal', 'Negotiation', 'Closed Won', 'Closed Lost'],
      defaultSources: ['Website', 'Referral', 'Cold Call', 'Social Media', 'Email Campaign', 'Trade Show', 'Other'],
      triggerId: null
    };
    
    const settingsData = PropertiesService.getDocumentProperties().getProperty('LF_settings');
    const userSettings = settingsData ? JSON.parse(settingsData) : {};
    
    return { ...defaultSettings, ...userSettings };
  } catch (error) {
    console.error('Error getting LeadFlow settings:', error);
    return {
      autoEmailEnabled: false,
      checkInterval: 1,
      stageEmails: {},
      defaultStages: ['New', 'Qualified', 'Proposal', 'Negotiation', 'Closed Won', 'Closed Lost'],
      defaultSources: ['Website', 'Referral', 'Cold Call', 'Social Media', 'Email Campaign', 'Trade Show', 'Other'],
      triggerId: null
    };
  }
}

/**
 * Save LeadFlow settings
 */
function saveLeadFlowSettings(settings) {
  try {
    PropertiesService.getDocumentProperties().setProperty('LF_settings', JSON.stringify(settings));
    return { success: true, message: 'Settings saved successfully' };
  } catch (error) {
    console.error('Error saving LeadFlow settings:', error);
    return { success: false, error: error.toString() };
  }
}

/**
 * Timestamp used for queue ageing
 */
function queueEntryTime_(email) {
  const stamp = new Date(email.updatedDate || email.sentDate || email.createdDate || 0).getTime();
  return isNaN(stamp) ? 0 : stamp;
}

/**
 * Drops finished queue entries (sent/failed/held) once they age out, and keeps
 * the queue inside the Document Properties value limit. Pending entries are
 * kept in preference to finished ones.
 */
function pruneScheduledEmails_(emails) {
  const cutoff = new Date().getTime() - LF_QUEUE_RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const isPending = email => (email.status || 'Scheduled') === 'Scheduled';

  let kept = emails.filter(email => isPending(email) || queueEntryTime_(email) >= cutoff);

  if (kept.length > LF_MAX_QUEUE_SIZE) {
    const pending = kept.filter(isPending);
    const finished = kept.filter(email => !isPending(email)).sort((a, b) => queueEntryTime_(b) - queueEntryTime_(a));
    const room = Math.max(LF_MAX_QUEUE_SIZE - pending.length, 0);
    kept = pending.concat(finished.slice(0, room));
  }

  if (kept.length > LF_MAX_QUEUE_SIZE) {
    kept = kept.sort((a, b) => queueEntryTime_(b) - queueEntryTime_(a)).slice(0, LF_MAX_QUEUE_SIZE);
  }

  // A single Document Property value tops out around 9KB
  while (kept.length > 1 && JSON.stringify(kept).length > LF_MAX_QUEUE_BYTES) {
    let oldestIndex = 0;
    let oldestTime = Infinity;
    let sawFinished = kept.some(email => !isPending(email));

    kept.forEach((email, index) => {
      if (sawFinished && isPending(email)) return;
      const time = queueEntryTime_(email);
      if (time < oldestTime) {
        oldestTime = time;
        oldestIndex = index;
      }
    });

    const dropped = kept.splice(oldestIndex, 1)[0];
    console.warn(`Email queue over size limit; dropped ${dropped.status || 'Scheduled'} entry ${dropped.id}`);
  }

  return kept;
}

/**
 * Persists the queue, pruning it first
 */
function saveScheduledEmails_(emails) {
  const pruned = pruneScheduledEmails_(emails);
  PropertiesService.getDocumentProperties().setProperty('LF_scheduledEmails', JSON.stringify(pruned));
  return pruned;
}

/**
 * Save scheduled email
 */
function saveScheduledEmail(emailData) {
  try {
    const emails = getScheduledEmails();
    emailData.id = 'EMAIL_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
    emails.push(emailData);

    saveScheduledEmails_(emails);

  } catch (error) {
    console.error('Error saving scheduled email:', error);
  }
}

/**
 * Get scheduled emails
 */
function getScheduledEmails() {
  try {
    const emailsData = PropertiesService.getDocumentProperties().getProperty('LF_scheduledEmails');
    return emailsData ? JSON.parse(emailsData) : [];
  } catch (error) {
    console.error('Error getting scheduled emails:', error);
    return [];
  }
}

/**
 * Update scheduled email status
 */
function updateScheduledEmailStatus(emailId, status) {
  try {
    const emails = getScheduledEmails();
    const emailIndex = emails.findIndex(email => email.id === emailId);
    
    if (emailIndex >= 0) {
      emails[emailIndex].status = status;
      emails[emailIndex].updatedDate = new Date().toISOString();
      saveScheduledEmails_(emails);
    }
    
  } catch (error) {
    console.error('Error updating scheduled email status:', error);
  }
}

/**
 * Delete existing triggers
 */
function deleteExistingTriggers(functionName) {
  const triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(trigger => {
    if (trigger.getHandlerFunction() === functionName) {
      ScriptApp.deleteTrigger(trigger);
    }
  });
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

function getCurrentSheetInfo() {
  const sheet = SpreadsheetApp.getActiveSheet();
  return {
    name: sheet.getName(),
    maxRows: sheet.getMaxRows(),
    maxColumns: sheet.getMaxColumns(),
    dataRange: sheet.getDataRange().getA1Notation()
  };
}
/**
 * Neutralises spreadsheet formula injection on the way into a cell.
 *
 * A cell whose value starts with = + - or @ is a formula, not text. Anything
 * that reached this add-on from outside — something typed into a form, pasted
 * from a spreadsheet, imported from a file — would otherwise be written as a
 * LIVE formula: =IMPORTXML(...) can post a neighbouring cell to another site,
 * and =HYPERLINK(...) puts a link in the sheet that its owner never wrote.
 *
 * A leading apostrophe tells Sheets to store the value as literal text. The
 * apostrophe is a formatting marker, not part of the value, so what the user
 * typed is what they read back.
 */
function sanitizeCellValue_(value) {
  if (typeof value !== 'string') {
    return value;
  }
  // A plain number, signed or not, cannot be a formula. Left alone so "-2"
  // stays a number rather than becoming text.
  if (/^[+-]?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(value.trim())) {
    return value;
  }
  // The formula parser ignores leading whitespace, so look past it.
  if (/^\s*[=+\-@]/.test(value)) {
    return "'" + value;
  }
  return value;
}

/**
 * sanitizeCellValue_ across one row.
 */
function sanitizeRowValues_(row) {
  return (row || []).map(sanitizeCellValue_);
}
