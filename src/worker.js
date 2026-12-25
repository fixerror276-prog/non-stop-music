import { Hono } from 'hono';
import { cors } from 'hono/cors';
import CryptoJS from 'crypto-js';
import { AuthStore } from './db-neon.js';
import { handleSeoRequest } from './seo.mjs';

const app = new Hono();

// 0. Global Error Tracking & Feature Flag Defaults
const recentTrackedErrors = [];
function recordTrackedError(source, err, path = '') {
  const entry = {
    ts: new Date().toISOString(),
    source,
    path,
    message: err && err.message ? String(err.message).slice(0, 300) : String(err || 'Unknown error').slice(0, 300)
  };
  recentTrackedErrors.unshift(entry);
  if (recentTrackedErrors.length > 50) recentTrackedErrors.length = 50;
  console.error('[ErrorTracker]', JSON.stringify(entry));
}

app.onError((err, c) => {
  recordTrackedError('worker', err, c.req.path);
  return c.json({ ok: false, error: 'Internal server error' }, 500);
});

const DEFAULT_FEATURE_FLAGS = {
  darkMode: true,
  syncedLyrics: true,
  smartRadio: true,
  songDownloads: true,
  undoActions: true,
  clearFormErrors: true,
  clientErrorTracking: true
};

// 1. Strict CORS (only allow nonstopmusic.in & local dev origins)
const ALLOWED_ORIGINS = new Set([
  'https://nonstopmusic.in',
  'https://www.nonstopmusic.in',
  'https://play.non-stop-music.workers.dev'
]);
app.use('*', cors({
  origin: (origin) => {
    if (!origin) return 'https://nonstopmusic.in';
    if (ALLOWED_ORIGINS.has(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
      return origin;
    }
    return '';
  },
  allowMethods: ['GET', 'POST', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization', 'X-NSM-Key']
}));

// 2. Security Headers (HSTS Force HTTPS, Clickjacking, MIME Sniffing, Referrer, Permissions)
app.use('*', async (c, next) => {
  await next();
  c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
});

// 3. Per-IP & Login Brute-Force Rate Limiter for Auth & Admin endpoints
const ipRateBuckets = new Map();
const loginIpBuckets = new Map();
const loginFailBuckets = new Map();

function checkSlidingBucket(map, key, limit, windowMs) {
  const now = Date.now();
  const bucket = map.get(key) || { count: 0, resetAt: now + windowMs };
  if (now > bucket.resetAt) {
    bucket.count = 0;
    bucket.resetAt = now + windowMs;
  }
  bucket.count++;
  map.set(key, bucket);
  if (map.size > 2000) map.clear();
  return { allowed: bucket.count <= limit, retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
}

app.use('/api/v1/*', async (c, next) => {
  const path = c.req.path;
  if (path.startsWith('/api/v1/auth/') || path.startsWith('/api/v1/admin/')) {
    const ip = c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
    const general = checkSlidingBucket(ipRateBuckets, ip, 30, 60000);
    if (!general.allowed) {
      c.header('Retry-After', String(general.retryAfterSec));
      return c.json({ status: 'error', message: 'Too many requests. Please try again later.' }, 429);
    }
    if (path === '/api/v1/auth/login') {
      const loginIp = checkSlidingBucket(loginIpBuckets, ip, 10, 60000);
      if (!loginIp.allowed) {
        c.header('Retry-After', String(loginIp.retryAfterSec));
        return c.json({ status: 'error', message: 'Too many login attempts. Please try again later.' }, 429);
      }
    }
  }
  await next();
});

function sanitizeText(val, maxLen = 120) {
  return String(val || '').replace(/[<>]/g, '').trim().slice(0, maxLen);
}

// --- WebCrypto Helpers ---
function randomHex(byteLength = 16) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

function randomOtpCode() {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(100000 + (arr[0] % 900000));
}

async function sha256Hex(input) {
  const data = new TextEncoder().encode(input);
  const hashBuf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuf), b => b.toString(16).padStart(2, '0')).join('');
}

// --- Signed Media Proxy & API Origin Protection ---
const ALLOWED_MEDIA_HOST_RE = /^([a-z0-9-]+\.)*(saavncdn\.com|ytimg\.com|googlevideo\.com|jiosaavn\.com|googleusercontent\.com)$|^images\.unsplash\.com$/i;

function isAllowedMediaHost(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    return ALLOWED_MEDIA_HOST_RE.test(u.hostname);
  } catch {
    return false;
  }
}

function toBase64Url(bytesOrStr) {
  const bytes = typeof bytesOrStr === 'string' ? new TextEncoder().encode(bytesOrStr) : new Uint8Array(bytesOrStr);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64UrlToBytes(b64u) {
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64u.length + 3) % 4);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function getMediaSecret(env) {
  return env?.JWT_SECRET || env?.ADMIN_ACCESS_KEY || env?.NEON_DATABASE_URL || 'nsm-media-proxy-v1';
}

async function xorMediaKeystream(secret, nonceB64, bytes) {
  const out = new Uint8Array(bytes.length);
  const enc = new TextEncoder();
  let offset = 0;
  let block = 0;
  while (offset < bytes.length) {
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(`${secret}:${nonceB64}:${block++}`)));
    const len = Math.min(32, bytes.length - offset);
    for (let i = 0; i < len; i++) out[offset + i] = bytes[offset + i] ^ digest[i];
    offset += len;
  }
  return out;
}

async function hmacSignBase64Url(secret, payload) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return toBase64Url(sigBuf).slice(0, 24);
}

async function signMediaToken(env, rawUrl, kind = 'img', ttlSec = 14400) {
  const secret = getMediaSecret(env);
  const exp = Math.floor(Date.now() / 1000) + ttlSec;
  const nonce = randomHex(6);
  const plain = new TextEncoder().encode(JSON.stringify({ u: rawUrl, k: kind, e: exp }));
  const cipher = toBase64Url(await xorMediaKeystream(secret, nonce, plain));
  const body = `${nonce}.${cipher}`;
  const sig = await hmacSignBase64Url(secret, body);
  return `${body}.${sig}`;
}

async function verifyMediaToken(env, token, expectedKind) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  const secret = getMediaSecret(env);
  if (parts.length === 2 && expectedKind === 'img') {
    const [payload, sig] = parts;
    if (!payload || !sig) return null;
    try {
      const expectedSig = await hmacSignBase64Url(secret, payload);
      if (!timingSafeStrEqual(sig, expectedSig)) return null;
      const data = JSON.parse(new TextDecoder().decode(fromBase64UrlToBytes(payload)));
      if (!data || data.k !== 'img' || !isAllowedMediaHost(data.u)) return null;
      return data.u;
    } catch {
      return null;
    }
  }
  if (parts.length !== 3) return null;
  const [nonce, cipher, sig] = parts;
  if (!nonce || !cipher || !sig) return null;
  try {
    const expectedSig = await hmacSignBase64Url(secret, `${nonce}.${cipher}`);
    if (!timingSafeStrEqual(sig, expectedSig)) return null;
    const plainBytes = await xorMediaKeystream(secret, nonce, fromBase64UrlToBytes(cipher));
    const data = JSON.parse(new TextDecoder().decode(plainBytes));
    if (!data || data.k !== expectedKind) return null;
    if (!data.e || data.e < Math.floor(Date.now() / 1000)) return null;
    if (!isAllowedMediaHost(data.u)) return null;
    return data.u;
  } catch {
    return null;
  }
}

async function toProxyAudioUrl(env, rawUrl) {
  if (!rawUrl || !String(rawUrl).startsWith('http')) return rawUrl || '';
  if (!isAllowedMediaHost(rawUrl)) return '';
  return `/api/media/stream?t=${encodeURIComponent(await signMediaToken(env, rawUrl, 'audio', 43200))}`;
}

async function toProxyImageUrl(env, rawUrl) {
  if (!rawUrl || !String(rawUrl).startsWith('http')) return rawUrl || '';
  if (!isAllowedMediaHost(rawUrl)) return '';
  return `/api/media/img?t=${encodeURIComponent(await signMediaToken(env, rawUrl, 'img', 365 * 24 * 3600))}`;
}

function isTrustedAppRequest(c) {
  const origin = c.req.header('origin') || '';
  const referer = c.req.header('referer') || '';
  const checkUrl = (val) => {
    if (!val) return false;
    try {
      const u = new URL(val);
      return ALLOWED_ORIGINS.has(u.origin) ||
        u.hostname === 'nonstopmusic.in' ||
        u.hostname.endsWith('.nonstopmusic.in') ||
        u.hostname === 'localhost' ||
        u.hostname === '127.0.0.1';
    } catch {
      return false;
    }
  };
  return checkUrl(origin) || checkUrl(referer);
}

function getProxyApiKey(env) {
  return env?.PROXY_API_KEY || 'nsm_proxy_k9x_2026';
}

const POST_ONLY_PROXY_PATHS = new Set([
  '/api/search',
  '/api/recommendations',
  '/api/v1/search',
  '/api/v1/stream/resolve',
  '/api/yt/resolve',
  '/api/suggestions'
]);

const protectedCatalogPaths = [
  '/api/search',
  '/api/recommendations',
  '/api/suggestions',
  '/api/v1/search',
  '/api/v1/stream/*',
  '/api/song/*',
  '/api/yt/*'
];
for (const p of protectedCatalogPaths) {
  app.use(p, async (c, next) => {
    if (!isTrustedAppRequest(c)) {
      return c.json({ error: 'Forbidden: direct API access restricted' }, 403);
    }
    if (POST_ONLY_PROXY_PATHS.has(c.req.path)) {
      if (c.req.method !== 'POST') {
        return c.json({ error: 'Method Not Allowed: use POST' }, 405);
      }
      const reqKey = (c.req.header('x-nsm-key') || '').trim();
      if (!timingSafeStrEqual(reqKey, getProxyApiKey(c.env))) {
        return c.json({ error: 'Forbidden: invalid proxy API key' }, 403);
      }
    }
    await next();
  });
}

app.get('/api/media/stream', async (c) => {
  const token = (c.req.query('t') || '').trim();
  const targetUrl = await verifyMediaToken(c.env, token, 'audio');
  if (!targetUrl) return c.json({ error: 'Invalid or expired media token' }, 403);

  const rangeHeader = c.req.header('range');
  const fetchHeaders = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', Accept: '*/*' };
  if (rangeHeader) fetchHeaders['Range'] = rangeHeader;

  try {
    const upstream = await fetch(targetUrl, { headers: fetchHeaders, signal: AbortSignal.timeout(12000) });
    if (!upstream.ok && upstream.status !== 206) return c.text('Upstream media error', 502);

    const headers = new Headers();
    headers.set('Content-Type', upstream.headers.get('content-type') || 'audio/mp4');
    headers.set('Accept-Ranges', 'bytes');
    headers.set('Cache-Control', 'private, max-age=3600');
    headers.set('X-Robots-Tag', 'noindex');
    const cl = upstream.headers.get('content-length');
    if (cl) headers.set('Content-Length', cl);
    const cr = upstream.headers.get('content-range');
    if (cr) headers.set('Content-Range', cr);

    return new Response(upstream.body, { status: upstream.status, headers });
  } catch {
    return c.text('Media stream timeout', 504);
  }
});

const STATIC_MEDIA_MAP = {
  m001: 'https://c.saavncdn.com/030/Valentine-Mashup-2026-Hindi-2026-20260213171140-500x500.jpg',
  m002: 'https://c.saavncdn.com/801/Jannat-Hindi-2008-20190629135803-500x500.jpg',
  m003: 'https://c.saavncdn.com/047/Jawan-Hindi-2023-20230921190854-500x500.jpg',
  m004: 'https://c.saavncdn.com/artists/Arijit_Singh_500x500.jpg',
  m005: 'https://c.saavncdn.com/092/ANIMAL-Hindi-2023-20260724191152-500x500.jpg',
  m006: 'https://c.saavncdn.com/828/Backbone-Punjabi-2017-500x500.jpg',
  m007: 'https://c.saavncdn.com/992/Bad-Newz-Hindi-2024-20250730113701-500x500.jpg',
  m008: 'https://c.saavncdn.com/992/Bad-Newz-Hindi-2024-20250730113701-500x500.jpg',
  m009: 'https://c.saavncdn.com/408/Rockstar-Hindi-2011-20221212023139-500x500.jpg',
  m010: 'https://c.saavncdn.com/408/Rockstar-Hindi-2011-20221212023139-500x500.jpg',
  m011: 'https://c.saavncdn.com/346/Dilfek-Hindi-2026-20261005193449-500x500.jpg',
  m012: 'https://c.saavncdn.com/137/Guzarish-Punjabi-2026-20260928151003-500x500.jpg',
  m013: 'https://c.saavncdn.com/802/Popular-From-The-Idol-Vol-1-Music-from-the-HBO-Original-Series-English-2023-20230610103407-500x500.jpg',
  m014: 'https://c.saavncdn.com/artists/Prateek_Kuhad_500x500.jpg',
  m015: 'https://c.saavncdn.com/631/Romance-Assamese-2026-20261029132402-500x500.jpg',
  m016: 'https://c.saavncdn.com/262/Kebe-Aasi-Tu-Lo-Fi--Oriya-2021-20211213104926-500x500.jpg',
  m017: 'https://c.saavncdn.com/196/Tiger-Punjabi-2016-500x500.jpg',
  m018: 'https://c.saavncdn.com/452/Shiv-Upasana-Hindi-2009-20250217210122-500x500.jpg',
  m019: 'https://c.saavncdn.com/artists/Divine_500x500.jpg',
  m020: 'https://c.saavncdn.com/artists/Kumar_Sanu_500x500.jpg',
  m021: 'https://c.saavncdn.com/artists/Jagjit_Singh_500x500.jpg',
  m022: 'https://c.saavncdn.com/artists/Kishore_Kumar_500x500.jpg',
  m023: 'https://c.saavncdn.com/artists/Nucleya_500x500.jpg',
  m024: 'https://c.saavncdn.com/452/Shiv-Upasana-Hindi-2009-20250217210122-500x500.jpg',
  m025: 'https://c.saavncdn.com/128/Bajrangi-Bhaijaan-Hindi-2015-20260724191009-500x500.jpg',
  m026: 'https://c.saavncdn.com/047/Jawan-Hindi-2023-20230921190854-500x500.jpg',
  m028: 'https://c.saavncdn.com/871/Brahmastra-Original-Motion-Picture-Soundtrack-Hindi-2022-20221006155213-500x500.jpg',
  m029: 'https://c.saavncdn.com/410/Dil-To-Pagal-Hai-Hindi-1997-20190329145756-500x500.jpg',
  m030: 'https://c.saavncdn.com/022/Heeriye-feat-Arijit-Singh-Hindi-2023-20230928050405-500x500.jpg',
  m031: 'https://c.saavncdn.com/198/Shreya-Ghoshal-Romantic-Hits-Hindi-2026-20260623182752-500x500.jpg',
  m032: 'https://c.saavncdn.com/276/Ghost-English-2023-20231028142825-500x500.jpg',
  m033: 'https://c.saavncdn.com/504/Arz-Kiya-Hai-Coke-Studio-Bharat-Hindi-2025-20250818054005-500x500.jpg',
  m034: 'https://c.saavncdn.com/artists/Udit_Narayan_500x500.jpg',
  m035: 'https://c.saavncdn.com/209/MoonChild-Era-Punjabi-2021-20240715073449-500x500.jpg',
  m036: 'https://c.saavncdn.com/540/Humpty-Sharma-Ki-Dulhania-Hindi-2014-20190618095042-500x500.jpg',
  m037: 'https://c.saavncdn.com/436/Husn-Hindi-2023-20231129054140-500x500.jpg',
  m038: 'https://c.saavncdn.com/257/Ae-Dil-Hai-Mushkil-Hindi-2016-500x500.jpg',
  m039: 'https://c.saavncdn.com/485/Ankhon-Mein-Tum-Ho-Hindi-1997-500x500.jpg',
  m040: 'https://c.saavncdn.com/609/Moosetape-Punjabi-2021-20260626155141-500x500.jpg',
  m041: 'https://c.saavncdn.com/633/Azhar-1-Hindi-2016-500x500.jpg',
  m042: 'https://c.saavncdn.com/734/Champagne-Talk-Hindi-2022-20221008011951-500x500.jpg',
  m043: 'https://c.saavncdn.com/704/Still-Rollin-Punjabi-2023-20230512121542-500x500.jpg',
  m044: 'https://c.saavncdn.com/647/ANYWAY-Punjabi-2023-20260507164257-500x500.jpg'
};

async function proxyCachedImage(c, targetUrl) {
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const cacheKey = new Request(c.req.url, { method: 'GET' });
  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
  }

  try {
    const upstream = await fetch(targetUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', Accept: 'image/*,*/*' },
      signal: AbortSignal.timeout(8000)
    });
    if (!upstream.ok) return c.text('Image unavailable', 404);

    const headers = new Headers();
    headers.set('Content-Type', upstream.headers.get('content-type') || 'image/jpeg');
    headers.set('Cache-Control', 'public, max-age=86400');
    headers.set('X-Robots-Tag', 'noindex');
    const res = new Response(upstream.body, { status: 200, headers });
    if (cache) {
      try { c.executionCtx.waitUntil(cache.put(cacheKey, res.clone())); } catch {}
    }
    return res;
  } catch {
    return c.text('Image timeout', 504);
  }
}

app.get('/api/media/img', async (c) => {
  const token = (c.req.query('t') || '').trim();
  const targetUrl = await verifyMediaToken(c.env, token, 'img');
  if (!targetUrl) return c.text('Forbidden', 403);
  return proxyCachedImage(c, targetUrl);
});

app.get('/api/media/c/:id', async (c) => {
  const id = (c.req.param('id') || '').trim();
  const targetUrl = STATIC_MEDIA_MAP[id];
  if (!targetUrl) return c.text('Not found', 404);
  return proxyCachedImage(c, targetUrl);
});

app.get('/api/media/yt/:vid', async (c) => {
  const vid = (c.req.param('vid') || '').trim();
  if (!/^[a-zA-Z0-9_-]{6,16}$/.test(vid)) return c.text('Invalid id', 400);
  return proxyCachedImage(c, `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`);
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PASSWORD_POLICY_RE = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9]).{6,128}$/;

function timingSafeStrEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function pbkdf2Hex(password, saltHex, iterations = 100000) {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: new TextEncoder().encode(saltHex), iterations, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, '0')).join('');
}

async function hashPassword(password) {
  const salt = randomHex(16);
  const iterations = 100000;
  const hash = await pbkdf2Hex(password, salt, iterations);
  return `pbkdf2$${iterations}$${salt}$${hash}`;
}

async function verifyPassword(password, stored) {
  if (!stored || typeof password !== 'string') return false;
  if (stored.startsWith('pbkdf2$')) {
    const [, iterStr, salt, hash] = stored.split('$');
    const iterations = parseInt(iterStr, 10);
    if (!salt || !hash || !Number.isFinite(iterations) || iterations < 10000) return false;
    const testHash = await pbkdf2Hex(password, salt, iterations);
    return timingSafeStrEqual(testHash, hash);
  }
  if (stored.includes(':')) {
    const [salt, hash] = stored.split(':');
    const testHash = await sha256Hex(password + salt);
    return timingSafeStrEqual(testHash, hash);
  }
  const legacyHash = await sha256Hex(password);
  return timingSafeStrEqual(stored, legacyHash) || timingSafeStrEqual(stored, password);
}

function maskIdentifier(val) {
  if (!val) return '';
  if (val.includes('@')) {
    const [name, domain] = val.split('@');
    const masked = name.length > 2 ? name[0] + '***' + name[name.length - 1] : name[0] + '***';
    return masked + '@' + domain;
  }
  return val.slice(0, 3) + '***' + val.slice(-4);
}

function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, ...safe } = user;
  return safe;
}

// --- Brevo HTTP Email API (Cloudflare Workers compatible) ---
async function sendBrevoEmail(env, { to, otpCode, isPasswordReset = false }) {
  const apiKey = (env?.BREVO_API_KEY || '').trim();
  if (!apiKey) return { ok: false, error: 'BREVO_API_KEY not configured' };
  if (!to || !otpCode) return { ok: false, error: 'Missing recipient or OTP code' };

  const fromEmail = env?.SMTP_FROM_EMAIL || 'ytpr621@12791857.brevosend.com';
  const subject = isPasswordReset
    ? `Your Non Stop Music Password Reset Code: ${otpCode}`
    : `Your Non Stop Music Verification Code: ${otpCode}`;

  const htmlContent = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #121316; padding: 40px 20px; color: #f2f2f2;">
      <div style="max-width: 480px; margin: 0 auto; background-color: #1c1d22; border-radius: 16px; padding: 36px 32px; text-align: center; border: 1px solid rgba(255,255,255,0.08);">
        <div style="margin-bottom: 20px;">
          <span style="display: inline-block; background: #fe4559; color: #fff; font-weight: 900; font-size: 18px; padding: 6px 14px; border-radius: 99px;">Non Stop Music</span>
        </div>
        <h2 style="color: #ffffff; margin-top: 0; font-size: 24px; font-weight: 800;">${isPasswordReset ? 'Reset Your Password' : 'Verify Your Email'}</h2>
        <p style="color: #cbd5e1; font-size: 14px; margin: 16px 0 24px; line-height: 1.6;">
          ${isPasswordReset ? 'Use the 6-digit security code below to reset your password:' : 'Enter the 6-digit confirmation code below to verify your account:'}
        </p>
        <div style="background-color: #141518; border: 2px solid #fe4559; border-radius: 12px; padding: 18px 24px; font-size: 36px; font-weight: 800; letter-spacing: 10px; color: #fe4559; margin: 12px 0 24px;">
          ${otpCode}
        </div>
      </div>
    </div>
  `;

  try {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        sender: { name: 'Non Stop Music', email: fromEmail },
        to: [{ email: to }],
        subject,
        htmlContent
      })
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.warn('[Brevo API] Failed:', res.status, errText);
      return { ok: false, status: res.status, error: errText || `Brevo HTTP ${res.status}` };
    }
    return { ok: true, status: res.status };
  } catch (e) {
    console.warn('[Brevo API] Error:', e.message);
    return { ok: false, error: e.message };
  }
}

// --- Google Token Verifier ---
async function verifyGoogleToken(env, credential, accessToken = null) {
  const clientId = env?.GOOGLE_CLIENT_ID || '254466692985-6f6a09ehv1dvg2g4cr14m0ktqu2553vh.apps.googleusercontent.com';
  if (!credential && !accessToken) throw new Error('No Google token provided');

  if (credential) {
    const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
    if (!r.ok) throw new Error(`Google tokeninfo failed (${r.status})`);
    const payload = await r.json();
    if (clientId && payload.aud && payload.aud !== clientId && env?.STRICT_GOOGLE_AUD_CHECK === 'true') {
      throw new Error('Google token audience mismatch');
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.exp && Number(payload.exp) < nowSec) throw new Error('Google token expired');
    if (!payload.email) throw new Error('No email in Google token');
    return {
      sub: payload.sub,
      email: payload.email.toLowerCase(),
      name: payload.name || payload.email.split('@')[0],
      picture: payload.picture || '/avatars/p1.jpg',
      emailVerified: payload.email_verified === 'true' || payload.email_verified === true
    };
  }

  const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  if (!r.ok) throw new Error(`Google userinfo failed (${r.status})`);
  const payload = await r.json();
  if (!payload.email) throw new Error('No email in Google userinfo');
  return {
    sub: payload.sub,
    email: payload.email.toLowerCase(),
    name: payload.name || payload.email.split('@')[0],
    picture: payload.picture || '/avatars/p1.jpg',
    emailVerified: payload.email_verified === true
  };
}

// --- 0. Health & Integration Status ---
app.get('/api/v1/health', async (c) => {
  const db = await AuthStore.ping(c.env);
  return c.json({
    ok: true,
    neonDb: db,
    brevoConfigured: Boolean(c.env?.BREVO_API_KEY),
    smtpFromEmail: c.env?.SMTP_FROM_EMAIL || 'ytpr621@12791857.brevosend.com',
    googleClientIdConfigured: true,
    adminConfigured: {
      accessKey: Boolean(c.env?.ADMIN_ACCESS_KEY),
      email: Boolean(c.env?.ADMIN_EMAIL),
      password: Boolean(c.env?.ADMIN_PASSWORD)
    }
  });
});

// Track 1 unique guest record per IP (deduplicated via ON CONFLICT (ip))
app.post('/api/v1/guest/track', async (c) => {
  const ip = c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || '';
  const ua = c.req.header('user-agent') || '';
  const country = c.req.header('cf-ipcountry') || '';
  if (ip) {
    c.executionCtx?.waitUntil?.(AuthStore.trackGuest(c.env, { ip, userAgent: ua, country }));
    if (!c.executionCtx) await AuthStore.trackGuest(c.env, { ip, userAgent: ua, country });
  }
  return c.json({ ok: true });
});

// Site user & unique guest count stats
app.get('/api/v1/stats', async (c) => {
  const stats = await AuthStore.getStats(c.env);
  return c.json({ ok: true, ...stats });
});

// --- 0a. Admin Panel Auth (Zero Hardcoded Secrets) & Web Management API ---
function isAllowedAdminEmail(env, email) {
  const clean = (email || '').trim().toLowerCase();
  const configured = (env?.ADMIN_EMAIL || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  return configured.length > 0 && configured.includes(clean);
}

function isValidAdminKey(env, key) {
  const expected = (env?.ADMIN_ACCESS_KEY || '').trim();
  return Boolean(expected) && timingSafeStrEqual(String(key || '').trim(), expected);
}

async function requireAdminSession(c) {
  const authHeader = c.req.header('authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  if (!token || !token.startsWith('adm_')) return null;
  const session = await AuthStore.getSession(c.env, token);
  if (!session || session.user?.role !== 'admin' || !isAllowedAdminEmail(c.env, session.user?.email)) {
    return null;
  }
  return session;
}

async function serveCustom404(c) {
  if (c.env?.ASSETS) {
    try {
      const r = await c.env.ASSETS.fetch(new Request(new URL('/404', c.req.url).toString()));
      if (r && r.ok) {
        return new Response(r.body, { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
    } catch (e) {}
  }
  return c.text('Not Found', 404);
}

// Gate /admin and /admin.html behind ADMIN_ACCESS_KEY (?key=...) — returns custom 404 without valid key
async function handleAdminGate(c) {
  const key = c.req.query('key') || '';
  if (!isValidAdminKey(c.env, key)) {
    return serveCustom404(c);
  }
  if (c.env?.ASSETS) {
    const assetUrl = new URL('/admin-ui', c.req.url);
    return c.env.ASSETS.fetch(new Request(assetUrl.toString()));
  }
  return serveCustom404(c);
}
app.get('/admin', handleAdminGate);
app.get('/admin.html', handleAdminGate);
app.get('/admin-ui', serveCustom404);
app.get('/admin-ui.html', serveCustom404);
app.get('/404', serveCustom404);
app.all('/.env*', serveCustom404);
app.all('/.git*', serveCustom404);
app.get('/wrangler.jsonc', serveCustom404);
app.get('/package.json', serveCustom404);
app.get('/package-lock.json', serveCustom404);

// Health check endpoint (CDN, Worker & DB connectivity)
app.get('/api/health', async (c) => {
  const db = await AuthStore.ping(c.env);
  return c.json({
    ok: true,
    status: 'healthy',
    service: 'non-stop-music',
    environment: (c.env && c.env.ENVIRONMENT) || 'production',
    version: '2.6.0',
    timestamp: new Date().toISOString(),
    db
  }, 200, { 'Cache-Control': 'no-store' });
});

// Feature flags endpoint (merges admin site-config overrides with defaults)
app.get('/api/v1/flags', async (c) => {
  const config = await AuthStore.getSiteConfig(c.env);
  const flags = { ...DEFAULT_FEATURE_FLAGS, ...(config.featureFlags || {}) };
  return c.json({ ok: true, flags }, 200, { 'Cache-Control': 'public, max-age=60' });
});

// Client-side error tracking collector (rate-limited via /api/v1/* or lightweight cap)
app.post('/api/v1/client-error', async (c) => {
  const ip = c.req.header('cf-connecting-ip') || 'anon';
  const bucket = checkSlidingBucket(ipRateBuckets, 'cerr:' + ip, 20, 60000);
  if (!bucket.allowed) return c.json({ ok: false }, 429);
  const body = await c.req.json().catch(() => ({}));
  recordTrackedError('client', { message: body.message || 'Client JS error' }, String(body.url || '').slice(0, 120));
  return c.json({ ok: true });
});

// Admin view of recent tracked errors
app.get('/api/v1/admin/errors', async (c) => {
  const key = c.req.header('x-admin-key') || c.req.query('key') || '';
  if (!isValidAdminKey(c.env, key)) {
    return c.json({ status: 'error', message: 'Invalid admin access key.' }, 403);
  }
  return c.json({ ok: true, errors: recentTrackedErrors });
});

// Public site config for maintenance mode, announcement banner & signup toggle
app.get('/api/v1/site-config', async (c) => {
  const config = await AuthStore.getSiteConfig(c.env);
  return c.json({ ok: true, ...config });
});

// Step 1: Verify Access Key + Admin Email + Admin Password, then send 60s OTP ONLY to ADMIN_EMAIL
app.post('/api/v1/admin/send-otp', async (c) => {
  const { accessKey, email, password } = await c.req.json().catch(() => ({}));
  if (!isValidAdminKey(c.env, accessKey)) {
    return c.json({ status: 'error', message: 'Invalid admin access key.' }, 403);
  }
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !password) {
    return c.json({ status: 'error', message: 'Admin email and password are required.' }, 400);
  }
  if (!isAllowedAdminEmail(c.env, cleanEmail)) {
    return c.json({ status: 'error', message: 'Access denied: this email is not authorized for Admin.' }, 403);
  }
  const expectedPass = c.env?.ADMIN_PASSWORD || '';
  if (!expectedPass || password !== expectedPass) {
    return c.json({ status: 'error', message: 'Invalid admin password.' }, 401);
  }

  const existing = await AuthStore.getOtp(c.env, 'admin:' + cleanEmail);
  if (existing && Date.now() < existing.resendAllowedAt) {
    const waitSec = Math.ceil((existing.resendAllowedAt - Date.now()) / 1000);
    return c.json({ status: 'error', message: `Please wait ${waitSec}s before requesting a new admin OTP.` }, 429);
  }

  const rawCode = randomOtpCode();
  const salt = randomHex(16);
  const hash = await sha256Hex(rawCode + salt);
  await AuthStore.saveOtp(c.env, {
    identifier: 'admin:' + cleanEmail,
    hash,
    salt,
    mode: 'admin',
    attempts: 0,
    resendAllowedAt: Date.now() + 60 * 1000,
    expiresAt: Date.now() + 120 * 1000,
    createdAt: Date.now()
  });

  const mailRes = await sendBrevoEmail(c.env, { to: cleanEmail, otpCode: rawCode, isPasswordReset: false });
  if (!mailRes.ok) {
    return c.json({ status: 'error', message: `Email delivery failed: ${mailRes.error}` }, 502);
  }
  return c.json({ status: 'success', message: 'Admin OTP sent to your verified admin email (valid for 2 mins).', expiresIn: 120 });
});

// Step 2: Verify 60s Admin OTP & issue Admin session
app.post('/api/v1/admin/verify-otp', async (c) => {
  const { accessKey, email, code } = await c.req.json().catch(() => ({}));
  if (!isValidAdminKey(c.env, accessKey)) {
    return c.json({ status: 'error', message: 'Invalid admin access key.' }, 403);
  }
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!isAllowedAdminEmail(c.env, cleanEmail) || !code) {
    return c.json({ status: 'error', message: 'Authorized email and 6-digit OTP are required.' }, 400);
  }
  const pending = await AuthStore.getOtp(c.env, 'admin:' + cleanEmail);
  if (!pending || Date.now() > pending.expiresAt) {
    return c.json({ status: 'error', message: 'Admin OTP expired (60s limit). Please request a new OTP.' }, 400);
  }
  if (pending.attempts >= 5) {
    return c.json({ status: 'error', message: 'Too many invalid attempts.' }, 429);
  }
  const testHash = await sha256Hex(String(code).trim() + pending.salt);
  if (testHash !== pending.hash) {
    await AuthStore.incrementOtpAttempts(c.env, 'admin:' + cleanEmail);
    return c.json({ status: 'error', message: 'Invalid admin OTP code.' }, 400);
  }

  await AuthStore.deleteOtp(c.env, 'admin:' + cleanEmail);
  const token = 'adm_' + randomHex(32);
  const adminUser = { id: 'admin_' + cleanEmail, email: cleanEmail, name: 'Admin', role: 'admin' };
  await AuthStore.saveSession(c.env, token, adminUser, Date.now() + 7 * 24 * 60 * 60 * 1000);
  const ip = c.req.header('cf-connecting-ip') || '';
  await AuthStore.logAdminAction(c.env, { adminEmail: cleanEmail, action: 'admin_login', target: cleanEmail, ip, details: '2FA OTP verified' });
  return c.json({ status: 'success', token, admin: adminUser });
});

app.get('/api/v1/admin/dashboard', async (c) => {
  const session = await requireAdminSession(c);
  if (!session) return c.json({ status: 'error', message: 'Unauthorized' }, 401);
  const dashboard = await AuthStore.getAdminDashboard(c.env);
  return c.json({
    status: 'success',
    admin: session.user,
    health: {
      neonDb: Boolean(c.env?.DATABASE_URL),
      brevo: Boolean(c.env?.BREVO_API_KEY),
      googleAuth: true
    },
    ...dashboard
  });
});

app.post('/api/v1/admin/site-config', async (c) => {
  const session = await requireAdminSession(c);
  if (!session) return c.json({ status: 'error', message: 'Unauthorized' }, 401);
  const patch = await c.req.json().catch(() => ({}));
  const config = await AuthStore.saveSiteConfig(c.env, patch);
  await AuthStore.logAdminAction(c.env, { adminEmail: session.user.email, action: 'site_config_updated', target: 'global', ip: c.req.header('cf-connecting-ip') || '', details: `maint=${config.maintenanceMode}, signups=${config.signupsEnabled}` });
  return c.json({ status: 'success', siteConfig: config });
});

app.post('/api/v1/admin/user/ban', async (c) => {
  const session = await requireAdminSession(c);
  if (!session) return c.json({ status: 'error', message: 'Unauthorized' }, 401);
  const { email, banned } = await c.req.json().catch(() => ({}));
  if (!email) return c.json({ status: 'error', message: 'Email required' }, 400);
  if (isAllowedAdminEmail(c.env, email)) return c.json({ status: 'error', message: 'Cannot ban admin account' }, 400);
  await AuthStore.setUserBanned(c.env, email, Boolean(banned));
  await AuthStore.logAdminAction(c.env, { adminEmail: session.user.email, action: banned ? 'user_banned' : 'user_unbanned', target: email, ip: c.req.header('cf-connecting-ip') || '' });
  return c.json({ status: 'success' });
});

app.post('/api/v1/admin/user/delete', async (c) => {
  const session = await requireAdminSession(c);
  if (!session) return c.json({ status: 'error', message: 'Unauthorized' }, 401);
  const { email } = await c.req.json().catch(() => ({}));
  if (!email) return c.json({ status: 'error', message: 'Email required' }, 400);
  if (isAllowedAdminEmail(c.env, email)) return c.json({ status: 'error', message: 'Cannot delete admin account' }, 400);
  await AuthStore.deleteUser(c.env, email);
  await AuthStore.logAdminAction(c.env, { adminEmail: session.user.email, action: 'user_deleted', target: email, ip: c.req.header('cf-connecting-ip') || '' });
  return c.json({ status: 'success' });
});

app.post('/api/v1/admin/sessions/revoke-all', async (c) => {
  const session = await requireAdminSession(c);
  if (!session) return c.json({ status: 'error', message: 'Unauthorized' }, 401);
  await AuthStore.revokeAllSessions(c.env);
  await AuthStore.logAdminAction(c.env, { adminEmail: session.user.email, action: 'sessions_revoked', target: 'all_users', ip: c.req.header('cf-connecting-ip') || '' });
  return c.json({ status: 'success' });
});

app.post('/api/v1/admin/guests/clear', async (c) => {
  const session = await requireAdminSession(c);
  if (!session) return c.json({ status: 'error', message: 'Unauthorized' }, 401);
  await AuthStore.clearGuests(c.env);
  await AuthStore.logAdminAction(c.env, { adminEmail: session.user.email, action: 'guests_cleared', target: 'nsm_guests', ip: c.req.header('cf-connecting-ip') || '' });
  return c.json({ status: 'success' });
});

app.post('/api/v1/admin/logout', async (c) => {
  const authHeader = c.req.header('authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  if (token) await AuthStore.deleteSession(c.env, token);
  return c.json({ status: 'success' });
});

// --- 0b. Dynamic PWA WebAPK Manifest ---
app.get('/manifest.json', handleManifest);
app.get('/api/manifest.json', handleManifest);
app.get('/manifest.webmanifest', handleManifest);

function handleManifest(c) {
  const cookieHeader = c.req.header('cookie') || '';
  const cookieMatch = cookieHeader.match(/(?:^|; )nonstop_app_icon=([^;]*)/);
  const cookieIcon = cookieMatch ? cookieMatch[1] : null;
  const iconId = parseInt(c.req.query('icon') || cookieIcon || '13', 10);
  const validId = iconId >= 1 && iconId <= 14 ? iconId : 13;
  const iconPath = `/app-icons/icon-${validId}.jpg`;

  return c.json(
    {
      name: 'Non Stop Music',
      short_name: 'Non Stop Music',
      description: 'Unlimited 320kbps Lossless Music Streaming with Zero Ads & Full Background Audio Playback',
      start_url: `/?icon=${validId}&mode=standalone&webapk=1`,
      id: `/?icon=${validId}`,
      scope: '/',
      display: 'standalone',
      display_override: ['standalone', 'minimal-ui', 'window-controls-overlay'],
      orientation: 'portrait',
      background_color: '#090a0f',
      theme_color: '#090a0f',
      categories: ['music', 'entertainment', 'audio'],
      icons: [
        { src: iconPath, sizes: '192x192', type: 'image/jpeg', purpose: 'any maskable' },
        { src: iconPath, sizes: '512x512', type: 'image/jpeg', purpose: 'any maskable' },
        { src: iconPath, sizes: '1024x1024', type: 'image/jpeg', purpose: 'any maskable' }
      ],
      shortcuts: [
        { name: 'Romantic Songs', url: '/?vibe=romantic', description: 'Listen to soulful romantic tracks' },
        { name: 'Party Top 20', url: '/?vibe=party-top-20', description: 'High-energy dance hits' }
      ]
    },
    200,
    {
      'Content-Type': 'application/manifest+json',
      'Cache-Control': 'no-cache, no-store, must-revalidate, max-age=0',
      Pragma: 'no-cache',
      Expires: '0'
    }
  );
}

// --- 1. AUTH & OTP APIs (NeonDB + Fallback) ---
app.post('/api/v1/auth/otp/request', async (c) => {
  const { identifier, mode = 'login' } = await c.req.json().catch(() => ({}));
  const cleanId = (identifier || '').trim().toLowerCase();
  if (!cleanId) return c.json({ error: 'Please enter a valid email or phone number.' }, 400);

  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanId);
  const isPhone = /^\+?[0-9]{10,15}$/.test(cleanId.replace(/[\s-]/g, ''));
  if (!isEmail && !isPhone) return c.json({ error: 'Please enter a valid email address or phone number.' }, 400);

  const existing = await AuthStore.getOtp(c.env, cleanId);
  if (existing && Date.now() < existing.resendAllowedAt) {
    const remainingSec = Math.ceil((existing.resendAllowedAt - Date.now()) / 1000);
    return c.json({ error: `Please wait ${remainingSec}s before requesting a new code.`, retryAfter: remainingSec }, 429);
  }

  const rawCode = randomOtpCode();
  const salt = randomHex(16);
  const hash = await sha256Hex(rawCode + salt);

  await AuthStore.saveOtp(c.env, {
    identifier: cleanId,
    hash,
    salt,
    attempts: 0,
    expiresAt: Date.now() + 5 * 60 * 1000,
    resendAllowedAt: Date.now() + 60 * 1000,
    createdAt: Date.now(),
    mode
  });

  if (isEmail) {
    const mailRes = await sendBrevoEmail(c.env, { to: cleanId, otpCode: rawCode });
    if (!mailRes.ok) {
      return c.json({ error: 'Unable to send verification code right now. Please try again.' }, 502);
    }
  }

  return c.json({
    success: true,
    message: `Verification code sent to ${maskIdentifier(cleanId)}`,
    maskedTarget: maskIdentifier(cleanId),
    resendCooldown: 60,
    expiresIn: 60
  });
});

app.post('/api/v1/auth/otp/verify', async (c) => {
  const { identifier, code } = await c.req.json().catch(() => ({}));
  const cleanId = (identifier || '').trim().toLowerCase();
  const inputCode = (code || '').trim();
  if (!cleanId || !inputCode) return c.json({ error: 'Identifier and verification code are required.' }, 400);

  const record = await AuthStore.getOtp(c.env, cleanId);
  if (!record || Date.now() > record.expiresAt) {
    if (record) await AuthStore.deleteOtp(c.env, cleanId);
    return c.json({ error: 'Invalid or expired verification code.' }, 400);
  }
  if (record.attempts >= 5) {
    await AuthStore.deleteOtp(c.env, cleanId);
    return c.json({ error: 'Too many invalid attempts. Please request a new code.' }, 429);
  }

  const testHash = await sha256Hex(inputCode + record.salt);
  if (!timingSafeStrEqual(testHash, record.hash)) {
    await AuthStore.incrementOtpAttempts(c.env, cleanId);
    return c.json({ error: 'Invalid or expired verification code.' }, 400);
  }

  await AuthStore.deleteOtp(c.env, cleanId);
  const defaultName = cleanId.includes('@') ? cleanId.split('@')[0] : 'Listener ' + cleanId.slice(-4);
  const user = await AuthStore.upsertUser(c.env, {
    id: 'usr_' + randomHex(8),
    email: cleanId,
    name: defaultName.charAt(0).toUpperCase() + defaultName.slice(1),
    avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150',
    authProvider: 'otp'
  });

  const sessionToken = randomHex(32);
  await AuthStore.saveSession(c.env, sessionToken, sanitizeUser(user), Date.now() + 30 * 24 * 60 * 60 * 1000);
  return c.json({ success: true, message: 'Authentication successful!', token: sessionToken, user: sanitizeUser(user) });
});

app.post('/api/v1/auth/otp/resend', async (c) => {
  const { identifier } = await c.req.json().catch(() => ({}));
  const cleanId = (identifier || '').trim().toLowerCase();
  const record = await AuthStore.getOtp(c.env, cleanId);
  if (!record) return c.json({ error: 'No active session to resend code for.' }, 400);
  if (Date.now() < record.resendAllowedAt) {
    const remaining = Math.ceil((record.resendAllowedAt - Date.now()) / 1000);
    return c.json({ error: `Please wait ${remaining}s before requesting a new code.`, retryAfter: remaining }, 429);
  }

  const rawCode = randomOtpCode();
  const salt = randomHex(16);
  const hash = await sha256Hex(rawCode + salt);
  await AuthStore.saveOtp(c.env, {
    ...record,
    hash,
    salt,
    attempts: 0,
    expiresAt: Date.now() + 5 * 60 * 1000,
    resendAllowedAt: Date.now() + 60 * 1000
  });

  if (cleanId.includes('@')) {
    c.executionCtx?.waitUntil?.(sendBrevoEmail(c.env, { to: cleanId, otpCode: rawCode }));
  }

  return c.json({ success: true, message: `A new code was dispatched to ${maskIdentifier(cleanId)}`, resendCooldown: 60, expiresIn: 60 });
});

app.get('/api/v1/auth/session', async (c) => {
  const authHeader = c.req.header('authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '') || c.req.query('token');
  const session = await AuthStore.getSession(c.env, token);
  if (!session) return c.json({ authenticated: false, user: null });
  return c.json({ authenticated: true, user: session.user });
});

app.post('/api/v1/auth/logout', async (c) => {
  const authHeader = c.req.header('authorization') || '';
  const body = await c.req.json().catch(() => ({}));
  const token = authHeader.replace(/^Bearer\s+/i, '') || body?.token;
  if (token) await AuthStore.deleteSession(c.env, token);
  return c.json({ success: true, message: 'Logged out successfully.' });
});

app.post('/api/v1/auth/google/verify', async (c) => {
  const { credential, accessToken } = await c.req.json().catch(() => ({}));
  if (!credential && !accessToken) {
    return c.json({ error: 'Verified Google token is required.' }, 400);
  }
  try {
    const profile = await verifyGoogleToken(c.env, credential, accessToken);
    const existing = await AuthStore.findUserByEmail(c.env, profile.email);
    if (existing?.isBanned) {
      return c.json({ error: 'This account has been suspended by admin.' }, 403);
    }

    const user = await AuthStore.upsertUser(c.env, {
      id: 'usr_' + randomHex(8),
      email: profile.email,
      name: profile.name,
      avatar: profile.picture,
      authProvider: 'google'
    });
    const sessionToken = randomHex(32);
    await AuthStore.saveSession(c.env, sessionToken, sanitizeUser(user), Date.now() + 30 * 24 * 60 * 60 * 1000);
    return c.json({ success: true, token: sessionToken, user: sanitizeUser(user), message: 'Google authentication successful!' });
  } catch {
    return c.json({ error: 'Google authentication failed.' }, 401);
  }
});

app.post('/api/v1/auth/register/send-otp', async (c) => {
  const siteCfg = await AuthStore.getSiteConfig(c.env);
  if (siteCfg && siteCfg.signupsEnabled === false) {
    return c.json({ status: 'error', message: 'New registrations are currently paused.' }, 403);
  }
  const { name, email, password, password_confirmation } = await c.req.json().catch(() => ({}));
  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
    return c.json({ status: 'error', message: 'Full name must be between 2 and 80 characters.' }, 400);
  }
  if (typeof email !== 'string' || email.trim().length > 254 || !EMAIL_RE.test(email.trim())) {
    return c.json({ status: 'error', message: 'Please enter a valid email address.' }, 400);
  }
  if (typeof password !== 'string' || !PASSWORD_POLICY_RE.test(password)) {
    return c.json({ status: 'error', message: 'Password must be 6-128 chars with at least 1 letter, 1 number & 1 symbol.' }, 400);
  }
  if (password_confirmation !== undefined && password !== password_confirmation) {
    return c.json({ status: 'error', message: 'Passwords do not match.' }, 400);
  }

  const cleanEmail = email.trim().toLowerCase();
  const cleanName = sanitizeText(name, 80);
  const existing = await AuthStore.findUserByEmail(c.env, cleanEmail);
  if (existing) return c.json({ status: 'error', message: 'Unable to register with these details. Please sign in or reset password.' }, 422);

  const pending = await AuthStore.getOtp(c.env, 'reg:' + cleanEmail);
  if (pending && Date.now() < pending.resendAllowedAt) {
    const waitSec = Math.ceil((pending.resendAllowedAt - Date.now()) / 1000);
    return c.json({ status: 'error', message: `Please wait ${waitSec}s before requesting a new code.` }, 429);
  }

  const rawCode = randomOtpCode();
  const salt = randomHex(16);
  const hash = await sha256Hex(rawCode + salt);
  const pHash = await hashPassword(password);

  await AuthStore.saveOtp(c.env, {
    identifier: 'reg:' + cleanEmail,
    name: cleanName,
    passwordHash: pHash,
    hash,
    salt,
    mode: 'register',
    attempts: 0,
    resendAllowedAt: Date.now() + 60 * 1000,
    expiresAt: Date.now() + 60 * 1000,
    createdAt: Date.now()
  });

  const mailRes = await sendBrevoEmail(c.env, { to: cleanEmail, otpCode: rawCode, isPasswordReset: false });
  if (!mailRes.ok) {
    return c.json({ status: 'error', message: 'Unable to send verification code right now. Please try again.' }, 502);
  }
  return c.json({ status: 'success', message: 'Verification code sent to your email (valid for 60s).', email: cleanEmail, expiresIn: 60 });
});

app.post('/api/v1/auth/register/verify-otp', async (c) => {
  const { email, code } = await c.req.json().catch(() => ({}));
  if (typeof email !== 'string' || typeof code !== 'string' || !EMAIL_RE.test(email.trim()) || !/^\d{6}$/.test(code.trim())) {
    return c.json({ status: 'error', message: 'Invalid or expired verification code.' }, 400);
  }
  const cleanEmail = email.trim().toLowerCase();
  const pending = await AuthStore.getOtp(c.env, 'reg:' + cleanEmail);
  if (!pending || Date.now() > pending.expiresAt) return c.json({ status: 'error', message: 'Invalid or expired verification code.' }, 400);
  if (pending.attempts >= 5) return c.json({ status: 'error', message: 'Too many invalid attempts. Please request a new code.' }, 429);

  const testHash = await sha256Hex(code.trim() + pending.salt);
  if (!timingSafeStrEqual(testHash, pending.hash)) {
    await AuthStore.incrementOtpAttempts(c.env, 'reg:' + cleanEmail);
    return c.json({ status: 'error', message: 'Invalid or expired verification code.' }, 400);
  }

  await AuthStore.deleteOtp(c.env, 'reg:' + cleanEmail);
  const user = await AuthStore.upsertUser(c.env, {
    id: 'usr_' + randomHex(8),
    email: cleanEmail,
    name: pending.name || cleanEmail.split('@')[0],
    passwordHash: pending.passwordHash,
    authProvider: 'email'
  });
  const token = randomHex(32);
  await AuthStore.saveSession(c.env, token, sanitizeUser(user), Date.now() + 30 * 24 * 60 * 60 * 1000);
  return c.json({ status: 'success', token, user: sanitizeUser(user) });
});

app.post('/api/v1/auth/login', async (c) => {
  const { email, password } = await c.req.json().catch(() => ({}));
  if (typeof email !== 'string' || typeof password !== 'string' || email.trim().length > 254 || password.length < 1 || password.length > 128 || !EMAIL_RE.test(email.trim())) {
    return c.json({ status: 'error', message: 'Invalid email or password.' }, 400);
  }

  const cleanEmail = email.trim().toLowerCase();
  const ip = c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  const failKey = `${ip}:${cleanEmail}`;
  const existingFail = loginFailBuckets.get(failKey);
  if (existingFail && Date.now() <= existingFail.resetAt && existingFail.count >= 5) {
    const retryAfterSec = Math.max(1, Math.ceil((existingFail.resetAt - Date.now()) / 1000));
    c.header('Retry-After', String(retryAfterSec));
    return c.json({ status: 'error', message: 'Too many login attempts. Please try again later.' }, 429);
  }

  const user = await AuthStore.findUserByEmail(c.env, cleanEmail);
  const validPass = user ? await verifyPassword(password, user.passwordHash) : false;
  if (!user || !validPass || user.isBanned) {
    const failCheck = checkSlidingBucket(loginFailBuckets, failKey, 5, 15 * 60 * 1000);
    if (!failCheck.allowed) {
      c.header('Retry-After', String(failCheck.retryAfterSec));
      return c.json({ status: 'error', message: 'Too many login attempts. Please try again later.' }, 429);
    }
    return c.json({ status: 'error', message: 'Invalid email or password.' }, 401);
  }

  loginFailBuckets.delete(failKey);
  if (user.passwordHash && !user.passwordHash.startsWith('pbkdf2$')) {
    try { await AuthStore.updatePassword(c.env, cleanEmail, await hashPassword(password)); } catch {}
  }

  const token = randomHex(32);
  await AuthStore.saveSession(c.env, token, sanitizeUser(user), Date.now() + 30 * 24 * 60 * 60 * 1000);
  return c.json({ status: 'success', token, user: sanitizeUser(user) });
});

app.get('/api/v1/auth/me', async (c) => {
  const authHeader = c.req.header('authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '') || c.req.query('token');
  const session = await AuthStore.getSession(c.env, token);
  if (!session) return c.json({ status: 'error', authenticated: false, user: null }, 401);
  return c.json({ status: 'success', authenticated: true, user: session.user });
});

app.post('/api/v1/auth/google-login', async (c) => {
  const { credential, accessToken } = await c.req.json().catch(() => ({}));
  try {
    const profile = await verifyGoogleToken(c.env, credential, accessToken);
    const existing = await AuthStore.findUserByEmail(c.env, profile.email);
    if (existing?.isBanned) {
      return c.json({ status: 'error', message: 'This account has been suspended by admin.' }, 403);
    }
    const user = await AuthStore.upsertUser(c.env, {
      id: 'usr_' + randomHex(8),
      email: profile.email,
      name: profile.name,
      avatar: profile.picture,
      authProvider: 'google'
    });
    const token = randomHex(32);
    await AuthStore.saveSession(c.env, token, sanitizeUser(user), Date.now() + 30 * 24 * 60 * 60 * 1000);
    return c.json({ status: 'success', token, user: sanitizeUser(user) });
  } catch {
    return c.json({ status: 'error', message: 'Google login failed.' }, 401);
  }
});

app.post('/api/v1/auth/profile', async (c) => {
  const authHeader = c.req.header('authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  const session = await AuthStore.getSession(c.env, token);
  if (!session || !session.user?.email) {
    return c.json({ status: 'error', message: 'Unauthorized' }, 401);
  }
  const { name, avatar } = await c.req.json().catch(() => ({}));
  const cleanName = sanitizeText(name || session.user.name || '', 60);
  const rawAvatar = String(avatar || session.user.avatar || '/avatars/p1.jpg').trim();
  const isSafeAvatar =
    /^\/avatars\/[a-zA-Z0-9._-]+$/.test(rawAvatar) ||
    /^https:\/\/[^\s"'<>]+$/.test(rawAvatar) ||
    (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(rawAvatar) && rawAvatar.length < 250000);
  if (!isSafeAvatar) {
    return c.json({ status: 'error', message: 'Invalid avatar format or unsupported file type (PNG/JPEG/WebP only).' }, 400);
  }
  const updated = await AuthStore.upsertUser(c.env, {
    id: session.user.id,
    email: session.user.email,
    name: cleanName,
    avatar: rawAvatar,
    authProvider: session.user.authProvider || 'email'
  });
  await AuthStore.saveSession(c.env, token, sanitizeUser(updated), Date.now() + 30 * 24 * 60 * 60 * 1000);
  return c.json({ status: 'success', user: sanitizeUser(updated) });
});

app.post('/api/v1/auth/delete-account', async (c) => {
  const authHeader = c.req.header('authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  const session = await AuthStore.getSession(c.env, token);
  if (!session || !session.user?.email) {
    return c.json({ status: 'error', message: 'Unauthorized' }, 401);
  }
  await AuthStore.deleteUser(c.env, session.user.email);
  return c.json({ status: 'success', message: 'Your account and data have been permanently deleted.' });
});

app.post('/api/v1/auth/forgot-password/send-otp', async (c) => {
  const { email } = await c.req.json().catch(() => ({}));
  if (typeof email !== 'string' || email.trim().length > 254 || !EMAIL_RE.test(email.trim())) {
    return c.json({ status: 'error', message: 'Please enter a valid email address.' }, 400);
  }
  const cleanEmail = email.trim().toLowerCase();
  const genericMsg = 'If an account exists for this email, a reset code has been sent.';
  const user = await AuthStore.findUserByEmail(c.env, cleanEmail);
  if (!user) return c.json({ status: 'success', message: genericMsg, expiresIn: 60 });

  const existing = await AuthStore.getOtp(c.env, 'reset:' + cleanEmail);
  if (existing && Date.now() < existing.resendAllowedAt) {
    const waitSec = Math.ceil((existing.resendAllowedAt - Date.now()) / 1000);
    return c.json({ status: 'error', message: `Please wait ${waitSec}s before requesting a new code.` }, 429);
  }

  const rawCode = randomOtpCode();
  const salt = randomHex(16);
  const hash = await sha256Hex(rawCode + salt);
  await AuthStore.saveOtp(c.env, {
    identifier: 'reset:' + cleanEmail,
    hash,
    salt,
    mode: 'reset',
    attempts: 0,
    resendAllowedAt: Date.now() + 60 * 1000,
    expiresAt: Date.now() + 60 * 1000,
    createdAt: Date.now()
  });

  const mailRes = await sendBrevoEmail(c.env, { to: cleanEmail, otpCode: rawCode, isPasswordReset: true });
  if (!mailRes.ok) {
    return c.json({ status: 'error', message: 'Unable to send reset code right now. Please try again.' }, 502);
  }
  return c.json({ status: 'success', message: genericMsg, expiresIn: 60 });
});

app.post('/api/v1/auth/forgot-password/verify-otp', async (c) => {
  const { email, code } = await c.req.json().catch(() => ({}));
  if (typeof email !== 'string' || typeof code !== 'string' || !EMAIL_RE.test(email.trim()) || !/^\d{6}$/.test(code.trim())) {
    return c.json({ status: 'error', message: 'Invalid or expired reset code.' }, 400);
  }
  const cleanEmail = email.trim().toLowerCase();
  const pending = await AuthStore.getOtp(c.env, 'reset:' + cleanEmail);
  if (!pending || Date.now() > pending.expiresAt) {
    return c.json({ status: 'error', message: 'Invalid or expired reset code.' }, 400);
  }
  if (pending.attempts >= 5) return c.json({ status: 'error', message: 'Too many invalid attempts. Please request a new code.' }, 429);
  const testHash = await sha256Hex(code.trim() + pending.salt);
  if (!timingSafeStrEqual(testHash, pending.hash)) {
    await AuthStore.incrementOtpAttempts(c.env, 'reset:' + cleanEmail);
    return c.json({ status: 'error', message: 'Invalid or expired reset code.' }, 400);
  }
  await AuthStore.saveOtp(c.env, { ...pending, expiresAt: Date.now() + 5 * 60 * 1000 });
  return c.json({ status: 'success', message: 'OTP verified. Create your new password.' });
});

app.post('/api/v1/auth/forgot-password/reset', async (c) => {
  const { email, code, newPassword, password } = await c.req.json().catch(() => ({}));
  const finalPass = newPassword || password || '';
  if (typeof email !== 'string' || typeof code !== 'string' || !EMAIL_RE.test(email.trim()) || !/^\d{6}$/.test(code.trim())) {
    return c.json({ status: 'error', message: 'Invalid or expired reset code.' }, 400);
  }
  if (typeof finalPass !== 'string' || !PASSWORD_POLICY_RE.test(finalPass)) {
    return c.json({ status: 'error', message: 'Password must be 6-128 chars with at least 1 letter, 1 number & 1 symbol.' }, 400);
  }
  const cleanEmail = email.trim().toLowerCase();
  const pending = await AuthStore.getOtp(c.env, 'reset:' + cleanEmail);
  if (!pending || Date.now() > pending.expiresAt) return c.json({ status: 'error', message: 'Invalid or expired reset code.' }, 400);
  if (pending.attempts >= 5) return c.json({ status: 'error', message: 'Too many invalid attempts. Please request a new code.' }, 429);
  const testHash = await sha256Hex(code.trim() + pending.salt);
  if (!timingSafeStrEqual(testHash, pending.hash)) {
    await AuthStore.incrementOtpAttempts(c.env, 'reset:' + cleanEmail);
    return c.json({ status: 'error', message: 'Invalid or expired reset code.' }, 400);
  }

  await AuthStore.deleteOtp(c.env, 'reset:' + cleanEmail);
  await AuthStore.updatePassword(c.env, cleanEmail, await hashPassword(finalPass));
  return c.json({ status: 'success', message: 'Password reset successful!' });
});

// --- 2. High-Resolution 320kbps Music Decryption Engine ---
function decryptSaavnMedia(encrypted) {
  if (!encrypted) return '';
  try {
    const key = CryptoJS.enc.Utf8.parse('38346591');
    const ciphertext = CryptoJS.enc.Base64.parse(encrypted);
    const decrypted = CryptoJS.DES.decrypt({ ciphertext }, key, {
      mode: CryptoJS.mode.ECB,
      padding: CryptoJS.pad.Pkcs7
    }).toString(CryptoJS.enc.Utf8);
    if (!decrypted || !decrypted.startsWith('http')) return '';
    return decrypted.replace(/_96\.mp4/, '_320.mp4').replace(/_160\.mp4/, '_320.mp4');
  } catch (e) {
    return '';
  }
}

// --- In-Memory Isolate Caches ---
const searchServerCache = new Map();
const suggestionsServerCache = new Map();
const streamServerCache = new Map();
const SEARCH_CACHE_TTL = 3 * 60 * 1000;

let userPlaylists = [
  {
    id: 'fav-1',
    name: 'My Summer Chill',
    description: 'Favorite relax beats',
    image: 'https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=500&auto=format&fit=crop&q=60',
    tracks: []
  }
];
let likedTrackIds = new Set();

app.post('/api/v1/stream/resolve', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const q = String(body.q || '').trim();
  if (!q) return c.json({ error: 'Query required' }, 400);

  try {
    const cleanQ = q.replace(/&quot;/g, '').replace(/&amp;/g, '&').replace(/\(.*?\)/g, '').replace(/\[.*?\]/g, '').trim();
    const saavnUrl = `https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&cc=in&includeMetaTags=1&q=${encodeURIComponent(cleanQ)}&n=5&p=1`;
    const apiRes = await fetch(saavnUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
      signal: AbortSignal.timeout(3500)
    });
    const json = await apiRes.json();
    const first = (json.results || [])[0];
    if (first && first.encrypted_media_url) {
      const fullUrl = decryptSaavnMedia(first.encrypted_media_url);
      if (fullUrl) {
        return c.json({
          success: true,
          url: await toProxyAudioUrl(c.env, fullUrl),
          duration: parseInt(first.duration, 10) || 210,
          song: first.song ? first.song.replace(/&quot;/g, '"').replace(/&amp;/g, '&') : '',
          artist: first.primary_artists,
          bitrate: '320kbps'
        });
      }
    }
  } catch (e) {}

  try {
    const auraRes = await fetch(`https://auramusic-2026.vercel.app/api/saavn/search?q=${encodeURIComponent(q)}`, {
      signal: AbortSignal.timeout(3500)
    });
    const auraJson = await auraRes.json();
    const first = (auraJson.results || [])[0];
    if (first && first.encrypted_media_url) {
      const fullUrl = decryptSaavnMedia(first.encrypted_media_url);
      if (fullUrl) return c.json({ success: true, url: await toProxyAudioUrl(c.env, fullUrl), duration: parseInt(first.duration, 10) || 210, bitrate: '320kbps' });
    }
  } catch (e) {}

  return c.json({ error: 'Could not resolve full stream' }, 404);
});

app.get('/api/v1/channel/discover', (c) => {
  return c.json({ status: 'success', settings: {}, channels: [] });
});

app.post('/api/v1/search', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const query = String(body.q || '').trim();
  if (!query) return c.json({ tracks: [], artists: [], albums: [], playlists: [] });

  let externalTracks = [];
  try {
    const saavnUrl = `https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&cc=in&includeMetaTags=1&q=${encodeURIComponent(query)}&n=30&p=1`;
    const apiRes = await fetch(saavnUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
      signal: AbortSignal.timeout(4000)
    });
    const json = await apiRes.json();
    if (json.results && Array.isArray(json.results)) {
      externalTracks = await Promise.all(json.results.map(async item => {
        const fullAudioUrl = decryptSaavnMedia(item.encrypted_media_url);
        const rawImg = (item.image || '').replace('150x150', '500x500').replace('50x50', '500x500').replace('.webp', '.jpg');
        const img = await toProxyImageUrl(c.env, rawImg);
        const songTitle = (item.song || item.title || '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'");
        const artist = item.primary_artists || item.singers || 'Artist';
        const albumName = item.album ? item.album.replace(/&quot;/g, '"').replace(/&amp;/g, '&') : songTitle;
        const directStream = fullAudioUrl
          ? await toProxyAudioUrl(c.env, fullAudioUrl)
          : `/api/yt/stream?id=${encodeURIComponent(item.id || '')}&q=${encodeURIComponent(songTitle + ' ' + artist)}`;
        return {
          id: item.id,
          name: songTitle,
          title: songTitle,
          model_type: 'track',
          artists: [{ name: artist, id: item.primary_artists_id }],
          artist,
          album: { name: albumName, image: img },
          image: img,
          thumbnail: img,
          duration: parseInt(item.duration, 10) || 210,
          src: directStream,
          streamUrl: directStream,
          bitrate: '320kbps',
          language: item.language
        };
      }));
    }
  } catch (e) {}

  if (externalTracks.length === 0) {
    try {
      const auraRes = await fetch(`https://auramusic-2026.vercel.app/api/search?q=${encodeURIComponent(query)}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
        signal: AbortSignal.timeout(4000)
      });
      if (auraRes.ok) {
        const auraTracks = await auraRes.json();
        if (Array.isArray(auraTracks)) {
          externalTracks = await Promise.all(auraTracks.map(async item => {
            const title = item.name || item.title || '';
            const artist = item.artist || 'Artist';
            const rawImg = item.image || item.rawImage || item.thumbnail || '';
            const img = await toProxyImageUrl(c.env, rawImg);
            const directStream = item.streamUrl && item.streamUrl.startsWith('http')
              ? await toProxyAudioUrl(c.env, item.streamUrl)
              : `/api/yt/stream?id=${encodeURIComponent(item.id || item.videoId || '')}&q=${encodeURIComponent(title + ' ' + artist)}`;
            return {
              id: item.id || item.videoId || randomHex(4),
              name: title,
              title,
              model_type: 'track',
              artists: [{ name: artist }],
              artist,
              album: { name: item.album || title, image: img },
              image: img,
              thumbnail: img,
              duration: typeof item.duration === 'number' ? item.duration : (parseInt(item.duration, 10) || 210),
              src: directStream,
              streamUrl: directStream,
              bitrate: '320kbps'
            };
          }));
        }
      }
    } catch (e) {}
  }

  return c.json({ tracks: externalTracks.slice(0, 30), artists: [], albums: [], playlists: [] });
});

app.get('/api/v1/lyrics', async (c) => {
  const rawTrack = (c.req.query('track') || '').replace(/\(.*\)|\[.*\]|- Single|- From.*/g, '').replace(/&quot;/g, '"').trim();
  const rawArtist = (c.req.query('artist') || '').split(/,|&|feat/i)[0].trim();
  const lyricsId = (c.req.query('id') || '').trim();
  if (!rawTrack) return c.json({ error: 'track name required' }, 400);

  try {
    const lrcRes = await fetch(`https://lrclib.net/api/get?track_name=${encodeURIComponent(rawTrack)}&artist_name=${encodeURIComponent(rawArtist)}`, {
      headers: { 'User-Agent': 'NonStopMusic/1.0' },
      signal: AbortSignal.timeout(3000)
    });
    if (lrcRes.ok) {
      const json = await lrcRes.json();
      if (json.syncedLyrics || json.plainLyrics) return c.json({ found: true, plainLyrics: json.plainLyrics, syncedLyrics: json.syncedLyrics });
    }
  } catch (e) {}

  try {
    const lrcSearchRes = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(rawTrack + ' ' + rawArtist)}`, {
      headers: { 'User-Agent': 'NonStopMusic/1.0' },
      signal: AbortSignal.timeout(3000)
    });
    if (lrcSearchRes.ok) {
      const list = await lrcSearchRes.json();
      if (Array.isArray(list) && list.length > 0) {
        const match = list.find(item => item.syncedLyrics || item.plainLyrics) || list[0];
        if (match && (match.syncedLyrics || match.plainLyrics)) {
          return c.json({ found: true, plainLyrics: match.plainLyrics, syncedLyrics: match.syncedLyrics });
        }
      }
    }
  } catch (e) {}

  if (lyricsId) {
    try {
      const saavnRes = await fetch(`https://www.jiosaavn.com/api.php?__call=lyrics.getLyrics&_format=json&cc=in&_marker=0&lyrics_id=${encodeURIComponent(lyricsId)}`, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(2500)
      });
      if (saavnRes.ok) {
        const sJson = await saavnRes.json();
        if (sJson && sJson.lyrics) return c.json({ found: true, plainLyrics: sJson.lyrics.replace(/<br\s*\/?>/gi, '\n'), syncedLyrics: null });
      }
    } catch (e) {}
  }

  return c.json({ found: false, message: 'Lyrics not available for this track' });
});

app.get('/api/v1/playlists', (c) => c.json({ playlists: userPlaylists }));
app.post('/api/v1/playlists', async (c) => {
  const { name, description } = await c.req.json().catch(() => ({}));
  const newPl = {
    id: 'pl-' + Date.now(),
    name: name || 'My Playlist #' + (userPlaylists.length + 1),
    description: description || 'Created on Non Stop Music',
    image: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=500&auto=format&fit=crop&q=60',
    tracks: []
  };
  userPlaylists.push(newPl);
  return c.json({ status: 'success', playlist: newPl });
});

app.get('/api/v1/likes', (c) => c.json({ likedIds: Array.from(likedTrackIds), tracks: [] }));
app.post('/api/v1/likes/toggle', async (c) => {
  const { trackId } = await c.req.json().catch(() => ({}));
  if (!trackId) return c.json({ error: 'trackId required' }, 400);
  const idNum = Number(trackId) || trackId;
  const isLiked = likedTrackIds.has(idNum);
  if (isLiked) likedTrackIds.delete(idNum);
  else likedTrackIds.add(idNum);
  return c.json({ status: 'success', liked: !isLiked, count: likedTrackIds.size });
});

// --- 3. Relevance Scoring & Deduplication ---
function calculateSongRelevanceScore(song, query) {
  const qClean = (query || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const titleRaw = (song.title || song.name || '').toLowerCase();
  const artistRaw = (song.artist || '').toLowerCase();
  const albumRaw = (song.album || '').toLowerCase();
  const titleClean = titleRaw.replace(/[^a-z0-9]/g, '');

  let score = 100;
  const isLofiQuery = qClean.includes('lofi');
  const isSlowedQuery = qClean.includes('slowed') || qClean.includes('reverb');
  const isRemixQuery = qClean.includes('remix') || qClean.includes('mix') || qClean.includes('mashup');
  const isCoverQuery = qClean.includes('cover') || qClean.includes('tribute') || qClean.includes('karaoke');
  const fullStr = `${titleRaw} ${albumRaw} ${artistRaw}`;

  if (!isSlowedQuery && (fullStr.includes('slowed') || fullStr.includes('reverb') || fullStr.includes('slowed + reverb') || fullStr.includes('slowed & reverb'))) score -= 160;
  if (!isLofiQuery && (fullStr.includes('lofi') || fullStr.includes('lo-fi') || fullStr.includes('chillhop'))) score -= 110;
  if (fullStr.includes('sped up') || fullStr.includes('speed up') || fullStr.includes('spedup')) score -= 150;
  if (!isRemixQuery && (fullStr.includes('remix') || fullStr.includes('hip hop mix') || fullStr.includes('dance mix') || fullStr.includes('club mix') || fullStr.includes('afro house') || fullStr.includes('mashup') || fullStr.includes('dj '))) score -= 80;
  if (!isCoverQuery && (fullStr.includes('cover') || fullStr.includes('karaoke') || fullStr.includes('instrumental') || fullStr.includes('tribute'))) score -= 90;
  if (fullStr.includes('8d audio') || fullStr.includes('3d audio') || fullStr.includes('bass boosted') || fullStr.includes('ringtone') || fullStr.includes('whatsapp status')) score -= 200;

  if (titleClean === qClean) score += 130;
  else if (titleClean.startsWith(qClean)) score += 80;
  else if (titleClean.includes(qClean)) score += 50;

  const famousArtists = ['king', 'arijit', 'pritam', 'atif', 'shreya', 'mohit chauhan', 'rahman', 'karan aujla', 'diljit', 'anirudh', 'badshah', 'vishal mishra', 'sonu nigam', 'jubin', 'neha kakkar', 'darshan raval', 'yo yo honey singh', 'sidhu moose wala', 'divine', 'mc stan', 'jasleen', 'b praak', 'guru randhawa', 'arman malik', 'kk', 'alka yagnik', 'kumar sanu', 'udit narayan', 'lata mangeshkar', 'kishore kumar', 'mohammed rafi'];
  if (famousArtists.some(fa => artistRaw.includes(fa))) score += 40;
  if (song.isTopAutocomplete) score += 70;
  if (song.streamUrl && song.streamUrl.startsWith('https://aac.saavncdn.com/')) score += 10;

  return score;
}

function getBaseTitleServer(title) {
  return (title || '')
    .toLowerCase()
    .replace(/\s*[\(\[]\s*(sped\s*up|slowed[\s&+]*reverb|slowed|reverb|reverse|lofi|lo-fi|remix|reprise|hip\s*hop\s*mix|club\s*mix|dance\s*mix|mashup|extended|acoustic|unplugged|live\s*version|8d|bass\s*boosted|karaoke|cover|instrumental|ost|from\s+[^)]*|feat\.?\s+[^)]*)[^\)\]]*/gi, '')
    .replace(/\s*[-–—|]\s*(sped\s*up|slowed|reverb|reverse|lofi|lo-fi|remix|reprise|acoustic|unplugged|mashup|8d|bass\s*boosted|lofi\s*flip|flip|edit|version).*/gi, '')
    .replace(/\b(sped\s*up|slowed\s*[+&]?\s*reverb|slowed|reverb|reverse|lofi\s*flip|lo-fi|lofi|bass\s*boosted|8d\s*audio|reprise|unplugged|acoustic|mashup|remix)\b/gi, '')
    .replace(/\s+from\s+["']?[^"']+["']?/gi, '')
    .replace(/\s+(feat\.?|ft\.?)\s+.*/gi, '')
    .replace(/[\(\[\]\)]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

const SOUTH_INDIAN_LANGS = new Set(['tamil', 'telugu', 'malayalam', 'kannada', 'tulu']);
const PUNJABI_ARTIST_HINTS = [
  'cheema y', 'karan aujla', 'diljit', 'shubh', 'ap dhillon', 'sidhu moose wala',
  'arjan dhillon', 'guru randhawa', 'parmish verma', 'nirvair pannu', 'hustinder',
  'harkirat sangha', 'navaan sandhu', 'prem dhillon', 'jordan sandhu', 'ammy virk',
  'hardy sandhu', 'harrdy sandhu', 'jass manak', 'babbu maan', 'garry sandhu',
  'gippy grewal', 'nimrat khaira', 'sunanda sharma', 'khan bhaini', 'guri',
  'bhalwaan', 'tarsem jassar', 'satinder sartaj', 'amrinder gill', 'talwiinder',
  'dhanda nyoliwala', 'bintu pabra'
];

function isExplicitSouthIndianQuery(q) {
  const low = (q || '').toLowerCase();
  return /\b(tamil|telugu|malayalam|kannada|kollywood|tollywood|mollywood|sandalwood|anirudh|ilayaraja|yuvan|sid sriram|dhanush|pushpa|jailer|vikram|master|kaavaalaa|kurchi|naatu)\b/.test(low);
}

function detectLanguageHint(lang, artist, title) {
  const l = (lang || '').toLowerCase().trim();
  if (l && l !== 'unknown') return l;
  const combined = `${artist || ''} ${title || ''}`.toLowerCase();
  if (PUNJABI_ARTIST_HINTS.some(p => combined.includes(p))) return 'punjabi';
  return 'hindi';
}

app.post('/api/search', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const q = String(body.q || '').trim();
  if (!q) return c.json({ results: [], songs: [] });

  const cacheKey = 'v5:' + q.toLowerCase();
  const cached = searchServerCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < SEARCH_CACHE_TTL) {
    return c.json({ results: cached.results, songs: cached.results });
  }

  let results = [];
  const existingIds = new Set();

  const addSong = (songObj) => {
    if (!songObj || !songObj.title) return;
    const id = String(songObj.id || '');
    if (id && existingIds.has(id)) return;
    const normTitle = songObj.title.toLowerCase().replace(/[^a-z0-9]/g, '');
    const normArtist = (songObj.artist || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (results.some(r => r.title.toLowerCase().replace(/[^a-z0-9]/g, '') === normTitle && r.artist.toLowerCase().replace(/[^a-z0-9]/g, '') === normArtist)) return;
    results.push(songObj);
    if (id) existingIds.add(id);
  };

  try {
    const saavnUrl = `https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&cc=in&includeMetaTags=1&q=${encodeURIComponent(q)}&n=25&p=1`;
    const autoUrl = `https://www.jiosaavn.com/api.php?__call=autocomplete.get&query=${encodeURIComponent(q)}&_format=json&_marker=0&ctx=android`;
    const auraUrl = `https://auramusic-2026.vercel.app/api/search?q=${encodeURIComponent(q)}`;

    const [saavnRes, autoRes, auraRes] = await Promise.allSettled([
      fetch(saavnUrl, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Accept-Language': 'en-IN,en;q=0.9' }, signal: AbortSignal.timeout(4500) }),
      fetch(autoUrl, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Accept-Language': 'en-IN,en;q=0.9' }, signal: AbortSignal.timeout(4000) }),
      fetch(auraUrl, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }, signal: AbortSignal.timeout(4000) })
    ]);

    if (autoRes.status === 'fulfilled' && autoRes.value.ok) {
      try {
        const autoJson = await autoRes.value.json();
        const topPids = (autoJson?.songs?.data || []).slice(0, 5).map(s => s.id).filter(Boolean);
        if (topPids.length > 0) {
          const detailPromises = topPids.map(pid =>
            fetch(`https://www.jiosaavn.com/api.php?__call=song.getDetails&cc=in&_marker=0%3F_marker%3D0&_format=json&pids=${encodeURIComponent(pid)}`, {
              headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'en-IN,en;q=0.9' },
              signal: AbortSignal.timeout(3500)
            }).then(r => (r.ok ? r.json() : null)).catch(() => null)
          );
          const detailJsons = await Promise.all(detailPromises);
          for (let idx = 0; idx < detailJsons.length; idx++) {
            const dJson = detailJsons[idx];
            if (!dJson) continue;
            const pid = topPids[idx];
            const item = dJson[pid] || Object.values(dJson)[0];
            if (!item || (!item.song && !item.title)) continue;
            const fullAudioUrl = decryptSaavnMedia(item.encrypted_media_url);
            const rawImg = (item.image || '').replace('150x150', '500x500').replace('50x50', '500x500').replace('.webp', '.jpg');
            const img = await toProxyImageUrl(c.env, rawImg);
            const songTitle = (item.song || item.title || '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'");
            const artist = item.primary_artists || item.singers || 'Artist';
            const albumName = item.album ? item.album.replace(/&quot;/g, '"').replace(/&amp;/g, '&') : songTitle;
            const directStream = fullAudioUrl
              ? await toProxyAudioUrl(c.env, fullAudioUrl)
              : `/api/yt/stream?id=${encodeURIComponent(item.id || '')}&q=${encodeURIComponent(songTitle + ' ' + artist)}`;
            addSong({ id: item.id, title: songTitle, name: songTitle, artist, album: albumName, language: (item.language || '').toLowerCase(), duration: parseInt(item.duration, 10) || 210, thumbnail: img, image: img, streamUrl: directStream, src: directStream, isTopAutocomplete: true });
          }
        }
      } catch (e) {}
    }

    if (saavnRes.status === 'fulfilled' && saavnRes.value.ok) {
      try {
        const json = await saavnRes.value.json();
        if (json.results && Array.isArray(json.results)) {
          for (const item of json.results) {
            const fullAudioUrl = decryptSaavnMedia(item.encrypted_media_url);
            const rawImg = (item.image || '').replace('150x150', '500x500').replace('50x50', '500x500').replace('.webp', '.jpg');
            const img = await toProxyImageUrl(c.env, rawImg);
            const songTitle = (item.song || item.title || '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'");
            const artist = item.primary_artists || item.singers || 'Artist';
            const albumName = item.album ? item.album.replace(/&quot;/g, '"').replace(/&amp;/g, '&') : songTitle;
            const directStream = fullAudioUrl
              ? await toProxyAudioUrl(c.env, fullAudioUrl)
              : `/api/yt/stream?id=${encodeURIComponent(item.id || '')}&q=${encodeURIComponent(songTitle + ' ' + artist)}`;
            addSong({ id: item.id, title: songTitle, name: songTitle, artist, album: albumName, language: (item.language || '').toLowerCase(), duration: parseInt(item.duration, 10) || 210, thumbnail: img, image: img, streamUrl: directStream, src: directStream });
          }
        }
      } catch (e) {}
    }

    if (auraRes.status === 'fulfilled' && auraRes.value.ok) {
      try {
        const auraTracks = await auraRes.value.json();
        if (Array.isArray(auraTracks)) {
          for (const item of auraTracks) {
            const title = item.name || item.title || '';
            const artist = item.artist || 'Artist';
            const rawImg = item.image || item.rawImage || item.thumbnail || '';
            const img = await toProxyImageUrl(c.env, rawImg);
            const directStream = item.streamUrl && item.streamUrl.startsWith('http')
              ? await toProxyAudioUrl(c.env, item.streamUrl)
              : `/api/yt/stream?id=${encodeURIComponent(item.id || item.videoId || '')}&q=${encodeURIComponent(title + ' ' + artist)}`;
            addSong({ id: item.id || item.videoId || randomHex(4), title, name: title, artist, album: item.album || title, duration: typeof item.duration === 'number' ? item.duration : (parseInt(item.duration, 10) || 210), thumbnail: img, image: img, streamUrl: directStream, src: directStream });
          }
        }
      } catch (e) {}
    }
  } catch (e) {}

  const isDevotionalQuery = q.toLowerCase().match(/hanuman|chalisa|bhajan|aarti|krishna|shiva|ram|bhakti|mantra/);
  if (!isDevotionalQuery && results.length > 0) {
    results = results.filter(s => {
      const fullStr = ((s.title || s.name || '') + ' ' + (s.artist || '') + ' ' + (s.album || '')).toLowerCase();
      return !fullStr.match(/chalisa|bhajan|aarti|amritwani|gayatri|stotram|katha|jaap|mantra|shlok|hanuman chalisa/);
    });
  }

  // Block Tamil/Telugu/Malayalam/Kannada from general search unless explicitly searched
  if (!isExplicitSouthIndianQuery(q) && results.length > 0) {
    const nonSouth = results.filter(s => !SOUTH_INDIAN_LANGS.has((s.language || '').toLowerCase()));
    if (nonSouth.length > 0) results = nonSouth;
  }

  if (results.length > 0) {
    results.sort((a, b) => calculateSongRelevanceScore(b, q) - calculateSongRelevanceScore(a, q));
  }

  const seenBaseTitles = new Set();
  results = results.filter(s => {
    const base = getBaseTitleServer(s.title);
    if (!base || base.length < 4) return true;
    // Allow YouTube-sourced distinct-artist version (e.g. Atif Aslam's Tu Chahiye) alongside JioSaavn's Pritam version
    const key = String(s.id || '').startsWith('yt_') && (s.artist || '').toLowerCase().includes('atif')
      ? `${base}::atif`
      : base;
    if (seenBaseTitles.has(key)) return false;
    seenBaseTitles.add(key);
    return true;
  });

  if (results.length > 0) {
    searchServerCache.set(cacheKey, { results, timestamp: Date.now() });
    if (searchServerCache.size > 200) searchServerCache.delete(searchServerCache.keys().next().value);
  }

  return c.json({ results, songs: results });
});

app.get('/api/song/:id/stream', async (c) => {
  const id = c.req.param('id');
  try {
    const r = await fetch(`https://www.jiosaavn.com/api.php?__call=song.getDetails&cc=in&_marker=0%3F_marker%3D0&_format=json&pids=${encodeURIComponent(id)}`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(3000)
    });
    const json = await r.json();
    const song = json[id] || Object.values(json)[0];
    if (song && song.encrypted_media_url) {
      const streamUrl = decryptSaavnMedia(song.encrypted_media_url);
      if (streamUrl) return c.json({ status: 'success', streamUrl: await toProxyAudioUrl(c.env, streamUrl) });
    }
  } catch (e) {}
  return c.json({ status: 'error', message: 'Stream not found' });
});

async function resolveStreamUrlInternal(id, q) {
  const cacheKey = `${id}:::${q}`.toLowerCase();
  if (streamServerCache.has(cacheKey)) return streamServerCache.get(cacheKey);

  if ((/^\d+$/.test(id) || /^[a-zA-Z0-9_-]{8}$/.test(id)) && !id.startsWith('yt_') && !id.startsWith('hero_') && !id.startsWith('taste_')) {
    try {
      const r = await fetch(`https://www.jiosaavn.com/api.php?__call=song.getDetails&cc=in&_marker=0%3F_marker%3D0&_format=json&pids=${encodeURIComponent(id)}`, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(2800)
      });
      if (r.ok) {
        const json = await r.json();
        const song = json[id] || Object.values(json)[0];
        if (song && song.encrypted_media_url) {
          const streamUrl = decryptSaavnMedia(song.encrypted_media_url);
          if (streamUrl) { streamServerCache.set(cacheKey, streamUrl); return streamUrl; }
        }
      }
    } catch (e) {}
  }

  const rawQ = (q || id).replace(/^taste_|^hero_|^yt_/i, '').replace(/_/g, ' ').replace(/\(.*?\)/g, '').replace(/\[.*?\]/g, '').replace(/•.*/, '').trim();
  const strippedQ = rawQ.replace(/Favourites|Top Romantic Songs|Party Hits|Romantic Hits|Best Dance|Love Anthems|Club Fire|Pure Melodies|Hits 2026|Nostalgia|Duets/gi, '').trim();
  const lowerQ = rawQ.toLowerCase();
  const famousArtists = ['king', 'arijit', 'pritam', 'atif', 'shreya', 'mohit chauhan', 'rahman', 'karan aujla', 'diljit', 'anirudh', 'badshah', 'vishal mishra'];
  const expectedArtist = famousArtists.find(a => lowerQ.includes(a)) || '';

  try {
    for (const aq of [rawQ, strippedQ]) {
      if (!aq) continue;
      const autoRes = await fetch(`https://www.jiosaavn.com/api.php?__call=autocomplete.get&query=${encodeURIComponent(aq)}&_format=json&_marker=0&ctx=android`, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(2800)
      });
      if (autoRes.ok) {
        const autoJson = await autoRes.json();
        for (const s of (autoJson?.songs?.data || [])) {
          const sArtist = (s.more_info?.primary_artists || s.description || '').toLowerCase();
          if (expectedArtist && !sArtist.includes(expectedArtist)) continue;
          if (s.id) {
            const dRes = await fetch(`https://www.jiosaavn.com/api.php?__call=song.getDetails&cc=in&_marker=0%3F_marker%3D0&_format=json&pids=${encodeURIComponent(s.id)}`, {
              headers: { 'User-Agent': 'Mozilla/5.0' },
              signal: AbortSignal.timeout(2800)
            });
            if (dRes.ok) {
              const dJson = await dRes.json();
              const sObj = dJson[s.id] || Object.values(dJson)[0];
              if (sObj && sObj.encrypted_media_url) {
                const fullUrl = decryptSaavnMedia(sObj.encrypted_media_url);
                if (fullUrl) { streamServerCache.set(cacheKey, fullUrl); return fullUrl; }
              }
            }
          }
        }
      }
    }
  } catch (e) {}

  const titleOnly = rawQ.split('&')[0].trim();
  const words = strippedQ.split(/\s+/).filter(Boolean);
  const candidateQueries = Array.from(new Set([rawQ, strippedQ, titleOnly, words.slice(0, 3).join(' '), words.slice(0, 2).join(' ')])).filter(s => s && s.length >= 2);

  for (const cand of candidateQueries) {
    try {
      const apiRes = await fetch(`https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&cc=in&includeMetaTags=1&q=${encodeURIComponent(cand)}&n=10&p=1`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
        signal: AbortSignal.timeout(3000)
      });
      const json = await apiRes.json();
      let searchItems = (json.results || []).filter(item => item && item.encrypted_media_url);
      if (expectedArtist) {
        searchItems.sort((a, b) => ((b.primary_artists || b.singers || '').toLowerCase().includes(expectedArtist) ? 1 : 0) - ((a.primary_artists || a.singers || '').toLowerCase().includes(expectedArtist) ? 1 : 0));
      }
      for (const item of searchItems) {
        const itemArtist = (item.primary_artists || item.singers || '').toLowerCase();
        if (expectedArtist && !itemArtist.includes(expectedArtist) && searchItems.some(i => (i.primary_artists || i.singers || '').toLowerCase().includes(expectedArtist))) continue;
        const fullUrl = decryptSaavnMedia(item.encrypted_media_url);
        if (fullUrl) {
          streamServerCache.set(cacheKey, fullUrl);
          if (streamServerCache.size > 300) streamServerCache.delete(streamServerCache.keys().next().value);
          return fullUrl;
        }
      }
    } catch (e) {}
  }

  try {
    const auraRes = await fetch(`https://auramusic-2026.vercel.app/api/search?q=${encodeURIComponent(strippedQ || rawQ)}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
      signal: AbortSignal.timeout(3000)
    });
    if (auraRes.ok) {
      const tracks = await auraRes.json();
      if (Array.isArray(tracks)) {
        for (const t of tracks) {
          if (t.streamUrl && t.streamUrl.startsWith('http') && !t.streamUrl.includes('/api/yt/stream')) {
            streamServerCache.set(cacheKey, t.streamUrl);
            return t.streamUrl;
          }
        }
      }
    }
  } catch (e) {}

  return null;
}

app.post('/api/yt/resolve', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const id = String(body.id || '').trim();
  const q = String(body.q || '').trim();
  if (!id && !q) return c.json({ error: 'id or q required' }, 400);
  const url = await resolveStreamUrlInternal(id, q);
  if (url) return c.json({ url: await toProxyAudioUrl(c.env, url) });
  return c.json({ error: 'Stream not found' }, 404);
});

app.get('/api/yt/stream', async (c) => {
  const id = (c.req.query('id') || '').trim();
  const q = (c.req.query('q') || '').trim();
  if (!id && !q) return c.text('Not found', 404);

  const resolvedUrl = await resolveStreamUrlInternal(id, q);
  if (!resolvedUrl) return c.json({ error: 'Stream not found' }, 404);

  const rangeHeader = c.req.header('range');
  const fetchHeaders = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', Accept: '*/*' };
  if (rangeHeader) fetchHeaders['Range'] = rangeHeader;

  const upstream = await fetch(resolvedUrl, { headers: fetchHeaders, signal: AbortSignal.timeout(10000) });
  if (!upstream.ok && upstream.status !== 206) return c.text('Upstream error', 502);

  const headers = new Headers();
  headers.set('Content-Type', upstream.headers.get('content-type') || 'audio/mpeg');
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Cache-Control', 'private, max-age=3600');
  headers.set('X-Robots-Tag', 'noindex');
  const cl = upstream.headers.get('content-length');
  if (cl) headers.set('Content-Length', cl);
  const cr = upstream.headers.get('content-range');
  if (cr) headers.set('Content-Range', cr);

  return new Response(upstream.body, { status: rangeHeader ? 206 : 200, headers });
});

const POPULAR_SEARCH_PRESETS = [
  'arijit singh', 'arijit singh romantic songs', 'cheema y', 'cheema y all songs',
  'karan aujla', 'diljit dosanjh', 'atif aslam', 'shreya ghoshal', 'shubh',
  'ap dhillon', 'sidhu moose wala', 'jubin nautiyal', 'mohit chauhan',
  'vishal mishra', 'darshan raval', 'armaan malik', 'guru randhawa', 'b praak',
  'arjan dhillon', 'talwiinder', 'california love cheema y', 'wavy karan aujla',
  'tu aake dekh le', 'tum hi ho', 'tum ho', 'tum ho toh', 'tu chahiye', 'tu hai kahan',
  'tu jaane na', 'tu mileya', 'tu mil jaye', 'tu mera koi na hoke bhi kuch laage',
  'tu hai to mujhe phir aur kya chahiye', 'tum se hi', 'tum kya mile', 'tum mile',
  'kesariya', 'tauba tauba', 'saiyaara', 'o maahi', 'maan meri jaan', 'kahani suno',
  'channa mereya', 'apna bana le', 'raataan lambiyan', 'lut gaye', 'dil diyan gallan',
  'agar tum saath ho', 'hawayein', 'gerua', 'shayad', 'chaleya', 'heeriye',
  'satranga', 'pehle bhi main', 'arjan vailly', 'tera yaar hoon main', 'pal pal dil ke paas',
  'kaise hua', 'bekhayali', 'tujhe kitna chahne lage', 'thodi jagah', 'dua karo',
  'hona tha pyar', 'dil sambhal ja zara', 'jeene laga hoon', 'pehli nazar mein',
  'main rang sharbaton ka', 'tere sang yaara', 'deva deva', 'tera ban jaunga',
  'dil galti kar baitha hai', 'meri aashiqui', 'khairiyat', 'tujhe dekha to ye jana sanam'
];

app.post('/api/suggestions', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const q = String(body.q || '').trim();
  if (!q) return c.json({ suggestions: [] });

  const cacheKey = 'sugg_v4:' + q.toLowerCase();
  const cached = suggestionsServerCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < SEARCH_CACHE_TTL) {
    return c.json({ suggestions: cached.suggestions });
  }

  const queryLower = q.toLowerCase();
  const suggestions = [];
  const seenLower = new Set();

  const addSugg = (text) => {
    if (!text) return;
    const clean = text.replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'").replace(/\(.*?\)|\[.*?\]/g, '').trim();
    if (!clean) return;
    const low = clean.toLowerCase();
    if (low === queryLower || seenLower.has(low)) return;
    seenLower.add(low);
    suggestions.push(clean);
  };

  for (const preset of POPULAR_SEARCH_PRESETS) {
    if (preset.startsWith(queryLower)) addSugg(preset);
  }

  try {
    const [ytRes, saavnRes] = await Promise.allSettled([
      fetch(`https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(1600) }),
      fetch(`https://www.jiosaavn.com/api.php?__call=autocomplete.get&query=${encodeURIComponent(q)}&_format=json&_marker=0&ctx=android`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(1800) })
    ]);

    if (ytRes.status === 'fulfilled' && ytRes.value.ok) {
      try {
        const ytJson = await ytRes.value.json();
        if (Array.isArray(ytJson) && Array.isArray(ytJson[1])) {
          ytJson[1].forEach(s => {
            if (!s.toLowerCase().match(/reaction|status|whatsapp|lyrics video|ringtone|dj|slowed/)) addSugg(s);
          });
        }
      } catch (e) {}
    }

    if (saavnRes.status === 'fulfilled' && saavnRes.value.ok) {
      try {
        const json = await saavnRes.value.json();
        if (json?.songs?.data) json.songs.data.forEach(s => addSugg(s.title));
        if (json?.topquery?.data) json.topquery.data.forEach(t => addSugg(t.title));
      } catch (e) {}
    }
  } catch (e) {}

  suggestions.sort((a, b) => {
    const aStarts = a.toLowerCase().startsWith(queryLower) ? 1 : 0;
    const bStarts = b.toLowerCase().startsWith(queryLower) ? 1 : 0;
    return bStarts - aStarts;
  });

  const finalSuggs = suggestions.slice(0, 8);
  if (finalSuggs.length > 0) {
    suggestionsServerCache.set(cacheKey, { suggestions: finalSuggs, timestamp: Date.now() });
    if (suggestionsServerCache.size > 300) suggestionsServerCache.delete(suggestionsServerCache.keys().next().value);
  }
  return c.json({ suggestions: finalSuggs });
});

app.post('/api/recommendations', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const songId = String(body.id || body.pid || body.videoId || '').trim();
  const artist = String(body.artist || '').trim();
  const title = String(body.title || '').trim();
  const rawLang = String(body.lang || '').trim().toLowerCase();
  const mode = String(body.mode || 'mix').trim().toLowerCase(); // 'mix' (1-2 same artist then same-lang mix) or 'artist' (all same artist)
  const page = Math.max(1, parseInt(String(body.page || '1'), 10) || 1);
  const reqMood = String(body.mood || '').trim().toLowerCase();
  const cleanVideoId = songId.replace(/^yt[-_]/, '');

  const detectedLang = detectLanguageHint(rawLang, artist, title);
  const allowSouthIndian = SOUTH_INDIAN_LANGS.has(rawLang);
  const primaryArtist = (artist.split(/[,&]/)[0] || '').trim();

  const mapSaavnItem = async (item) => {
    const rawImg = (item.image || '').replace('150x150', '500x500').replace('50x50', '500x500').replace('.webp', '.jpg');
    const img = await toProxyImageUrl(c.env, rawImg);
    const songTitle = (item.song || item.title || '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'");
    const a = item.primary_artists || item.singers || 'Artist';
    const rawStream = item.encrypted_media_url ? decryptSaavnMedia(item.encrypted_media_url) : '';
    const directStream = rawStream
      ? await toProxyAudioUrl(c.env, rawStream)
      : `/api/yt/stream?id=${encodeURIComponent(item.id || '')}&q=${encodeURIComponent(songTitle + ' ' + a)}`;
    return {
      id: item.id,
      title: songTitle,
      name: songTitle,
      artist: a,
      artists: a.split('&').map(n => ({ name: n.trim() })),
      album: (item.album || '').replace(/&quot;/g, '"').replace(/&amp;/g, '&'),
      language: (item.language || '').toLowerCase(),
      duration: parseInt(item.duration, 10) || 180,
      thumbnail: img,
      image: img,
      streamUrl: directStream,
      src: directStream
    };
  };

  let artistTracks = [];
  let langMixTracks = [];

  const seedCtx = `${title} ${artist}`.toLowerCase();
  const isDevotionalContext = !!seedCtx.match(/hanuman|chalisa|bhajan|aarti|krishna|shiva|ram|bhakti|mantra|ramayana/);
  const isPartyOrRapSeed = reqMood === 'party' || !!seedCtx.match(/party|club|saturday|tauba|dj|remix|badshah|honey singh|rap|hip hop|brown rang|blue eyes|kala chashma|afghan jalebi|daddy cool/);
  const isRomanticOrSoftSeed = !isDevotionalContext && !isPartyOrRapSeed && reqMood !== 'party' && (
    reqMood === 'chill' || reqMood === 'sad' || reqMood === 'romantic' ||
    detectedLang === 'hindi' ||
    !!seedCtx.match(/tum ho|tum hi ho|tu chahiye|kesariya|channa|raataan|agar tum|hawayein|shayad|kaise hua|apna bana|pehle bhi|arijit|atif|mohit chauhan|shreya|jubin|vishal mishra|darshan|armaan|kk|sonu nigam|pritam|mithoon|sachin-jigar/)
  );

  const MOOD_QUERY_POOLS = {
    chill: [
      'Anuv Jain Prateek Kuhad Zaeden Indie Hindi Hits',
      'Jubin Nautiyal Vishal Mishra Soft Hindi Songs',
      'Atif Aslam Mohit Chauhan Soft Melodies',
      'Hindi Road Trip Chill Songs'
    ],
    sad: [
      'B Praak Jaani Darshan Raval Sad Songs',
      'Jubin Nautiyal Bewafa Sad Hindi Songs',
      'Atif Aslam Heartbreak Sad Songs',
      'Arijit Singh Sad Emotional Hits'
    ],
    romantic: [
      'Shreya Ghoshal Armaan Malik Romantic Love Songs',
      'Atif Aslam Mohit Chauhan Romantic Hits',
      'Bollywood Romantic Hits Pritam Mithoon',
      'Vishal Mishra Jubin Nautiyal Romantic'
    ],
    punjabi: [
      'Punjabi Top Trending Hits Karan Aujla Diljit Shubh',
      'AP Dhillon Gurinder Gill Punjabi Hits',
      'Sidhu Moose Wala Gippy Grewal Punjabi',
      'B Praak Harrdy Sandhu Punjabi Hits'
    ],
    haryanvi: [
      'Masoom Sharma Dhanda Nyoliwala Haryanvi Hits',
      'Haryanvi Top Trending Songs Sapna Choudhary Renuka Panwar',
      'Gulzaar Chhaniwala Khasaa Aala Chahar Haryanvi Songs',
      'New Haryanvi Hits 2025 2026'
    ],
    party: [
      'Kala Chashma Kar Gayi Chull Bollywood Dance Hits',
      'Mika Singh Neha Kakkar Bollywood Party Songs',
      'Diljit Dosanjh Guru Randhawa Punjabi Dance Hits',
      'Bollywood Club Dance Hits'
    ],
    english: [
      'English Top Pop Hits',
      'English Chill Pop R&B Hits',
      'The Weeknd Ed Sheeran Dua Lipa Hits'
    ],
    hindi: [
      'Bollywood Hindi Top Hits',
      'Latest Hindi Chartbusters 2025 2026',
      'Bollywood Evergreen Superhits'
    ]
  };

  const isHaryanviSeed = rawLang === 'haryanvi' || reqMood === 'haryanvi' ||
    /\b(haryanvi|dhanda nyoliwala|masoom sharma|sapna choudhary|renuka panwar|gulzaar chhaniwala|khasaa aala chahar|sumit goswami|pranjal dahiya)\b/i.test(seedCtx);

  const poolKey = MOOD_QUERY_POOLS[reqMood]
    ? reqMood
    : (isHaryanviSeed
      ? 'haryanvi'
      : (detectedLang === 'punjabi'
        ? 'punjabi'
        : (detectedLang === 'english'
          ? 'english'
          : (isRomanticOrSoftSeed ? 'romantic' : 'hindi'))));
  const pool = MOOD_QUERY_POOLS[poolKey] || MOOD_QUERY_POOLS.hindi;
  const poolIdx = Math.floor((page - 1) / 2) % pool.length;
  const jioPage = ((page - 1) % 2) + 1;

  const artistQuery = primaryArtist ? `${primaryArtist} hits` : title;
  const langMixQuery = pool[poolIdx];

  try {
    const fetches = [
      (artistQuery && (page === 1 || mode === 'artist'))
        ? fetch(`https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&cc=in&includeMetaTags=1&q=${encodeURIComponent(artistQuery)}&n=20&p=${mode === 'artist' ? page : 1}`, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Accept-Language': 'en-IN,en;q=0.9' },
            signal: AbortSignal.timeout(4000)
          })
        : Promise.resolve(null),
      mode !== 'artist'
        ? fetch(`https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&cc=in&includeMetaTags=1&q=${encodeURIComponent(langMixQuery)}&n=25&p=${jioPage}`, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Accept-Language': 'en-IN,en;q=0.9' },
            signal: AbortSignal.timeout(4000)
          })
        : Promise.resolve(null)
    ];

    const [artRes, mixRes] = await Promise.allSettled(fetches);
    if (artRes.status === 'fulfilled' && artRes.value && artRes.value.ok) {
      const j = await artRes.value.json();
      if (Array.isArray(j?.results)) artistTracks = await Promise.all(j.results.map(mapSaavnItem));
    }
    if (mixRes.status === 'fulfilled' && mixRes.value && mixRes.value.ok) {
      const j = await mixRes.value.json();
      if (Array.isArray(j?.results)) langMixTracks = await Promise.all(j.results.map(mapSaavnItem));
    }
  } catch (e) {}

  // Fallback to AuraMusic similar if both empty
  if (artistTracks.length === 0 && langMixTracks.length === 0) {
    try {
      const params = new URLSearchParams();
      if (cleanVideoId && cleanVideoId.length === 11) params.append('videoId', cleanVideoId);
      if (title) params.append('title', title);
      if (artist) params.append('artist', artist);
      params.append('limit', '25');
      const auraRes = await fetch(`https://auramusic-2026.vercel.app/api/yt/similar?${params.toString()}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', Accept: 'application/json' },
        signal: AbortSignal.timeout(4500)
      });
      if (auraRes.ok) {
        const auraTracks = await auraRes.json();
        if (Array.isArray(auraTracks)) {
          artistTracks = await Promise.all(auraTracks.map(async item => {
            const tTitle = item.name || item.title || '';
            const tArtist = item.artist || 'Artist';
            const rawImg = item.image || item.rawImage || item.thumbnail || '';
            const img = await toProxyImageUrl(c.env, rawImg);
            const stream = item.streamUrl && item.streamUrl.startsWith('http')
              ? await toProxyAudioUrl(c.env, item.streamUrl)
              : `/api/yt/stream?id=${encodeURIComponent(item.id || item.videoId || '')}&q=${encodeURIComponent(tTitle + ' ' + tArtist)}`;
            return { id: item.id || item.videoId || randomHex(4), title: tTitle, name: tTitle, artist: tArtist, artists: [{ name: tArtist }], album: item.album || tTitle, language: detectedLang, duration: typeof item.duration === 'number' ? item.duration : (parseInt(item.duration, 10) || 210), thumbnail: img, image: img, streamUrl: stream, src: stream };
          }));
        }
      }
    } catch (e) {}
  }

  const seenTitleKeys = new Set();
  const seedKey = getBaseTitleServer(title);
  if (seedKey) seenTitleKeys.add(seedKey);

  const seedIsAltVersion = /\b(slowed|reverb|reverse|sped up|lofi|lo-fi|remix|mashup|8d|bass boosted)\b/i.test(title);

  const isAllowedTrack = (s) => {
    const key = getBaseTitleServer(s.title);
    if (!key || seenTitleKeys.has(key)) return false;
    if (seedKey && seedKey.length >= 5 && (key.startsWith(seedKey) || seedKey.startsWith(key))) return false;
    const sLang = (s.language || '').toLowerCase();
    const fullMeta = `${s.title || ''} ${s.artist || ''} ${s.album || ''}`.toLowerCase();
    // Strictly block Tamil/Telugu/Malayalam/Kannada from auto recommendations unless seed song itself is South Indian
    if (!allowSouthIndian && SOUTH_INDIAN_LANGS.has(sLang)) return false;
    if (!allowSouthIndian && fullMeta.match(/\b(tamil|telugu|malayalam|kannada)\b/)) return false;
    // Also check Punjabi vs Hindi consistency in mix mode
    if (mode !== 'artist' && detectedLang === 'punjabi' && sLang && sLang !== 'punjabi' && sLang !== 'hindi') return false;
    // Block covers, small-creator recreates, karaoke, ringtone, 8D, instrumental, status tracks
    if (fullMeta.match(/\b(cover|recreate|recreated|karaoke|ringtone|8d audio|8d|instrumental|bgm|whatsapp status|tribute|female cover|male cover)\b/)) return false;
    // Globally block slowed/reverb/reverse/lofi/sped-up/remix edits in autoplay unless user explicitly played one
    if (!seedIsAltVersion && fullMeta.match(/\b(slowed|reverb|reverse|sped up|lofi|lo-fi|lofi flip|bass boosted|mashup|club mix|dance mix|dj |remix)\b/)) return false;
    // Block devotional/mythological tracks unless user is listening to devotional music
    if (!isDevotionalContext && fullMeta.match(/chalisa|bhajan|aarti|amritwani|gayatri|stotram|katha|jaap|mantra|shlok|ramayana|jai jai ram|mangal rang|bhakti|devotional|hanuman/)) return false;
    // When listening to romantic/soft songs, block loud party/DJ/item tracks
    if (isRomanticOrSoftSeed && fullMeta.match(/afro house|daddy cool|afghan jalebi|bhojpuri|item|badshah|honey singh|tony kakkar|mika singh/)) return false;
    return true;
  };

  const cleanResults = [];
  if (mode === 'artist') {
    for (const s of artistTracks) {
      if (isAllowedTrack(s)) {
        seenTitleKeys.add(getBaseTitleServer(s.title));
        cleanResults.push(s);
      }
    }
  } else {
    // Smart Mix mode: keep the same mood/language vibe, switch to fresh artists immediately (avoid repeating same singer)
    const primaryLow = primaryArtist.toLowerCase();
    for (const s of langMixTracks) {
      if (!isAllowedTrack(s)) continue;
      if (primaryLow && (s.artist || '').toLowerCase().includes(primaryLow)) continue;
      seenTitleKeys.add(getBaseTitleServer(s.title));
      cleanResults.push(s);
      if (cleanResults.length >= 20) break;
    }
    // Only fill from artistTracks if langMixTracks yielded fewer than 10 tracks
    if (cleanResults.length < 10) {
      for (const s of artistTracks) {
        if (cleanResults.length >= 20) break;
        if (!isAllowedTrack(s)) continue;
        seenTitleKeys.add(getBaseTitleServer(s.title));
        cleanResults.push(s);
      }
    }
  }

  return c.json({ results: cleanResults, songs: cleanResults, language: detectedLang, mode });
});

// --- 4. SEO SSR Pages, Sitemaps, Robots & Static Assets Fallback ---
app.all('*', async (c) => {
  const url = new URL(c.req.url);
  if (c.req.method === 'GET' || c.req.method === 'HEAD') {
    const seoRes = await handleSeoRequest(url.pathname);
    if (seoRes) {
      if (seoRes.status === 301 && seoRes.location) {
        return Response.redirect(seoRes.location, 301);
      }
      return new Response(seoRes.body, {
        status: seoRes.status,
        headers: {
          'Content-Type': seoRes.contentType,
          'Cache-Control': seoRes.status === 200 ? 'public, max-age=1800' : 'no-store'
        }
      });
    }
  }
  if (c.env?.ASSETS) {
    const assetRes = await c.env.ASSETS.fetch(c.req.raw);
    if (url.pathname === '/' && url.searchParams.has('q')) {
      const headers = new Headers(assetRes.headers);
      headers.set('X-Robots-Tag', 'noindex, follow');
      return new Response(assetRes.body, { status: assetRes.status, headers });
    }
    return assetRes;
  }
  return c.text('Not Found', 404);
});

export default app;
