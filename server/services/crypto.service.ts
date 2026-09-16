import crypto from 'crypto';
import { env } from '../config/env';

function getKeyBuffer(): Buffer {
  let raw = env.ENCRYPTION_KEY;
  let buf = Buffer.from(raw, 'utf-8');
  if (buf.length === 32) return buf;

  // Try base64 decoding
  try {
    const b64 = Buffer.from(raw, 'base64');
    if (b64.length === 32) return b64;
  } catch {}

  // Pad or truncate to 32 bytes
  const padded = Buffer.alloc(32);
  buf.copy(padded, 0, 0, Math.min(buf.length, 32));
  return padded;
}

export function encryptPassword(plainText: string): string {
  const key = getKeyBuffer();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);

  let encrypted = cipher.update(plainText, 'utf8', 'hex');
  encrypted += cipher.final('hex');

  const authTag = cipher.getAuthTag().toString('hex');

  return `${iv.toString('hex')}:${authTag}:${encrypted}`;
}

export function decryptPassword(cipherText: string): string {
  const key = getKeyBuffer();
  const parts = cipherText.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid cipherText format');
  }

  const [ivHex, authTagHex, encryptedHex] = parts;
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
  decrypted += decipher.final('utf8');

  return decrypted;
}
