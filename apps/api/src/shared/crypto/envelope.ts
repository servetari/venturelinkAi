import crypto from 'node:crypto';
import { env } from '../../config/env.js';

/**
 * Envelope encryption (AES-256-GCM).
 *
 *   plaintext  --(AES-256-GCM, fresh DEK)-->  ciphertext + iv + authTag
 *   DEK        --(AES-256-GCM, KEK from env)-->  wrappedDek
 *
 * The KEK is loaded from `KMS_MASTER_KEY` (format: "base64:<32 bytes>").
 * In production we will swap this out for a real KMS client (DL-10).
 */

function loadKek(): Buffer {
  const raw = env.KMS_MASTER_KEY;
  if (raw.startsWith('base64:')) {
    const buf = Buffer.from(raw.slice('base64:'.length), 'base64');
    if (buf.length !== 32) {
      throw new Error('KMS_MASTER_KEY must decode to exactly 32 bytes (AES-256)');
    }
    return buf;
  }
  // Fallback: treat as utf8; pad/truncate to 32 bytes deterministically.
  const buf = crypto.createHash('sha256').update(raw, 'utf8').digest();
  return buf;
}

const KEK = loadKek();

export interface EnvelopeBlob {
  ciphertext: Buffer;
  iv: Buffer;
  authTag: Buffer;
  wrappedDek: Buffer;
}

export function encrypt(plaintext: Buffer): EnvelopeBlob {
  const dek = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', dek, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();

  // Wrap DEK with KEK
  const kekIv = crypto.randomBytes(12);
  const kekCipher = crypto.createCipheriv('aes-256-gcm', KEK, kekIv);
  const wrappedBody = Buffer.concat([kekCipher.update(dek), kekCipher.final()]);
  const kekAuthTag = kekCipher.getAuthTag();
  // Pack wrappedDek = [kekIv(12) | kekAuthTag(16) | wrappedBody]
  const wrappedDek = Buffer.concat([kekIv, kekAuthTag, wrappedBody]);

  return { ciphertext, iv, authTag, wrappedDek };
}

export function decrypt(blob: EnvelopeBlob): Buffer {
  const kekIv = blob.wrappedDek.subarray(0, 12);
  const kekAuthTag = blob.wrappedDek.subarray(12, 28);
  const wrappedBody = blob.wrappedDek.subarray(28);

  const kekDecipher = crypto.createDecipheriv('aes-256-gcm', KEK, kekIv);
  kekDecipher.setAuthTag(kekAuthTag);
  const dek = Buffer.concat([kekDecipher.update(wrappedBody), kekDecipher.final()]);

  const decipher = crypto.createDecipheriv('aes-256-gcm', dek, blob.iv);
  decipher.setAuthTag(blob.authTag);
  return Buffer.concat([decipher.update(blob.ciphertext), decipher.final()]);
}

export function sha256(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}
