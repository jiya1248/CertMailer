import nodemailer from 'nodemailer';
import { Request } from 'express';
import { env } from '../config/env';

export function isSystemEmailConfigured(): boolean {
  return Boolean(env.SYSTEM_SMTP_USER && env.SYSTEM_SMTP_PASS);
}

export function resolveAppOrigin(req: Request): string {
  if (env.APP_URL) return env.APP_URL.replace(/\/+$/, '');
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0] || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || `localhost:${env.PORT}`;
  return `${proto}://${host}`;
}

export async function sendSystemEmail(to: string, subject: string, text: string): Promise<boolean> {
  if (!isSystemEmailConfigured()) {
    return false;
  }

  const port = env.SYSTEM_SMTP_PORT || 465;
  const transporter = nodemailer.createTransport({
    host: env.SYSTEM_SMTP_HOST || 'smtp.gmail.com',
    port,
    secure: port === 465,
    auth: {
      user: env.SYSTEM_SMTP_USER,
      pass: env.SYSTEM_SMTP_PASS,
    },
  });

  const fromEmail = env.SYSTEM_FROM_EMAIL || env.SYSTEM_SMTP_USER;
  await transporter.sendMail({
    from: `"CertMailer" <${fromEmail}>`,
    to,
    subject,
    text,
  });

  return true;
}
