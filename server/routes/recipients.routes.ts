import { Router, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import { db } from '../db/connection';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth';
import { uploadSpreadsheet } from '../middleware/upload';
import { parseSpreadsheetUpload, commitSpreadsheetRecipients } from '../services/spreadsheet.service';
import { AppError } from '../lib/errors';

const router = Router();
router.use(requireAuth);

router.post('/batches/:id/recipients/upload', uploadSpreadsheet.single('file'), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    if (!req.file) {
      throw new AppError('SPREADSHEET_PARSE_FAILED', 'No spreadsheet file provided', 400);
    }
    const batchId = req.params.id;
    const batch = await db.prepare('SELECT id FROM batch WHERE id = ? AND user_id = ?').get(batchId, req.user!.id);
    if (!batch) {
      throw new AppError('NOT_FOUND', 'Batch not found', 404);
    }

    const parsed = await parseSpreadsheetUpload(req.file.path, req.file.originalname);

    try {
      fs.unlinkSync(req.file.path);
    } catch {}

    return res.json(parsed);
  } catch (err) {
    next(err);
  }
});

router.post('/batches/:id/recipients/commit', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const { uploadToken, sheetName, nameColumn, emailColumn, skipInvalid } = req.body;
    const batch = await db.prepare('SELECT id FROM batch WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id);
    if (!batch) {
      throw new AppError('NOT_FOUND', 'Batch not found', 404);
    }
    if (!uploadToken || !sheetName || !nameColumn || !emailColumn) {
      throw new AppError('VALIDATION_FAILED', 'Missing required commit parameters', 400);
    }

    const result = await commitSpreadsheetRecipients(
      req.params.id,
      uploadToken,
      sheetName,
      nameColumn,
      emailColumn,
      Boolean(skipInvalid)
    );

    return res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
});

router.post('/batches/:id/recipients', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const { name, email, extraFields } = req.body;
    if (!name || !email) {
      throw new AppError('VALIDATION_FAILED', 'Name and email are required', 400);
    }
    const batch = await db.prepare('SELECT id FROM batch WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id);
    if (!batch) {
      throw new AppError('NOT_FOUND', 'Batch not found', 404);
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(String(email).trim())) {
      throw new AppError('VALIDATION_FAILED', 'Invalid email address format', 400);
    }

    const maxRow = (await db.prepare('SELECT MAX(row_index) as "maxRow" FROM recipient WHERE batch_id = ?').get(req.params.id)) as any;
    const nextRowIndex = Number(maxRow?.maxRow || 0) + 1;

    const id = crypto.randomUUID();
    const emailTrimmed = String(email).trim();
    const emailNormalized = emailTrimmed.toLowerCase();

    await db
      .prepare(
        `
      INSERT INTO recipient (id, batch_id, row_index, name, email, email_normalized, extra_fields)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `
      )
      .run(id, req.params.id, nextRowIndex, String(name).trim(), emailTrimmed, emailNormalized, JSON.stringify(extraFields || {}));

    const created = await db.prepare('SELECT * FROM recipient WHERE id = ?').get(id);
    return res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.get('/batches/:id/recipients', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const batch = await db.prepare('SELECT id FROM batch WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id);
    if (!batch) {
      throw new AppError('NOT_FOUND', 'Batch not found', 404);
    }
    const recipients = await db
      .prepare(
        `
      SELECT * FROM recipient
      WHERE batch_id = ?
      ORDER BY row_index ASC
    `
      )
      .all(req.params.id);

    return res.json(recipients);
  } catch (err) {
    next(err);
  }
});

router.patch('/batches/:id/recipients/:rid', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const batch = await db.prepare('SELECT id FROM batch WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id);
    if (!batch) {
      throw new AppError('NOT_FOUND', 'Batch not found', 404);
    }
    const { name, email, skipped, skipReason } = req.body;
    const recipient = await db.prepare('SELECT * FROM recipient WHERE id = ? AND batch_id = ?').get(req.params.rid, req.params.id);

    if (!recipient) {
      throw new AppError('NOT_FOUND', 'Recipient not found', 404);
    }

    if (name !== undefined) {
      await db.prepare("UPDATE recipient SET name = ?, updated_at = datetime('now') WHERE id = ?").run(name, req.params.rid);
    }
    if (email !== undefined) {
      const emailNormalized = String(email).toLowerCase();
      await db
        .prepare("UPDATE recipient SET email = ?, email_normalized = ?, updated_at = datetime('now') WHERE id = ?")
        .run(email, emailNormalized, req.params.rid);
    }
    if (skipped !== undefined) {
      await db
        .prepare("UPDATE recipient SET skipped = ?, skip_reason = ?, updated_at = datetime('now') WHERE id = ?")
        .run(skipped ? 1 : 0, skipReason || null, req.params.rid);
    }

    const updated = await db.prepare('SELECT * FROM recipient WHERE id = ?').get(req.params.rid);
    return res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete('/batches/:id/recipients/:rid', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const batch = await db.prepare('SELECT id FROM batch WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id);
    if (!batch) {
      throw new AppError('NOT_FOUND', 'Batch not found', 404);
    }
    await db.prepare('DELETE FROM recipient WHERE id = ? AND batch_id = ?').run(req.params.rid, req.params.id);
    return res.json({ success: true, message: 'Recipient deleted' });
  } catch (err) {
    next(err);
  }
});

export default router;
