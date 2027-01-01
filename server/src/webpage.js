import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { config } from './config.js';
import { validateSafeRemoteUrl } from './security.js';

const CHROMIUM_CANDIDATES = [
  config.chromiumPath,
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

export function findChromiumBinary() {
  for (const candidate of CHROMIUM_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

export async function probeEmbeddability(rawUrl) {
  await validateSafeRemoteUrl(rawUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(rawUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
      },
    });
    if (res.url && res.url !== rawUrl) {
      await validateSafeRemoteUrl(res.url);
    }
    const xfo = (res.headers.get('x-frame-options') || '').toLowerCase().trim();
    const csp = (res.headers.get('content-security-policy') || '').toLowerCase();
    const contentType = (res.headers.get('content-type') || '').toLowerCase();

    let blocked = false;
    let reason = null;

    if (xfo.includes('deny') || xfo.includes('sameorigin')) {
      blocked = true;
      reason = `X-Frame-Options: ${xfo}`;
    }

    const faMatch = csp.match(/frame-ancestors\s+([^;]+)/);
    if (faMatch) {
      const rule = faMatch[1].trim();
      if (!rule.includes('*')) {
        blocked = true;
        reason = `CSP frame-ancestors: ${rule}`;
      }
    }

    try {
      await res.body?.cancel();
    } catch {
      // ignore
    }

    return {
      embeddable: !blocked,
      reason,
      status: res.status,
      finalUrl: res.url || rawUrl,
      contentType,
    };
  } catch (err) {
    return {
      embeddable: false,
      reason: `Probe failed: ${err.message}`,
      status: 0,
      finalUrl: rawUrl,
      contentType: '',
    };
  } finally {
    clearTimeout(timer);
  }
}

// ---------- Shared Playwright Chromium Pool (low RAM, concurrent-safe) ----------
let sharedBrowserPromise = null;
let activeCaptures = 0;
const waitQueue = [];
const MAX_CONCURRENT_CAPTURES = 3;

async function acquireCaptureSlot() {
  if (activeCaptures < MAX_CONCURRENT_CAPTURES) {
    activeCaptures++;
    return;
  }
  await new Promise((resolve) => waitQueue.push(resolve));
  activeCaptures++;
}

function releaseCaptureSlot() {
  activeCaptures = Math.max(0, activeCaptures - 1);
  const next = waitQueue.shift();
  if (next) next();
}

async function getBrowser() {
  const executablePath = findChromiumBinary();
  if (!executablePath) {
    throw new Error('Headless Chromium is not available in this container to render webpage snapshots.');
  }
  if (sharedBrowserPromise) {
    try {
      const b = await sharedBrowserPromise;
      if (b && b.isConnected()) return b;
    } catch {
      // relaunch
    }
    sharedBrowserPromise = null;
  }
  sharedBrowserPromise = chromium.launch({
    executablePath,
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--hide-scrollbars',
      '--mute-audio',
      '--disable-extensions',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });
  const browser = await sharedBrowserPromise;
  browser.on('disconnected', () => {
    sharedBrowserPromise = null;
  });
  return browser;
}

// Optional Firecrawl MCP fallback when Playwright hits bot/Cloudflare walls
async function firecrawlScreenshotFallback(rawUrl) {
  const endpoint = String(process.env.FIRECRAWL_MCP_URL || '').trim();
  const token = String(process.env.FIRECRAWL_MCP_TOKEN || '').trim();
  if (!endpoint || !token) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 18000);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: 'firecrawl_scrape',
          arguments: { url: rawUrl, formats: ['screenshot'], onlyMainContent: false },
        },
      }),
    });
    if (!res.ok) return null;
    const text = await res.text();
    const urlMatch = text.match(/https?:\/\/[^\s"'\\]+\.(?:png|jpg|jpeg|webp)[^\s"'\\]*/i);
    if (urlMatch) {
      const imgRes = await fetch(urlMatch[0], { signal: AbortSignal.timeout(8000) });
      if (imgRes.ok) return Buffer.from(await imgRes.arrayBuffer());
    }
    const b64Match = text.match(/data:image\/(?:png|jpeg|webp);base64,([A-Za-z0-9+/=]+)/);
    if (b64Match) return Buffer.from(b64Match[1], 'base64');
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function renderWebpageSnapshot(rawUrl, options = {}) {
  if (!options.allowLoopbackInternal) {
    await validateSafeRemoteUrl(rawUrl);
  }

  const width = Math.min(Math.max(Number(options.width) || 1280, 640), 3840);
  const height = Math.min(Math.max(Number(options.height) || 800, 360), 2160);
  const waitMs = Math.min(Math.max(Number(options.waitMs) || 2200, 400), 12000);
  const fullPage = Boolean(options.fullPage);

  await acquireCaptureSlot();
  let context = null;
  try {
    const browser = await getBrowser();
    context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: 1,
      ignoreHTTPSErrors: true,
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);

    await page.goto(rawUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await Promise.race([
      page.waitForLoadState('networkidle').catch(() => {}),
      new Promise((r) => setTimeout(r, waitMs)),
    ]);
    // Give CSS animations / srcdoc iframes a brief paint frame
    await new Promise((r) => setTimeout(r, Math.min(800, Math.max(300, Math.round(waitMs / 3)))));

    const png = await page.screenshot({ type: 'png', fullPage });
    return Buffer.from(png);
  } catch (err) {
    if (!options.allowLoopbackInternal) {
      const fcPng = await firecrawlScreenshotFallback(rawUrl);
      if (fcPng && fcPng.length > 5000) return fcPng;
    }
    throw err;
  } finally {
    if (context) {
      try {
        await context.close();
      } catch {
        // ignore
      }
    }
    releaseCaptureSlot();
  }
}
