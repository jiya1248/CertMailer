import { Router, Response } from 'express';
import multer from 'multer';
import os from 'os';
import fs from 'fs';
import { parseFileBuffer, normalizeEmail } from './fileParser';
import { saveUploadedAttachment, AttachmentItem } from './attachmentManager';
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
  upsertStoredCampaign,
  saveStoredCampaigns,
  deleteStoredCampaign,
  getStoredCampaign,
  sanitizeCampaignRows,
} from './campaignStore';
import { requireAuth, AuthenticatedRequest } from '../../server/middleware/auth';

const upload = multer({ dest: os.tmpdir(), limits: { fileSize: 50 * 1024 * 1024 } });
const router = Router();

router.use(requireAuth);

/**
 * 1. Upload CSV or Excel file of recipients
 */
router.post('/upload-data', upload.single('file'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No recipient file uploaded' });
    }

    const buffer = fs.readFileSync(req.file.path);
    const parsed = parseFileBuffer(buffer, req.file.originalname);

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
router.post('/upload-attachments', upload.array('attachments', 10), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const files = (req.files as Express.Multer.File[]) || [];
    const saved: AttachmentItem[] = [];

    for (const f of files) {
      const item = await saveUploadedAttachment(userId, f);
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
router.post('/preview', (req: AuthenticatedRequest, res: Response) => {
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
router.post('/test-send', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const { testRecipientEmail, sender, subjectTemplate, bodyTemplate, sampleName, greetingPrefix, attachments } = req.body;

    if (!testRecipientEmail) {
      return res.status(400).json({ error: 'Test recipient email is required' });
    }

    const result = await sendTestEmail({
      userId,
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
router.post('/start-campaign', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!.id;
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

    const campaignId = requestedCampaignId || 'camp_' + Math.random().toString(36).substring(2, 10);

    const initialState = await launchCampaign({
      userId,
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
router.get('/campaign/:id/status', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const campaignId = req.params.id;
  const state = await getCampaignState(userId, campaignId);
  if (!state) {
    return res.status(404).json({ error: 'Campaign not found' });
  }
  return res.json({ success: true, state, isLiveActive: isCampaignActive(userId, campaignId) });
});

/**
 * 7. Control: Pause campaign
 */
router.post('/campaign/:id/pause', async (req: AuthenticatedRequest, res: Response) => {
  const ok = await pauseCampaign(req.user!.id, req.params.id);
  return res.json({ success: ok });
});

/**
 * 8. Control: Resume campaign
 */
router.post('/campaign/:id/resume', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const campaignId = req.params.id;

  if (isCampaignActive(userId, campaignId)) {
    return res.json({ success: true, message: 'Campaign already running' });
  }

  const ok = await resumeCampaign(userId, campaignId);
  if (ok) {
    return res.json({ success: true, message: 'Worker resumed' });
  }

  const stored = await getStoredCampaign(userId, campaignId);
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
    userId,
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
router.post('/campaign/:id/cancel', async (req: AuthenticatedRequest, res: Response) => {
  const ok = await cancelCampaign(req.user!.id, req.params.id);
  return res.json({ success: ok });
});

/**
 * 10. Export campaign results as CSV
 */
router.get('/campaign/:id/export', async (req: AuthenticatedRequest, res: Response) => {
  const state = await getCampaignState(req.user!.id, req.params.id);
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
 * 11. Per-User Persistent Campaign Store (DB-backed)
 */
router.get('/campaigns', async (req: AuthenticatedRequest, res: Response) => {
  let campaigns = await loadStoredCampaigns(req.user!.id);
  campaigns = campaigns.map((c) => sanitizeCampaignRows(c));
  return res.json({ success: true, campaigns });
});

router.post('/campaigns', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const { campaign, campaigns } = req.body;

  if (Array.isArray(campaigns)) {
    await saveStoredCampaigns(userId, campaigns);
  } else if (campaign && campaign.id) {
    await upsertStoredCampaign(userId, campaign);
  }

  const updatedList = await loadStoredCampaigns(userId);
  return res.json({ success: true, campaigns: updatedList });
});

router.delete('/campaigns/:id', async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  await deleteStoredCampaign(userId, req.params.id);
  const updatedList = await loadStoredCampaigns(userId);
  return res.json({ success: true, campaigns: updatedList });
});

export default router;
