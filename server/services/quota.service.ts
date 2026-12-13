import { db } from '../db/connection';
import { env } from '../config/env';

export interface StoredMailerCampaign {
  id: string;
  name: string;
  tag?: string;
  status: string;
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  attachmentsCount?: number;
  createdAt: string;
  lastSentAt?: string;
}

export async function loadStoredMailerCampaigns(userId: string): Promise<StoredMailerCampaign[]> {
  try {
    const rows = ((await db
      .prepare(
        `
      SELECT id, name, tag, status, total_recipients, sent_count, failed_count,
             attachments_count, created_at, last_sent_at
      FROM mailer_campaign
      WHERE user_id = ?
      ORDER BY created_at DESC
    `
      )
      .all(userId)) || []) as any[];

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      tag: r.tag,
      status: r.status,
      totalRecipients: Number(r.total_recipients || 0),
      sentCount: Number(r.sent_count || 0),
      failedCount: Number(r.failed_count || 0),
      attachmentsCount: Number(r.attachments_count || 0),
      createdAt: r.created_at,
      lastSentAt: r.last_sent_at,
    }));
  } catch (err) {
    console.error('Failed to load mailer campaigns:', err);
    return [];
  }
}

export function getCurrentDateStr(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export async function syncAndResetDailyQuota(userId: string) {
  try {
    const account = (await db
      .prepare('SELECT * FROM email_account WHERE user_id = ? LIMIT 1')
      .get(userId)) as any;
    if (!account) return null;

    const todayStr = getCurrentDateStr();
    const utcDateStr = new Date().toISOString().slice(0, 10);

    const certTodayRow = (await db
      .prepare(
        `
      SELECT COUNT(*) as count
      FROM recipient r
      JOIN batch b ON r.batch_id = b.id
      WHERE b.user_id = ?
        AND r.email_status = 'SENT'
        AND (substr(r.sent_at, 1, 10) = ? OR substr(r.sent_at, 1, 10) = ?)
    `
      )
      .get(userId, todayStr, utcDateStr)) as any;
    const certTodaySent = Number(certTodayRow?.count || 0);

    const mailerCampaigns = await loadStoredMailerCampaigns(userId);
    let mailerTodaySent = 0;
    for (const c of mailerCampaigns) {
      const sentDate = (c.lastSentAt || c.createdAt || '').slice(0, 10);
      if (sentDate === todayStr || sentDate === utcDateStr) {
        mailerTodaySent += Number(c.sentCount || 0);
      }
    }

    const actualSentToday = certTodaySent + mailerTodaySent;

    if (account.quota_reset_at !== todayStr || account.sent_today !== actualSentToday) {
      await db
        .prepare(
          `
        UPDATE email_account
        SET sent_today = ?, quota_reset_at = ?
        WHERE id = ? AND user_id = ?
      `
        )
        .run(actualSentToday, todayStr, account.id, userId);
      account.sent_today = actualSentToday;
      account.quota_reset_at = todayStr;
    }

    return account;
  } catch (err) {
    console.error('Error syncing daily quota:', err);
    return null;
  }
}

export async function getCombinedAnalytics(userId: string) {
  const account = await syncAndResetDailyQuota(userId);
  const dailyQuotaLimit = Number(account?.daily_quota || env.DEFAULT_DAILY_QUOTA || 450);

  const todayStr = getCurrentDateStr();
  const utcDateStr = new Date().toISOString().slice(0, 10);

  const batches = ((await db
    .prepare(
      `
    SELECT b.*,
      COUNT(r.id) as total_recipients,
      SUM(CASE WHEN r.email_status = 'SENT' THEN 1 ELSE 0 END) as sent_recipients,
      SUM(CASE WHEN r.email_status = 'FAILED' THEN 1 ELSE 0 END) as failed_recipients
    FROM batch b
    LEFT JOIN recipient r ON b.id = r.batch_id
    WHERE b.user_id = ?
    GROUP BY b.id
    ORDER BY b.created_at DESC
  `
    )
    .all(userId)) || []) as any[];

  const certTotals = (await db
    .prepare(
      `
    SELECT
      COUNT(r.id) as totalRecipients,
      SUM(CASE WHEN r.email_status = 'SENT' THEN 1 ELSE 0 END) as sentCount,
      SUM(CASE WHEN r.email_status = 'FAILED' THEN 1 ELSE 0 END) as failedCount
    FROM recipient r
    JOIN batch b ON r.batch_id = b.id
    WHERE b.user_id = ?
  `
    )
    .get(userId)) as any;

  const certDailyRows = ((await db
    .prepare(
      `
    SELECT substr(r.sent_at, 1, 10) as date, count(*) as count
    FROM recipient r
    JOIN batch b ON r.batch_id = b.id
    WHERE b.user_id = ? AND r.email_status = 'SENT' AND r.sent_at IS NOT NULL
    GROUP BY substr(r.sent_at, 1, 10)
    ORDER BY date DESC
  `
    )
    .all(userId)) || []) as any[];

  const mailerCampaigns = await loadStoredMailerCampaigns(userId);

  let mailerLifetimeSent = 0;
  let mailerLifetimeRecipients = 0;
  let mailerLifetimeFailed = 0;
  let mailerTodaySent = 0;

  const mailerDailyMap: Record<string, number> = {};

  for (const c of mailerCampaigns) {
    const sent = Number(c.sentCount || 0);
    const recs = Number(c.totalRecipients || 0);
    const failed = Number(c.failedCount || 0);

    mailerLifetimeSent += sent;
    mailerLifetimeRecipients += recs;
    mailerLifetimeFailed += failed;

    const dateKey = (c.lastSentAt || c.createdAt || '').slice(0, 10);
    if (dateKey) {
      mailerDailyMap[dateKey] = (mailerDailyMap[dateKey] || 0) + sent;
    }

    if (dateKey === todayStr || dateKey === utcDateStr) {
      mailerTodaySent += sent;
    }
  }

  const certLifetimeSent = Number(certTotals?.sentCount || certTotals?.sentcount || 0);
  const certLifetimeRecipients = Number(certTotals?.totalRecipients || certTotals?.totalrecipients || 0);
  const certLifetimeFailed = Number(certTotals?.failedCount || certTotals?.failedcount || 0);

  const certTodayRow = (await db
    .prepare(
      `
    SELECT COUNT(*) as count
    FROM recipient r
    JOIN batch b ON r.batch_id = b.id
    WHERE b.user_id = ?
      AND r.email_status = 'SENT'
      AND (substr(r.sent_at, 1, 10) = ? OR substr(r.sent_at, 1, 10) = ?)
  `
    )
    .get(userId, todayStr, utcDateStr)) as any;
  const certTodaySent = Number(certTodayRow?.count || 0);

  const combinedLifetimeSent = certLifetimeSent + mailerLifetimeSent;
  const combinedLifetimeRecipients = certLifetimeRecipients + mailerLifetimeRecipients;
  const combinedLifetimeFailures = certLifetimeFailed + mailerLifetimeFailed;

  const combinedTodaySent = certTodaySent + mailerTodaySent;
  const todayRemainingQuota = Math.max(0, dailyQuotaLimit - combinedTodaySent);
  const todayUsagePercent = Math.min(100, Math.round((combinedTodaySent / dailyQuotaLimit) * 100));

  const allDatesSet = new Set<string>();
  const certDailyMap: Record<string, number> = {};
  for (const row of certDailyRows) {
    if (row.date) {
      allDatesSet.add(row.date);
      certDailyMap[row.date] = Number(row.count || 0);
    }
  }
  for (const date of Object.keys(mailerDailyMap)) {
    allDatesSet.add(date);
  }
  allDatesSet.add(todayStr);

  const sortedDates = Array.from(allDatesSet).sort((a, b) => b.localeCompare(a));
  const dailyHistory = sortedDates.map((d) => {
    const certCount = certDailyMap[d] || 0;
    const mailerCount = mailerDailyMap[d] || 0;
    const totalCount = certCount + mailerCount;
    const remaining = Math.max(0, dailyQuotaLimit - totalCount);
    const usagePercent = Math.min(100, Math.round((totalCount / dailyQuotaLimit) * 100));

    let status = 'NORMAL';
    if (totalCount >= dailyQuotaLimit) status = 'EXCEEDED';
    else if (totalCount >= dailyQuotaLimit * 0.8) status = 'NEAR_LIMIT';

    return {
      date: d,
      isToday: d === todayStr || d === utcDateStr,
      certMailerCount: certCount,
      mailerCount,
      totalCount,
      dailyQuota: dailyQuotaLimit,
      remainingQuota: remaining,
      usagePercent,
      status,
    };
  });

  const todayDispatches: any[] = [];

  for (const c of mailerCampaigns) {
    const d = (c.lastSentAt || c.createdAt || '').slice(0, 10);
    if (d === todayStr || d === utcDateStr) {
      todayDispatches.push({
        id: c.id,
        name: c.name,
        tag: c.tag || 'Direct Mailer',
        source: 'mailer_automation',
        sourceLabel: 'Mailer Automation',
        totalRecipients: Number(c.totalRecipients || 0),
        sentCount: Number(c.sentCount || 0),
        failedCount: Number(c.failedCount || 0),
        status: c.status,
        timestamp: c.lastSentAt || c.createdAt,
      });
    }
  }

  for (const b of batches) {
    const bDate = (b.updated_at || b.created_at || '').slice(0, 10);
    const hasTodaySent = (await db
      .prepare(
        `
      SELECT COUNT(*) as count
      FROM recipient
      WHERE batch_id = ? AND email_status = 'SENT'
        AND (substr(sent_at, 1, 10) = ? OR substr(sent_at, 1, 10) = ?)
    `
      )
      .get(b.id, todayStr, utcDateStr)) as any;

    const todayBatchSent = Number(hasTodaySent?.count || 0);
    if (todayBatchSent > 0 || bDate === todayStr) {
      todayDispatches.push({
        id: b.id,
        name: b.name,
        tag: b.event_name || 'Certificate Batch',
        source: 'certmailer',
        sourceLabel: 'CertMailer',
        totalRecipients: Number(b.total_recipients || 0),
        sentCount: todayBatchSent || Number(b.sent_recipients || 0),
        failedCount: Number(b.failed_recipients || 0),
        status: b.status,
        timestamp: b.updated_at || b.created_at,
      });
    }
  }

  todayDispatches.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const allDispatches: any[] = [];

  for (const b of batches) {
    allDispatches.push({
      id: b.id,
      name: b.name,
      tag: b.event_name || 'Certificate Batch',
      source: 'certmailer',
      sourceLabel: 'CertMailer Certificates',
      totalRecipients: Number(b.total_recipients || 0),
      sentCount: Number(b.sent_recipients || 0),
      failedCount: Number(b.failed_recipients || 0),
      status: b.status,
      timestamp: b.created_at,
      lastDispatchedAt: b.updated_at || b.created_at,
    });
  }

  for (const c of mailerCampaigns) {
    allDispatches.push({
      id: c.id,
      name: c.name,
      tag: c.tag || 'Email Pipeline',
      source: 'mailer_automation',
      sourceLabel: 'Mailer Automation',
      totalRecipients: Number(c.totalRecipients || 0),
      sentCount: Number(c.sentCount || 0),
      failedCount: Number(c.failedCount || 0),
      status: c.status,
      timestamp: c.createdAt,
      lastDispatchedAt: c.lastSentAt || c.createdAt,
    });
  }

  allDispatches.sort((a, b) => new Date(b.lastDispatchedAt).getTime() - new Date(a.lastDispatchedAt).getTime());

  return {
    emailAccount: account
      ? {
          id: account.id,
          from_email: account.from_email,
          from_name: account.from_name,
          provider: account.provider,
          is_verified: account.is_verified,
          daily_quota: dailyQuotaLimit,
          sent_today: combinedTodaySent,
        }
      : null,
    metrics: {
      lifetimeTotalSent: combinedLifetimeSent,
      lifetimeCertMailerSent: certLifetimeSent,
      lifetimeMailerSent: mailerLifetimeSent,
      lifetimeTotalRecipients: combinedLifetimeRecipients,
      lifetimeTotalFailures: combinedLifetimeFailures,
      lifetimeBatchesCount: batches.length,
      lifetimeCampaignsCount: mailerCampaigns.length,
      totalPipelines: batches.length + mailerCampaigns.length,

      todayDate: todayStr,
      todayTotalSent: combinedTodaySent,
      todayCertMailerSent: certTodaySent,
      todayMailerSent: mailerTodaySent,
      dailyQuotaLimit,
      todayQuotaRemaining: todayRemainingQuota,
      todayUsagePercent,
    },
    todayDispatches,
    dailyHistory,
    allDispatches,
  };
}
