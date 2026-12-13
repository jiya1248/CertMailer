import { db } from '../db/connection';
import { env } from '../config/env';
import { storageService } from './storage.service';

const CAMPAIGNS_STORAGE_KEY = 'mailer_campaigns.json';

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

export async function loadStoredMailerCampaigns(): Promise<StoredMailerCampaign[]> {
  try {
    if (await storageService.exists(CAMPAIGNS_STORAGE_KEY)) {
      const buf = await storageService.getObjectBuffer(CAMPAIGNS_STORAGE_KEY);
      const parsed = JSON.parse(buf.toString('utf-8'));
      if (Array.isArray(parsed)) return parsed;
      if (parsed && Array.isArray(parsed.campaigns)) return parsed.campaigns;
    }
  } catch (err) {
    console.error('Failed to load mailer campaigns:', err);
  }
  return [];
}

/**
 * Returns current date string in YYYY-MM-DD based on local/system time
 */
export function getCurrentDateStr(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Checks email account and resets sent_today if date changed, or keeps it synced with actual sends today
 */
export async function syncAndResetDailyQuota() {
  try {
    const account = (await db.prepare('SELECT * FROM email_account LIMIT 1').get()) as any;
    if (!account) return null;

    const todayStr = getCurrentDateStr();
    const utcDateStr = new Date().toISOString().slice(0, 10);

    // Count CertMailer sends today (checking both local date and UTC date to be robust)
    const certTodayRow = (await db.prepare(`
      SELECT COUNT(*) as count 
      FROM recipient 
      WHERE email_status = 'SENT' 
        AND (substr(sent_at, 1, 10) = ? OR substr(sent_at, 1, 10) = ?)
    `).get(todayStr, utcDateStr)) as any;
    const certTodaySent = Number(certTodayRow?.count || 0);

    // Count MailerAutomation sends today
    const mailerCampaigns = await loadStoredMailerCampaigns();
    let mailerTodaySent = 0;
    for (const c of mailerCampaigns) {
      const sentDate = (c.lastSentAt || c.createdAt || '').slice(0, 10);
      if (sentDate === todayStr || sentDate === utcDateStr) {
        mailerTodaySent += Number(c.sentCount || 0);
      }
    }

    const actualSentToday = certTodaySent + mailerTodaySent;

    // If quota_reset_at is missing or different, or sent_today is out of sync, update it
    if (account.quota_reset_at !== todayStr || account.sent_today !== actualSentToday) {
      await db.prepare(`
        UPDATE email_account 
        SET sent_today = ?, quota_reset_at = ? 
        WHERE id = ?
      `).run(actualSentToday, todayStr, account.id);
      account.sent_today = actualSentToday;
      account.quota_reset_at = todayStr;
    }

    return account;
  } catch (err) {
    console.error('Error syncing daily quota:', err);
    return null;
  }
}

/**
 * Aggregates complete analytics across both CertMailer and MailerAutomation
 */
export async function getCombinedAnalytics() {
  // Ensure daily quota is synchronized
  const account = await syncAndResetDailyQuota();
  const dailyQuotaLimit = Number(account?.daily_quota || env.DEFAULT_DAILY_QUOTA || 450);

  const todayStr = getCurrentDateStr();
  const utcDateStr = new Date().toISOString().slice(0, 10);

  // 1. CertMailer Batches and Recipients
  const batches = ((await db.prepare(`
    SELECT b.*,
      COUNT(r.id) as total_recipients,
      SUM(CASE WHEN r.email_status = 'SENT' THEN 1 ELSE 0 END) as sent_recipients,
      SUM(CASE WHEN r.email_status = 'FAILED' THEN 1 ELSE 0 END) as failed_recipients
    FROM batch b
    LEFT JOIN recipient r ON b.id = r.batch_id
    GROUP BY b.id
    ORDER BY b.created_at DESC
  `).all()) || []) as any[];

  const certTotals = (await db.prepare(`
    SELECT 
      COUNT(*) as totalRecipients,
      SUM(CASE WHEN email_status = 'SENT' THEN 1 ELSE 0 END) as sentCount,
      SUM(CASE WHEN email_status = 'FAILED' THEN 1 ELSE 0 END) as failedCount
    FROM recipient
  `).get()) as any;

  const certDailyRows = ((await db.prepare(`
    SELECT substr(sent_at, 1, 10) as date, count(*) as count
    FROM recipient
    WHERE email_status = 'SENT' AND sent_at IS NOT NULL
    GROUP BY substr(sent_at, 1, 10)
    ORDER BY date DESC
  `).all()) || []) as any[];

  // 2. Mailer Automation Campaigns
  const mailerCampaigns = await loadStoredMailerCampaigns();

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

  // 3. Combined Calculations
  const certLifetimeSent = Number(certTotals?.sentCount || 0);
  const certLifetimeRecipients = Number(certTotals?.totalRecipients || 0);
  const certLifetimeFailed = Number(certTotals?.failedCount || 0);

  const certTodayRow = (await db.prepare(`
    SELECT COUNT(*) as count 
    FROM recipient 
    WHERE email_status = 'SENT' 
      AND (substr(sent_at, 1, 10) = ? OR substr(sent_at, 1, 10) = ?)
  `).get(todayStr, utcDateStr)) as any;
  const certTodaySent = Number(certTodayRow?.count || 0);

  const combinedLifetimeSent = certLifetimeSent + mailerLifetimeSent;
  const combinedLifetimeRecipients = certLifetimeRecipients + mailerLifetimeRecipients;
  const combinedLifetimeFailures = certLifetimeFailed + mailerLifetimeFailed;

  const combinedTodaySent = certTodaySent + mailerTodaySent;
  const todayRemainingQuota = Math.max(0, dailyQuotaLimit - combinedTodaySent);
  const todayUsagePercent = Math.min(100, Math.round((combinedTodaySent / dailyQuotaLimit) * 100));

  // 4. Daily History Table (Combining all dates)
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
  // Ensure today is always present in daily history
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
      mailerCount: mailerCount,
      totalCount,
      dailyQuota: dailyQuotaLimit,
      remainingQuota: remaining,
      usagePercent,
      status,
    };
  });

  // 5. Today's Dispatches (Specific for the Today Column/Panel)
  const todayDispatches: any[] = [];

  // Mailer Campaigns for today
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

  // CertMailer Batches with activity today
  for (const b of batches) {
    const bDate = (b.updated_at || b.created_at || '').slice(0, 10);
    const hasTodaySent = (await db.prepare(`
      SELECT COUNT(*) as count 
      FROM recipient 
      WHERE batch_id = ? AND email_status = 'SENT' 
        AND (substr(sent_at, 1, 10) = ? OR substr(sent_at, 1, 10) = ?)
    `).get(b.id, todayStr, utcDateStr)) as any;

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

  // Sort today's dispatches newest first
  todayDispatches.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  // 6. All Dispatches (Unified List across both systems)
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
