import { Router, Response } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { db } from '../db/connection';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../lib/errors';
import { getBatchSendSummary } from '../services/sendQueue.service';

const router = Router();
router.use(requireAuth);

const createBatchSchema = z.object({
  name: z.string().min(1).max(200),
  eventName: z.string().optional(),
});

const updateBatchSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  eventName: z.string().optional(),
  status: z.string().optional(),
});

router.post('/', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const body = createBatchSchema.parse(req.body);
    const id = crypto.randomUUID();
    const userId = req.user!.id;

    const emailAccount = (await db
      .prepare('SELECT id FROM email_account WHERE user_id = ? LIMIT 1')
      .get(userId)) as any;

    await db
      .prepare(
        `
      INSERT INTO batch (id, user_id, name, event_name, email_account_id, status)
      VALUES (?, ?, ?, ?, ?, 'DRAFT')
    `
      )
      .run(id, userId, body.name, body.eventName || null, emailAccount ? emailAccount.id : null);

    const batch = await db.prepare('SELECT * FROM batch WHERE id = ? AND user_id = ?').get(id, userId);
    return res.status(201).json(batch);
  } catch (err) {
    next(err);
  }
});

router.get('/', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const userId = req.user!.id;
    const batches = ((await db
      .prepare('SELECT * FROM batch WHERE user_id = ? ORDER BY created_at DESC')
      .all(userId)) || []) as any[];
    const result = await Promise.all(
      batches.map(async (b) => {
        const summary = await getBatchSendSummary(b.id);
        return { ...b, summary };
      })
    );
    return res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const userId = req.user!.id;
    const batch = (await db
      .prepare('SELECT * FROM batch WHERE id = ? AND user_id = ?')
      .get(req.params.id, userId)) as any;
    if (!batch) {
      throw new AppError('NOT_FOUND', 'Batch not found', 404);
    }
    const template = await db.prepare('SELECT * FROM template WHERE batch_id = ?').get(req.params.id);
    const summary = await getBatchSendSummary(req.params.id);
    return res.json({ ...batch, template, summary });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const userId = req.user!.id;
    const body = updateBatchSchema.parse(req.body);
    const batch = await db.prepare('SELECT * FROM batch WHERE id = ? AND user_id = ?').get(req.params.id, userId);
    if (!batch) {
      throw new AppError('NOT_FOUND', 'Batch not found', 404);
    }

    if (body.name !== undefined) {
      await db
        .prepare("UPDATE batch SET name = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?")
        .run(body.name, req.params.id, userId);
    }
    if (body.eventName !== undefined) {
      await db
        .prepare("UPDATE batch SET event_name = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?")
        .run(body.eventName, req.params.id, userId);
    }
    if (body.status !== undefined) {
      await db
        .prepare("UPDATE batch SET status = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?")
        .run(body.status, req.params.id, userId);
    }

    const updated = await db.prepare('SELECT * FROM batch WHERE id = ? AND user_id = ?').get(req.params.id, userId);
    return res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const userId = req.user!.id;
    const batch = await db.prepare('SELECT * FROM batch WHERE id = ? AND user_id = ?').get(req.params.id, userId);
    if (!batch) {
      throw new AppError('NOT_FOUND', 'Batch not found', 404);
    }

    await db.prepare('DELETE FROM batch WHERE id = ? AND user_id = ?').run(req.params.id, userId);
    return res.json({ success: true, message: 'Batch deleted' });
  } catch (err) {
    next(err);
  }
});

export default router;
