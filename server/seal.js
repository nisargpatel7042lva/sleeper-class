// Locks a ride so that the browser can keep it: nobody can read who the murderer is, or change anything.
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { deflateRawSync, inflateRawSync } from 'node:zlib';

export function createSeal(secret) {
  const key = Buffer.from(hkdfSync('sha256', secret, '', 'sleeper-class ride', 32));
  return {
    close(data) {
      const iv = randomBytes(12); const c = createCipheriv('aes-256-gcm', key, iv);
      const body = Buffer.concat([c.update(deflateRawSync(JSON.stringify(data))), c.final()]);
      return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
    },
    // Returns null for anything this server did not lock itself.
    open(text) {
      try {
        const raw = Buffer.from(String(text), 'base64'); const d = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12), { authTagLength: 16 });
        d.setAuthTag(raw.subarray(12, 28));
        return JSON.parse(inflateRawSync(Buffer.concat([d.update(raw.subarray(28)), d.final()]), { maxOutputLength: 5_000_000 }));
      } catch { return null; }
    },
  };
}
