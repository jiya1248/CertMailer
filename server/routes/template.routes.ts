import { Router, Response } from 'express';
import fs from 'fs';
import { db } from '../db/connection';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth';
import { uploadTemplate } from '../middleware/upload';
import { processAndSaveTemplate } from '../services/template.service';
import { getFontFilePath } from '../services/certificate.service';
import { storageService } from '../services/storage.service';
import { AppError } from '../lib/errors';

const router = Router();

// Font endpoints (public or authenticated)
router.get('/fonts', (req, res) => {
  const fonts = [
    { id: 'roboto', name: 'Roboto', category: 'sans-serif' },
    { id: 'open-sans', name: 'Open Sans', category: 'sans-serif' },
    { id: 'montserrat', name: 'Montserrat', category: 'sans-serif' },
    { id: 'playfair-display', name: 'Playfair Display', category: 'serif' },
    { id: 'great-vibes', name: 'Great Vibes', category: 'cursive' },
    { id: 'lato', name: 'Lato', category: 'sans-serif' },
    { id: 'eb-garamond', name: 'EB Garamond', category: 'serif' },
    { id: 'cinzel', name: 'Cinzel', category: 'serif' },
  ];
  return res.json(fonts);
});

router.get('/fonts/:id/file', (req, res) => {
  const fontPath = getFontFilePath(req.params.id);
  if (!fs.existsSync(fontPath)) {
    return res.status(404).send('Font file not found');
  }
  res.setHeader('Content-Type', 'font/ttf');
  return res.send(fs.readFileSync(fontPath));
});

router.use(requireAuth);

router.post('/batches/:id/template', uploadTemplate.single('file'), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    if (!req.file) {
      throw new AppError('TEMPLATE_INVALID', 'No template file provided in request', 400);
    }
    const batchId = req.params.id;
    const batch = await db.prepare('SELECT id FROM batch WHERE id = ? AND user_id = ?').get(batchId, req.user!.id);
    if (!batch) {
      throw new AppError('NOT_FOUND', 'Batch not found', 404);
    }

    const templateRecord = await processAndSaveTemplate(
      batchId,
      req.file.path,
      req.file.originalname,
      req.file.mimetype
    );

    // Clean up temporary upload file
    try {
      fs.unlinkSync(req.file.path);
    } catch {}

    return res.status(201).json(templateRecord);
  } catch (err) {
    next(err);
  }
});

router.get('/batches/:id/template/preview.png', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const batch = await db.prepare('SELECT id FROM batch WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id);
    if (!batch) {
      throw new AppError('NOT_FOUND', 'Batch not found', 404);
    }
    const template = (await db.prepare('SELECT preview_path FROM template WHERE batch_id = ?').get(req.params.id)) as any;
    if (!template || !(await storageService.exists(template.preview_path))) {
      throw new AppError('NOT_FOUND', 'Template preview not found', 404);
    }
    const buffer = await storageService.getObjectBuffer(template.preview_path);
    res.setHeader('Content-Type', 'image/png');
    return res.send(buffer);
  } catch (err) {
    next(err);
  }
});

router.patch('/batches/:id/template', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const batch = await db.prepare('SELECT id FROM batch WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id);
    if (!batch) {
      throw new AppError('NOT_FOUND', 'Batch not found', 404);
    }
    const pageIndex = Number(req.body.pageIndex || 0);
    const template = (await db.prepare('SELECT * FROM template WHERE batch_id = ?').get(req.params.id)) as any;
    if (!template) {
      throw new AppError('NOT_FOUND', 'Template not found', 404);
    }

    if (template.kind === 'PDF') {
      await processAndSaveTemplate(req.params.id, template.storage_path, template.original_name, template.mime_type, pageIndex);
    } else {
      await db.prepare('UPDATE template SET page_index = ? WHERE batch_id = ?').run(pageIndex, req.params.id);
    }

    const updated = await db.prepare('SELECT * FROM template WHERE batch_id = ?').get(req.params.id);
    return res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete('/batches/:id/template', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const batch = await db.prepare('SELECT id FROM batch WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id);
    if (!batch) {
      throw new AppError('NOT_FOUND', 'Batch not found', 404);
    }
    await db.prepare('DELETE FROM template WHERE batch_id = ?').run(req.params.id);
    await db.prepare('UPDATE batch SET template_id = NULL, name_box = NULL WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
    return res.json({ success: true, message: 'Template removed' });
  } catch (err) {
    next(err);
  }
});

router.put('/batches/:id/name-box', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const batch = await db.prepare('SELECT id FROM batch WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id);
    if (!batch) {
      throw new AppError('NOT_FOUND', 'Batch not found', 404);
    }

    const nameBoxConfig = req.body;
    if (!nameBoxConfig || typeof nameBoxConfig.x !== 'number') {
      throw new AppError('VALIDATION_FAILED', 'Invalid NameBoxConfig payload', 400);
    }

    const nameBoxJson = JSON.stringify(nameBoxConfig);
    await db.prepare("UPDATE batch SET name_box = ?, updated_at = datetime('now') WHERE id = ?").run(nameBoxJson, req.params.id);

    return res.json({ success: true, nameBox: nameBoxConfig });
  } catch (err) {
    next(err);
  }
});

export default router;
