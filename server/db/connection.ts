import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { env, dataDir, storageDir, templatesDir, certificatesDir, previewsDir } from '../config/env';

// Ensure required directories exist
[dataDir, storageDir, templatesDir, certificatesDir, previewsDir].forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

const getDbPath = () => path.join(dataDir, process.env.NODE_ENV === 'test' ? 'test_certmailer.db' : 'certmailer.db');

export interface Statement {
  get(...args: any[]): any;
  all(...args: any[]): any[];
  run(...args: any[]): { changes: number; lastInsertRowid: number };
}

export interface DatabaseAdapter {
  exec(sql: string): void;
  pragma(sql: string): any;
  prepare(sql: string): Statement;
  transaction<T extends (...args: any[]) => any>(fn: T): T;
}

let rawDb: any = null;
let isNativeBetterSqlite3 = false;

export async function initDb(): Promise<DatabaseAdapter> {
  if (rawDb) return db;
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
    try {
      const wasmPath = require.resolve('sql.js/dist/sql-wasm.wasm');
      if (fs.existsSync(wasmPath)) {
        wasmBinary = fs.readFileSync(wasmPath);
      }
    } catch { }

    const SQLModule = await initSqlJs({ wasmBinary: wasmBinary || undefined });
    let dbData: Uint8Array | null = null;
    if (fs.existsSync(targetDbPath)) {
      dbData = new Uint8Array(fs.readFileSync(targetDbPath));
    }
    rawDb = dbData ? new SQLModule.Database(dbData) : new SQLModule.Database();
  }

  return db;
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
    if (!rawDb) throw new Error('Database not initialized. Call await initDb() first.');
    if (isNativeBetterSqlite3) {
      rawDb.exec(sql);
    } else {
      rawDb.run(sql);
      persist();
    }
  },
  pragma(sql: string) {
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
    if (!rawDb) throw new Error('Database not initialized. Call await initDb() first.');

    if (isNativeBetterSqlite3) {
      const stmt = rawDb.prepare(sql);
      return {
        get(...args: any[]) {
          return stmt.get(...args);
        },
        all(...args: any[]) {
          return stmt.all(...args);
        },
        run(...args: any[]) {
          return stmt.run(...args);
        },
      };
    }

    // WASM implementation
    return {
      get(...args: any[]) {
        const p = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
        const bound = bindParams(sql, p);
        const stmt = rawDb.prepare(sql);
        try {
          if ((Array.isArray(bound) && bound.length > 0) || (!Array.isArray(bound) && Object.keys(bound).length > 0)) {
            stmt.bind(bound);
          }
          if (stmt.step()) {
            const row = stmt.getAsObject();
            stmt.free();
            return row;
          }
          stmt.free();
          return undefined;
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
        } catch { }
        throw err;
      }
    }) as T;
  },
};

export function runMigrations() {
  const migrationsDir = path.join(__dirname, 'migrations');
  if (fs.existsSync(migrationsDir)) {
    const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files) {
      const filePath = path.join(migrationsDir, file);
      const sql = fs.readFileSync(filePath, 'utf-8');
      db.exec(sql);
    }
  }

  migrateSchemaColumns();
  seedAdminUser();
  runCrashRecovery();
}

function migrateSchemaColumns() {
  try {
    const tableInfo = db.prepare('PRAGMA table_info(email_account)').all() as any[];
    const colNames = new Set(tableInfo.map((c) => c.name));

    if (!colNames.has('provider')) db.exec("ALTER TABLE email_account ADD COLUMN provider TEXT NOT NULL DEFAULT 'gmail_oauth'");
    if (!colNames.has('access_token_enc')) db.exec('ALTER TABLE email_account ADD COLUMN access_token_enc TEXT');
    if (!colNames.has('refresh_token_enc')) db.exec('ALTER TABLE email_account ADD COLUMN refresh_token_enc TEXT');
    if (!colNames.has('token_expiry')) db.exec('ALTER TABLE email_account ADD COLUMN token_expiry INTEGER');
    if (!colNames.has('google_email')) db.exec('ALTER TABLE email_account ADD COLUMN google_email TEXT');
  } catch (err) {
    console.error('Column migration check error:', err);
  }
}

function seedAdminUser() {
  const row = db.prepare('SELECT count(*) as c FROM users').get();
  const count = row ? Number(row.c || row['count(*)'] || 0) : 0;
  if (count === 0) {
    const id = crypto.randomUUID();
    const hash = bcrypt.hashSync(env.ADMIN_PASSWORD, 12);
    db.prepare(`
      INSERT INTO users (id, email, password_hash, name)
      VALUES (?, ?, ?, ?)
    `).run(id, env.ADMIN_EMAIL.toLowerCase(), hash, env.ADMIN_NAME);
    console.log(`Initial admin user seeded: ${env.ADMIN_EMAIL}`);
  }
}

function runCrashRecovery() {
  const stmt = db.prepare(`
    UPDATE recipient
    SET email_status = 'PENDING', updated_at = datetime('now')
    WHERE email_status = 'SENDING' AND updated_at < datetime('now', '-5 minutes')
  `);
  const result = stmt.run();
  if (result && result.changes > 0) {
    console.log(`Crash recovery: reset ${result.changes} stuck recipient send states to PENDING.`);
  }
}
