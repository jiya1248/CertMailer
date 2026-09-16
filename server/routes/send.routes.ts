import { Router, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { db } from '../db/connection';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth';
import {
  enqueueBatchSend,
  setBatchPaused,
  getBatchSendSummary,
  sendProgressEvents,
  sendRecipientJob,
  logSendEvent,
} from '../services/sendQueue.service';
import { sendMailMessage, EmailAccountConfig } from '../services/mailer.service';
import { interpolateEmailTemplate } from '../services/emailTemplate.service';
import { certificatesDir } from '../config/env';
import { AppError } from '../lib/errors';

const router = Router();
router.use(requireAuth);

router.post('/batches/:id/send/test', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const { recipientId, overrideEmail } = req.body;
    const batchId = req.params.id;

    const batch = (await db.prepare('SELECT * FROM batch WHERE id = ?').get(batchId)) as any;
    if (!batch) {
      throw new AppError('NOT_FOUND', 'Batch not found', 404);
    }

    const emailAccount = (await db.prepare('SELECT * FROM email_account LIMIT 1').get()) as EmailAccountConfig | undefined;
    if (!emailAccount || !emailAccount.is_verified) {
      throw new AppError('EMAIL_ACCOUNT_UNVERIFIED', 'Please configure and verify an email account first', 400);
    }

    let recipient = recipientId
      ? ((await db.prepare('SELECT * FROM recipient WHERE id = ? AND batch_id = ?').get(recipientId, batchId)) as any)
      : ((await db.prepare('SELECT * FROM recipient WHERE batch_id = ? ORDER BY row_index ASC LIMIT 1').get(batchId)) as any);

    if (!recipient) {
      recipient = {
        id: 'test_sample',
        name: 'Test Participant',
        email: overrideEmail || req.user?.email || 'admin@example.com',
        cert_filename: 'Test_Certificate.pdf',
        extra_fields: '{}',
      };
    }

    const targetEmail = overrideEmail || recipient.email;

    // Ensure recipient sample certificate exists
    let certPath = recipient.cert_path;
    if (!certPath || !fs.existsSync(certPath)) {
      const { generateSingleCertificatePdf } = require('../services/certificate.service');
      if (!batch.name_box) {
        throw new AppError('NO_NAME_BOX', 'Please configure name position first', 400);
      }
      const nameBox = JSON.parse(batch.name_box);
      const pdfBytes = await generateSingleCertificatePdf(batchId, recipient.name, nameBox);

      const batchCertDir = path.join(certificatesDir, batchId);
      if (!fs.existsSync(batchCertDir)) fs.mkdirSync(batchCertDir, { recursive: true });
      certPath = path.join(batchCertDir, `test_sample.pdf`);
      fs.writeFileSync(certPath, pdfBytes);
    }

    const extraFields = recipient.extra_fields ? JSON.parse(recipient.extra_fields) : {};
    const customVars = batch.custom_vars ? JSON.parse(batch.custom_vars) : {};

    const subject = `[TEST SEND] ${interpolateEmailTemplate(batch.email_subject || 'Your Certificate', {
      name: recipient.name,
      email: recipient.email,
      eventName: batch.event_name,
      batchName: batch.name,
      extraFields,
      customVars,
    })}`;

    const bodyText = interpolateEmailTemplate(batch.email_body_text || 'Please find your test certificate attached.', {
      name: recipient.name,
      email: recipient.email,
      eventName: batch.event_name,
      batchName: batch.name,
      extraFields,
      customVars,
    });

    await sendMailMessage(
      emailAccount,
      targetEmail,
      subject,
      bodyText,
      recipient.cert_filename || 'Test_Certificate.pdf',
      certPath,
      batchId,
      recipient.id
    );

    // Record test send timestamp without mutating recipient email_status (§9 Rule 9)
    await db.prepare('UPDATE batch SET test_sent_at = datetime("now"), updated_at = datetime("now") WHERE id = ?').run(batchId);
    await logSendEvent(batchId, recipient.id, 'INFO', `Test email sent to ${targetEmail}`);

    return res.json({ success: true, message: `Test email sent to ${targetEmail}` });
  } catch (err) {
    next(err);
  }
});

router.post('/batches/:id/send/confirm', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const batch = await db.prepare('SELECT id FROM batch WHERE id = ?').get(req.params.id);
    if (!batch) {
      throw new AppError('NOT_FOUND', 'Batch not found', 404);
    }

    await db.prepare('UPDATE batch SET confirmed_at = datetime("now"), updated_at = datetime("now") WHERE id = ?').run(req.params.id);
    await logSendEvent(req.params.id, null, 'INFO', 'Operator confirmed test email verification checklist');

    return res.json({ success: true, message: 'Batch send checklist confirmed by operator' });
  } catch (err) {
    next(err);
  }
});

router.post('/batches/:id/send/all', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const result = await enqueueBatchSend(req.params.id);
    return res.json({ success: true, message: 'Batch send started', enqueuedCount: result.enqueuedCount });
  } catch (err) {
    next(err);
  }
});

router.post('/batches/:id/send/pause', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await setBatchPaused(req.params.id, true);
    return res.json({ success: true, message: 'Batch send paused' });
  } catch (err) {
    next(err);
  }
});

router.post('/batches/:id/send/resume', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await setBatchPaused(req.params.id, false);
    return res.json({ success: true, message: 'Batch send resumed' });
  } catch (err) {
    next(err);
  }
});

router.post('/batches/:id/send/retry-failed', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await db.prepare('UPDATE recipient SET email_status = "PENDING", email_attempts = 0, last_email_error = NULL WHERE batch_id = ? AND email_status = "FAILED"').run(req.params.id);
    const result = await enqueueBatchSend(req.params.id);
    return res.json({ success: true, message: 'Retrying failed emails', enqueuedCount: result.enqueuedCount });
  } catch (err) {
    next(err);
  }
});

router.post('/recipients/:rid/send', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const { confirm } = req.body;
    const recipient = (await db.prepare('SELECT * FROM recipient WHERE id = ?').get(req.params.rid)) as any;
    if (!recipient) {
      throw new AppError('NOT_FOUND', 'Recipient not found', 404);
    }

    if (recipient.email_status === 'SENT' && !confirm) {
      throw new AppError('VALIDATION_FAILED', 'Recipient email already SENT. Explicit confirm parameter required.', 400);
    }

    const success = await sendRecipientJob(recipient.batch_id, recipient.id, true);
    return res.json({ success, message: success ? 'Recipient send succeeded' : 'Recipient send failed' });
  } catch (err) {
    next(err);
  }
});

router.get('/batches/:id/send/progress', async (req: AuthenticatedRequest, res: Response) => {
  const batchId = req.params.id;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const sendUpdate = (data: any) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  // Initial update
  sendUpdate(await getBatchSendSummary(batchId));

  const listener = (summary: any) => {
    sendUpdate(summary);
  };

  sendProgressEvents.on(`progress:${batchId}`, listener);

  req.on('close', () => {
    sendProgressEvents.off(`progress:${batchId}`, listener);
  });
});

router.get('/batches/:id/send/summary', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const summary = await getBatchSendSummary(req.params.id);
    return res.json(summary);
  } catch (err) {
    next(err);
  }
});

router.get('/batches/:id/logs', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const logs = await db.prepare('SELECT * FROM send_log WHERE batch_id = ? ORDER BY created_at DESC LIMIT 500').all(req.params.id);
    return res.json(logs);
  } catch (err) {
    next(err);
  }
});

export default router;
