import { Router, Response } from 'express';
import { db } from '../db/connection';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth';
import { interpolateEmailTemplate } from '../services/emailTemplate.service';
import { AppError } from '../lib/errors';

const router = Router();
router.use(requireAuth);

router.put('/batches/:id/email-template', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const { subject, bodyText, customVars } = req.body;
    const batch = await db.prepare('SELECT id FROM batch WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id);
    if (!batch) {
      throw new AppError('NOT_FOUND', 'Batch not found', 404);
    }

    const customVarsJson = typeof customVars === 'object' ? JSON.stringify(customVars) : '{}';

    await db
      .prepare(
        `
      UPDATE batch
      SET email_subject = ?, email_body_text = ?, custom_vars = ?, updated_at = datetime('now')
      WHERE id = ?
    `
      )
      .run(subject || '', bodyText || '', customVarsJson, req.params.id);

    return res.json({ success: true, subject, bodyText, customVars });
  } catch (err) {
    next(err);
  }
});

router.post('/batches/:id/email-template/render', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const { recipientId } = req.body;
    const batch = (await db.prepare('SELECT * FROM batch WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id)) as any;
    if (!batch) {
      throw new AppError('NOT_FOUND', 'Batch not found', 404);
    }

    let recipient = recipientId
      ? ((await db.prepare('SELECT * FROM recipient WHERE id = ? AND batch_id = ?').get(recipientId, req.params.id)) as any)
      : ((await db.prepare('SELECT * FROM recipient WHERE batch_id = ? ORDER BY row_index ASC LIMIT 1').get(req.params.id)) as any);

    if (!recipient) {
      recipient = {
        name: 'Jane Doe',
        email: 'jane.doe@example.com',
        extra_fields: '{}',
      };
    }

    const extraFields = recipient.extra_fields ? JSON.parse(recipient.extra_fields) : {};
    const customVars = batch.custom_vars ? JSON.parse(batch.custom_vars) : {};

    const subject = interpolateEmailTemplate(batch.email_subject || 'Your Certificate', {
      name: recipient.name,
      email: recipient.email,
      eventName: batch.event_name,
      batchName: batch.name,
      extraFields,
      customVars,
    });

    const bodyText = interpolateEmailTemplate(batch.email_body_text || 'Please find your certificate attached.', {
      name: recipient.name,
      email: recipient.email,
      eventName: batch.event_name,
      batchName: batch.name,
      extraFields,
      customVars,
    });

    return res.json({ recipient, subject, bodyText });
  } catch (err) {
    next(err);
  }
});

export default router;
