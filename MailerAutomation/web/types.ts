export interface AttachmentMeta {
  id: string;
  originalName: string;
  filename: string;
  path: string;
  size: number;
  mimeType: string;
}

export interface ParseResult {
  columns: string[];
  suggestedEmailColumn: string | null;
  suggestedNameColumn: string | null;
  totalRows: number;
  sampleRows: Record<string, any>[];
  allRows: Record<string, any>[];
}

export interface MailerLog {
  recipientEmail: string;
  recipientName: string;
  status: 'sent' | 'failed';
  timestamp: string;
  error?: string;
  messageId?: string;
}

export interface CampaignProgress {
  id: string;
  status: 'idle' | 'running' | 'paused' | 'completed' | 'cancelled' | 'failed';
  total: number;
  sent: number;
  failed: number;
  currentIndex: number;
  currentRecipient?: string;
  logs: MailerLog[];
  startedAt?: string;
  completedAt?: string;
}
