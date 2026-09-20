import { describe, it, expect } from 'vitest';
import { validateSpreadsheetRows } from '../../server/services/spreadsheet.service';

describe('spreadsheet.service validation', () => {
  it('validates missing name, missing email, invalid email, and duplicate emails', () => {
    const rows = [
      { FullName: 'Alice', EmailAddr: 'alice@example.com' },
      { FullName: '', EmailAddr: 'bob@example.com' },
      { FullName: 'Charlie', EmailAddr: 'not-an-email' },
      { FullName: 'Alice Dup', EmailAddr: 'ALICE@example.com' },
      { FullName: 'Dave', EmailAddr: 'dave@example.com' },
    ];

    const { errors, validRows } = validateSpreadsheetRows(rows, 'FullName', 'EmailAddr');

    expect(validRows.length).toBe(2); // Alice and Dave
    expect(errors.some((e) => e.type === 'MISSING_NAME')).toBe(true);
    expect(errors.some((e) => e.type === 'DUPLICATE_EMAIL')).toBe(true);
  });

  it('validates and auto-cleans email typos like repeated domain and missing @ symbol', () => {
    const rows = [
      { FullName: 'Kanaka talavar', EmailAddr: 'kanakatalavar1234@gmail.com@gmail.com' },
      { FullName: 'Kiran Sanjay Jagtap', EmailAddr: 'kiranj1504agmail.com' },
    ];

    const { errors, validRows } = validateSpreadsheetRows(rows, 'FullName', 'EmailAddr');

    expect(errors.length).toBe(0);
    expect(validRows.length).toBe(2);
    expect(validRows[0].email).toBe('kanakatalavar1234@gmail.com');
    expect(validRows[1].email).toBe('kiranj1504@gmail.com');
  });
});
