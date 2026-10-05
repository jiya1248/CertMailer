import Papa from 'papaparse';
import * as XLSX from 'xlsx';

export interface ParsedDataResult {
  columns: string[];
  suggestedEmailColumn: string | null;
  suggestedNameColumn: string | null;
  totalRows: number;
  sampleRows: Record<string, any>[];
  allRows: Record<string, any>[];
}

export function normalizeEmail(raw: string): string {
  let cleaned = (raw || '').trim();
  // Remove wrapping quotes, brackets, colons, spaces
  cleaned = cleaned.replace(/^[:\s"'<;]+|[:\s"'>;]+$/g, '').trim();
  // Fix double @@
  cleaned = cleaned.replace(/@+/g, '@');
  // Fix common domain typos
  cleaned = cleaned.replace(/@gmai\.com$/i, '@gmail.com');
  cleaned = cleaned.replace(/@gmial\.com$/i, '@gmail.com');
  cleaned = cleaned.replace(/@gamil\.com$/i, '@gmail.com');
  cleaned = cleaned.replace(/@gmail\.comm$/i, '@gmail.com');
  cleaned = cleaned.replace(/@gmai$/i, '@gmail.com');
  cleaned = cleaned.replace(/@gmail$/i, '@gmail.com');
  cleaned = cleaned.replace(/@yaho\.com$/i, '@yahoo.com');
  cleaned = cleaned.replace(/@outloo\.com$/i, '@outlook.com');
  cleaned = cleaned.replace(/@hotmial\.com$/i, '@hotmail.com');
  return cleaned;
}

export function autoDetectColumns(columns: string[]): { emailCol: string | null; nameCol: string | null } {
  let emailCol: string | null = null;
  let nameCol: string | null = null;

  const emailPatterns = [/email/i, /mail/i, /e-mail/i, /email_address/i, /to/i];
  const namePatterns = [/^(full_?name|name|recipient|participant|student|attendee|candidate)$/i, /name/i, /first_?name/i];

  for (const col of columns) {
    const trimmed = col.trim();
    if (!emailCol && emailPatterns.some((pattern) => pattern.test(trimmed))) {
      emailCol = col;
    }
  }

  for (const col of columns) {
    const trimmed = col.trim();
    if (!nameCol && col !== emailCol && namePatterns.some((pattern) => pattern.test(trimmed))) {
      nameCol = col;
    }
  }

  return { emailCol, nameCol };
}

export function parseFileBuffer(buffer: Buffer, originalFilename: string): ParsedDataResult {
  const isExcel = originalFilename.match(/\.(xlsx|xls)$/i);

  let rows: Record<string, any>[] = [];

  if (isExcel) {
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) {
      throw new Error('Excel workbook contains no sheets.');
    }
    const worksheet = workbook.Sheets[sheetName];
    rows = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, { defval: '' });
  } else {
    // Parse CSV / text
    const textContent = buffer.toString('utf-8');
    const parseResult = Papa.parse(textContent, {
      header: true,
      skipEmptyLines: 'greedy',
      transformHeader: (header) => header.trim(),
    });

    if (parseResult.errors && parseResult.errors.length > 0 && (!parseResult.data || parseResult.data.length === 0)) {
      throw new Error(`CSV parsing error: ${parseResult.errors[0].message}`);
    }

    rows = parseResult.data as Record<string, any>[];
  }

  if (rows.length === 0) {
    throw new Error('The uploaded file does not contain any data rows.');
  }

  // Extract unique column names
  const columnSet = new Set<string>();
  rows.forEach((row) => {
    Object.keys(row).forEach((col) => columnSet.add(col.trim()));
  });

  const columns = Array.from(columnSet).filter(Boolean);
  const { emailCol, nameCol } = autoDetectColumns(columns);

  return {
    columns,
    suggestedEmailColumn: emailCol,
    suggestedNameColumn: nameCol,
    totalRows: rows.length,
    sampleRows: rows.slice(0, 5),
    allRows: rows,
  };
}
