export type ErrorCode =
  | 'VALIDATION_FAILED'
  | 'NOT_FOUND'
  | 'TEMPLATE_INVALID'
  | 'SPREADSHEET_PARSE_FAILED'
  | 'NO_NAME_BOX'
  | 'NO_EMAIL_ACCOUNT'
  | 'EMAIL_ACCOUNT_UNVERIFIED'
  | 'EMAIL_ACCOUNT_NOT_CONNECTED'
  | 'GOOGLE_OAUTH_NOT_CONFIGURED'
  | 'OAUTH_EMAIL_FETCH_FAILED'
  | 'OAUTH_TOKENS_MISSING'
  | 'OAUTH_REFRESH_FAILED'
  | 'SMTP_PASSWORD_MISSING'
  | 'GMAIL_API_SEND_FAILED'
  | 'NOT_CONFIRMED'
  | 'CERT_RENDER_FAILED'
  | 'ATTACHMENT_MISMATCH'
  | 'SMTP_AUTH_FAILED'
  | 'QUOTA_EXCEEDED'
  | 'RECIPIENT_REJECTED'
  | 'INTERNAL'
  | 'DB_INIT_FAILED'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'CONFLICT';

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly details?: any;

  constructor(code: ErrorCode, message: string, statusCode = 400, details?: any) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
