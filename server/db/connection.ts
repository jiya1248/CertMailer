import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { env, isServerless, isDemoLoginEnabled, dataDir, storageDir, templatesDir, certificatesDir, previewsDir } from '../config/env';

export interface Statement {
  get(...args: any[]): any;
  all(...args: any[]): any;
  run(...args: any[]): any;
}

export interface DatabaseAdapter {
  exec(sql: string): any;
  pragma(sql: string): any;
  prepare(sql: string): Statement;
  transaction<T extends (...args: any[]) => any>(fn: T): T;
}

const getPostgresConnectionString = (): string | null => {
  if (process.env.NODE_ENV === 'test') return null;
  if (process.env.NETLIFY_DB_URL) return process.env.NETLIFY_DB_URL;
  if (process.env.NETLIFY_DATABASE_URL) return process.env.NETLIFY_DATABASE_URL;
  if (process.env.POSTGRES_URL) return process.env.POSTGRES_URL;
  if (process.env.POSTGRES_PRISMA_URL) return process.env.POSTGRES_PRISMA_URL;
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  if (process.env.NETLIFY) {
    try {
      const { getConnectionString } = require('@netlify/database');
      return getConnectionString();
    } catch {
      return null;
    }
  }
  return null;
};

export const isPostgresMode = (): boolean => Boolean(pgPool || getPostgresConnectionString());

let rawDb: any = null;
let isNativeBetterSqlite3 = false;
let pgPool: any = null;
let initPromise: Promise<DatabaseAdapter> | null = null;
let migrationsPromise: Promise<void> | null = null;

const getDbPath = () =>
  path.join(dataDir, process.env.NODE_ENV === 'test' ? 'test_certmailer.db' : 'certmailer.db');

function ensureLocalDirs() {
  if (pgPool || getPostgresConnectionString()) {
    return;
  }
  [dataDir, storageDir, templatesDir, certificatesDir, previewsDir].forEach((dir) => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  });
}

function translateSqliteToPostgres(sqlText: string, params: any[]): { text: string; values: any[] } {
  let sql = sqlText;

  // Replace SQLite datetime helpers with UTC YYYY-MM-DD HH24:MI:SS strings matching SQLite format
  sql = sql.replace(
    /datetime\(\s*(['"])now\1\s*,\s*(['"])-5 minutes\2\s*\)/gi,
    `to_char((CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '5 minutes', 'YYYY-MM-DD HH24:MI:SS')`
  );
  sql = sql.replace(
    /datetime\(\s*(['"])now\1\s*\)/gi,
    `to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')`
  );

  // Convert named parameters (:key, @key, $key) when a single plain object argument is passed
  if (
    params.length === 1 &&
    typeof params[0] === 'object' &&
    params[0] !== null &&
    !Array.isArray(params[0]) &&
    !(params[0] instanceof Date) &&
    !Buffer.isBuffer(params[0])
  ) {
    const obj = params[0] as Record<string, any>;
    const values: any[] = [];
    const paramIndexMap = new Map<string, number>();

    sql = replaceOutsideQuotes(sql, /[@:$]([a-zA-Z_][a-zA-Z0-9_]*)/g, (match, name) => {
      if (!(name in obj)) return match;
      let idx = paramIndexMap.get(name);
      if (!idx) {
        const val = obj[name] === undefined ? null : obj[name];
        values.push(val);
        idx = values.length;
        paramIndexMap.set(name, idx);
      }
      return `$${idx}`;
    });

    return { text: sql, values };
  }

  // Convert positional ? placeholders outside string literals to $1, $2, ...
  let paramIdx = 0;
  const values = params.map((v) => (v === undefined ? null : v));
  sql = replaceOutsideQuotes(sql, /\?/g, () => {
    paramIdx++;
    return `$${paramIdx}`;
  });

  return { text: sql, values };
}

function replaceOutsideQuotes(
  input: string,
  pattern: RegExp,
  replacer: (...args: any[]) => string
): string {
  const parts: string[] = [];
  let i = 0;
  let segmentStart = 0;

  while (i < input.length) {
    const ch = input[i];
    if (ch === "'" || ch === '"') {
      if (i > segmentStart) {
        parts.push(input.slice(segmentStart, i).replace(pattern, replacer));
      }
      const quote = ch;
      let j = i + 1;
      while (j < input.length) {
        if (input[j] === quote) {
          if (j + 1 < input.length && input[j + 1] === quote) {
            j += 2;
            continue;
          }
          j++;
          break;
        }
        j++;
      }
      parts.push(input.slice(i, j));
      i = j;
      segmentStart = j;
    } else {
      i++;
    }
  }

  if (segmentStart < input.length) {
    parts.push(input.slice(segmentStart).replace(pattern, replacer));
  }

  return parts.join('');
}

const POSTGRES_SCHEMA_SQL = `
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
  created_at TEXT DEFAULT to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'),
  updated_at TEXT DEFAULT to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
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
  token_expiry BIGINT,
  google_email TEXT,
  is_verified INTEGER NOT NULL DEFAULT 0,
  last_verified_at TEXT,
  daily_quota INTEGER NOT NULL DEFAULT 450,
  sent_today INTEGER NOT NULL DEFAULT 0,
  quota_reset_at TEXT,
  created_at TEXT DEFAULT to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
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
  created_at TEXT DEFAULT to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'),
  updated_at TEXT DEFAULT to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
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
  page_width_pt DOUBLE PRECISION NOT NULL,
  page_height_pt DOUBLE PRECISION NOT NULL,
  preview_path TEXT NOT NULL,
  preview_width_px INTEGER NOT NULL,
  preview_height_px INTEGER NOT NULL,
  checksum TEXT NOT NULL,
  created_at TEXT DEFAULT to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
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

  created_at TEXT DEFAULT to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'),
  updated_at TEXT DEFAULT to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'),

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
  created_at TEXT DEFAULT to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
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
  created_at TEXT DEFAULT to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'),
  last_sent_at TEXT,
  updated_at TEXT DEFAULT to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
);

CREATE INDEX IF NOT EXISTS idx_mailer_campaign_user_id ON mailer_campaign(user_id, created_at);
`;

const SQLITE_FALLBACK_SCHEMA_SQL = `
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
`;

export async function initDb(): Promise<DatabaseAdapter> {
  if (pgPool || rawDb) return db;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const pgConnStr = getPostgresConnectionString();
    if (pgConnStr) {
      if (process.env.NETLIFY_DB_URL || process.env.NETLIFY) {
        try {
          const { getDatabase } = require('@netlify/database');
          const netlifyDb = getDatabase({ connectionString: pgConnStr });
          pgPool = netlifyDb.pool;
          console.log('Connected to PostgreSQL via Netlify Database.');
          return db;
        } catch {}
      }

      const { Pool } = require('pg');
      const isLocalPg = pgConnStr.includes('localhost') || pgConnStr.includes('127.0.0.1') || pgConnStr.includes('sslmode=disable');
      pgPool = new Pool({
        connectionString: pgConnStr,
        max: isServerless ? 3 : 10,
        ssl: isLocalPg ? false : { rejectUnauthorized: false },
      });
      if (process.env.VERCEL || process.env.VERCEL_ENV) {
        try {
          const { attachDatabasePool } = require('@vercel/functions');
          attachDatabasePool(pgPool);
        } catch {}
      }
      console.log('Connected to PostgreSQL database.');
      return db;
    }

    ensureLocalDirs();
    const targetDbPath = getDbPath();

    try {
      const BetterSqlite3 = require('better-sqlite3');
      rawDb = new BetterSqlite3(targetDbPath);
      rawDb.pragma('journal_mode = WAL');
      rawDb.pragma('foreign_keys = ON');
      isNativeBetterSqlite3 = true;
      console.log(`Connected to SQLite via better-sqlite3 native driver (${path.basename(targetDbPath)}).`);
    } catch (err) {
      console.log('better-sqlite3 native addon not loaded, utilizing pure SQLite WASM driver...');
      const initSqlJs = require('sql.js');

      let wasmBinary: Buffer | null = null;
      const wasmCandidates: string[] = [];
      try {
        wasmCandidates.push(require.resolve('sql.js/dist/sql-wasm.wasm'));
      } catch {}
      wasmCandidates.push(
        path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
        path.join(__dirname, '..', '..', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm')
      );
      for (const candidate of wasmCandidates) {
        try {
          if (fs.existsSync(candidate)) {
            wasmBinary = fs.readFileSync(candidate);
            break;
          }
        } catch {}
      }

      const SQLModule = await initSqlJs({ wasmBinary: wasmBinary || undefined });
      let dbData: Uint8Array | null = null;
      if (fs.existsSync(targetDbPath)) {
        dbData = new Uint8Array(fs.readFileSync(targetDbPath));
      }
      rawDb = dbData ? new SQLModule.Database(dbData) : new SQLModule.Database();
    }

    return db;
  })();

  try {
    return await initPromise;
  } catch (err) {
    initPromise = null;
    throw err;
  }
}

const persist = () => {
  if (rawDb && !isNativeBetterSqlite3 && typeof rawDb.export === 'function') {
    const data = rawDb.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(getDbPath(), buffer);
  }
};

const bindParams = (sql: string, params: any[]) => {
  const sanitizeValue = (val: any) => (val === undefined ? null : val);

  if (params.length === 1 && typeof params[0] === 'object' && params[0] !== null && !Array.isArray(params[0])) {
    const obj = params[0];
    const bound: Record<string, any> = {};
    Object.keys(obj).forEach((k) => {
      const sanitized = sanitizeValue(obj[k]);
      bound[`:${k}`] = sanitized;
      bound[`@${k}`] = sanitized;
      bound[`$${k}`] = sanitized;
    });
    return bound;
  }
  return params.map(sanitizeValue);
};

export const db: DatabaseAdapter = {
  exec(sql: string) {
    if (pgPool) {
      return pgPool.query(sql);
    }
    if (!rawDb) throw new Error('Database not initialized. Call await initDb() first.');
    rawDb.exec(sql);
    if (!isNativeBetterSqlite3) persist();
  },
  pragma(sql: string) {
    if (pgPool) return [];
    if (!rawDb) throw new Error('Database not initialized. Call await initDb() first.');
    if (isNativeBetterSqlite3) {
      return rawDb.pragma(sql);
    } else {
      try {
        return rawDb.exec(`PRAGMA ${sql}`);
      } catch {
        return [];
      }
    }
  },
  prepare(sql: string): Statement {
    if (pgPool) {
      return {
        async get(...args: any[]) {
          const p = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
          const { text, values } = translateSqliteToPostgres(sql, p);
          const result = await pgPool.query(text, values);
          return result.rows[0];
        },
        async all(...args: any[]) {
          const p = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
          const { text, values } = translateSqliteToPostgres(sql, p);
          const result = await pgPool.query(text, values);
          return result.rows;
        },
        async run(...args: any[]) {
          const p = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
          const { text, values } = translateSqliteToPostgres(sql, p);
          const result = await pgPool.query(text, values);
          return { changes: result.rowCount ?? 0, lastInsertRowid: 1 };
        },
      };
    }

    if (!rawDb) throw new Error('Database not initialized. Call await initDb() first.');
    if (isNativeBetterSqlite3) {
      return rawDb.prepare(sql);
    }

    return {
      get(...args: any[]) {
        const p = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
        const bound = bindParams(sql, p);
        const stmt = rawDb.prepare(sql);
        try {
          if ((Array.isArray(bound) && bound.length > 0) || (!Array.isArray(bound) && Object.keys(bound).length > 0)) {
            stmt.bind(bound);
          }
          const hasRow = stmt.step();
          const row = hasRow ? stmt.getAsObject() : undefined;
          stmt.free();
          return row;
        } catch (e) {
          stmt.free();
          throw e;
        }
      },
      all(...args: any[]) {
        const p = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
        const bound = bindParams(sql, p);
        const stmt = rawDb.prepare(sql);
        const results: any[] = [];
        try {
          if ((Array.isArray(bound) && bound.length > 0) || (!Array.isArray(bound) && Object.keys(bound).length > 0)) {
            stmt.bind(bound);
          }
          while (stmt.step()) {
            results.push(stmt.getAsObject());
          }
          stmt.free();
          return results;
        } catch (e) {
          stmt.free();
          throw e;
        }
      },
      run(...args: any[]) {
        const p = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
        const bound = bindParams(sql, p);
        const stmt = rawDb.prepare(sql);
        try {
          if ((Array.isArray(bound) && bound.length > 0) || (!Array.isArray(bound) && Object.keys(bound).length > 0)) {
            stmt.bind(bound);
          }
          stmt.step();
          const changes = rawDb.getRowsModified();
          stmt.free();
          persist();
          return { changes, lastInsertRowid: 1 };
        } catch (e) {
          stmt.free();
          throw e;
        }
      },
    };
  },
  transaction<T extends (...args: any[]) => any>(fn: T): T {
    return ((...args: any[]) => {
      if (pgPool) {
        return fn(...args);
      }
      if (!rawDb) throw new Error('Database not initialized. Call await initDb() first.');
      if (isNativeBetterSqlite3) {
        return rawDb.transaction(fn)(...args);
      }
      rawDb.run('BEGIN TRANSACTION');
      try {
        const res = fn(...args);
        rawDb.run('COMMIT');
        persist();
        return res;
      } catch (err) {
        try {
          rawDb.run('ROLLBACK');
        } catch {}
        throw err;
      }
    }) as T;
  },
};

export async function runMigrations(): Promise<void> {
  if (migrationsPromise) return migrationsPromise;

  migrationsPromise = (async () => {
    await initDb();

    if (pgPool) {
      await pgPool.query(POSTGRES_SCHEMA_SQL);
      await migratePostgresSchemaColumns();
    } else {
      const migrationCandidates = [
        path.join(__dirname, 'migrations'),
        path.join(__dirname, '..', 'server', 'db', 'migrations'),
        path.join(process.cwd(), 'server', 'db', 'migrations'),
      ];
      const migrationsDir = migrationCandidates.find((dir) => fs.existsSync(dir));
      if (migrationsDir) {
        const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
        for (const file of files) {
          const filePath = path.join(migrationsDir, file);
          const sql = fs.readFileSync(filePath, 'utf-8');
          await db.exec(sql);
        }
      } else {
        await db.exec(SQLITE_FALLBACK_SCHEMA_SQL);
      }
      await migrateSqliteSchemaColumns();
    }

    await seedAdminUser();
    await seedDemoUser();
    await runCrashRecovery();
  })();

  try {
    await migrationsPromise;
  } catch (err) {
    migrationsPromise = null;
    throw err;
  }
}

async function migratePostgresSchemaColumns() {
  try {
    await pgPool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified INTEGER NOT NULL DEFAULT 0`);
    await pgPool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS verification_token TEXT`);
    await pgPool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS verification_token_expires TEXT`);
    await pgPool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_token TEXT`);
    await pgPool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_token_expires TEXT`);
    await pgPool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TEXT`);

    await pgPool.query(`ALTER TABLE email_account ADD COLUMN IF NOT EXISTS user_id TEXT UNIQUE REFERENCES users(id) ON DELETE CASCADE`);
    await pgPool.query(`ALTER TABLE email_account ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'gmail_oauth'`);
    await pgPool.query(`ALTER TABLE email_account ADD COLUMN IF NOT EXISTS access_token_enc TEXT`);
    await pgPool.query(`ALTER TABLE email_account ADD COLUMN IF NOT EXISTS refresh_token_enc TEXT`);
    await pgPool.query(`ALTER TABLE email_account ADD COLUMN IF NOT EXISTS token_expiry BIGINT`);
    await pgPool.query(`ALTER TABLE email_account ADD COLUMN IF NOT EXISTS google_email TEXT`);
    await pgPool.query(`ALTER TABLE email_account ALTER COLUMN token_expiry TYPE BIGINT`);

    await pgPool.query(`ALTER TABLE batch ADD COLUMN IF NOT EXISTS user_id TEXT REFERENCES users(id) ON DELETE CASCADE`);
    await pgPool.query(`CREATE INDEX IF NOT EXISTS idx_batch_user_id ON batch(user_id, created_at)`);
  } catch (err) {
    console.error('Postgres column migration check error:', err);
  }
}

async function migrateSqliteSchemaColumns() {
  try {
    const userCols = new Set(((await db.prepare('PRAGMA table_info(users)').all()) as any[]).map((c) => c.name));
    if (!userCols.has('email_verified')) await db.exec('ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0');
    if (!userCols.has('verification_token')) await db.exec('ALTER TABLE users ADD COLUMN verification_token TEXT');
    if (!userCols.has('verification_token_expires')) await db.exec('ALTER TABLE users ADD COLUMN verification_token_expires TEXT');
    if (!userCols.has('reset_token')) await db.exec('ALTER TABLE users ADD COLUMN reset_token TEXT');
    if (!userCols.has('reset_token_expires')) await db.exec('ALTER TABLE users ADD COLUMN reset_token_expires TEXT');
    if (!userCols.has('updated_at')) await db.exec('ALTER TABLE users ADD COLUMN updated_at TEXT');

    const tableInfo = (await db.prepare('PRAGMA table_info(email_account)').all()) as any[];
    const colNames = new Set(tableInfo.map((c) => c.name));
    if (!colNames.has('user_id')) await db.exec('ALTER TABLE email_account ADD COLUMN user_id TEXT');
    if (!colNames.has('provider')) await db.exec("ALTER TABLE email_account ADD COLUMN provider TEXT NOT NULL DEFAULT 'gmail_oauth'");
    if (!colNames.has('access_token_enc')) await db.exec('ALTER TABLE email_account ADD COLUMN access_token_enc TEXT');
    if (!colNames.has('refresh_token_enc')) await db.exec('ALTER TABLE email_account ADD COLUMN refresh_token_enc TEXT');
    if (!colNames.has('token_expiry')) await db.exec('ALTER TABLE email_account ADD COLUMN token_expiry INTEGER');
    if (!colNames.has('google_email')) await db.exec('ALTER TABLE email_account ADD COLUMN google_email TEXT');

    const batchCols = new Set(((await db.prepare('PRAGMA table_info(batch)').all()) as any[]).map((c) => c.name));
    if (!batchCols.has('user_id')) await db.exec('ALTER TABLE batch ADD COLUMN user_id TEXT');
    await db.exec('CREATE INDEX IF NOT EXISTS idx_batch_user_id ON batch(user_id, created_at)');
  } catch (err) {
    console.error('Column migration check error:', err);
  }
}

async function seedAdminUser() {
  if (process.env.NODE_ENV !== 'test' && process.env.SEED_DEFAULT_ADMIN !== 'true') {
    return;
  }
  const row = (await db.prepare('SELECT count(*) as c FROM users').get()) as any;
  const count = row ? Number(row.c || row['count(*)'] || row.count || 0) : 0;
  if (count === 0) {
    const id = crypto.randomUUID();
    const hash = bcrypt.hashSync(env.ADMIN_PASSWORD, 12);
    await db
      .prepare(
        `
      INSERT INTO users (id, email, password_hash, name, email_verified)
      VALUES (?, ?, ?, ?, 1)
    `
      )
      .run(id, env.ADMIN_EMAIL.toLowerCase(), hash, env.ADMIN_NAME);
    console.log(`Initial admin user seeded: ${env.ADMIN_EMAIL}`);
  }
}

async function seedDemoUser() {
  if (process.env.NODE_ENV === 'test' || !isDemoLoginEnabled()) {
    return;
  }
  const demoEmail = env.DEMO_EMAIL.toLowerCase();
  const existing = (await db.prepare('SELECT id FROM users WHERE email = ?').get(demoEmail)) as any;
  if (!existing) {
    const id = crypto.randomUUID();
    const hash = bcrypt.hashSync(env.DEMO_PASSWORD, 10);
    await db
      .prepare(
        `
      INSERT INTO users (id, email, password_hash, name, email_verified)
      VALUES (?, ?, ?, ?, 1)
    `
      )
      .run(id, demoEmail, hash, env.DEMO_NAME);
    console.log(`Demo visitor user ready: ${demoEmail}`);
  }
}

async function runCrashRecovery() {
  if (isServerless) {
    // Avoid resetting active background worker jobs across stateless cold starts
    return;
  }
  const stmt = db.prepare(`
    UPDATE recipient
    SET email_status = 'PENDING', updated_at = datetime('now')
    WHERE email_status = 'SENDING' AND updated_at < datetime('now', '-5 minutes')
  `);
  const result = await stmt.run();
  if (result && result.changes > 0) {
    console.log(`Crash recovery: reset ${result.changes} stuck recipient send states to PENDING.`);
  }
}
