import fs from 'fs';
import path from 'path';
import { storageDir, isServerless } from '../config/env';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';

let s3Client: S3Client | null = null;
let detectedVercelAccess: 'public' | 'private' =
  process.env.VERCEL_BLOB_ACCESS === 'private' ? 'private' : 'public';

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

function isVercelBlobAvailable(): boolean {
  if (process.env.NODE_ENV === 'test') return false;
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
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

function isBlobAccessMismatchError(err: any): boolean {
  const msg = String(err?.message || '').toLowerCase();
  return msg.includes('private store') || msg.includes('public store') || msg.includes('access');
}

export const storageService = {
  isCloudStorage(): boolean {
    return this.isR2Storage() || isVercelBlobAvailable() || isNetlifyBlobsAvailable();
  },

  isR2Storage(): boolean {
    return Boolean(s3Client) && Boolean(process.env.R2_BUCKET_NAME);
  },

  /**
   * Uploads a buffer to storage (Cloudflare R2, Vercel Blob, Netlify Blobs, or local filesystem).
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

    if (isVercelBlobAvailable()) {
      const { put } = require('@vercel/blob');
      try {
        await put(normalizedKey, body, {
          access: detectedVercelAccess,
          allowOverwrite: true,
          addRandomSuffix: false,
          contentType: contentType || 'application/octet-stream',
        });
      } catch (err: any) {
        if (isBlobAccessMismatchError(err)) {
          detectedVercelAccess = detectedVercelAccess === 'public' ? 'private' : 'public';
          await put(normalizedKey, body, {
            access: detectedVercelAccess,
            allowOverwrite: true,
            addRandomSuffix: false,
            contentType: contentType || 'application/octet-stream',
          });
        } else {
          throw err;
        }
      }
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

    if (isVercelBlobAvailable()) {
      if (path.isAbsolute(keyOrPath) && fs.existsSync(keyOrPath)) {
        return fs.readFileSync(keyOrPath);
      }
      const { get } = require('@vercel/blob');
      let result: any;
      try {
        result = await get(key, { access: detectedVercelAccess, useCache: false });
      } catch (err: any) {
        if (isBlobAccessMismatchError(err)) {
          detectedVercelAccess = detectedVercelAccess === 'public' ? 'private' : 'public';
          result = await get(key, { access: detectedVercelAccess, useCache: false });
        } else {
          throw err;
        }
      }
      if (!result || !result.stream) {
        throw new Error(`Object not found in Vercel Blob: ${key}`);
      }
      const ab = await new Response(result.stream).arrayBuffer();
      return Buffer.from(ab);
    }

    if (isNetlifyBlobsAvailable()) {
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

    if (isVercelBlobAvailable()) {
      const { del } = require('@vercel/blob');
      await del(key);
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

    if (isVercelBlobAvailable()) {
      try {
        const { head } = require('@vercel/blob');
        await head(key);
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
