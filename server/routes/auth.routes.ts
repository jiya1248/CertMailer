import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { db } from '../db/connection';
import { env, isServerless, isSignupAllowed, isDemoLoginEnabled } from '../config/env';
import { AppError } from '../lib/errors';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth';
import { isSystemEmailConfigured, resolveAppOrigin, sendSystemEmail } from '../services/systemEmail.service';

const router = Router();

const COOKIE_NAME = 'certmailer_token';

function setAuthCookie(res: Response, token: string) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production' || isServerless,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(100),
    email: z.string().trim().email('Please enter a valid email address'),
    password: z.string().min(8, 'Password must be at least 8 characters').max(128),
    confirmPassword: z.string().optional(),
  })
  .refine((data) => data.confirmPassword === undefined || data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
});

const resetPasswordSchema = z
  .object({
    token: z.string().min(10, 'Invalid or missing reset token'),
    password: z.string().min(8, 'Password must be at least 8 characters').max(128),
    confirmPassword: z.string().optional(),
  })
  .refine((data) => data.confirmPassword === undefined || data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
    confirmPassword: z.string().optional(),
  })
  .refine((data) => data.confirmPassword === undefined || data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

router.get('/config', (_req: Request, res: Response) => {
  const demoEnabled = isDemoLoginEnabled();
  return res.json({
    allowSignup: isSignupAllowed(),
    demoAccount: demoEnabled
      ? {
          enabled: true,
          email: env.DEMO_EMAIL,
          password: env.DEMO_PASSWORD,
          name: env.DEMO_NAME,
        }
      : { enabled: false },
  });
});

router.post('/register', async (req: Request, res: Response, next) => {
  try {
    if (!isSignupAllowed()) {
      throw new AppError(
        'FORBIDDEN',
        'Public registration is disabled on this site. Please sign in with the demo credentials or an existing account.',
        403
      );
    }

    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError('VALIDATION_FAILED', parsed.error.issues[0]?.message || 'Invalid registration data', 400);
    }

    const { name, email, password } = parsed.data;
    const normalizedEmail = email.toLowerCase();

    const existing = (await db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail)) as any;
    if (existing) {
      throw new AppError('CONFLICT', 'An account with this email already exists', 409);
    }

    const id = crypto.randomUUID();
    const passwordHash = bcrypt.hashSync(password, 12);
    const canSendSystemEmail = isSystemEmailConfigured();

    let verificationTokenHash: string | null = null;
    let verificationExpires: string | null = null;
    let rawVerificationToken = '';

    if (canSendSystemEmail) {
      rawVerificationToken = crypto.randomBytes(32).toString('hex');
      verificationTokenHash = hashToken(rawVerificationToken);
      verificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    }

    const emailVerified = canSendSystemEmail ? 0 : 1;

    await db
      .prepare(
        `
      INSERT INTO users (
        id, email, password_hash, name, email_verified,
        verification_token, verification_token_expires
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `
      )
      .run(id, normalizedEmail, passwordHash, name, emailVerified, verificationTokenHash, verificationExpires);

    let verificationEmailSent = false;
    if (canSendSystemEmail && rawVerificationToken) {
      const origin = resolveAppOrigin(req);
      const verifyUrl = `${origin}/?verify_token=${rawVerificationToken}`;
      try {
        verificationEmailSent = await sendSystemEmail(
          normalizedEmail,
          'Verify your CertMailer account',
          `Hello ${name},\n\nWelcome to CertMailer! Please verify your email address by opening the link below:\n\n${verifyUrl}\n\nThis link expires in 24 hours.`
        );
      } catch (err) {
        console.error('Failed to send verification email:', err);
      }
    }

    const payload = { id, email: normalizedEmail, name };
    const token = jwt.sign(payload, env.JWT_SECRET, { expiresIn: '7d' });
    setAuthCookie(res, token);

    return res.status(201).json({
      user: {
        id,
        email: normalizedEmail,
        name,
        emailVerified: Boolean(emailVerified),
      },
      token,
      verificationEmailSent,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req: Request, res: Response, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError('VALIDATION_FAILED', parsed.error.issues[0]?.message || 'Invalid credentials', 400);
    }

    const body = parsed.data;
    const user = (await db.prepare('SELECT * FROM users WHERE email = ?').get(body.email.toLowerCase())) as any;

    if (!user || !bcrypt.compareSync(body.password, user.password_hash)) {
      throw new AppError('UNAUTHORIZED', 'Invalid email or password', 401);
    }

    const payload = { id: user.id, email: user.email, name: user.name };
    const token = jwt.sign(payload, env.JWT_SECRET, { expiresIn: '7d' });

    setAuthCookie(res, token);

    return res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        emailVerified: Boolean(user.email_verified),
      },
      token,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/verify-email', async (req: Request, res: Response, next) => {
  try {
    const token = String(req.body?.token || req.query?.token || '').trim();
    if (!token) {
      throw new AppError('VALIDATION_FAILED', 'Verification token is required', 400);
    }

    const tokenHash = hashToken(token);
    const user = (await db
      .prepare('SELECT id, email, name, verification_token_expires FROM users WHERE verification_token = ?')
      .get(tokenHash)) as any;

    if (!user) {
      throw new AppError('VALIDATION_FAILED', 'Invalid or already used verification token', 400);
    }

    if (user.verification_token_expires && new Date(user.verification_token_expires).getTime() < Date.now()) {
      throw new AppError('VALIDATION_FAILED', 'Verification link has expired. Please request a new one.', 400);
    }

    await db
      .prepare(
        `
      UPDATE users
      SET email_verified = 1, verification_token = NULL, verification_token_expires = NULL, updated_at = datetime('now')
      WHERE id = ?
    `
      )
      .run(user.id);

    return res.json({ success: true, message: 'Email address verified successfully!' });
  } catch (err) {
    next(err);
  }
});

router.post('/resend-verification', requireAuth, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const user = (await db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id)) as any;
    if (!user) {
      throw new AppError('NOT_FOUND', 'User not found', 404);
    }
    if (user.email_verified) {
      return res.json({ success: true, message: 'Your email is already verified.' });
    }
    if (!isSystemEmailConfigured()) {
      await db.prepare("UPDATE users SET email_verified = 1, updated_at = datetime('now') WHERE id = ?").run(user.id);
      return res.json({ success: true, message: 'Account verified.' });
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    await db
      .prepare(
        `
      UPDATE users
      SET verification_token = ?, verification_token_expires = ?, updated_at = datetime('now')
      WHERE id = ?
    `
      )
      .run(tokenHash, expiresAt, user.id);

    const origin = resolveAppOrigin(req);
    const verifyUrl = `${origin}/?verify_token=${rawToken}`;
    await sendSystemEmail(
      user.email,
      'Verify your CertMailer account',
      `Hello ${user.name},\n\nPlease verify your email address using this link:\n\n${verifyUrl}\n\nThis link expires in 24 hours.`
    );

    return res.json({ success: true, message: 'Verification email sent.' });
  } catch (err) {
    next(err);
  }
});

router.post('/forgot-password', async (req: Request, res: Response, next) => {
  try {
    const parsed = forgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError('VALIDATION_FAILED', parsed.error.issues[0]?.message || 'Invalid email address', 400);
    }

    const normalizedEmail = parsed.data.email.toLowerCase();
    if (isDemoLoginEnabled() && normalizedEmail === env.DEMO_EMAIL.toLowerCase()) {
      throw new AppError('FORBIDDEN', 'Password reset is disabled for the shared demo visitor account.', 403);
    }
    const user = (await db.prepare('SELECT id, email, name FROM users WHERE email = ?').get(normalizedEmail)) as any;

    const genericMessage = 'If an account exists for that email, password reset instructions have been sent.';

    if (!user) {
      return res.json({ success: true, message: genericMessage, emailSent: false });
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();

    await db
      .prepare(
        `
      UPDATE users
      SET reset_token = ?, reset_token_expires = ?, updated_at = datetime('now')
      WHERE id = ?
    `
      )
      .run(tokenHash, expiresAt, user.id);

    const origin = resolveAppOrigin(req);
    const resetUrl = `${origin}/?reset_token=${rawToken}`;
    let emailSent = false;

    if (isSystemEmailConfigured()) {
      try {
        emailSent = await sendSystemEmail(
          user.email,
          'Reset your CertMailer password',
          `Hello ${user.name},\n\nYou requested a password reset. Open the link below to choose a new password (valid for 1 hour):\n\n${resetUrl}\n\nIf you did not request this, you can safely ignore this email.`
        );
      } catch (err) {
        console.error('Failed to send reset password email:', err);
      }
    }

    return res.json({
      success: true,
      message: emailSent
        ? genericMessage
        : 'Password reset token generated. System SMTP is not configured on this server; contact your administrator or configure SYSTEM_SMTP_USER/SYSTEM_SMTP_PASS to email reset links automatically.',
      emailSent,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/reset-password', async (req: Request, res: Response, next) => {
  try {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError('VALIDATION_FAILED', parsed.error.issues[0]?.message || 'Invalid reset request', 400);
    }

    const { token, password } = parsed.data;
    const tokenHash = hashToken(token);

    const user = (await db
      .prepare('SELECT id, reset_token_expires FROM users WHERE reset_token = ?')
      .get(tokenHash)) as any;

    if (!user) {
      throw new AppError('VALIDATION_FAILED', 'Invalid or expired password reset link', 400);
    }

    if (!user.reset_token_expires || new Date(user.reset_token_expires).getTime() < Date.now()) {
      throw new AppError('VALIDATION_FAILED', 'Password reset link has expired. Please request a new one.', 400);
    }

    const newHash = bcrypt.hashSync(password, 12);
    await db
      .prepare(
        `
      UPDATE users
      SET password_hash = ?, reset_token = NULL, reset_token_expires = NULL, updated_at = datetime('now')
      WHERE id = ?
    `
      )
      .run(newHash, user.id);

    return res.json({ success: true, message: 'Password updated successfully! You can now sign in.' });
  } catch (err) {
    next(err);
  }
});

router.post('/change-password', requireAuth, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError('VALIDATION_FAILED', parsed.error.issues[0]?.message || 'Invalid password input', 400);
    }

    const user = (await db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id)) as any;
    if (isDemoLoginEnabled() && user?.email?.toLowerCase() === env.DEMO_EMAIL.toLowerCase()) {
      throw new AppError('FORBIDDEN', 'Password changes are disabled for the shared demo visitor account.', 403);
    }
    if (!user || !bcrypt.compareSync(parsed.data.currentPassword, user.password_hash)) {
      throw new AppError('UNAUTHORIZED', 'Current password is incorrect', 401);
    }

    const newHash = bcrypt.hashSync(parsed.data.newPassword, 12);
    await db
      .prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?")
      .run(newHash, user.id);

    return res.json({ success: true, message: 'Password changed successfully.' });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (req, res) => {
  res.clearCookie(COOKIE_NAME);
  return res.json({ success: true, message: 'Logged out successfully' });
});

router.get('/me', requireAuth, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const user = (await db
      .prepare('SELECT id, email, name, email_verified, created_at FROM users WHERE id = ?')
      .get(req.user!.id)) as any;

    if (!user) {
      res.clearCookie(COOKIE_NAME);
      throw new AppError('UNAUTHORIZED', 'User session no longer exists', 401);
    }

    return res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        emailVerified: Boolean(user.email_verified),
        createdAt: user.created_at,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
