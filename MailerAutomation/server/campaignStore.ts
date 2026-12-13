import { normalizeEmail } from './fileParser';
import { storageService } from '../../server/services/storage.service';

const CAMPAIGNS_STORAGE_KEY = 'mailer_campaigns.json';

export async function loadStoredCampaigns(): Promise<any[]> {
  try {
    if (await storageService.exists(CAMPAIGNS_STORAGE_KEY)) {
      const buf = await storageService.getObjectBuffer(CAMPAIGNS_STORAGE_KEY);
      const list = JSON.parse(buf.toString('utf-8'));
      if (Array.isArray(list)) return list;
      if (list && Array.isArray(list.campaigns)) return list.campaigns;
    }
  } catch (err) {
    console.error('Failed to read mailer_campaigns.json:', err);
  }
  return [];
}

export async function saveStoredCampaigns(campaigns: any[]): Promise<void> {
  try {
    const payload = Buffer.from(JSON.stringify(campaigns, null, 2), 'utf-8');
    await storageService.putObject(CAMPAIGNS_STORAGE_KEY, payload, 'application/json');
  } catch (err) {
    console.error('Failed to write mailer_campaigns.json:', err);
  }
}

export async function getStoredCampaign(id: string): Promise<any | undefined> {
  const list = await loadStoredCampaigns();
  return list.find((c) => c.id === id);
}

export async function updateStoredCampaign(id: string, patch: Record<string, any>): Promise<any | null> {
  const list = await loadStoredCampaigns();
  const idx = list.findIndex((c) => c.id === id);
  if (idx < 0) return null;

  list[idx] = {
    ...list[idx],
    ...patch,
  };

  await saveStoredCampaigns(list);
  return list[idx];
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
