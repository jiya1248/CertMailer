import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { db } from '../db/connection';
import { env } from '../config/env';
import { AppError } from '../lib/errors';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth';

const router = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post('/login', async (req, res, next) => {
  try {
    const body = loginSchema.parse(req.body);
    const user = (await db.prepare('SELECT * FROM users WHERE email = ?').get(body.email.toLowerCase())) as any;

    if (!user || !bcrypt.compareSync(body.password, user.password_hash)) {
      throw new AppError('UNAUTHORIZED', 'Invalid email or password', 401);
    }

    const payload = { id: user.id, email: user.email, name: user.name };
    const token = jwt.sign(payload, env.JWT_SECRET, { expiresIn: '7d' });

    res.cookie('certmailer_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return res.json({
      user: { id: user.id, email: user.email, name: user.name },
      token,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (req, res) => {
  res.clearCookie('certmailer_token');
  return res.json({ success: true, message: 'Logged out successfully' });
});

router.get('/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  return res.json({ user: req.user });
});

export default router;
