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
    expect(errors.some((e) => e.type === 'INVALID_EMAIL')).toBe(true);
    expect(errors.some((e) => e.type === 'DUPLICATE_EMAIL')).toBe(true);
  });
});
