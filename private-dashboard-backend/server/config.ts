import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = path.resolve(ROOT_DIR, 'data');
export const DB_PATH = path.resolve(DATA_DIR, 'dashboard.db');

export const DEFAULT_RETINA_API_BASE_URL = 'https://api.result.retinabd.org';

// In-memory fallback secret if DASHBOARD_SESSION_SECRET is not provided in environment
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

export function getSessionSecret(): string {
  const envSecret = process.env.DASHBOARD_SESSION_SECRET?.trim();
  if (envSecret && envSecret !== 'replace_with_a_secure_random_secret') {
    return envSecret;
  }
  return EPHEMERAL_SESSION_SECRET;
}

/**
 * Encryption key for storing Retina master password in local SQLite when configured via UI.
 * Uses DASHBOARD_SESSION_SECRET when set; otherwise derives a deterministic machine-local key
 * so saved UI settings survive dev server restarts without writing plaintext secrets.
 */
function getMasterPasswordCipherKey(): Buffer {
  const envSecret = process.env.DASHBOARD_SESSION_SECRET?.trim();
  const seed =
    envSecret && envSecret !== 'replace_with_a_secure_random_secret'
      ? `retina-cipher:${envSecret}`
      : `retina-local-cipher:${ROOT_DIR}:${process.env.APP_URL ?? 'local'}`;
  return crypto.createHash('sha256').update(seed).digest();
}

export function encryptSecret(plaintext: string): string {
  const key = getMasterPasswordCipherKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(payload: string): string | null {
  try {
    const parts = payload.split(':');
    if (parts.length !== 3) return null;
    const [ivHex, tagHex, dataHex] = parts;
    const key = getMasterPasswordCipherKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  // IPv4 private / link-local / CGNAT ranges
  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
    return true;
  }
  return false;
}

/**
 * Validates and normalizes the Retina API Base URL to prevent SSRF and malformed URLs.
 */
export function validateRetinaBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid API Base URL format.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('API Base URL must use HTTPS.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('API Base URL must not contain embedded credentials.');
  }
  if (isPrivateOrLoopbackHost(parsed.hostname)) {
    throw new Error('Private or loopback API hosts are not permitted.');
  }
  return `${parsed.protocol}//${parsed.host}${parsed.pathname === '/' ? '' : parsed.pathname}`.replace(
    /\/+$/,
    '',
  );
}

export function getPort(): number {
  const raw = Number(process.env.PORT || 3000);
  return Number.isFinite(raw) && raw > 0 ? raw : 3000;
}
