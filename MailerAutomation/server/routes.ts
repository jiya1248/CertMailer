import { Router } from 'express';
import multer from 'multer';
import os from 'os';
import path from 'path';
import fs from 'fs';
import { parseFileBuffer, normalizeEmail } from './fileParser';
import { saveUploadedAttachment, deleteAttachment, AttachmentItem } from './attachmentManager';
import {
  launchCampaign,
  sendTestEmail,
  getCampaignState,
  pauseCampaign,
  resumeCampaign,
  cancelCampaign,
  isCampaignActive,
  RecipientRecord,
} from './campaignQueue';
import { renderTemplate } from './templateEngine';
import {
  loadStoredCampaigns,
  saveStoredCampaigns,
  getStoredCampaign,
  updateStoredCampaign,
  sanitizeCampaignRows,
} from './campaignStore';

const upload = multer({ dest: os.tmpdir(), limits: { fileSize: 50 * 1024 * 1024 } });
const router = Router();

/**
 * 1. Upload CSV or Excel file of recipients
 */
router.post('/upload-data', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No recipient file uploaded' });
    }

    const buffer = fs.readFileSync(req.file.path);
    const parsed = parseFileBuffer(buffer, req.file.originalname);

    // Clean up temporary upload
    try {
      fs.unlinkSync(req.file.path);
    } catch {}

    return res.json({
      success: true,
      columns: parsed.columns,
      suggestedEmailColumn: parsed.suggestedEmailColumn,
      suggestedNameColumn: parsed.suggestedNameColumn,
      totalRows: parsed.totalRows,
      sampleRows: parsed.sampleRows,
      allRows: parsed.allRows,
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || 'Failed to parse file' });
  }
});

/**
 * 2. Upload any attachments (PDF, DOCX, ZIP, images, etc.)
 */
router.post('/upload-attachments', upload.array('attachments', 10), async (req, res) => {
  try {
    const files = (req.files as Express.Multer.File[]) || [];
    const saved: AttachmentItem[] = [];

    for (const f of files) {
      const item = await saveUploadedAttachment(f);
      saved.push(item);
    }

    return res.json({
      success: true,
      attachments: saved,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to save attachments' });
  }
});

/**
 * 3. Render dynamic preview
 */
router.post('/preview', (req, res) => {
  try {
    const { subjectTemplate, bodyTemplate, recipient, greetingPrefix } = req.body;
    const personalizedSubject = renderTemplate(subjectTemplate || '', recipient || {});
    const personalizedBody = renderTemplate(bodyTemplate || '', recipient || {}, greetingPrefix || 'Dear');

    return res.json({
      success: true,
      subject: personalizedSubject,
      body: personalizedBody,
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

/**
 * 4. Send test email
 */
router.post('/test-send', async (req, res) => {
  try {
    const { testRecipientEmail, sender, subjectTemplate, bodyTemplate, sampleName, greetingPrefix, attachments } = req.body;

    if (!testRecipientEmail) {
      return res.status(400).json({ error: 'Test recipient email is required' });
    }

    const result = await sendTestEmail({
      testRecipientEmail,
      sender: sender || {},
      subjectTemplate: subjectTemplate || '',
      bodyTemplate: bodyTemplate || '',
      sampleName: sampleName || 'Test User',
      greetingPrefix: greetingPrefix || 'Dear',
      attachments: attachments || [],
    });

    return res.json({
      success: true,
      messageId: result.messageId,
      message: `Test email successfully sent to ${testRecipientEmail}`,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to send test email' });
  }
});

/**
 * 5. Launch or resume bulk email campaign
 */
router.post('/start-campaign', async (req, res) => {
  try {
    const {
      campaignId: requestedCampaignId,
      recipients,
      emailColumn,
      nameColumn,
      sender,
      subjectTemplate,
      bodyTemplate,
      greetingPrefix,
      attachments,
      delayMs,
      skipAlreadySent,
    } = req.body;

    if (!Array.isArray(recipients) || recipients.length === 0) {
      return res.status(400).json({ error: 'Recipient list cannot be empty' });
    }
    if (!emailColumn) {
      return res.status(400).json({ error: 'Email column must be selected' });
    }

    // Map rows to normalized RecipientRecord format
    const formattedRecipients: RecipientRecord[] = recipients
      .map((row: any) => {
        const rawEmail = (row[emailColumn] || '').toString().trim();
        const email = normalizeEmail(rawEmail);
        const name = nameColumn && row[nameColumn] ? row[nameColumn].toString().trim() : '';
        return {
          email,
          name: name || email.split('@')[0],
          variables: row,
        };
      })
      .filter((r) => r.email && r.email.includes('@'));

    if (formattedRecipients.length === 0) {
      return res.status(400).json({ error: 'No valid recipient email addresses found in the selected column' });
    }

    const campaignId = requestedCampaignId || ('camp_' + Math.random().toString(36).substring(2, 10));

    const initialState = await launchCampaign({
      campaignId,
      recipients: formattedRecipients,
      sender: sender || {},
      subjectTemplate: subjectTemplate || '',
      bodyTemplate: bodyTemplate || '',
      greetingPrefix: greetingPrefix || 'Dear',
      attachments: attachments || [],
      delayMs: Number(delayMs) || 300,
      skipAlreadySent: skipAlreadySent !== false,
    });

    return res.json({
      success: true,
      campaignId,
      state: initialState,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to launch campaign' });
  }
});

/**
 * 6. Get campaign status & logs
 */
router.get('/campaign/:id/status', async (req, res) => {
  const campaignId = req.params.id;
  const state = await getCampaignState(campaignId);
  if (!state) {
    return res.status(404).json({ error: 'Campaign not found' });
  }
  return res.json({ success: true, state, isLiveActive: isCampaignActive(campaignId) });
});

/**
 * 7. Control: Pause campaign
 */
router.post('/campaign/:id/pause', async (req, res) => {
  const ok = await pauseCampaign(req.params.id);
  return res.json({ success: ok });
});

/**
 * 8. Control: Resume campaign (resumes active worker or relaunches for unsent recipients)
 */
router.post('/campaign/:id/resume', async (req, res) => {
  const campaignId = req.params.id;

  // 1. If worker is in memory paused, resume it
  if (isCampaignActive(campaignId)) {
    return res.json({ success: true, message: 'Campaign already running' });
  }

  const ok = await resumeCampaign(campaignId);
  if (ok) {
    return res.json({ success: true, message: 'Worker resumed' });
  }

  // 2. Otherwise relaunch campaign for pending recipients using stored configuration
  const stored = await getStoredCampaign(campaignId);
  if (!stored) {
    return res.status(404).json({ error: 'Campaign not found' });
  }

  const sanitized = sanitizeCampaignRows(stored);
  const rows = sanitized.parseResult?.allRows || [];
  const emailCol = sanitized.emailColumn || sanitized.parseResult?.suggestedEmailColumn;
  const nameCol = sanitized.nameColumn || sanitized.parseResult?.suggestedNameColumn;

  if (rows.length === 0 || !emailCol) {
    return res.status(400).json({ error: 'Stored campaign does not have recipient data to resume.' });
  }

  const formattedRecipients: RecipientRecord[] = rows
    .map((row: any) => {
      const rawEmail = (row[emailCol] || '').toString().trim();
      const email = normalizeEmail(rawEmail);
      const name = nameCol && row[nameCol] ? row[nameCol].toString().trim() : '';
      return {
        email,
        name: name || email.split('@')[0],
        variables: row,
      };
    })
    .filter((r: any) => r.email && r.email.includes('@'));

  const state = await launchCampaign({
    campaignId,
    recipients: formattedRecipients,
    sender: { fromName: sanitized.senderName, replyTo: sanitized.replyTo },
    subjectTemplate: sanitized.subject || '',
    bodyTemplate: sanitized.body || '',
    greetingPrefix: sanitized.greetingPrefix || 'Dear',
    attachments: sanitized.attachments || [],
    delayMs: Number(sanitized.throttleDelay) || 300,
    skipAlreadySent: true,
  });

  return res.json({ success: true, campaignId, state, message: 'Resumed dispatching pending recipients' });
});

/**
 * 9. Control: Cancel campaign
 */
router.post('/campaign/:id/cancel', async (req, res) => {
  const ok = await cancelCampaign(req.params.id);
  return res.json({ success: ok });
});

/**
 * 10. Export campaign results as CSV
 */
router.get('/campaign/:id/export', async (req, res) => {
  const state = await getCampaignState(req.params.id);
  if (!state) {
    return res.status(404).send('Campaign not found');
  }

  const rows = [
    ['Recipient Email', 'Recipient Name', 'Status', 'Timestamp', 'Message ID / Error'],
    ...state.logs.map((log) => [
      log.recipientEmail,
      log.recipientName,
      log.status,
      log.timestamp,
      log.status === 'sent' ? log.messageId || 'Success' : log.error || 'Failed',
    ]),
  ];

  const csvContent = rows.map((r) => r.map((cell) => `"${(cell || '').replace(/"/g, '""')}"`).join(',')).join('\n');

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename=mailer_report_${req.params.id}.csv`);
  return res.send(csvContent);
});

/**
 * 11. Persistent Campaign Store
 */
router.get('/campaigns', async (req, res) => {
  let campaigns = await loadStoredCampaigns();
  // Auto-clean any typo rows
  campaigns = campaigns.map((c) => sanitizeCampaignRows(c));
  return res.json({ success: true, campaigns });
});

router.post('/campaigns', async (req, res) => {
  const { campaign, campaigns } = req.body;
  let currentList = await loadStoredCampaigns();

  if (Array.isArray(campaigns)) {
    currentList = campaigns.map((c) => sanitizeCampaignRows(c));
  } else if (campaign && campaign.id) {
    const cleanCamp = sanitizeCampaignRows(campaign);
    const idx = currentList.findIndex((c: any) => c.id === cleanCamp.id);
    if (idx >= 0) {
      currentList[idx] = { ...currentList[idx], ...cleanCamp };
    } else {
      currentList.unshift(cleanCamp);
    }
  }

  await saveStoredCampaigns(currentList);
  return res.json({ success: true, campaigns: currentList });
});

router.delete('/campaigns/:id', async (req, res) => {
  const { id } = req.params;
  let currentList = await loadStoredCampaigns();
  currentList = currentList.filter((c: any) => c.id !== id);
  await saveStoredCampaigns(currentList);
  return res.json({ success: true, campaigns: currentList });
});

export default router;
