import { Router, Request, Response } from 'express';
import { z } from 'zod';
import crypto from 'crypto';
import { db } from '../db/connection';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth';
import { verifyAndSaveEmailAccount, sendMailMessage, EmailAccountConfig } from '../services/mailer.service';
import { generateGoogleAuthUrl, handleGoogleOAuthCallback } from '../services/googleAuth.service';
import { encryptPassword } from '../services/crypto.service';
import { storageService } from '../services/storage.service';
import { AppError } from '../lib/errors';
import { env } from '../config/env';

const router = Router();

// 1. Google OAuth Callback (Unauthenticated since Google redirects user browser back here)
router.get('/google/callback', async (req: Request, res: Response) => {
  try {
    const code = req.query.code as string;
    const error = req.query.error as string;

    if (error) {
      return res.redirect(`/?oauth_error=${encodeURIComponent(error)}`);
    }

    if (!code) {
      return res.redirect('/?oauth_error=No+authorization+code+received');
    }

    await handleGoogleOAuthCallback(code);
    return res.redirect('/?oauth_success=1');
  } catch (err: any) {
    const message = err.message || 'Google OAuth failed';
    return res.redirect(`/?oauth_error=${encodeURIComponent(message)}`);
  }
});

// All subsequent routes require user login
router.use(requireAuth);

const emailAccountSchema = z.object({
  fromEmail: z.string().email(),
  fromName: z.string().min(1),
  replyTo: z.string().email().optional().or(z.literal('')),
  smtpUser: z.string().email(),
  smtpPassword: z.string().min(1),
});

const testEmailSchema = z.object({
  recipientEmail: z.string().email(),
  recipientName: z.string().min(1),
});

router.get('/email-account', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const { syncAndResetDailyQuota } = await import('../services/quota.service');
    await syncAndResetDailyQuota();

    const account = (await db
      .prepare(
        `
      SELECT id, provider, from_email, from_name, reply_to, google_email, smtp_host, smtp_port, smtp_secure,
             smtp_user, is_verified, last_verified_at, daily_quota, sent_today, quota_reset_at, created_at
      FROM email_account
      LIMIT 1
    `
      )
      .get()) as any;

    return res.json(account || null);
  } catch (err) {
    next(err);
  }
});

router.get('/google/auth-url', (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const url = generateGoogleAuthUrl();
    return res.json({ url });
  } catch (err) {
    next(err);
  }
});

router.post('/google/disconnect', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await db
      .prepare(
        `
      UPDATE email_account
      SET is_verified = 0, access_token_enc = NULL, refresh_token_enc = NULL, token_expiry = NULL
      WHERE id = 'default_account'
    `
      )
      .run();

    return res.json({ success: true, message: 'Google email account disconnected successfully.' });
  } catch (err) {
    next(err);
  }
});

router.post('/send-test-email', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const body = testEmailSchema.parse(req.body);

    const account = (await db
      .prepare('SELECT * FROM email_account WHERE is_verified = 1 LIMIT 1')
      .get()) as EmailAccountConfig | undefined;

    if (!account) {
      throw new AppError(
        'EMAIL_ACCOUNT_NOT_CONNECTED',
        'Sender email account is not connected. Please connect Google Gmail or SMTP in Settings before sending.',
        400
      );
    }

    const certFilename = `Test_Certificate_${body.recipientName.replace(/\s+/g, '_')}.pdf`;

    const { PDFDocument, rgb, StandardFonts } = require('pdf-lib');
    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([842, 595]); // A4 Landscape
    const { width, height } = page.getSize();

    page.drawRectangle({
      x: 20,
      y: 20,
      width: width - 40,
      height: height - 40,
      borderColor: rgb(0.1, 0.4, 0.8),
      borderWidth: 3,
    });

    const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    page.drawText('CERTIFICATE OF PARTICIPATION', {
      x: width / 2 - 180,
      y: height - 120,
      size: 24,
      font,
      color: rgb(0.1, 0.2, 0.5),
    });

    page.drawText('This is proudly presented to', {
      x: width / 2 - 90,
      y: height - 180,
      size: 14,
      font,
      color: rgb(0.3, 0.3, 0.3),
    });

    const textWidthEstimate = body.recipientName.length * 8;
    page.drawText(body.recipientName, {
      x: width / 2 - textWidthEstimate / 2,
      y: height - 250,
      size: 28,
      font,
      color: rgb(0.05, 0.35, 0.75),
    });

    const pdfBytes = await pdfDoc.save();
    const certPath = await storageService.putObject(
      `test_certs/${certFilename}`,
      Buffer.from(pdfBytes),
      'application/pdf'
    );

    const subject = 'CertMailer Test - Certificate of Participation';
    const bodyText = `Dear ${body.recipientName},\n\nThis is a real test email sent from CertMailer via your connected email account (${account.from_email}).\n\nPlease find your sample certificate attached.\n\nBest regards,\n${account.from_name}`;

    const batchId = 'test_send_batch';
    const recipientId = crypto.randomUUID();

    const sendResult = await sendMailMessage(
      account,
      body.recipientEmail,
      subject,
      bodyText,
      certFilename,
      certPath,
      batchId,
      recipientId
    );

    const resultMessageId = (sendResult as any)?.messageId || (sendResult as any)?.response || 'ACCEPTED';

    return res.json({
      success: true,
      messageId: resultMessageId,
      message: `Test email successfully sent to ${body.recipientEmail} via ${account.provider === 'gmail_oauth' ? 'Google Gmail API' : 'SMTP'}!`,
    });
  } catch (err) {
    next(err);
  }
});

router.put('/email-account', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const body = emailAccountSchema.parse(req.body);
    const accountId = 'default_account';
    const cleanedPassword = body.smtpPassword.trim().replace(/\s+/g, '');
    const encryptedPassword = encryptPassword(cleanedPassword);

    const existing = await db.prepare('SELECT id FROM email_account WHERE id = ?').get(accountId);

    if (existing) {
      await db
        .prepare(
          `
        UPDATE email_account
        SET provider = 'smtp', from_email = ?, from_name = ?, reply_to = ?, smtp_user = ?,
            smtp_password_enc = ?, is_verified = 0
        WHERE id = ?
      `
        )
        .run(body.fromEmail, body.fromName, body.replyTo || null, body.smtpUser, encryptedPassword, accountId);
    } else {
      await db
        .prepare(
          `
        INSERT INTO email_account (
          id, provider, from_email, from_name, reply_to, smtp_host, smtp_port, smtp_secure,
          smtp_user, smtp_password_enc, is_verified, daily_quota
        ) VALUES (
          ?, 'smtp', ?, ?, ?, 'smtp.gmail.com', 465, 1, ?, ?, 0, ?
        )
      `
        )
        .run(accountId, body.fromEmail, body.fromName, body.replyTo || null, body.smtpUser, encryptedPassword, env.DEFAULT_DAILY_QUOTA);
    }

    const updated = await db
      .prepare(
        `
      SELECT id, provider, from_email, from_name, reply_to, google_email, smtp_host, smtp_port, smtp_secure,
             smtp_user, is_verified, last_verified_at, daily_quota, sent_today, created_at
      FROM email_account
      WHERE id = ?
    `
      )
      .get(accountId);

    return res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.post('/email-account/verify', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const body = emailAccountSchema.parse(req.body);
    const result = await verifyAndSaveEmailAccount(
      body.fromEmail,
      body.fromName,
      body.replyTo,
      body.smtpUser,
      body.smtpPassword
    );

    return res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
