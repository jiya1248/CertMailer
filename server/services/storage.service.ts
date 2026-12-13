import fs from 'fs';
import path from 'path';
import { storageDir, isServerless } from '../config/env';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';

let s3Client: S3Client | null = null;

if (process.env.R2_BUCKET_NAME && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY) {
  const endpoint =
    process.env.R2_ENDPOINT ||
    (process.env.R2_ACCOUNT_ID ? `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com` : undefined);

  s3Client = new S3Client({
    region: 'auto',
    endpoint,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    },
  });
}

function isNetlifyBlobsAvailable(): boolean {
  if (process.env.NODE_ENV === 'test') return false;
  return Boolean(
    process.env.NETLIFY_BLOBS_CONTEXT ||
      (globalThis as any).netlifyBlobsContext ||
      process.env.NETLIFY
  );
}

function getNetlifyBlobStore() {
  const { getStore } = require('@netlify/blobs');
  return getStore('certmailer-storage');
}

function toStorageKey(keyOrPath: string): string {
  if (path.isAbsolute(keyOrPath)) {
    const rel = path.relative(storageDir, keyOrPath);
    if (!rel.startsWith('..') && !path.isAbsolute(rel)) {
      return rel.replace(/\\/g, '/');
    }
  }
  return keyOrPath.replace(/\\/g, '/').replace(/^\/+/, '');
}

export const storageService = {
  isCloudStorage(): boolean {
    return (Boolean(s3Client) && Boolean(process.env.R2_BUCKET_NAME)) || isNetlifyBlobsAvailable();
  },

  isR2Storage(): boolean {
    return Boolean(s3Client) && Boolean(process.env.R2_BUCKET_NAME);
  },

  /**
   * Uploads a buffer to storage (Cloudflare R2, Netlify Blobs, or local filesystem).
   * Returns the storage key (cloud) or local full path (local disk).
   */
  async putObject(key: string, body: Buffer, contentType?: string): Promise<string> {
    const normalizedKey = toStorageKey(key);

    if (this.isR2Storage() && s3Client) {
      await s3Client.send(
        new PutObjectCommand({
          Bucket: process.env.R2_BUCKET_NAME!,
          Key: normalizedKey,
          Body: body,
          ContentType: contentType || 'application/octet-stream',
        })
      );
      return normalizedKey;
    }

    if (isNetlifyBlobsAvailable()) {
      const store = getNetlifyBlobStore();
      const arrayBuffer = body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) as ArrayBuffer;
      await store.set(normalizedKey, arrayBuffer, {
        metadata: contentType ? { contentType } : undefined,
      });
      return normalizedKey;
    }

    const fullPath = path.join(storageDir, normalizedKey);
    const parentDir = path.dirname(fullPath);
    if (!fs.existsSync(parentDir)) {
      fs.mkdirSync(parentDir, { recursive: true });
    }
    fs.writeFileSync(fullPath, body);
    return fullPath;
  },

  /**
   * Retrieves an object as a Buffer from storage.
   */
  async getObjectBuffer(keyOrPath: string): Promise<Buffer> {
    const key = toStorageKey(keyOrPath);

    if (this.isR2Storage() && s3Client) {
      const response = await s3Client.send(
        new GetObjectCommand({
          Bucket: process.env.R2_BUCKET_NAME!,
          Key: key,
        })
      );
      const byteArray = await response.Body?.transformToByteArray();
      if (!byteArray) throw new Error(`Empty file stream returned for storage key: ${key}`);
      return Buffer.from(byteArray);
    }

    if (isNetlifyBlobsAvailable()) {
      // Allow reading temporary files created inside os.tmpdir() during upload processing
      if (path.isAbsolute(keyOrPath) && fs.existsSync(keyOrPath)) {
        return fs.readFileSync(keyOrPath);
      }
      const store = getNetlifyBlobStore();
      const arrayBuffer = await store.get(key, { type: 'arrayBuffer' });
      if (!arrayBuffer) {
        throw new Error(`Object not found in Netlify Blobs: ${key}`);
      }
      return Buffer.from(arrayBuffer);
    }

    const fullPath = path.isAbsolute(keyOrPath) ? keyOrPath : path.join(storageDir, key);
    return fs.readFileSync(fullPath);
  },

  /**
   * Deletes an object from storage.
   */
  async deleteObject(keyOrPath: string): Promise<void> {
    const key = toStorageKey(keyOrPath);

    if (this.isR2Storage() && s3Client) {
      await s3Client.send(
        new DeleteObjectCommand({
          Bucket: process.env.R2_BUCKET_NAME!,
          Key: key,
        })
      );
      return;
    }

    if (isNetlifyBlobsAvailable()) {
      const store = getNetlifyBlobStore();
      await store.delete(key);
      return;
    }

    const fullPath = path.isAbsolute(keyOrPath) ? keyOrPath : path.join(storageDir, key);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  },

  /**
   * Checks if an object exists in storage.
   */
  async exists(keyOrPath: string): Promise<boolean> {
    const key = toStorageKey(keyOrPath);

    if (this.isR2Storage() && s3Client) {
      try {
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
    }

    if (isNetlifyBlobsAvailable()) {
      try {
        const store = getNetlifyBlobStore();
        const meta = await store.getMetadata(key);
        return meta !== null;
      } catch {
        return false;
      }
    }

    const fullPath = path.isAbsolute(keyOrPath) ? keyOrPath : path.join(storageDir, key);
    return fs.existsSync(fullPath);
  },
};

export { isServerless };
