import { describe, it, expect } from 'vitest';
import { encryptPassword, decryptPassword } from '../../server/services/crypto.service';

describe('AES-256-GCM Crypto Service', () => {
  it('encrypts and decrypts plain text correctly round-trip', () => {
    const originalPassword = 'my-super-secret-gmail-app-password-1234';
    const encrypted = encryptPassword(originalPassword);

    expect(encrypted).not.toBe(originalPassword);
    expect(encrypted.split(':').length).toBe(3);

    const decrypted = decryptPassword(encrypted);
    expect(decrypted).toBe(originalPassword);
  });
});
