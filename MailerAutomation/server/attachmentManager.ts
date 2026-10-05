import fs from 'fs';
import path from 'path';

export interface AttachmentItem {
  id: string;
  originalName: string;
  filename: string;
  path: string;
  size: number;
  mimeType: string;
}

const ATTACHMENTS_DIR = path.resolve(__dirname, '../../storage/mailer_attachments');

export function ensureAttachmentsDir(): string {
  if (!fs.existsSync(ATTACHMENTS_DIR)) {
    fs.mkdirSync(ATTACHMENTS_DIR, { recursive: true });
  }
  return ATTACHMENTS_DIR;
}

export function saveUploadedAttachment(file: Express.Multer.File): AttachmentItem {
  ensureAttachmentsDir();
  const id = Math.random().toString(36).substring(2, 10);
  const ext = path.extname(file.originalname);
  const safeFilename = `${Date.now()}_${id}${ext}`;
  const targetPath = path.join(ATTACHMENTS_DIR, safeFilename);

  fs.copyFileSync(file.path, targetPath);

  return {
    id,
    originalName: file.originalname,
    filename: safeFilename,
    path: targetPath,
    size: file.size,
    mimeType: file.mimetype,
  };
}

export function deleteAttachment(filePath: string): boolean {
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      return true;
    }
  } catch (err) {
    console.error('Failed to delete attachment:', err);
  }
  return false;
}
