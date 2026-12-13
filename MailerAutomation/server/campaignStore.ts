import { normalizeEmail } from './fileParser';
import { db } from '../../server/db/connection';

export async function loadStoredCampaigns(userId: string): Promise<any[]> {
  try {
    const rows = ((await db
      .prepare(
        `
      SELECT payload FROM mailer_campaign
      WHERE user_id = ?
      ORDER BY created_at DESC
    `
      )
      .all(userId)) || []) as { payload: string }[];

    return rows
      .map((r) => {
        try {
          return JSON.parse(r.payload);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  } catch (err) {
    console.error('Failed to read mailer campaigns:', err);
    return [];
  }
}

export async function upsertStoredCampaign(userId: string, campaign: any): Promise<void> {
  if (!campaign || !campaign.id) return;
  const clean = sanitizeCampaignRows({ ...campaign });
  const payload = JSON.stringify(clean);

  const existing = (await db
    .prepare('SELECT id, user_id FROM mailer_campaign WHERE id = ?')
    .get(clean.id)) as any;

  if (existing) {
    if (existing.user_id !== userId) {
      throw new Error('Unauthorized campaign modification');
    }
    await db
      .prepare(
        `
      UPDATE mailer_campaign
      SET name = ?, tag = ?, status = ?, total_recipients = ?, sent_count = ?, failed_count = ?,
          attachments_count = ?, payload = ?, last_sent_at = ?, updated_at = datetime('now')
      WHERE id = ? AND user_id = ?
    `
      )
      .run(
        clean.name || 'Untitled Campaign',
        clean.tag || 'Email Pipeline',
        clean.status || 'DRAFT',
        Number(clean.totalRecipients || 0),
        Number(clean.sentCount || 0),
        Number(clean.failedCount || 0),
        Number(clean.attachmentsCount || 0),
        payload,
        clean.lastSentAt || null,
        clean.id,
        userId
      );
  } else {
    await db
      .prepare(
        `
      INSERT INTO mailer_campaign (
        id, user_id, name, tag, status, total_recipients, sent_count, failed_count,
        attachments_count, payload, created_at, last_sent_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now')
      )
    `
      )
      .run(
        clean.id,
        userId,
        clean.name || 'Untitled Campaign',
        clean.tag || 'Email Pipeline',
        clean.status || 'DRAFT',
        Number(clean.totalRecipients || 0),
        Number(clean.sentCount || 0),
        Number(clean.failedCount || 0),
        Number(clean.attachmentsCount || 0),
        payload,
        clean.createdAt || new Date().toISOString(),
        clean.lastSentAt || null
      );
  }
}

export async function saveStoredCampaigns(userId: string, campaigns: any[]): Promise<void> {
  for (const camp of campaigns) {
    if (camp && camp.id) {
      await upsertStoredCampaign(userId, camp);
    }
  }
}

export async function deleteStoredCampaign(userId: string, id: string): Promise<void> {
  await db.prepare('DELETE FROM mailer_campaign WHERE id = ? AND user_id = ?').run(id, userId);
}

export async function getStoredCampaign(userId: string, id: string): Promise<any | undefined> {
  const row = (await db
    .prepare('SELECT payload FROM mailer_campaign WHERE id = ? AND user_id = ?')
    .get(id, userId)) as { payload: string } | undefined;
  if (!row) return undefined;
  try {
    return JSON.parse(row.payload);
  } catch {
    return undefined;
  }
}

export async function updateStoredCampaign(
  userId: string,
  id: string,
  patch: Record<string, any>
): Promise<any | null> {
  const existing = await getStoredCampaign(userId, id);
  if (!existing) return null;

  const updated = {
    ...existing,
    ...patch,
  };

  await upsertStoredCampaign(userId, updated);
  return updated;
}

/**
 * Auto-correct any common email typos in an existing campaign's allRows
 */
export function sanitizeCampaignRows(campaign: any): any {
  if (!campaign || !campaign.parseResult || !Array.isArray(campaign.parseResult.allRows) || !campaign.emailColumn) {
    return campaign;
  }
  const col = campaign.emailColumn;
  campaign.parseResult.allRows.forEach((row: any) => {
    if (row && row[col]) {
      row[col] = normalizeEmail(String(row[col]));
    }
  });
  return campaign;
}
