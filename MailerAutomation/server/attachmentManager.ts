import fs from 'fs';
import path from 'path';
import { storageService } from '../../server/services/storage.service';

export interface AttachmentItem {
  id: string;
  originalName: string;
  filename: string;
  path: string;
  size: number;
  mimeType: string;
}

export async function saveUploadedAttachment(userId: string, file: Express.Multer.File): Promise<AttachmentItem> {
  const id = Math.random().toString(36).substring(2, 10);
  const ext = path.extname(file.originalname);
  const safeFilename = `${Date.now()}_${id}${ext}`;
  const storageKey = `mailer_attachments/${userId}/${safeFilename}`;

  const buffer = fs.readFileSync(file.path);
  const storedPath = await storageService.putObject(storageKey, buffer, file.mimetype);

  try {
    fs.unlinkSync(file.path);
  } catch {}

  return {
    id,
    originalName: file.originalname,
    filename: safeFilename,
    path: storedPath,
    size: file.size,
    mimeType: file.mimetype,
  };
}

export async function deleteAttachment(filePath: string): Promise<boolean> {
  try {
    await storageService.deleteObject(filePath);
    return true;
  } catch (err) {
    console.error('Failed to delete attachment:', err);
    return false;
  }
}
