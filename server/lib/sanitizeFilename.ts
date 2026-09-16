export function sanitizeFilename(name: string, rowIndex?: number): string {
  if (!name || typeof name !== 'string') {
    return `certificate_${rowIndex ?? 0}`;
  }

  // Normalize & strip diacritics
  let clean = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  // Replace non-alphanumerics (excluding space) with _
  clean = clean.replace(/[^a-zA-Z0-9\s-]/g, '_');

  // Replace multiple spaces/underscores with single underscore & trim leading/trailing
  clean = clean.trim().replace(/[\s_-]+/g, '_').replace(/^_+|_+$/g, '');

  // Fallback if empty
  if (!clean) {
    clean = 'recipient';
  }

  // Cap at 80 chars
  if (clean.length > 80) {
    clean = clean.substring(0, 80);
  }

  // Deduplicate by adding index if provided
  if (rowIndex !== undefined && rowIndex !== null) {
    clean = `${clean}_${rowIndex}`;
  }

  return clean;
}
