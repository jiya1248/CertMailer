import { renderTemplate } from './templateEngine';
import { AttachmentItem } from './attachmentManager';
import { sendGenericMailMessage } from '../../server/services/mailer.service';
import { isVercel } from '../../server/config/env';
import { getStoredCampaign, updateStoredCampaign } from './campaignStore';
import { normalizeEmail } from './fileParser';

export interface CampaignSenderConfig {
  fromEmail?: string;
  fromName?: string;
  replyTo?: string;
  smtpHost?: string;
  smtpPort?: number;
  smtpSecure?: boolean;
  smtpUser?: string;
  smtpPassword?: string;
}

export interface RecipientRecord {
  email: string;
  name: string;
  variables?: Record<string, any>;
}

export interface LogEntry {
  recipientEmail: string;
  recipientName: string;
  status: 'sent' | 'failed';
  timestamp: string;
  error?: string;
  messageId?: string;
}

export interface CampaignState {
  id: string;
  status: 'idle' | 'running' | 'paused' | 'completed' | 'cancelled' | 'failed';
  total: number;
  sent: number;
  failed: number;
  currentIndex: number;
  currentRecipient?: string;
  logs: LogEntry[];
  startedAt?: string;
  completedAt?: string;
}

// In-memory campaign active controller keyed by `${userId}:${campaignId}`
const activeCampaigns = new Map<
  string,
  { state: CampaignState; pauseRequested: boolean; cancelRequested: boolean }
>();

function campaignKey(userId: string, campaignId: string): string {
  return `${userId}:${campaignId}`;
}

export function isCampaignActive(userId: string, campaignId: string): boolean {
  const item = activeCampaigns.get(campaignKey(userId, campaignId));
  return Boolean(item && item.state.status === 'running');
}

export async function getCampaignState(userId: string, campaignId: string): Promise<CampaignState | null> {
  const item = activeCampaigns.get(campaignKey(userId, campaignId));
  if (item) {
    return item.state;
  }

  const stored = await getStoredCampaign(userId, campaignId);
  if (stored && stored.campaignProgress) {
    const progress: CampaignState = {
      ...stored.campaignProgress,
      id: campaignId,
      status: stored.status === 'SENDING' ? 'paused' : stored.campaignProgress.status || stored.status.toLowerCase(),
    };
    return progress;
  }

  return null;
}

export async function pauseCampaign(userId: string, campaignId: string): Promise<boolean> {
  const item = activeCampaigns.get(campaignKey(userId, campaignId));
  if (item && item.state.status === 'running') {
    item.pauseRequested = true;
    item.state.status = 'paused';
    await updateStoredCampaign(userId, campaignId, { status: 'PAUSED', campaignProgress: item.state });
    return true;
  }
  return false;
}

export async function resumeCampaign(userId: string, campaignId: string): Promise<boolean> {
  const item = activeCampaigns.get(campaignKey(userId, campaignId));
  if (item && item.state.status === 'paused') {
    item.pauseRequested = false;
    item.state.status = 'running';
    await updateStoredCampaign(userId, campaignId, { status: 'SENDING', campaignProgress: item.state });
    return true;
  }
  return false;
}

export async function cancelCampaign(userId: string, campaignId: string): Promise<boolean> {
  const item = activeCampaigns.get(campaignKey(userId, campaignId));
  if (item) {
    item.cancelRequested = true;
    item.state.status = 'cancelled';
    await updateStoredCampaign(userId, campaignId, { status: 'FAILED', campaignProgress: item.state });
    return true;
  }
  return false;
}

export async function sendTestEmail(params: {
  userId: string;
  testRecipientEmail: string;
  sender?: CampaignSenderConfig;
  subjectTemplate: string;
  bodyTemplate: string;
  sampleName?: string;
  greetingPrefix?: string;
  attachments?: AttachmentItem[];
}) {
  const cleanedEmail = normalizeEmail(params.testRecipientEmail);
  const testName = params.sampleName || 'Test User';
  const renderedSubject = renderTemplate(params.subjectTemplate, { name: testName, email: cleanedEmail });
  const renderedBody = renderTemplate(
    params.bodyTemplate,
    { name: testName, email: cleanedEmail },
    params.greetingPrefix || 'Dear'
  );

  const mailAttachments = (params.attachments || []).map((att) => ({
    filename: att.originalName,
    path: att.path,
    contentType: att.mimeType,
  }));

  const info = await sendGenericMailMessage({
    userId: params.userId,
    toEmail: cleanedEmail,
    subject: `[TEST] ${renderedSubject}`,
    bodyText: renderedBody,
    attachments: mailAttachments,
    replyTo: params.sender?.replyTo,
    customFromName: params.sender?.fromName,
  });

  return { success: true, messageId: info.messageId };
}

export async function launchCampaign(params: {
  userId: string;
  campaignId: string;
  recipients: RecipientRecord[];
  sender: CampaignSenderConfig;
  subjectTemplate: string;
  bodyTemplate: string;
  greetingPrefix?: string;
  attachments?: AttachmentItem[];
  delayMs?: number;
  skipAlreadySent?: boolean;
}) {
  const { userId, campaignId } = params;
  const key = campaignKey(userId, campaignId);
  const delayMs = Math.max(20, typeof params.delayMs === 'number' ? params.delayMs : 100);

  const normalizedRecipients = params.recipients.map((r) => ({
    ...r,
    email: normalizeEmail(r.email),
    name: r.name || r.email.split('@')[0],
  }));

  const stored = await getStoredCampaign(userId, campaignId);
  const existingLogs: LogEntry[] = (stored?.campaignProgress?.logs || []).map((l: any) => ({
    ...l,
    recipientEmail: normalizeEmail(l.recipientEmail),
  }));

  const sentEmailSet = new Set(
    existingLogs.filter((l) => l.status === 'sent').map((l) => l.recipientEmail.toLowerCase())
  );

  let recipientsToProcess: RecipientRecord[] = [];

  if (params.skipAlreadySent !== false && sentEmailSet.size > 0) {
    recipientsToProcess = normalizedRecipients.filter((r) => !sentEmailSet.has(r.email.toLowerCase()));
  } else {
    recipientsToProcess = normalizedRecipients;
  }

  const initialSent = sentEmailSet.size;
  const initialFailed = existingLogs.filter(
    (l) => l.status === 'failed' && !sentEmailSet.has(l.recipientEmail.toLowerCase())
  ).length;
  const totalRecipientsCount = Math.max(normalizedRecipients.length, initialSent + recipientsToProcess.length);

  const state: CampaignState = {
    id: campaignId,
    status: recipientsToProcess.length === 0 ? 'completed' : 'running',
    total: totalRecipientsCount,
    sent: initialSent,
    failed: initialFailed,
    currentIndex: initialSent,
    logs: [...existingLogs],
    startedAt: stored?.campaignProgress?.startedAt || new Date().toISOString(),
  };

  const campaignControl = { state, pauseRequested: false, cancelRequested: false };
  activeCampaigns.set(key, campaignControl);

  await updateStoredCampaign(userId, campaignId, {
    status: state.status === 'completed' ? 'COMPLETED' : 'SENDING',
    sentCount: state.sent,
    failedCount: state.failed,
    totalRecipients: state.total,
    campaignProgress: state,
    lastSentAt: new Date().toISOString(),
  });

  if (recipientsToProcess.length === 0) {
    state.completedAt = new Date().toISOString();
    return state;
  }

  const dispatchPromise = (async () => {
    const mailAttachments = (params.attachments || []).map((att) => ({
      filename: att.originalName,
      path: att.path,
      contentType: att.mimeType,
    }));

    for (let i = 0; i < recipientsToProcess.length; i++) {
      if (campaignControl.cancelRequested) {
        state.status = 'cancelled';
        break;
      }

      while (campaignControl.pauseRequested) {
        await new Promise((r) => setTimeout(r, 1000));
        if (campaignControl.cancelRequested) {
          state.status = 'cancelled';
          break;
        }
      }

      const rec = recipientsToProcess[i];
      state.currentIndex = state.sent + state.failed;
      state.currentRecipient = `${rec.name} <${rec.email}>`;

      const contextData = {
        name: rec.name,
        email: rec.email,
        ...(rec.variables || {}),
      };

      const personalizedSubject = renderTemplate(params.subjectTemplate, contextData);
      const personalizedBody = renderTemplate(params.bodyTemplate, contextData, params.greetingPrefix || 'Dear');

      let lastError: any = null;
      let sentSuccess = false;
      let messageId = '';

      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const info = await sendGenericMailMessage({
            userId,
            toEmail: rec.email,
            subject: personalizedSubject,
            bodyText: personalizedBody,
            attachments: mailAttachments,
            replyTo: params.sender?.replyTo,
            customFromName: params.sender?.fromName,
            headers: {
              'X-CertMailer-MailerCampaign': campaignId,
              'X-Recipient-Email': rec.email,
            },
          });
          sentSuccess = true;
          messageId = info.messageId;
          break;
        } catch (err: any) {
          lastError = err;
          console.warn(`[MAILER_SEND_ATTEMPT_${attempt}_FAIL] ${rec.email}:`, err.message);
          if (attempt === 1) {
            await new Promise((r) => setTimeout(r, 2000));
          }
        }
      }

      if (sentSuccess) {
        state.sent++;
        state.logs.unshift({
          recipientEmail: rec.email,
          recipientName: rec.name,
          status: 'sent',
          timestamp: new Date().toISOString(),
          messageId,
        });
      } else {
        state.failed++;
        state.logs.unshift({
          recipientEmail: rec.email,
          recipientName: rec.name,
          status: 'failed',
          timestamp: new Date().toISOString(),
          error: lastError?.message || 'Delivery failed',
        });
      }

      await updateStoredCampaign(userId, campaignId, {
        status: 'SENDING',
        sentCount: state.sent,
        failedCount: state.failed,
        totalRecipients: state.total,
        campaignProgress: state,
        lastSentAt: new Date().toISOString(),
      });

      if (i < recipientsToProcess.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }

    if (state.status === 'running') {
      state.status = 'completed';
    }
    state.completedAt = new Date().toISOString();

    await updateStoredCampaign(userId, campaignId, {
      status: state.status === 'cancelled' ? 'FAILED' : 'COMPLETED',
      sentCount: state.sent,
      failedCount: state.failed,
      totalRecipients: state.total,
      campaignProgress: state,
      lastSentAt: new Date().toISOString(),
    });

    activeCampaigns.delete(key);
  })().catch(async (err) => {
    state.status = 'failed';
    console.error('Unhandled campaign dispatch error:', err);
    await updateStoredCampaign(userId, campaignId, {
      status: 'FAILED',
      sentCount: state.sent,
      failedCount: state.failed,
      campaignProgress: state,
    });
    activeCampaigns.delete(key);
  });

  if (isVercel) {
    try {
      const { waitUntil } = require('@vercel/functions');
      waitUntil(dispatchPromise);
    } catch {}
  }

  return state;
}
