import fs from 'fs';
import path from 'path';
import pLimit from 'p-limit';
import { EventEmitter } from 'events';
import { db } from '../db/connection';
import { env, isServerless, isVercel } from '../config/env';
import { sendMailMessage, EmailAccountConfig } from './mailer.service';
import { interpolateEmailTemplate } from './emailTemplate.service';
import { AppError } from '../lib/errors';

export const sendProgressEvents = new EventEmitter();

const concurrency = env.EMAIL_CONCURRENCY || 2;
const limit = pLimit(concurrency);

// Pause control flags per batch
const batchPauseFlags = new Map<string, boolean>();

export function isBatchPaused(batchId: string): boolean {
  return Boolean(batchPauseFlags.get(batchId));
}

export async function setBatchPaused(batchId: string, paused: boolean) {
  batchPauseFlags.set(batchId, paused);
  if (paused) {
    await db.prepare("UPDATE batch SET status = 'PAUSED', updated_at = datetime('now') WHERE id = ?").run(batchId);
  } else {
    await db.prepare("UPDATE batch SET status = 'SENDING', updated_at = datetime('now') WHERE id = ?").run(batchId);
  }
  await logSendEvent(batchId, null, 'INFO', paused ? 'Batch sending paused by operator' : 'Batch sending resumed by operator');
  await emitBatchProgress(batchId);
}

export async function logSendEvent(
  batchId: string,
  recipientId: string | null,
  level: 'INFO' | 'WARN' | 'ERROR',
  message: string,
  meta?: any
) {
  const logId = require('crypto').randomUUID();
  const action = level === 'ERROR' ? 'EMAIL_FAILED' : 'EMAIL_SENT';
  await db.prepare(`
    INSERT INTO send_log (id, batch_id, recipient_id, action, level, message, meta)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(logId, batchId, recipientId, action, level, message, meta ? JSON.stringify(meta) : null);
}

export async function emitBatchProgress(batchId: string) {
  const summary = await getBatchSendSummary(batchId);
  sendProgressEvents.emit(`progress:${batchId}`, summary);
}

export async function getBatchSendSummary(batchId: string) {
  const row = (await db.prepare(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN email_status = 'SENT' THEN 1 ELSE 0 END) as sent,
      SUM(CASE WHEN email_status = 'FAILED' THEN 1 ELSE 0 END) as failed,
      SUM(CASE WHEN email_status = 'PENDING' THEN 1 ELSE 0 END) as pending,
      SUM(CASE WHEN email_status = 'SENDING' THEN 1 ELSE 0 END) as sending,
      SUM(CASE WHEN skipped = 1 THEN 1 ELSE 0 END) as skipped,
      SUM(CASE WHEN cert_status = 'GENERATED' THEN 1 ELSE 0 END) as certsGenerated,
      SUM(CASE WHEN cert_status = 'PENDING' THEN 1 ELSE 0 END) as certsPending,
      SUM(CASE WHEN cert_status = 'FAILED' THEN 1 ELSE 0 END) as certsFailed
    FROM recipient
    WHERE batch_id = ?
  `).get(batchId)) as any;

  const batchRow = (await db.prepare('SELECT status FROM batch WHERE id = ?').get(batchId)) as any;
  const status = batchRow ? batchRow.status : 'DRAFT';
  const isPaused = isBatchPaused(batchId) || status === 'PAUSED' || status === 'QUOTA_EXCEEDED';

  return {
    batchId,
    status,
    total: row ? Number(row.total || 0) : 0,
    sent: row ? Number(row.sent || 0) : 0,
    failed: row ? Number(row.failed || 0) : 0,
    pending: row ? Number(row.pending || 0) : 0,
    sending: row ? Number(row.sending || 0) : 0,
    skipped: row ? Number(row.skipped || 0) : 0,
    certsGenerated: row ? Number(row.certsGenerated || 0) : 0,
    certsPending: row ? Number(row.certsPending || 0) : 0,
    certsFailed: row ? Number(row.certsFailed || 0) : 0,
    isPaused,
  };
}

/**
 * Process a single recipient send job with atomic DB updates and quota validation.
 */
export async function sendRecipientJob(batchId: string, recipientId: string, isManualResend = false): Promise<boolean> {
  if (isBatchPaused(batchId) && !isManualResend) {
    return false;
  }

  // Atomic DB Claim
  if (!isManualResend) {
    const claimResult = await db.prepare(`
      UPDATE recipient
      SET email_status = 'SENDING', updated_at = datetime('now')
      WHERE id = ? AND batch_id = ? AND email_status IN ('PENDING', 'FAILED')
    `).run(recipientId, batchId);
    
    if (claimResult.changes === 0) {
      return false;
    }
  } else {
    await db.prepare(`
      UPDATE recipient
      SET email_status = 'SENDING', updated_at = datetime('now')
      WHERE id = ? AND batch_id = ?
    `).run(recipientId, batchId);
  }

  await emitBatchProgress(batchId);

  // Read recipient & batch row fresh from DB
  const recipient = (await db.prepare('SELECT * FROM recipient WHERE id = ?').get(recipientId)) as any;
  const batch = (await db.prepare('SELECT * FROM batch WHERE id = ?').get(batchId)) as any;
  const userId = batch?.user_id;
  const { syncAndResetDailyQuota } = await import('./quota.service');
  if (userId) {
    await syncAndResetDailyQuota(userId);
  }

  const emailAccount = (userId
    ? await db.prepare('SELECT * FROM email_account WHERE user_id = ? AND is_verified = 1 LIMIT 1').get(userId)
    : await db.prepare('SELECT * FROM email_account WHERE is_verified = 1 LIMIT 1').get()) as EmailAccountConfig | undefined;

  if (!emailAccount) {
    await markRecipientFailed(recipientId, 'EMAIL_ACCOUNT_NOT_CONNECTED', 'Sender email account is not connected. Please connect Google Gmail or SMTP in Settings.');
    await logSendEvent(batchId, recipientId, 'ERROR', `Failed to send to ${recipient?.email}: Sender email account is not connected`);
    await emitBatchProgress(batchId);
    return false;
  }

  // Verify daily quota
  if (emailAccount.daily_quota && emailAccount.sent_today >= emailAccount.daily_quota) {
    await db.prepare("UPDATE batch SET status = 'QUOTA_EXCEEDED', updated_at = datetime('now') WHERE id = ?").run(batchId);
    await db.prepare("UPDATE recipient SET email_status = 'PENDING' WHERE id = ?").run(recipientId);
    await logSendEvent(batchId, recipientId, 'WARN', `Daily sending quota of ${emailAccount.daily_quota} reached for ${emailAccount.from_email}. Batch paused.`);
    await emitBatchProgress(batchId);
    return false;
  }

  // Cert path assertion
  if (recipient.cert_status !== 'GENERATED' || !recipient.cert_path) {
    await markRecipientFailed(recipientId, 'ATTACHMENT_MISMATCH', `Cert binding assertion failed. Path: ${recipient?.cert_path}`);
    await logSendEvent(batchId, recipientId, 'ERROR', `ATTACHMENT_MISMATCH for ${recipient?.name} (${recipient?.email})`);
    await emitBatchProgress(batchId);
    return false;
  }

  // Interpolate subject & body
  const extraFields = recipient.extra_fields ? JSON.parse(recipient.extra_fields) : {};
  const customVars = batch.custom_vars ? JSON.parse(batch.custom_vars) : {};

  const resolvedSubject = interpolateEmailTemplate(batch.email_subject || 'Your Certificate', {
    name: recipient.name,
    email: recipient.email,
    eventName: batch.event_name,
    batchName: batch.name,
    extraFields,
    customVars,
  });

  const resolvedBody = interpolateEmailTemplate(batch.email_body_text || 'Please find your certificate attached.', {
    name: recipient.name,
    email: recipient.email,
    eventName: batch.event_name,
    batchName: batch.name,
    extraFields,
    customVars,
  });

  // Rate limiting delay in dev/prod
  if (process.env.NODE_ENV !== 'test') {
    const delay = Math.floor(Math.random() * 500) + 250;
    await new Promise((resolve) => setTimeout(resolve, delay));
  }

  let attempts = recipient.email_attempts || 0;
  const maxRetries = 3;
  let success = false;
  let lastError = '';

  while (attempts < maxRetries && !success) {
    attempts++;
    await db.prepare('UPDATE recipient SET email_attempts = ? WHERE id = ?').run(attempts, recipientId);

    try {
      await sendMailMessage(
        emailAccount,
        recipient.email,
        resolvedSubject,
        resolvedBody,
        recipient.cert_filename || `${recipient.name}_Certificate.pdf`,
        recipient.cert_path,
        batchId,
        recipientId
      );

      success = true;
      await db.prepare(`
        UPDATE recipient
        SET email_status = 'SENT', sent_at = datetime('now'), last_email_error = NULL, updated_at = datetime('now')
        WHERE id = ?
      `).run(recipientId);

      // Increment account sent_today count
      await db.prepare('UPDATE email_account SET sent_today = sent_today + 1 WHERE id = ?').run(emailAccount.id);

      await logSendEvent(batchId, recipientId, 'INFO', `Successfully sent certificate email to ${recipient.email}`);
    } catch (err: any) {
      console.error(`[SMTP_SEND_ERROR] Recipient ${recipientId} (${recipient?.email}):`, err);
      lastError = err.message || 'SMTP sending failed';

      const isPermanent =
        err.responseCode === 550 ||
        err.responseCode === 553 ||
        (err.responseCode && err.responseCode >= 500 && err.responseCode < 600) ||
        /invalid address|mailbox not found|rejected|quotaexceeded/i.test(lastError);

      if (isPermanent) {
        break;
      } else if (attempts < maxRetries) {
        const backoffMs = attempts === 1 ? 1000 : 3000;
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
      }
    }
  }

  if (!success) {
    await markRecipientFailed(recipientId, 'EMAIL_FAILED', lastError);
    await logSendEvent(batchId, recipientId, 'ERROR', `Failed to send email to ${recipient.email}: ${lastError}`);
  }

  await emitBatchProgress(batchId);
  return success;
}

async function markRecipientFailed(recipientId: string, code: string, reason: string) {
  await db.prepare(`
    UPDATE recipient
    SET email_status = 'FAILED', last_email_error = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(`${code}: ${reason}`, recipientId);
}

/**
 * Executes 1 atomic chunk (up to chunkSize recipients) for batch sending.
 * Used by background functions and local resumable loop.
 */
export async function processBatchChunk(batchId: string, chunkSize = 25): Promise<{ done: boolean; processedCount: number; status: string }> {
  const batchRow = (await db.prepare('SELECT status, user_id FROM batch WHERE id = ?').get(batchId)) as any;
  if (!batchRow || batchRow.status === 'PAUSED' || isBatchPaused(batchId)) {
    return { done: false, processedCount: 0, status: 'PAUSED' };
  }

  const emailAccount = (batchRow.user_id
    ? await db.prepare('SELECT * FROM email_account WHERE user_id = ? AND is_verified = 1 LIMIT 1').get(batchRow.user_id)
    : await db.prepare('SELECT * FROM email_account WHERE is_verified = 1 LIMIT 1').get()) as EmailAccountConfig | undefined;
  if (!emailAccount) {
    await db.prepare("UPDATE batch SET status = 'PAUSED', updated_at = datetime('now') WHERE id = ?").run(batchId);
    return { done: false, processedCount: 0, status: 'NO_EMAIL_ACCOUNT' };
  }

  if (emailAccount.daily_quota && emailAccount.sent_today >= emailAccount.daily_quota) {
    await db.prepare("UPDATE batch SET status = 'QUOTA_EXCEEDED', updated_at = datetime('now') WHERE id = ?").run(batchId);
    return { done: false, processedCount: 0, status: 'QUOTA_EXCEEDED' };
  }

  // Fetch next pending recipients chunk
  const recipients = (await db.prepare(`
    SELECT id FROM recipient
    WHERE batch_id = ? AND email_status IN ('PENDING', 'FAILED') AND cert_status = 'GENERATED' AND skipped = 0
    ORDER BY row_index ASC
    LIMIT ?
  `).all(batchId, chunkSize)) as { id: string }[];

  if (recipients.length === 0) {
    // Check if any stale SENDING recipients exist
    const sendingCheck = (await db.prepare(`
      SELECT id FROM recipient
      WHERE batch_id = ? AND email_status = 'SENDING' AND cert_status = 'GENERATED' AND skipped = 0
      LIMIT ?
    `).all(batchId, chunkSize)) as { id: string }[];

    if (sendingCheck.length > 0) {
      let recovered = 0;
      for (const { id } of sendingCheck) {
        if (isBatchPaused(batchId)) break;
        const ok = await sendRecipientJob(batchId, id, true);
        if (ok) recovered++;
      }
      return { done: false, processedCount: recovered, status: 'SENDING' };
    }

    await db.prepare("UPDATE batch SET status = 'COMPLETED', updated_at = datetime('now') WHERE id = ?").run(batchId);
    await emitBatchProgress(batchId);
    return { done: true, processedCount: 0, status: 'COMPLETED' };
  }

  await db.prepare("UPDATE batch SET status = 'SENDING', updated_at = datetime('now') WHERE id = ?").run(batchId);

  let processed = 0;
  for (const { id } of recipients) {
    if (isBatchPaused(batchId)) break;
    const ok = await sendRecipientJob(batchId, id);
    if (ok) processed++;
  }

  // Check if more pending remain
  const checkPending = (await db.prepare(`
    SELECT COUNT(*) as count FROM recipient
    WHERE batch_id = ? AND email_status IN ('PENDING', 'FAILED', 'SENDING') AND cert_status = 'GENERATED' AND skipped = 0
  `).get(batchId)) as any;

  const pendingCount = checkPending ? Number(checkPending.count || 0) : 0;
  const isDone = pendingCount === 0;

  if (isDone) {
    await db.prepare("UPDATE batch SET status = 'COMPLETED', updated_at = datetime('now') WHERE id = ?").run(batchId);
  }

  await emitBatchProgress(batchId);
  return { done: isDone, processedCount: processed, status: isDone ? 'COMPLETED' : 'SENDING' };
}

/**
 * Enqueues batch send processing in chunks.
 */
export async function enqueueBatchSend(batchId: string) {
  setBatchPaused(batchId, false);

  const batch = (await db.prepare('SELECT confirmed_at, user_id FROM batch WHERE id = ?').get(batchId)) as any;
  if (!batch) {
    throw new AppError('NOT_FOUND', 'Batch not found', 404);
  }

  const emailAccount = (batch.user_id
    ? await db.prepare('SELECT * FROM email_account WHERE user_id = ? AND is_verified = 1 LIMIT 1').get(batch.user_id)
    : await db.prepare('SELECT * FROM email_account WHERE is_verified = 1 LIMIT 1').get()) as EmailAccountConfig | undefined;
  if (!emailAccount) {
    throw new AppError(
      'EMAIL_ACCOUNT_NOT_CONNECTED',
      'Sender email account is not connected. Please connect Google Gmail or SMTP in Email Settings before sending.',
      400
    );
  }

  if (!batch.confirmed_at) {
    throw new AppError('NOT_CONFIRMED', 'Operator test email confirmation required before sending batch', 400);
  }

  // Recover any orphaned SENDING recipients back to PENDING
  await db.prepare(`
    UPDATE recipient
    SET email_status = 'PENDING'
    WHERE batch_id = ? AND email_status = 'SENDING'
  `).run(batchId);

  const recipients = (await db.prepare(`
    SELECT id FROM recipient
    WHERE batch_id = ? AND email_status IN ('PENDING', 'FAILED') AND cert_status = 'GENERATED' AND skipped = 0
  `).all(batchId)) as { id: string }[];

  await db.prepare("UPDATE batch SET status = 'SENDING', updated_at = datetime('now') WHERE id = ?").run(batchId);

  const siteUrl = process.env.URL || process.env.DEPLOY_PRIME_URL;
  if (isServerless && !isVercel && siteUrl) {
    await fetch(`${siteUrl}/.netlify/functions/batch-processor-background`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ batchId, mode: 'send' }),
    }).catch((err) => console.error('Failed to trigger Netlify background send:', err));
  } else if (isVercel) {
    const task = runChunkLoop(batchId).catch(console.error);
    try {
      const { waitUntil } = require('@vercel/functions');
      waitUntil(task);
    } catch {}
  } else {
    // Trigger background chunk runner asynchronously
    runChunkLoop(batchId).catch(console.error);
  }

  return { enqueuedCount: recipients.length };
}

async function runChunkLoop(batchId: string) {
  let done = false;
  while (!done) {
    if (isBatchPaused(batchId)) break;
    const result = await processBatchChunk(batchId, 25);
    done = result.done || result.status === 'PAUSED' || result.status === 'QUOTA_EXCEEDED';
    if (!done) {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
}

export async function processCertificateGenerationChunk(
  batchId: string,
  chunkSize = 25
): Promise<{ done: boolean; processedCount: number }> {
  const { generateAndSaveRecipientCertificate } = require('./certificate.service');
  const recipients = (await db
    .prepare(
      `
    SELECT id FROM recipient
    WHERE batch_id = ? AND cert_status IN ('PENDING', 'FAILED')
    ORDER BY row_index ASC
    LIMIT ?
  `
    )
    .all(batchId, chunkSize)) as { id: string }[];

  if (recipients.length === 0) {
    return { done: true, processedCount: 0 };
  }

  let processed = 0;
  for (const { id } of recipients) {
    try {
      await generateAndSaveRecipientCertificate(batchId, id);
      processed++;
    } catch {
      // Handled in service
    } finally {
      await emitBatchProgress(batchId);
    }
  }

  const remaining = (await db
    .prepare(
      `
    SELECT COUNT(*) as count FROM recipient
    WHERE batch_id = ? AND cert_status IN ('PENDING', 'FAILED')
  `
    )
    .get(batchId)) as any;

  return {
    done: Number(remaining?.count || 0) === 0,
    processedCount: processed,
  };
}

/**
 * Batch certificate generation queue
 */
export async function enqueueBatchCertificatesGeneration(batchId: string) {
  const { generateAndSaveRecipientCertificate } = require('./certificate.service');
  const recipients = (await db.prepare(`
    SELECT id FROM recipient
    WHERE batch_id = ? AND cert_status IN ('PENDING', 'FAILED')
    ORDER BY row_index ASC
  `).all(batchId)) as { id: string }[];

  const siteUrl = process.env.URL || process.env.DEPLOY_PRIME_URL;
  if (isServerless && !isVercel && siteUrl) {
    await fetch(`${siteUrl}/.netlify/functions/batch-processor-background`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ batchId, mode: 'generate' }),
    }).catch((err) => console.error('Failed to trigger Netlify background certificate generation:', err));
    return { count: recipients.length };
  }

  // Run generation asynchronously locally or via waitUntil on Vercel
  const genTask = (async () => {
    for (const { id } of recipients) {
      try {
        await generateAndSaveRecipientCertificate(batchId, id);
      } catch (e) {
        // Handled in service
      } finally {
        await emitBatchProgress(batchId);
      }
    }
  })();

  if (isVercel) {
    try {
      const { waitUntil } = require('@vercel/functions');
      waitUntil(genTask);
    } catch {}
  }

  return { count: recipients.length };
}
