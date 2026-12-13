import { Router, Response } from 'express';
import fs from 'fs';
import { db } from '../db/connection';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth';
import { storageService } from '../services/storage.service';
import {
  generateSingleCertificatePdf,
  generateSinglePreviewPng,
  generateAndSaveRecipientCertificate,
} from '../services/certificate.service';
import { enqueueBatchCertificatesGeneration } from '../services/sendQueue.service';
import { streamBatchCertificatesZip } from '../services/zip.service';
import { AppError } from '../lib/errors';

const router = Router();
router.use(requireAuth);

router.post('/batches/:id/preview', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const { sampleName } = req.body;
    const batch = (await db.prepare('SELECT name_box FROM batch WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id)) as any;
    if (!batch || !batch.name_box) {
      throw new AppError('NO_NAME_BOX', 'Name box position is not configured', 400);
    }
    const nameBox = JSON.parse(batch.name_box);

    const pdfBytes = await generateSingleCertificatePdf(req.params.id, sampleName || 'Jane Doe', nameBox);
    res.setHeader('Content-Type', 'application/pdf');
    return res.send(Buffer.from(pdfBytes));
  } catch (err) {
    next(err);
  }
});

router.post('/batches/:id/preview.png', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const batch = await db.prepare('SELECT id FROM batch WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id);
    if (!batch) {
      throw new AppError('NOT_FOUND', 'Batch not found', 404);
    }
    const { sampleName } = req.body;
    const pngBuffer = await generateSinglePreviewPng(req.params.id, sampleName || 'Jane Doe');
    res.setHeader('Content-Type', 'image/png');
    return res.send(pngBuffer);
  } catch (err) {
    next(err);
  }
});

router.post('/batches/:id/certificates/generate', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const batch = await db.prepare('SELECT id FROM batch WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id);
    if (!batch) {
      throw new AppError('NOT_FOUND', 'Batch not found', 404);
    }
    const result = await enqueueBatchCertificatesGeneration(req.params.id);
    return res.json({ success: true, message: 'Certificate generation queued', count: result.count });
  } catch (err) {
    next(err);
  }
});

router.get('/batches/:id/certificates/status', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const batch = await db.prepare('SELECT id FROM batch WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id);
    if (!batch) {
      throw new AppError('NOT_FOUND', 'Batch not found', 404);
    }
    const summary = (await db.prepare(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN cert_status = 'GENERATED' THEN 1 ELSE 0 END) as generated,
        SUM(CASE WHEN cert_status = 'PENDING' THEN 1 ELSE 0 END) as pending,
        SUM(CASE WHEN cert_status = 'FAILED' THEN 1 ELSE 0 END) as failed
      FROM recipient
      WHERE batch_id = ?
    `).get(req.params.id)) as any;

    return res.json({
      total: Number(summary?.total || 0),
      generated: Number(summary?.generated || 0),
      pending: Number(summary?.pending || 0),
      failed: Number(summary?.failed || 0),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/recipients/:rid/certificate', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const recipient = (await db
      .prepare(
        `
      SELECT r.cert_path, r.cert_filename, r.cert_status
      FROM recipient r
      JOIN batch b ON r.batch_id = b.id
      WHERE r.id = ? AND b.user_id = ?
    `
      )
      .get(req.params.rid, req.user!.id)) as any;
    if (!recipient || recipient.cert_status !== 'GENERATED' || !recipient.cert_path) {
      throw new AppError('NOT_FOUND', 'Certificate PDF not found or not yet generated', 404);
    }

    const certBuffer = await storageService.getObjectBuffer(recipient.cert_path);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${recipient.cert_filename || 'certificate.pdf'}"`);
    return res.send(certBuffer);
  } catch (err) {
    next(err);
  }
});

router.get('/batches/:id/certificates/zip', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const batch = await db.prepare('SELECT id FROM batch WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id);
    if (!batch) {
      throw new AppError('NOT_FOUND', 'Batch not found', 404);
    }
    await streamBatchCertificatesZip(req.params.id, res);
  } catch (err) {
    next(err);
  }
});

router.post('/batches/:id/certificates/retry', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const batch = await db.prepare('SELECT id FROM batch WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id);
    if (!batch) {
      throw new AppError('NOT_FOUND', 'Batch not found', 404);
    }
    await db.prepare("UPDATE recipient SET cert_status = 'PENDING' WHERE batch_id = ? AND cert_status = 'FAILED'").run(req.params.id);
    const result = await enqueueBatchCertificatesGeneration(req.params.id);
    return res.json({ success: true, count: result.count });
  } catch (err) {
    next(err);
  }
});

export default router;
