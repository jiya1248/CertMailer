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

    const emailAccount = (await db.prepare('SELECT id FROM email_account LIMIT 1').get()) as any;

    await db.prepare(`
      INSERT INTO batch (id, name, event_name, email_account_id, status)
      VALUES (?, ?, ?, ?, 'DRAFT')
    `).run(id, body.name, body.eventName || null, emailAccount ? emailAccount.id : null);

    const batch = await db.prepare('SELECT * FROM batch WHERE id = ?').get(id);
    return res.status(201).json(batch);
  } catch (err) {
    next(err);
  }
});

router.get('/', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const batches = ((await db.prepare('SELECT * FROM batch ORDER BY created_at DESC').all()) || []) as any[];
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
    const batch = (await db.prepare('SELECT * FROM batch WHERE id = ?').get(req.params.id)) as any;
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
    const body = updateBatchSchema.parse(req.body);
    const batch = await db.prepare('SELECT * FROM batch WHERE id = ?').get(req.params.id);
    if (!batch) {
      throw new AppError('NOT_FOUND', 'Batch not found', 404);
    }

    if (body.name !== undefined) {
      await db.prepare('UPDATE batch SET name = ?, updated_at = datetime("now") WHERE id = ?').run(body.name, req.params.id);
    }
    if (body.eventName !== undefined) {
      await db.prepare('UPDATE batch SET event_name = ?, updated_at = datetime("now") WHERE id = ?').run(body.eventName, req.params.id);
    }
    if (body.status !== undefined) {
      await db.prepare('UPDATE batch SET status = ?, updated_at = datetime("now") WHERE id = ?').run(body.status, req.params.id);
    }

    const updated = await db.prepare('SELECT * FROM batch WHERE id = ?').get(req.params.id);
    return res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const batch = await db.prepare('SELECT * FROM batch WHERE id = ?').get(req.params.id);
    if (!batch) {
      throw new AppError('NOT_FOUND', 'Batch not found', 404);
    }

    await db.prepare('DELETE FROM batch WHERE id = ?').run(req.params.id);
    return res.json({ success: true, message: 'Batch deleted' });
  } catch (err) {
    next(err);
  }
});

export default router;
