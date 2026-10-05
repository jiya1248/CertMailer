import fs from 'fs';
import path from 'path';
import { normalizeEmail } from './fileParser';

const CAMPAIGNS_FILE = path.resolve(__dirname, '../../storage/mailer_campaigns.json');

export function loadStoredCampaigns(): any[] {
  try {
    if (fs.existsSync(CAMPAIGNS_FILE)) {
      const data = fs.readFileSync(CAMPAIGNS_FILE, 'utf-8');
      const list = JSON.parse(data);
      if (Array.isArray(list)) return list;
      if (list && Array.isArray(list.campaigns)) return list.campaigns;
    }
  } catch (err) {
    console.error('Failed to read mailer_campaigns.json:', err);
  }
  return [];
}

export function saveStoredCampaigns(campaigns: any[]) {
  try {
    const dir = path.dirname(CAMPAIGNS_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(CAMPAIGNS_FILE, JSON.stringify(campaigns, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to write mailer_campaigns.json:', err);
  }
}

export function getStoredCampaign(id: string): any | undefined {
  const list = loadStoredCampaigns();
  return list.find((c) => c.id === id);
}

export function updateStoredCampaign(id: string, patch: Record<string, any>): any | null {
  const list = loadStoredCampaigns();
  const idx = list.findIndex((c) => c.id === id);
  if (idx < 0) return null;

  list[idx] = {
    ...list[idx],
    ...patch,
  };

  saveStoredCampaigns(list);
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
