import { apiFetch } from './client';

export const authApi = {
  getConfig: () => apiFetch('/api/auth/config'),
  register: (data: { name: string; email: string; password: string; confirmPassword: string }) =>
    apiFetch('/api/auth/register', { method: 'POST', body: JSON.stringify(data) }),
  login: (credentials: { email: string; password: string }) =>
    apiFetch('/api/auth/login', { method: 'POST', body: JSON.stringify(credentials) }),
  logout: () => apiFetch('/api/auth/logout', { method: 'POST' }),
  me: () => apiFetch('/api/auth/me'),
  verifyEmail: (token: string) =>
    apiFetch('/api/auth/verify-email', { method: 'POST', body: JSON.stringify({ token }) }),
  resendVerification: () => apiFetch('/api/auth/resend-verification', { method: 'POST' }),
  forgotPassword: (email: string) =>
    apiFetch('/api/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),
  resetPassword: (data: { token: string; password: string; confirmPassword: string }) =>
    apiFetch('/api/auth/reset-password', { method: 'POST', body: JSON.stringify(data) }),
  changePassword: (data: { currentPassword: string; newPassword: string; confirmPassword: string }) =>
    apiFetch('/api/auth/change-password', { method: 'POST', body: JSON.stringify(data) }),
};

export const batchApi = {
  list: () => apiFetch('/api/batches'),
  get: (id: string) => apiFetch(`/api/batches/${id}`),
  create: (data: { name: string; eventName?: string }) => apiFetch('/api/batches', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: any) => apiFetch(`/api/batches/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string) => apiFetch(`/api/batches/${id}`, { method: 'DELETE' }),
};

export const templateApi = {
  upload: (batchId: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiFetch(`/api/batches/${batchId}/template`, { method: 'POST', body: formData });
  },
  saveNameBox: (batchId: string, config: any) => apiFetch(`/api/batches/${batchId}/name-box`, { method: 'PUT', body: JSON.stringify(config) }),
  delete: (batchId: string) => apiFetch(`/api/batches/${batchId}/template`, { method: 'DELETE' }),
  getFonts: () => apiFetch('/api/fonts'),
};

export const recipientsApi = {
  upload: (batchId: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiFetch(`/api/batches/${batchId}/recipients/upload`, { method: 'POST', body: formData });
  },
  commit: (batchId: string, payload: any) => apiFetch(`/api/batches/${batchId}/recipients/commit`, { method: 'POST', body: JSON.stringify(payload) }),
  list: (batchId: string) => apiFetch(`/api/batches/${batchId}/recipients`),
  create: (batchId: string, data: { name: string; email: string; extraFields?: any }) =>
    apiFetch(`/api/batches/${batchId}/recipients`, { method: 'POST', body: JSON.stringify(data) }),
  update: (batchId: string, rid: string, data: any) => apiFetch(`/api/batches/${batchId}/recipients/${rid}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (batchId: string, rid: string) => apiFetch(`/api/batches/${batchId}/recipients/${rid}`, { method: 'DELETE' }),
};

export const certificatesApi = {
  generate: (batchId: string) => apiFetch(`/api/batches/${batchId}/certificates/generate`, { method: 'POST' }),
  getStatus: (batchId: string) => apiFetch(`/api/batches/${batchId}/certificates/status`),
  retryFailed: (batchId: string) => apiFetch(`/api/batches/${batchId}/certificates/retry`, { method: 'POST' }),
};

export const emailApi = {
  updateTemplate: (batchId: string, data: any) => apiFetch(`/api/batches/${batchId}/email-template`, { method: 'PUT', body: JSON.stringify(data) }),
  renderPreview: (batchId: string, recipientId?: string) => apiFetch(`/api/batches/${batchId}/email-template/render`, { method: 'POST', body: JSON.stringify({ recipientId }) }),
};

export const sendApi = {
  sendTest: (batchId: string, data: any) => apiFetch(`/api/batches/${batchId}/send/test`, { method: 'POST', body: JSON.stringify(data) }),
  confirmTest: (batchId: string) => apiFetch(`/api/batches/${batchId}/send/confirm`, { method: 'POST' }),
  sendAll: (batchId: string) => apiFetch(`/api/batches/${batchId}/send/all`, { method: 'POST' }),
  pause: (batchId: string) => apiFetch(`/api/batches/${batchId}/send/pause`, { method: 'POST' }),
  resume: (batchId: string) => apiFetch(`/api/batches/${batchId}/send/resume`, { method: 'POST' }),
  retryFailed: (batchId: string) => apiFetch(`/api/batches/${batchId}/send/retry-failed`, { method: 'POST' }),
  resendRecipient: (rid: string, confirm = false) => apiFetch(`/api/recipients/${rid}/send`, { method: 'POST', body: JSON.stringify({ confirm }) }),
  getSummary: (batchId: string) => apiFetch(`/api/batches/${batchId}/send/summary`),
  getLogs: (batchId: string) => apiFetch(`/api/batches/${batchId}/logs`),
};

export const settingsApi = {
  getEmailAccount: () => apiFetch('/api/settings/email-account'),
  saveEmailAccount: (data: any) => apiFetch('/api/settings/email-account', { method: 'PUT', body: JSON.stringify(data) }),
  verifyEmailAccount: (data: any) => apiFetch('/api/settings/email-account/verify', { method: 'POST', body: JSON.stringify(data) }),
  getGoogleAuthUrl: () => apiFetch('/api/settings/google/auth-url'),
  disconnectGoogle: () => apiFetch('/api/settings/google/disconnect', { method: 'POST' }),
  sendTestEmail: (data: { recipientEmail: string; recipientName: string }) =>
    apiFetch('/api/settings/send-test-email', { method: 'POST', body: JSON.stringify(data) }),
};

export const dashboardApi = {
  get: () => apiFetch('/api/dashboard'),
  getCombined: () => apiFetch('/api/dashboard/combined'),
};
