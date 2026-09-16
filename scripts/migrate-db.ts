import fs from 'fs';
import path from 'path';
import { createClient } from '@libsql/client';
import { dataDir } from '../server/config/env';

async function migrateLocalDbToTurso() {
  const tursoUrl = process.env.TURSO_DATABASE_URL;
  const tursoToken = process.env.TURSO_AUTH_TOKEN;

  if (!tursoUrl) {
    console.error('ERROR: TURSO_DATABASE_URL is not set in environment variables.');
    process.exit(1);
  }

  const localDbPath = path.join(dataDir, 'certmailer.db');
  if (!fs.existsSync(localDbPath)) {
    console.error(`ERROR: Local database file not found at ${localDbPath}`);
    process.exit(1);
  }

  console.log(`Connecting to remote Turso database: ${tursoUrl}...`);
  const tursoClient = createClient({
    url: tursoUrl,
    authToken: tursoToken,
  });

  console.log('Loading local SQLite database...');
  const BetterSqlite3 = require('better-sqlite3');
  const localDb = new BetterSqlite3(localDbPath);

  const tables = ['users', 'email_account', 'batch', 'template', 'recipient', 'send_log'];

  for (const table of tables) {
    console.log(`Migrating table: ${table}...`);
    const rows = localDb.prepare(`SELECT * FROM ${table}`).all();
    if (rows.length === 0) {
      console.log(`  No rows found for table ${table}.`);
      continue;
    }

    const firstRow = rows[0];
    const columns = Object.keys(firstRow);
    const placeholders = columns.map(() => '?').join(', ');
    const sql = `INSERT OR REPLACE INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`;

    let migrated = 0;
    for (const row of rows) {
      const values = columns.map((col) => row[col]);
      await tursoClient.execute({ sql, args: values });
      migrated++;
    }
    console.log(`  Migrated ${migrated} rows for table ${table}.`);
  }

  console.log('Database migration to Turso completed successfully!');
}

migrateLocalDbToTurso().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
