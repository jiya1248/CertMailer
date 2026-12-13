import fs from 'fs';
import XLSX from 'xlsx';
import Papa from 'papaparse';
import crypto from 'crypto';
import { db } from '../db/connection';
import { storageService } from './storage.service';
import { AppError } from '../lib/errors';

export interface RowValidationError {
  rowIndex: number; // 1-indexed
  type: 'MISSING_NAME' | 'MISSING_EMAIL' | 'INVALID_EMAIL' | 'DUPLICATE_EMAIL' | 'EMPTY_ROW' | 'SUSPICIOUS_NAME' | 'NAME_TOO_LONG';
  message: string;
  name?: string;
  email?: string;
}

export interface SpreadsheetParsedData {
  uploadToken: string;
  sheetNames: string[];
  selectedSheet: string;
  headers: string[];
  suggestedNameColumn?: string;
  suggestedEmailColumn?: string;
  previewRows: Record<string, any>[];
  totalRows: number;
}

export interface SpreadsheetValidationReport {
  totalRows: number;
  validCount: number;
  invalidCount: number;
  duplicateCount: number;
  errors: RowValidationError[];
  suggestedNameColumn: string;
  suggestedEmailColumn: string;
}

// Temporary in-memory upload cache for parsed files prior to commit
const uploadCache = new Map<string, { filePath: string; sheets: Record<string, any[]> }>();

export async function parseSpreadsheetUpload(filePath: string, originalName: string): Promise<SpreadsheetParsedData> {
  const isCsv = originalName.toLowerCase().endsWith('.csv');
  let sheets: Record<string, any[]> = {};
  let sheetNames: string[] = [];

  if (isCsv) {
    const fileContent = fs.readFileSync(filePath, 'utf-8');
    const parsed = Papa.parse<Record<string, any>>(fileContent, {
      header: true,
      skipEmptyLines: 'greedy',
      transformHeader: (h) => h.trim(),
    });
    sheets['Sheet1'] = parsed.data;
    sheetNames = ['Sheet1'];
  } else {
    const workbook = XLSX.readFile(filePath);
    sheetNames = workbook.SheetNames;
    sheetNames.forEach((name) => {
      const worksheet = workbook.Sheets[name];
      const rows = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, { defval: '' });
      sheets[name] = rows;
    });
  }

  if (sheetNames.length === 0 || !sheets[sheetNames[0]]) {
    throw new AppError('SPREADSHEET_PARSE_FAILED', 'Spreadsheet is empty or could not be read', 400);
  }

  const uploadToken = crypto.randomUUID();
  uploadCache.set(uploadToken, { filePath, sheets });
  if (storageService.isCloudStorage()) {
    await storageService.putObject(
      `uploads/spreadsheet_${uploadToken}.json`,
      Buffer.from(JSON.stringify({ sheets }), 'utf-8'),
      'application/json'
    );
  }

  const firstSheet = sheetNames[0];
  const rows = sheets[firstSheet];
  const headers = rows.length > 0 ? Object.keys(rows[0]) : [];

  const suggestedNameColumn = suggestColumn(headers, ['name', 'full name', 'student name', 'participant name', 'recipient', 'person']);
  const suggestedEmailColumn = suggestColumn(headers, ['email', 'e-mail', 'email address', 'e-mail address', 'mail']);

  return {
    uploadToken,
    sheetNames,
    selectedSheet: firstSheet,
    headers,
    suggestedNameColumn,
    suggestedEmailColumn,
    previewRows: rows.slice(0, 10),
    totalRows: rows.length,
  };
}

function suggestColumn(headers: string[], keywords: string[]): string | undefined {
  for (const keyword of keywords) {
    const match = headers.find((h) => h.trim().toLowerCase() === keyword);
    if (match) return match;
  }
  for (const keyword of keywords) {
    const match = headers.find((h) => h.trim().toLowerCase().includes(keyword));
    if (match) return match;
  }
  return undefined;
}

export function validateSpreadsheetRows(
  rows: Record<string, any>[],
  nameColumn: string,
  emailColumn: string
): { errors: RowValidationError[]; validRows: { rowIndex: number; name: string; email: string; extraFields: Record<string, any> }[] } {
  const errors: RowValidationError[] = [];
  const validRows: { rowIndex: number; name: string; email: string; extraFields: Record<string, any> }[] = [];
  const seenEmails = new Set<string>();

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  rows.forEach((row, idx) => {
    const rowIndex = idx + 1;
    let rawName = row[nameColumn] !== undefined ? String(row[nameColumn]).trim() : '';
    let rawEmail = row[emailColumn] !== undefined ? String(row[emailColumn]).trim() : '';

    // Auto-clean common copy-paste artifacts (leading colons, spaces, quotes, brackets)
    rawEmail = rawEmail.replace(/^[:\s"'<;]+|[:\s"'>;]+$/g, '').trim();

    // Auto-fix repeated domain suffixes (e.g. user@gmail.com@gmail.com -> user@gmail.com)
    rawEmail = rawEmail.replace(/(@[a-zA-Z0-9.-]+)\1+/gi, '$1');

    // Auto-fix repeated '@' signs (e.g. user@@gmail.com -> user@gmail.com)
    rawEmail = rawEmail.replace(/@+/g, '@');

    // Auto-fix missing '@' before common email providers (e.g. useragmail.com -> user@gmail.com)
    if (!rawEmail.includes('@') && /a(gmail\.com|yahoo\.com|outlook\.com|hotmail\.com|icloud\.com)$/i.test(rawEmail)) {
      rawEmail = rawEmail.replace(/a(gmail\.com|yahoo\.com|outlook\.com|hotmail\.com|icloud\.com)$/i, '@$1');
    }

    // Auto-fix missing TLDs for common providers (e.g. user@gmail -> user@gmail.com)
    if (/@[a-zA-Z0-9-]+\b$/i.test(rawEmail) && !/\.[a-zA-Z]{2,}$/.test(rawEmail)) {
      if (/@gmail$/i.test(rawEmail) || /@yahoo$/i.test(rawEmail) || /@outlook$/i.test(rawEmail) || /@hotmail$/i.test(rawEmail)) {
        rawEmail = rawEmail + '.com';
      }
    }

    const isEmptyRow = !rawName && !rawEmail && Object.values(row).every((v) => !v || String(v).trim() === '');
    if (isEmptyRow) {
      return; // Skip completely empty rows silently
    }

    let hasError = false;

    if (!rawName) {
      errors.push({ rowIndex, type: 'MISSING_NAME', message: 'Name column is empty', email: rawEmail });
      hasError = true;
    } else if (rawName.length > 100) {
      errors.push({ rowIndex, type: 'NAME_TOO_LONG', message: 'Name exceeds 100 characters', name: rawName, email: rawEmail });
      hasError = true;
    }

    if (!rawEmail) {
      errors.push({ rowIndex, type: 'MISSING_EMAIL', message: 'Email column is empty', name: rawName });
      hasError = true;
    } else {
      const emailNormalized = rawEmail.toLowerCase();
      if (!emailRegex.test(rawEmail)) {
        errors.push({ rowIndex, type: 'INVALID_EMAIL', message: 'Email address format is invalid', name: rawName, email: rawEmail });
        hasError = true;
      } else if (seenEmails.has(emailNormalized)) {
        errors.push({ rowIndex, type: 'DUPLICATE_EMAIL', message: 'Duplicate email address in sheet', name: rawName, email: rawEmail });
        hasError = true;
      } else {
        seenEmails.add(emailNormalized);
      }
    }

    if (!hasError) {
      const extraFields: Record<string, any> = {};
      Object.entries(row).forEach(([key, val]) => {
        if (key !== nameColumn && key !== emailColumn) {
          extraFields[key] = val;
        }
      });

      validRows.push({
        rowIndex,
        name: rawName,
        email: rawEmail,
        extraFields,
      });
    }
  });

  return { errors, validRows };
}

export async function commitSpreadsheetRecipients(
  batchId: string,
  uploadToken: string,
  sheetName: string,
  nameColumn: string,
  emailColumn: string,
  skipInvalid: boolean
) {
  let cached = uploadCache.get(uploadToken);
  if (!cached && storageService.isCloudStorage()) {
    try {
      const key = `uploads/spreadsheet_${uploadToken}.json`;
      if (await storageService.exists(key)) {
        const buf = await storageService.getObjectBuffer(key);
        const parsed = JSON.parse(buf.toString('utf-8'));
        if (parsed?.sheets) {
          cached = { filePath: '', sheets: parsed.sheets };
        }
      }
    } catch {}
  }

  if (!cached || !cached.sheets[sheetName]) {
    throw new AppError('SPREADSHEET_PARSE_FAILED', 'Upload session expired or invalid sheet selected', 400);
  }

  const rows = cached.sheets[sheetName];
  const { errors, validRows } = validateSpreadsheetRows(rows, nameColumn, emailColumn);

  const blockingErrors = errors.filter((e) => e.type === 'MISSING_NAME' || e.type === 'MISSING_EMAIL' || e.type === 'INVALID_EMAIL' || e.type === 'DUPLICATE_EMAIL');
  if (blockingErrors.length > 0 && !skipInvalid) {
    throw new AppError('VALIDATION_FAILED', `Spreadsheet has ${blockingErrors.length} validation errors. Fix errors or choose skip invalid.`, 400, { errors });
  }

  await db.prepare("DELETE FROM recipient WHERE batch_id = ? AND email_status != 'SENT' AND cert_status != 'GENERATED'").run(batchId);

  const insertStmt = db.prepare(`
    INSERT INTO recipient (
      id, batch_id, row_index, name, email, email_normalized, extra_fields
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?
    )
    ON CONFLICT (batch_id, email_normalized) DO UPDATE SET
      row_index = EXCLUDED.row_index,
      name = EXCLUDED.name,
      email = EXCLUDED.email,
      extra_fields = EXCLUDED.extra_fields,
      updated_at = datetime('now')
  `);

  for (const r of validRows) {
    const id = crypto.randomUUID();
    const emailNormalized = r.email.trim().toLowerCase();
    await insertStmt.run(
      id,
      batchId,
      r.rowIndex,
      r.name,
      r.email,
      emailNormalized,
      JSON.stringify(r.extraFields)
    );
  }

  await db.prepare("UPDATE batch SET name_column = ?, email_column = ?, updated_at = datetime('now') WHERE id = ?").run(
    nameColumn,
    emailColumn,
    batchId
  );

  // Clean up cache
  uploadCache.delete(uploadToken);
  if (storageService.isCloudStorage()) {
    storageService.deleteObject(`uploads/spreadsheet_${uploadToken}.json`).catch(() => {});
  }

  return {
    committedCount: validRows.length,
    skippedCount: errors.length,
    errors,
  };
}
