import { describe, it, expect } from 'vitest';
import { sanitizeFilename } from '../../server/lib/sanitizeFilename';

describe('sanitizeFilename', () => {
  it('normalizes diacritics and removes special characters', () => {
    const result = sanitizeFilename('Renée-François Mül-ler!');
    expect(result).toBe('Renee_Francois_Mul_ler');
  });

  it('replaces spaces and non-alphanumerics with single underscore', () => {
    const result = sanitizeFilename('John   Smith   #123');
    expect(result).toBe('John_Smith_123');
  });

  it('caps length at 80 characters', () => {
    const longName = 'A'.repeat(120);
    const result = sanitizeFilename(longName);
    expect(result.length).toBe(80);
  });

  it('deduplicates collisions using row index if provided', () => {
    const result = sanitizeFilename('Jane Doe', 42);
    expect(result).toBe('Jane_Doe_42');
  });
});
