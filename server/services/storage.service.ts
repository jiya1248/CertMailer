import fs from 'fs';
import path from 'path';
import { storageDir, templatesDir, certificatesDir, previewsDir } from '../config/env';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';

// Ensure local storage directories exist for local development
[storageDir, templatesDir, certificatesDir, previewsDir].forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

let s3Client: S3Client | null = null;

if (process.env.R2_BUCKET_NAME && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY) {
  const endpoint = process.env.R2_ENDPOINT || (process.env.R2_ACCOUNT_ID ? `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com` : undefined);
  
  s3Client = new S3Client({
    region: 'auto',
    endpoint: endpoint,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    },
  });
}

export const storageService = {
  isCloudStorage(): boolean {
    return !!s3Client && !!process.env.R2_BUCKET_NAME;
  },

  /**
   * Uploads a buffer to storage (local file system or Cloudflare R2).
   * @param key Relative storage key (e.g., 'templates/my_template.pdf')
   * @param body Binary Buffer content
   * @param contentType MIME type of the object
   * @returns Key or local full path
   */
  async putObject(key: string, body: Buffer, contentType?: string): Promise<string> {
    const normalizedKey = key.replace(/\\/g, '/');
    if (this.isCloudStorage() && s3Client) {
      await s3Client.send(
        new PutObjectCommand({
          Bucket: process.env.R2_BUCKET_NAME!,
          Key: normalizedKey,
          Body: body,
          ContentType: contentType || 'application/octet-stream',
        })
      );
      return normalizedKey;
    } else {
      const fullPath = path.join(storageDir, normalizedKey);
      const parentDir = path.dirname(fullPath);
      if (!fs.existsSync(parentDir)) {
        fs.mkdirSync(parentDir, { recursive: true });
      }
      fs.writeFileSync(fullPath, body);
      return fullPath;
    }
  },

  /**
   * Retrieves an object as a Buffer from storage.
   * @param keyOrPath Key or local filepath
   */
  async getObjectBuffer(keyOrPath: string): Promise<Buffer> {
    if (this.isCloudStorage() && s3Client) {
      const key = keyOrPath.startsWith(storageDir) 
        ? path.relative(storageDir, keyOrPath).replace(/\\/g, '/') 
        : keyOrPath.replace(/\\/g, '/');
      const response = await s3Client.send(
        new GetObjectCommand({
          Bucket: process.env.R2_BUCKET_NAME!,
          Key: key,
        })
      );
      const byteArray = await response.Body?.transformToByteArray();
      if (!byteArray) throw new Error(`Empty file stream returned for storage key: ${key}`);
      return Buffer.from(byteArray);
    } else {
      const fullPath = path.isAbsolute(keyOrPath) ? keyOrPath : path.join(storageDir, keyOrPath);
      return fs.readFileSync(fullPath);
    }
  },

  /**
   * Deletes an object from storage.
   */
  async deleteObject(keyOrPath: string): Promise<void> {
    if (this.isCloudStorage() && s3Client) {
      const key = keyOrPath.startsWith(storageDir) 
        ? path.relative(storageDir, keyOrPath).replace(/\\/g, '/') 
        : keyOrPath.replace(/\\/g, '/');
      await s3Client.send(
        new DeleteObjectCommand({
          Bucket: process.env.R2_BUCKET_NAME!,
          Key: key,
        })
      );
    } else {
      const fullPath = path.isAbsolute(keyOrPath) ? keyOrPath : path.join(storageDir, keyOrPath);
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
      }
    }
  },

  /**
   * Checks if an object exists in storage.
   */
  async exists(keyOrPath: string): Promise<boolean> {
    if (this.isCloudStorage() && s3Client) {
      try {
        const key = keyOrPath.startsWith(storageDir) 
          ? path.relative(storageDir, keyOrPath).replace(/\\/g, '/') 
          : keyOrPath.replace(/\\/g, '/');
        await s3Client.send(
          new GetObjectCommand({
            Bucket: process.env.R2_BUCKET_NAME!,
            Key: key,
          })
        );
        return true;
      } catch {
        return false;
      }
    } else {
      const fullPath = path.isAbsolute(keyOrPath) ? keyOrPath : path.join(storageDir, keyOrPath);
      return fs.existsSync(fullPath);
    }
  },
};
