import nodemailer from 'nodemailer';
import fs from 'fs';
import { google } from 'googleapis';
import { db } from '../db/connection';
import { decryptPassword } from './crypto.service';
import { getValidOAuth2Client } from './googleAuth.service';
import { AppError } from '../lib/errors';
import { env } from '../config/env';

export interface EmailAccountConfig {
  id: string;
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

export function createTransporter(account: EmailAccountConfig) {
  if (!account.smtp_password_enc) {
    throw new AppError('SMTP_PASSWORD_MISSING', 'SMTP password is missing for SMTP provider.', 400);
  }
  const password = decryptPassword(account.smtp_password_enc);
  return nodemailer.createTransport({
    host: account.smtp_host || 'smtp.gmail.com',
    port: account.smtp_port || 465,
    secure: Boolean(account.smtp_secure),
    auth: {
      user: account.smtp_user || account.from_email,
      pass: password,
    },
    tls: {
      rejectUnauthorized: false,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
}

export async function verifyAndSaveEmailAccount(
  fromEmail: string,
  fromName: string,
  replyTo: string | undefined,
  smtpUser: string,
  smtpPasswordPlain: string
): Promise<{ success: boolean; message: string }> {
  const { encryptPassword } = require('./crypto.service');
  const encryptedPassword = encryptPassword(smtpPasswordPlain);

  const accountId = 'default_account';
  const existing = db.prepare('SELECT * FROM email_account WHERE id = ?').get(accountId) as EmailAccountConfig | undefined;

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
      to: env.ADMIN_EMAIL,
      subject: 'CertMailer - Email Account Verification Probe',
      text: `Hello ${env.ADMIN_NAME},\n\nThis is an automated probe email from CertMailer confirming that your Gmail App Password SMTP account setup for "${fromEmail}" is working correctly.\n\nDate: ${new Date().toISOString()}`,
    });
  } catch (err: any) {
    throw new AppError('SMTP_AUTH_FAILED', `Failed to send probe verification email: ${err.message}`, 400);
  }

  if (existing) {
    db.prepare(`
      UPDATE email_account
      SET provider = 'smtp', from_email = ?, from_name = ?, reply_to = ?, smtp_user = ?,
          smtp_password_enc = ?, is_verified = 1, last_verified_at = datetime('now')
      WHERE id = ?
    `).run(fromEmail, fromName, replyTo || null, smtpUser, encryptedPassword, accountId);
  } else {
    db.prepare(`
      INSERT INTO email_account (
        id, provider, from_email, from_name, reply_to, smtp_host, smtp_port, smtp_secure,
        smtp_user, smtp_password_enc, is_verified, last_verified_at, daily_quota
      ) VALUES (
        ?, 'smtp', ?, ?, ?, 'smtp.gmail.com', 465, 1, ?, ?, 1, datetime('now'), ?
      )
    `).run(accountId, fromEmail, fromName, replyTo || null, smtpUser, encryptedPassword, env.DEFAULT_DAILY_QUOTA);
  }

  return {
    success: true,
    message: `Probe email sent to ${env.ADMIN_EMAIL}. Account verified successfully.`,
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
          path: certPath,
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
        path: certPath,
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
