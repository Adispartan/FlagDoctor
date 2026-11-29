import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

/** Identifier for database rows whose primary key is a Postgres `uuid`. */
export function newId(): string {
  return randomUUID();
}

export function hashToken(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/** Cloudflare Workers cap PBKDF2 at 100,000 iterations, so that is the portable maximum. */
const PBKDF2_ITERATIONS = 100_000;

async function pbkdf2(password: string, salt: Uint8Array, iterations: number): Promise<Buffer> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: new Uint8Array(salt), iterations },
    key,
    256,
  );
  return Buffer.from(bits);
}

/** Format: `pbkdf2$sha256$<iterations>$<salt>$<hash>` (base64url). */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await pbkdf2(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2$sha256$${PBKDF2_ITERATIONS}$${salt.toString('base64url')}$${derived.toString('base64url')}`;
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    if (passwordHash.startsWith('pbkdf2$')) {
      const [, , iterationText, saltText, hashText] = passwordHash.split('$');
      const iterations = Number(iterationText);
      if (!saltText || !hashText || !Number.isInteger(iterations) || iterations < 1) return false;
      const expected = Buffer.from(hashText, 'base64url');
      const actual = await pbkdf2(password, Buffer.from(saltText, 'base64url'), iterations);
      return expected.length === actual.length && timingSafeEqual(expected, actual);
    }
    if (passwordHash.startsWith('$argon2')) {
      // Accounts created before the Workers port. The native module only exists on Node, so it
      // is imported lazily and by a computed name that bundlers leave alone.
      const moduleName = '@node-rs/argon2';
      const argon2 = (await import(/* @vite-ignore */ moduleName)) as {
        verify(hash: string, password: string): Promise<boolean>;
      };
      return await argon2.verify(passwordHash, password);
    }
    return false;
  } catch {
    return false;
  }
}

export function encryptSecret(plaintext: string, hexKey: string): string {
  const key = Buffer.from(hexKey, 'hex');
  if (key.length !== 32) throw new Error('Credential encryption key must be 32 bytes');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return `v1:${iv.toString('base64url')}:${cipher.getAuthTag().toString('base64url')}:${ciphertext.toString('base64url')}`;
}

export function decryptSecret(payload: string, hexKey: string): string {
  const [version, ivText, tagText, ciphertextText] = payload.split(':');
  if (version !== 'v1' || !ivText || !tagText || !ciphertextText) {
    throw new Error('Invalid encrypted secret envelope');
  }
  const key = Buffer.from(hexKey, 'hex');
  if (key.length !== 32) throw new Error('Credential encryption key must be 32 bytes');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivText, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagText, 'base64url'));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(ciphertextText, 'base64url')),
    decipher.final(),
  ]);
  return plaintext.toString('utf8');
}
