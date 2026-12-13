import dotenv from 'dotenv';
import os from 'os';
import path from 'path';
import { z } from 'zod';

dotenv.config();

export const isVercel = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);

export const isServerless = Boolean(
  process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.LAMBDA_TASK_ROOT ||
    process.env.NETLIFY ||
    process.env.NETLIFY_DEV ||
    isVercel
);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(4000),
  ADMIN_EMAIL: z.string().email().default('admin@example.com'),
  ADMIN_PASSWORD: z.string().min(8).default('AdminPassword123!'),
  ADMIN_NAME: z.string().default('Administrator'),
  JWT_SECRET: z.string().min(16).default('certmailer_jwt_secret_key_must_be_long_and_secure'),
  ENCRYPTION_KEY: z.string().default('12345678901234567890123456789012'), // 32 bytes or 32 chars
  DATA_DIR: z.string().default('./data'),
  STORAGE_DIR: z.string().default('./storage'),
  MAX_TEMPLATE_MB: z.coerce.number().default(25),
  MAX_SPREADSHEET_MB: z.coerce.number().default(10),
  EMAIL_CONCURRENCY: z.coerce.number().default(2),
  DEFAULT_DAILY_QUOTA: z.coerce.number().default(450),
  DEFAULT_FROM_NAME: z.string().default('CertMailer Team'),
  LOG_LEVEL: z.string().default('info'),
  GOOGLE_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(''),
  GOOGLE_REDIRECT_URI: z.string().optional().default('http://localhost:4000/api/settings/google/callback'),
  APP_URL: z.string().optional().default(''),
  SYSTEM_SMTP_HOST: z.string().optional().default('smtp.gmail.com'),
  SYSTEM_SMTP_PORT: z.coerce.number().optional().default(465),
  SYSTEM_SMTP_USER: z.string().optional().default(''),
  SYSTEM_SMTP_PASS: z.string().optional().default(''),
  SYSTEM_FROM_EMAIL: z.string().optional().default(''),
  ALLOW_SIGNUP: z.string().optional(),
  DEMO_LOGIN_ENABLED: z.string().optional().default('true'),
  DEMO_EMAIL: z.string().email().default('demo@certmailer.app'),
  DEMO_PASSWORD: z.string().min(8).default('DemoVisitor123!'),
  DEMO_NAME: z.string().default('Demo Visitor'),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error('Invalid environment variables:', parsedEnv.error.format());
  throw new Error('Environment variable validation failed');
}

export const env = parsedEnv.data;

export function isSignupAllowed(): boolean {
  const override = process.env.ALLOW_SIGNUP;
  if (override !== undefined && override.trim() !== '') {
    const val = override.trim().toLowerCase();
    return val !== 'false' && val !== '0' && val !== 'no';
  }
  if (process.env.NODE_ENV === 'test') return true;
  return !isVercel;
}

export function isDemoLoginEnabled(): boolean {
  const val = (env.DEMO_LOGIN_ENABLED || 'true').trim().toLowerCase();
  return val !== 'false' && val !== '0' && val !== 'no';
}

const defaultBaseDir = isServerless ? path.join(os.tmpdir(), 'certmailer') : process.cwd();
export const dataDir =
  isServerless && env.DATA_DIR === './data'
    ? path.join(defaultBaseDir, 'data')
    : path.resolve(env.DATA_DIR);
export const storageDir =
  isServerless && env.STORAGE_DIR === './storage'
    ? path.join(defaultBaseDir, 'storage')
    : path.resolve(env.STORAGE_DIR);
export const templatesDir = path.join(storageDir, 'templates');
export const certificatesDir = path.join(storageDir, 'certificates');
export const previewsDir = path.join(storageDir, 'previews');
