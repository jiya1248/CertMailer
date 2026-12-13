import archiver from 'archiver';
import { Response } from 'express';
import { db } from '../db/connection';
import { storageService } from './storage.service';
import { AppError } from '../lib/errors';

export async function streamBatchCertificatesZip(batchId: string, res: Response) {
  const batch = (await db.prepare('SELECT name FROM batch WHERE id = ?').get(batchId)) as any;
  if (!batch) {
    throw new AppError('NOT_FOUND', 'Batch not found', 404);
  }

  const recipients = (await db
    .prepare(
      `
    SELECT cert_path, cert_filename, name
    FROM recipient
    WHERE batch_id = ? AND cert_status = 'GENERATED' AND cert_path IS NOT NULL
  `
    )
    .all(batchId)) as { cert_path: string; cert_filename: string; name: string }[];

  if (recipients.length === 0) {
    throw new AppError('NOT_FOUND', 'No generated certificates available to download', 404);
  }

  const zipFilename = `${batch.name.replace(/[^a-zA-Z0-9_-]/g, '_')}_certificates.zip`;

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${zipFilename}"`);

  const archive = archiver('zip', { zlib: { level: 6 } });

  archive.on('error', (err) => {
    if (!res.headersSent) {
      res.status(500).json({ error: { code: 'INTERNAL', message: err.message } });
    }
  });

  archive.pipe(res);

  for (const r of recipients) {
    try {
      const certBuffer = await storageService.getObjectBuffer(r.cert_path);
      archive.append(certBuffer, { name: r.cert_filename || `${r.name}.pdf` });
    } catch {
      // Skip missing blob/file gracefully
    }
  }

  await archive.finalize();
}
