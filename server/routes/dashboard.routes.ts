import { Router, Response } from 'express';
import { db } from '../db/connection';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth';
import { getBatchSendSummary } from '../services/sendQueue.service';
import { getCombinedAnalytics, syncAndResetDailyQuota } from '../services/quota.service';

const router = Router();
router.use(requireAuth);

router.get('/combined', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const data = await getCombinedAnalytics(req.user!.id);
    return res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/', async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const userId = req.user!.id;
    await syncAndResetDailyQuota(userId);

    const totals = (await db
      .prepare(
        `
      SELECT
        COUNT(*) as totalRecipients,
        SUM(CASE WHEN r.email_status = 'SENT' THEN 1 ELSE 0 END) as sentRecipients,
        SUM(CASE WHEN r.email_status = 'FAILED' THEN 1 ELSE 0 END) as failedRecipients,
        SUM(CASE WHEN r.email_status = 'PENDING' THEN 1 ELSE 0 END) as pendingRecipients,
        SUM(CASE WHEN r.skipped = 1 THEN 1 ELSE 0 END) as skippedRecipients,
        SUM(CASE WHEN r.cert_status = 'GENERATED' THEN 1 ELSE 0 END) as generatedCertificates
      FROM recipient r
      JOIN batch b ON r.batch_id = b.id
      WHERE b.user_id = ?
    `
      )
      .get(userId)) as any;

    const batches = ((await db
      .prepare(
        `
      SELECT * FROM batch
      WHERE user_id = ?
      ORDER BY created_at DESC
    `
      )
      .all(userId)) || []) as any[];

    const batchesWithSummary = await Promise.all(
      batches.map(async (b) => {
        const summary = await getBatchSendSummary(b.id);
        return { ...b, summary };
      })
    );

    const recentFailures = await db
      .prepare(
        `
      SELECT r.*, b.name as batch_name
      FROM recipient r
      JOIN batch b ON r.batch_id = b.id
      WHERE b.user_id = ? AND (r.email_status = 'FAILED' OR r.cert_status = 'FAILED')
      ORDER BY r.updated_at DESC
      LIMIT 20
    `
      )
      .all(userId);

    const emailAccount = await db
      .prepare(
        `
      SELECT id, from_email, from_name, is_verified, daily_quota, sent_today
      FROM email_account
      WHERE user_id = ?
      LIMIT 1
    `
      )
      .get(userId);

    return res.json({
      metrics: {
        totalRecipients: Number(totals?.totalRecipients || totals?.totalrecipients || 0),
        sentRecipients: Number(totals?.sentRecipients || totals?.sentrecipients || 0),
        failedRecipients: Number(totals?.failedRecipients || totals?.failedrecipients || 0),
        pendingRecipients: Number(totals?.pendingRecipients || totals?.pendingrecipients || 0),
        skippedRecipients: Number(totals?.skippedRecipients || totals?.skippedrecipients || 0),
        generatedCertificates: Number(totals?.generatedCertificates || totals?.generatedcertificates || 0),
      },
      recentBatches: batchesWithSummary,
      recentFailures,
      emailAccount,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
