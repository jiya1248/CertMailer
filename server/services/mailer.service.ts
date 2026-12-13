import nodemailer from 'nodemailer';
import crypto from 'crypto';
import { google } from 'googleapis';
import { db } from '../db/connection';
import { decryptPassword } from './crypto.service';
import { getValidOAuth2Client } from './googleAuth.service';
import { storageService } from './storage.service';
import { AppError } from '../lib/errors';
import { env } from '../config/env';

export interface EmailAccountConfig {
  id: string;
  user_id?: string;
  provider: 'gmail_oauth' | 'smtp';
  from_email: string;
  from_name: string;
  reply_to?: string;
  smtp_host?: string;
  smtp_port?: number;
  smtp_secure?: number;
  smtp_user?: string;
  smtp_password_enc?: string;
  access_token_enc?: string;
  refresh_token_enc?: string;
  token_expiry?: number;
  google_email?: string;
  is_verified: number;
  daily_quota: number;
  sent_today: number;
}

let cachedTransporter: nodemailer.Transporter | null = null;
let cachedTransporterKey = '';

export function getPooledTransporter(account: EmailAccountConfig): nodemailer.Transporter {
  if (!account.smtp_password_enc) {
    throw new AppError('SMTP_PASSWORD_MISSING', 'SMTP password is missing for SMTP provider.', 400);
  }
  const rawPassword = decryptPassword(account.smtp_password_enc);
  const password = rawPassword.trim().replace(/\s+/g, '');
  const user = (account.smtp_user || account.from_email).trim();
  const key = `${user}:${password}:${account.smtp_host || 'smtp.gmail.com'}:${account.smtp_port || 465}:${account.smtp_secure}`;

  if (cachedTransporter && cachedTransporterKey === key) {
    return cachedTransporter;
  }

  cachedTransporter = nodemailer.createTransport({
    pool: true,
    maxConnections: 5,
    maxMessages: 200,
    rateDelta: 1000,
    rateLimit: 10,
    host: account.smtp_host || 'smtp.gmail.com',
    port: account.smtp_port || 465,
    secure: Boolean(account.smtp_secure),
    auth: {
      user,
      pass: password,
    },
    tls: {
      rejectUnauthorized: false,
    },
    connectionTimeout: 60000,
    greetingTimeout: 30000,
    socketTimeout: 300000,
  });

  cachedTransporterKey = key;
  return cachedTransporter;
}

export function createTransporter(account: EmailAccountConfig) {
  return getPooledTransporter(account);
}

export async function verifyAndSaveEmailAccount(
  userId: string,
  fromEmail: string,
  fromName: string,
  replyTo: string | undefined,
  smtpUser: string,
  smtpPasswordPlain: string
): Promise<{ success: boolean; message: string }> {
  const { encryptPassword } = require('./crypto.service');
  const cleanedPassword = smtpPasswordPlain.trim().replace(/\s+/g, '');
  const encryptedPassword = encryptPassword(cleanedPassword);

  const existing = (await db
    .prepare('SELECT * FROM email_account WHERE user_id = ? LIMIT 1')
    .get(userId)) as EmailAccountConfig | undefined;
  const accountId = existing?.id || crypto.randomUUID();
  const userRow = (await db.prepare('SELECT email, name FROM users WHERE id = ?').get(userId)) as any;
  const probeTarget = userRow?.email || fromEmail;
  const probeRecipientName = userRow?.name || fromName;

  const tempAccount: EmailAccountConfig = {
    id: accountId,
    provider: 'smtp',
    from_email: fromEmail,
    from_name: fromName,
    reply_to: replyTo,
    smtp_host: 'smtp.gmail.com',
    smtp_port: 465,
    smtp_secure: 1,
    smtp_user: smtpUser,
    smtp_password_enc: encryptedPassword,
    is_verified: 0,
    daily_quota: env.DEFAULT_DAILY_QUOTA,
    sent_today: existing ? existing.sent_today : 0,
  };

  const transporter = createTransporter(tempAccount);

  try {
    await transporter.verify();
  } catch (err: any) {
    throw new AppError('SMTP_AUTH_FAILED', `SMTP connection failed: ${err.message}`, 400);
  }

  try {
    await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to: probeTarget,
      subject: 'CertMailer - Email Account Verification Probe',
      text: `Hello ${probeRecipientName},\n\nThis is an automated probe email from CertMailer confirming that your Gmail App Password SMTP account setup for "${fromEmail}" is working correctly.\n\nDate: ${new Date().toISOString()}`,
    });
  } catch (err: any) {
    throw new AppError('SMTP_AUTH_FAILED', `Failed to send probe verification email: ${err.message}`, 400);
  }

  if (existing) {
    await db.prepare(`
      UPDATE email_account
      SET provider = 'smtp', from_email = ?, from_name = ?, reply_to = ?, smtp_user = ?,
          smtp_password_enc = ?, is_verified = 1, last_verified_at = datetime('now')
      WHERE id = ? AND user_id = ?
    `).run(fromEmail, fromName, replyTo || null, smtpUser, encryptedPassword, accountId, userId);
  } else {
    await db.prepare(`
      INSERT INTO email_account (
        id, user_id, provider, from_email, from_name, reply_to, smtp_host, smtp_port, smtp_secure,
        smtp_user, smtp_password_enc, is_verified, last_verified_at, daily_quota
      ) VALUES (
        ?, ?, 'smtp', ?, ?, ?, 'smtp.gmail.com', 465, 1, ?, ?, 1, datetime('now'), ?
      )
    `).run(accountId, userId, fromEmail, fromName, replyTo || null, smtpUser, encryptedPassword, env.DEFAULT_DAILY_QUOTA);
  }

  return {
    success: true,
    message: `Probe email sent to ${probeTarget}. Account verified successfully.`,
  };
}

export async function sendMailMessage(
  account: EmailAccountConfig,
  toEmail: string,
  subject: string,
  bodyText: string,
  certFilename: string,
  certPath: string,
  batchId: string,
  recipientId: string
) {
  const certBuffer = await storageService.getObjectBuffer(certPath);

  if (account.provider === 'gmail_oauth') {
    const auth = await getValidOAuth2Client(account);
    const gmail = google.gmail({ version: 'v1', auth });

    // Stream transport to compose raw RFC 2822 MIME message
    const streamTransporter = nodemailer.createTransport({
      streamTransport: true,
      newline: 'windows',
      buffer: true,
    });

    const mailOptions = {
      from: `"${account.from_name}" <${account.from_email}>`,
      to: toEmail,
      replyTo: account.reply_to || undefined,
      subject: subject,
      text: bodyText,
      attachments: [
        {
          filename: certFilename,
          content: certBuffer,
          contentType: 'application/pdf',
        },
      ],
      headers: {
        'X-CertMailer-Batch': batchId,
        'X-CertMailer-Recipient': recipientId,
      },
    };

    const mailRes = await streamTransporter.sendMail(mailOptions);
    const rawBuffer = mailRes.message as Buffer;
    const base64Raw = rawBuffer
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    try {
      const res = await gmail.users.messages.send({
        userId: 'me',
        requestBody: {
          raw: base64Raw,
        },
      });

      return {
        messageId: res.data.id || `gmail_${Date.now()}`,
        response: `Google Gmail API accepted message ID ${res.data.id}`,
      };
    } catch (err: any) {
      const msg = err.response?.data?.error?.message || err.message || 'Gmail API request failed';
      throw new AppError('GMAIL_API_SEND_FAILED', `Gmail API send failed: ${msg}`, 400);
    }
  }

  // Fallback to standard verified SMTP
  const transporter = createTransporter(account);
  const mailOptions = {
    from: `"${account.from_name}" <${account.from_email}>`,
    to: toEmail,
    replyTo: account.reply_to || undefined,
    subject: subject,
    text: bodyText,
    attachments: [
      {
        filename: certFilename,
        content: certBuffer,
        contentType: 'application/pdf',
      },
    ],
    headers: {
      'X-CertMailer-Batch': batchId,
      'X-CertMailer-Recipient': recipientId,
    },
  };

  return await transporter.sendMail(mailOptions);
}

export interface GenericMailParams {
  userId: string;
  toEmail: string;
  subject: string;
  bodyText: string;
  attachments?: { filename: string; path: string; contentType?: string }[];
  replyTo?: string;
  customFromName?: string;
  headers?: Record<string, string>;
}

export async function sendGenericMailMessage(params: GenericMailParams): Promise<{ messageId: string; response: string }> {
  const account = (await db
    .prepare('SELECT * FROM email_account WHERE user_id = ? AND is_verified = 1 LIMIT 1')
    .get(params.userId)) as EmailAccountConfig | undefined;

  if (!account) {
    throw new AppError(
      'EMAIL_ACCOUNT_NOT_CONNECTED',
      'No verified email sender account found. Please connect your Gmail or SMTP credentials in CertMailer Settings.',
      400
    );
  }

  const fromName = params.customFromName || account.from_name || 'CertMailer Team';
  const fromEmail = account.from_email;
  const replyTo = params.replyTo || account.reply_to || undefined;

  const resolvedAttachments = await Promise.all(
    (params.attachments || []).map(async (att) => ({
      filename: att.filename,
      content: await storageService.getObjectBuffer(att.path),
      contentType: att.contentType,
    }))
  );

  if (account.provider === 'gmail_oauth') {
    const auth = await getValidOAuth2Client(account);
    const gmail = google.gmail({ version: 'v1', auth });

    const streamTransporter = nodemailer.createTransport({
      streamTransport: true,
      newline: 'windows',
      buffer: true,
    });

    const mailOptions = {
      from: `"${fromName}" <${fromEmail}>`,
      to: params.toEmail,
      replyTo,
      subject: params.subject,
      text: params.bodyText,
      attachments: resolvedAttachments,
      headers: params.headers,
    };

    const mailRes = await streamTransporter.sendMail(mailOptions);
    const rawBuffer = mailRes.message as Buffer;
    const base64Raw = rawBuffer
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    try {
      const res = await gmail.users.messages.send({
        userId: 'me',
        requestBody: {
          raw: base64Raw,
        },
      });

      try {
        await db.prepare('UPDATE email_account SET sent_today = sent_today + 1 WHERE id = ?').run(account.id);
      } catch {}

      return {
        messageId: res.data.id || `gmail_${Date.now()}`,
        response: `Google Gmail API accepted message ID ${res.data.id}`,
      };
    } catch (err: any) {
      const msg = err.response?.data?.error?.message || err.message || 'Gmail API request failed';
      throw new AppError('GMAIL_API_SEND_FAILED', `Gmail API send failed: ${msg}`, 400);
    }
  }

  if (account.daily_quota && account.sent_today >= account.daily_quota) {
    throw new AppError('QUOTA_EXCEEDED', `Daily sending quota of ${account.daily_quota} reached.`, 429);
  }

  // Provider is SMTP
  const transporter = createTransporter(account);
  const mailOptions = {
    from: `"${fromName}" <${fromEmail}>`,
    to: params.toEmail,
    replyTo,
    subject: params.subject,
    text: params.bodyText,
    attachments: resolvedAttachments,
    headers: params.headers,
  };

  let timeoutHandle: NodeJS.Timeout;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutHandle = setTimeout(() => {
      reject(new Error(`SMTP send timed out after 45s for recipient: ${params.toEmail}`));
    }, 45000);
  });

  let info: any;
  try {
    info = await Promise.race([transporter.sendMail(mailOptions), timeoutPromise]);
  } finally {
    clearTimeout(timeoutHandle!);
  }

  try {
    await db.prepare('UPDATE email_account SET sent_today = sent_today + 1 WHERE id = ?').run(account.id);
  } catch {}

  return {
    messageId: info.messageId || `smtp_${Date.now()}`,
    response: info.response || 'Delivered successfully',
  };
}
