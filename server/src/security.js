import dns from 'node:dns/promises';
import net from 'node:net';
import { config } from './config.js';

function isBlockedIpv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  // Loopback, unspecified, link-local / cloud metadata
  if (a === 0 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a >= 224) return true; // multicast / reserved
  if (!config.allowPrivateUrls) {
    if (a === 10) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT / Tailscale
  }
  return false;
}

function isBlockedIpv6(ip) {
  const lower = ip.toLowerCase();
  if (lower === '::1' || lower === '::' || lower.startsWith('fe80:') || lower.startsWith('ff')) {
    return true;
  }
  if (lower.startsWith('::ffff:')) {
    const v4 = lower.slice(7);
    if (net.isIPv4(v4)) return isBlockedIpv4(v4);
  }
  if (!config.allowPrivateUrls) {
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
  }
  return false;
}

export function isBlockedIp(ip) {
  const family = net.isIP(ip);
  if (family === 4) return isBlockedIpv4(ip);
  if (family === 6) return isBlockedIpv6(ip);
  return true;
}

export async function validateSafeRemoteUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid URL: ${rawUrl}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Unsupported URL protocol "${parsed.protocol}"; only http and https are allowed.`);
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal'
  ) {
    throw new Error(`Blocked host "${hostname}" for safety.`);
  }

  if (net.isIP(hostname)) {
    if (isBlockedIp(hostname)) {
      throw new Error(`Blocked target IP "${hostname}" for safety.`);
    }
    return parsed;
  }

  try {
    const records = await dns.lookup(hostname, { all: true });
    if (!records || records.length === 0) {
      throw new Error(`Could not resolve hostname "${hostname}".`);
    }
    for (const rec of records) {
      if (isBlockedIp(rec.address)) {
        throw new Error(`Hostname "${hostname}" resolves to blocked address "${rec.address}".`);
      }
    }
  } catch (err) {
    if (err.message.includes('Blocked') || err.message.includes('blocked')) throw err;
    throw new Error(`DNS lookup failed for "${hostname}": ${err.message}`);
  }

  return parsed;
}

export function sanitizeFilename(name, fallback = 'asset') {
  const cleaned = String(name || fallback)
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120);
  return cleaned || fallback;
}

export function isLocalAssetUrl(url) {
  return typeof url === 'string' && /^\/assets\/[a-zA-Z0-9._-]+$/.test(url);
}
