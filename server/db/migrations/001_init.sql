CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  email_verified INTEGER NOT NULL DEFAULT 0,
  verification_token TEXT,
  verification_token_expires TEXT,
  reset_token TEXT,
  reset_token_expires TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS email_account (
  id TEXT PRIMARY KEY,
  user_id TEXT UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  from_email TEXT NOT NULL,
  from_name TEXT NOT NULL,
  reply_to TEXT,
  provider TEXT NOT NULL DEFAULT 'gmail_oauth',
  smtp_host TEXT NOT NULL DEFAULT 'smtp.gmail.com',
  smtp_port INTEGER NOT NULL DEFAULT 465,
  smtp_secure INTEGER NOT NULL DEFAULT 1,
  smtp_user TEXT,
  smtp_password_enc TEXT,
  access_token_enc TEXT,
  refresh_token_enc TEXT,
  token_expiry INTEGER,
  google_email TEXT,
  is_verified INTEGER NOT NULL DEFAULT 0,
  last_verified_at TEXT,
  daily_quota INTEGER NOT NULL DEFAULT 450,
  sent_today INTEGER NOT NULL DEFAULT 0,
  quota_reset_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS batch (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  event_name TEXT,
  status TEXT NOT NULL DEFAULT 'DRAFT',
  email_account_id TEXT REFERENCES email_account(id),
  template_id TEXT,
  name_box TEXT,
  email_subject TEXT DEFAULT '',
  email_body_text TEXT DEFAULT '',
  custom_vars TEXT DEFAULT '{}',
  name_column TEXT,
  email_column TEXT,
  test_sent_at TEXT,
  confirmed_at TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS template (
  id TEXT PRIMARY KEY,
  batch_id TEXT UNIQUE REFERENCES batch(id) ON DELETE CASCADE,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  kind TEXT NOT NULL,
  page_index INTEGER NOT NULL DEFAULT 0,
  page_count INTEGER NOT NULL DEFAULT 1,
  page_width_pt REAL NOT NULL,
  page_height_pt REAL NOT NULL,
  preview_path TEXT NOT NULL,
  preview_width_px INTEGER NOT NULL,
  preview_height_px INTEGER NOT NULL,
  checksum TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS recipient (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES batch(id) ON DELETE CASCADE,
  row_index INTEGER NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  email_normalized TEXT NOT NULL,
  extra_fields TEXT DEFAULT '{}',

  cert_status TEXT NOT NULL DEFAULT 'PENDING',
  cert_path TEXT,
  cert_filename TEXT,
  cert_generated_at TEXT,
  cert_error TEXT,

  email_status TEXT NOT NULL DEFAULT 'PENDING',
  email_attempts INTEGER NOT NULL DEFAULT 0,
  last_email_error TEXT,
  sent_at TEXT,
  is_test_send INTEGER NOT NULL DEFAULT 0,
  skipped INTEGER NOT NULL DEFAULT 0,
  skip_reason TEXT,

  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),

  UNIQUE(batch_id, email_normalized)
);

CREATE INDEX IF NOT EXISTS idx_recipient_batch_email_status ON recipient(batch_id, email_status);
CREATE INDEX IF NOT EXISTS idx_recipient_batch_cert_status ON recipient(batch_id, cert_status);

CREATE TABLE IF NOT EXISTS send_log (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES batch(id) ON DELETE CASCADE,
  recipient_id TEXT REFERENCES recipient(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'INFO',
  message TEXT NOT NULL,
  meta TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_send_log_batch ON send_log(batch_id, created_at);

CREATE TABLE IF NOT EXISTS mailer_campaign (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  tag TEXT DEFAULT 'Email Pipeline',
  status TEXT NOT NULL DEFAULT 'DRAFT',
  total_recipients INTEGER NOT NULL DEFAULT 0,
  sent_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  attachments_count INTEGER NOT NULL DEFAULT 0,
  payload TEXT NOT NULL DEFAULT '{}',
  created_at TEXT DEFAULT (datetime('now')),
  last_sent_at TEXT,
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_mailer_campaign_user_id ON mailer_campaign(user_id, created_at);
