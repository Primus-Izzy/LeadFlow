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

function onInstall(e) {
  onOpen(e);
}

function onOpen(e) {
  const ui = SpreadsheetApp.getUi();
  ui.createMenu('🚀 LeadFlow')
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
    
    sheet.appendRow(values);
    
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
    
    headers.forEach((header, index) => {
      sheet.getRange(leadRowIndex + 1, index + 1).setValue(updatedLead[header] || '');
    });
    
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
 * Schedule follow-up email for a lead
 */
function scheduleFollowUpEmail(lead, emailTemplate) {
  try {
    if (!lead.email || !emailTemplate) {
      return { success: false, error: 'Email or template missing' };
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
      to: lead.email,
      subject: personalizedSubject,
      body: personalizedBody,
      scheduledTime: scheduledTime.toISOString(),
      status: 'Scheduled',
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
 * Send scheduled emails (triggered function)
 */
function sendScheduledEmails() {
  try {
    const scheduledEmails = getScheduledEmails();
    const now = new Date();
    let sentCount = 0;
    
    scheduledEmails.forEach(email => {
      const scheduledTime = new Date(email.scheduledTime);
      
      if (scheduledTime <= now && email.status === 'Scheduled') {
        try {
          GmailApp.sendEmail(email.to, email.subject, email.body);
          updateScheduledEmailStatus(email.id, 'Sent');
          logActivity(email.leadId, 'Email Sent', `Follow-up email sent to ${email.to}`);
          sentCount++;
        } catch (emailError) {
          console.error('Failed to send scheduled email:', emailError);
          updateScheduledEmailStatus(email.id, 'Failed');
          logActivity(email.leadId, 'Email Failed', `Failed to send email: ${emailError.toString()}`);
        }
      }
    });
    
    if (sentCount > 0) {
      console.log(`Sent ${sentCount} scheduled emails`);
    }
    
  } catch (error) {
    console.error('Error sending scheduled emails:', error);
  }
}

/**
 * Set up automated follow-ups
 */
function setupAutomatedFollowUps(config) {
  try {
    deleteExistingTriggers('sendScheduledEmails');
    
    if (config.enabled) {
      const trigger = ScriptApp.newTrigger('sendScheduledEmails')
        .timeBased()
        .everyHours(config.checkInterval || 1)
        .create();
      
      const settings = getLeadFlowSettings();
      settings.autoEmailEnabled = true;
      settings.checkInterval = config.checkInterval || 1;
      settings.stageEmails = config.stageEmails || {};
      settings.triggerId = trigger.getUniqueId();
      
      saveLeadFlowSettings(settings);
      
      return {
        success: true,
        message: 'Automated follow-ups enabled',
        triggerId: trigger.getUniqueId()
      };
    } else {
      const settings = getLeadFlowSettings();
      settings.autoEmailEnabled = false;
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
 * Save scheduled email
 */
function saveScheduledEmail(emailData) {
  try {
    const emails = getScheduledEmails();
    emailData.id = 'EMAIL_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
    emails.push(emailData);
    
    PropertiesService.getDocumentProperties().setProperty('LF_scheduledEmails', JSON.stringify(emails));
    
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
      PropertiesService.getDocumentProperties().setProperty('LF_scheduledEmails', JSON.stringify(emails));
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