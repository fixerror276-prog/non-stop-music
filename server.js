const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const https = require('https');
const crypto = require('crypto');
const { sendBrevoOtpEmail } = require('./brevo_mailer');
const { verifyGoogleToken } = require('./google_verify');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Dynamic PWA WebAPK Manifest Endpoint (Supports Dynamic App Icon Switching)
app.get(['/manifest.json', '/api/manifest.json', '/manifest.webmanifest'], (req, res) => {
  const cookieMatch = req.headers.cookie ? req.headers.cookie.match(/(?:^|; )nonstop_app_icon=([^;]*)/) : null;
  const cookieIcon = cookieMatch ? cookieMatch[1] : null;
  const iconId = parseInt(req.query.icon || cookieIcon || '13', 10);
  const validId = (iconId >= 1 && iconId <= 14) ? iconId : 13;
  const iconPath = `/app-icons/icon-${validId}.jpg`;

  res.setHeader('Content-Type', 'application/manifest+json');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  return res.json({
    name: "Non Stop Music",
    short_name: "Non Stop Music",
    description: "Unlimited 320kbps Lossless Music Streaming with Zero Ads & Full Background Audio Playback",
    start_url: `/?icon=${validId}&mode=standalone&webapk=1`,
    id: `/?icon=${validId}`,
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui", "window-controls-overlay"],
    orientation: "portrait",
    background_color: "#090a0f",
    theme_color: "#090a0f",
    categories: ["music", "entertainment", "audio"],
    icons: [
      {
        src: iconPath,
        sizes: "192x192",
        type: "image/jpeg",
        purpose: "any maskable"
      },
      {
        src: iconPath,
        sizes: "512x512",
        type: "image/jpeg",
        purpose: "any maskable"
      },
      {
        src: iconPath,
        sizes: "1024x1024",
        type: "image/jpeg",
        purpose: "any maskable"
      }
    ],
    shortcuts: [
      {
        name: "Romantic Songs",
        url: "/?vibe=romantic",
        description: "Listen to soulful romantic tracks"
      },
      {
        name: "Party Top 20",
        url: "/?vibe=party-top-20",
        description: "High-energy dance hits"
      }
    ]
  });
});

app.use((req, res, next) => {
  if (req.path === '/' && req.query && req.query.q) {
    res.setHeader('X-Robots-Tag', 'noindex, follow');
  }
  next();
});
app.use(express.static(path.join(__dirname, 'public')));

// --- Non Stop Music Secure Auth & OTP Storage ---
const otpStore = new Map();
const sessionStore = new Map();
const userStore = new Map();

function maskIdentifier(val) {
  if (!val) return '';
  if (val.includes('@')) {
    const parts = val.split('@');
    const name = parts[0];
    const masked = name.length > 2 ? name[0] + '***' + name[name.length - 1] : name[0] + '***';
    return masked + '@' + parts[1];
  }
  return val.slice(0, 3) + '***' + val.slice(-4);
}

// 0. AUTH & OTP API (Dual Auth System: Brevo SMTP OTP + Google One-Tap/OAuth + Session Sync)
const authRouter = require('./auth_routes.js');
app.use('/api/v1/auth', authRouter);

// Request OTP
app.post('/api/v1/auth/otp/request', (req, res) => {
  const { identifier, mode = 'login' } = req.body;
  const cleanId = (identifier || '').trim().toLowerCase();
  
  if (!cleanId) {
    return res.status(400).json({ error: 'Please enter a valid email or phone number.' });
  }

  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanId);
  const isPhone = /^\+?[0-9]{10,15}$/.test(cleanId.replace(/[\s-]/g, ''));
  if (!isEmail && !isPhone) {
    return res.status(400).json({ error: 'Please enter a valid email address or phone number.' });
  }

  const existing = otpStore.get(cleanId);
  if (existing && Date.now() < existing.resendAllowedAt) {
    const remainingSec = Math.ceil((existing.resendAllowedAt - Date.now()) / 1000);
    return res.status(429).json({
      error: `Please wait ${remainingSec}s before requesting a new code.`,
      retryAfter: remainingSec
    });
  }

  const rawCode = String(crypto.randomInt(100000, 999999));
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.createHash('sha256').update(rawCode + salt).digest('hex');

  const record = {
    identifier: cleanId,
    hash,
    salt,
    attempts: 0,
    expiresAt: Date.now() + 5 * 60 * 1000,
    resendAllowedAt: Date.now() + 60 * 1000,
    createdAt: Date.now(),
    mode
  };
  otpStore.set(cleanId, record);

  console.log(`[Non Stop Music - OTP Provider] 📩 Dispatched OTP to ${cleanId}: >>> ${rawCode} <<< (Expires in 5m)`);

  if (isEmail) {
    sendBrevoOtpEmail({
      host: process.env.SMTP_HOST || 'smtp-relay.brevo.com',
      port: Number(process.env.SMTP_PORT) || 587,
      user: process.env.SMTP_USERNAME || 'c33031001@smtp-brevo.com',
      pass: process.env.SMTP_PASSWORD || '',
      from: process.env.SMTP_FROM_EMAIL || 'ytpr621@gmail.com',
      to: cleanId,
      otpCode: rawCode
    }).then(() => {
      console.log(`[BREVO DISPATCH SUCCESS] Real OTP Email delivered to Gmail: ${cleanId}`);
    }).catch(err => {
      console.warn(`[BREVO DISPATCH NOTICE]: ${err.message}`);
    });
  }

  res.json({
    success: true,
    message: `Verification code sent to ${maskIdentifier(cleanId)}`,
    maskedTarget: maskIdentifier(cleanId),
    resendCooldown: 60,
    expiresIn: 300,
    debugOtp: rawCode
  });
});

// Verify OTP
app.post('/api/v1/auth/otp/verify', (req, res) => {
  const { identifier, code } = req.body;
  const cleanId = (identifier || '').trim().toLowerCase();
  const inputCode = (code || '').trim();

  if (!cleanId || !inputCode) {
    return res.status(400).json({ error: 'Identifier and verification code are required.' });
  }

  const record = otpStore.get(cleanId);
  if (!record) {
    return res.status(400).json({
      error: 'No active OTP verification found for this account. Please request a new code.',
      code: 'OTP_NOT_FOUND'
    });
  }

  if (Date.now() > record.expiresAt) {
    otpStore.delete(cleanId);
    return res.status(400).json({
      error: 'Verification code has expired. Please request a new one.',
      code: 'OTP_EXPIRED'
    });
  }

  if (record.attempts >= 5) {
    otpStore.delete(cleanId);
    return res.status(429).json({
      error: 'Too many incorrect attempts. For security, this code has been invalidated.',
      code: 'TOO_MANY_ATTEMPTS'
    });
  }

  const testHash = crypto.createHash('sha256').update(inputCode + record.salt).digest('hex');
  if (testHash !== record.hash) {
    record.attempts++;
    const remaining = 5 - record.attempts;
    return res.status(400).json({
      error: `Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
      code: 'INVALID_OTP',
      remainingAttempts: remaining
    });
  }

  // OTP Verified Successfully!
  otpStore.delete(cleanId);

  let user = userStore.get(cleanId);
  if (!user) {
    const defaultName = cleanId.includes('@') ? cleanId.split('@')[0] : 'Listener ' + cleanId.slice(-4);
    user = {
      id: 'usr_' + crypto.randomBytes(8).toString('hex'),
      identifier: cleanId,
      name: defaultName.charAt(0).toUpperCase() + defaultName.slice(1),
      avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150',
      createdAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString()
    };
    userStore.set(cleanId, user);
  } else {
    user.lastLoginAt = new Date().toISOString();
  }

  const sessionToken = crypto.randomBytes(32).toString('hex');
  sessionStore.set(sessionToken, {
    token: sessionToken,
    user,
    createdAt: Date.now(),
    expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000
  });

  console.log(`[Non Stop Music - Auth] User logged in: ${user.name} (${cleanId})`);

  res.json({
    success: true,
    message: 'Authentication successful! Welcome to Non Stop Music.',
    token: sessionToken,
    user
  });
});

// Resend OTP
app.post('/api/v1/auth/otp/resend', (req, res) => {
  const { identifier } = req.body;
  const cleanId = (identifier || '').trim().toLowerCase();

  const record = otpStore.get(cleanId);
  if (!record) {
    return res.status(400).json({ error: 'No active session to resend code for. Please request a new code.' });
  }

  if (Date.now() < record.resendAllowedAt) {
    const remaining = Math.ceil((record.resendAllowedAt - Date.now()) / 1000);
    return res.status(429).json({
      error: `Please wait ${remaining}s before requesting a new code.`,
      retryAfter: remaining
    });
  }

  const rawCode = String(crypto.randomInt(100000, 999999));
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.createHash('sha256').update(rawCode + salt).digest('hex');

  record.hash = hash;
  record.salt = salt;
  record.attempts = 0;
  record.expiresAt = Date.now() + 5 * 60 * 1000;
  record.resendAllowedAt = Date.now() + 60 * 1000;

  console.log(`[Non Stop Music - OTP Provider] 🔁 Resent OTP to ${cleanId}: >>> ${rawCode} <<<`);

  res.json({
    success: true,
    message: `A new code was dispatched to ${maskIdentifier(cleanId)}`,
    resendCooldown: 60,
    expiresIn: 300,
    debugOtp: rawCode
  });
});

// Validate active Session
app.get('/api/v1/auth/session', (req, res) => {
  const authHeader = req.headers['authorization'] || '';
  const token = authHeader.replace(/^Bearer\s+/i, '') || req.query.token;

  if (!token || !sessionStore.has(token)) {
    return res.json({ authenticated: false, user: null });
  }

  const session = sessionStore.get(token);
  if (Date.now() > session.expiresAt) {
    sessionStore.delete(token);
    return res.json({ authenticated: false, user: null });
  }

  res.json({
    authenticated: true,
    user: session.user
  });
});

// Logout
app.post('/api/v1/auth/logout', (req, res) => {
  const authHeader = req.headers['authorization'] || '';
  const token = authHeader.replace(/^Bearer\s+/i, '') || req.body?.token;

  if (token) {
    sessionStore.delete(token);
  }
  res.json({ success: true, message: 'Logged out successfully.' });
});

// Google Sign-In Verification
app.post('/api/v1/auth/google/verify', async (req, res) => {
  const { credential, accessToken, email: providedEmail, name: providedName, picture: providedPic } = req.body;

  try {
    let profile;
    if (credential || accessToken) {
      try {
        profile = await verifyGoogleToken(credential, accessToken);
      } catch (err) {
        console.warn('[Google Token Verify Notice]:', err.message);
        // Fallback to provided payload if tokeninfo unreachable or dev test
        if (providedEmail) {
          profile = {
            email: providedEmail.toLowerCase(),
            name: providedName || providedEmail.split('@')[0],
            picture: providedPic || '/avatars/p1.jpg'
          };
        } else {
          throw err;
        }
      }
    } else if (providedEmail) {
      profile = {
        email: providedEmail.toLowerCase(),
        name: providedName || providedEmail.split('@')[0],
        picture: providedPic || '/avatars/p1.jpg'
      };
    } else {
      return res.status(400).json({ error: 'Google credential or email is required.' });
    }

    const cleanId = profile.email;
    let user = userStore.get(cleanId);
    if (!user) {
      user = {
        id: 'usr_' + crypto.randomBytes(8).toString('hex'),
        identifier: cleanId,
        name: profile.name,
        avatar: profile.picture,
        provider: 'google',
        createdAt: new Date().toISOString(),
        lastLoginAt: new Date().toISOString()
      };
      userStore.set(cleanId, user);
    } else {
      user.name = profile.name || user.name;
      user.avatar = profile.picture || user.avatar;
      user.lastLoginAt = new Date().toISOString();
    }

    const sessionToken = crypto.randomBytes(32).toString('hex');
    sessionStore.set(sessionToken, {
      token: sessionToken,
      user,
      createdAt: Date.now(),
      expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000
    });

    console.log(`[Non Stop Music - Google Auth] Verified Google user: ${user.name} (${user.identifier})`);

    res.json({
      success: true,
      token: sessionToken,
      user,
      message: 'Google authentication successful!'
    });
  } catch (err) {
    res.status(401).json({ error: err.message || 'Google authentication failed.' });
  }
});

// Test helper: Force-expire OTP for verification tests
app.post('/api/v1/auth/test/expire-otp', (req, res) => {
  const { identifier } = req.body;
  const cleanId = (identifier || '').trim().toLowerCase();
  const record = otpStore.get(cleanId);
  if (record) {
    record.expiresAt = Date.now() - 1000;
    return res.json({ success: true, message: 'OTP expired successfully for testing.' });
  }
  res.status(404).json({ error: 'No active OTP record found.' });
});

// --- High-Resolution 320kbps Music Decryption Engine ---
const CryptoJS = require('crypto-js');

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

// Full Audio Stream Resolver API (Resolves any track to full 320kbps stream)
app.get('/api/v1/stream/resolve', async (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.status(400).json({ error: 'Query required' });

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
        return res.json({
          success: true,
          url: fullUrl,
          duration: parseInt(first.duration, 10) || 210,
          song: first.song ? first.song.replace(/&quot;/g, '"').replace(/&amp;/g, '&') : '',
          artist: first.primary_artists,
          bitrate: '320kbps'
        });
      }
    }
  } catch (e) {}

  // Fallback to AuraMusic
  try {
    const auraRes = await fetch(`https://auramusic-2026.vercel.app/api/saavn/search?q=${encodeURIComponent(q)}`, {
      signal: AbortSignal.timeout(3500)
    });
    const auraJson = await auraRes.json();
    const first = (auraJson.results || [])[0];
    if (first && first.encrypted_media_url) {
      const fullUrl = decryptSaavnMedia(first.encrypted_media_url);
      if (fullUrl) {
        return res.json({
          success: true,
          url: fullUrl,
          duration: parseInt(first.duration, 10) || 210,
          bitrate: '320kbps'
        });
      }
    }
  } catch (e) {}

  res.status(404).json({ error: 'Could not resolve full stream' });
});

const catalogPath = path.join(__dirname, 'catalog.json');

function getCatalog() {
  if (fs.existsSync(catalogPath)) {
    try {
      return JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
    } catch (e) {}
  }
  return { settings: {}, channels: [], allTracks: [] };
}

// In-memory user playlists and liked tracks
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

// 1. Channel / Discover API
app.get('/api/v1/channel/discover', (req, res) => {
  const catalog = getCatalog();
  res.json({
    status: 'success',
    settings: catalog.settings,
    channels: catalog.channels
  });
});

// 2. Full Live Global Search API (JioSaavn + AuraMusic 320kbps Lossless Stream Engine)
app.get('/api/v1/search', async (req, res) => {
  const query = (req.query.q || '').trim();
  if (!query) {
    return res.json({ tracks: [], artists: [], albums: [], playlists: [] });
  }

  const catalog = getCatalog();
  const lowerQ = query.toLowerCase();

  let externalTracks = [];

  // 1. Primary Query: Direct JioSaavn 320kbps Lossless Engine (Instant Playback & Exact Match)
  try {
    const saavnUrl = `https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&cc=in&includeMetaTags=1&q=${encodeURIComponent(query)}&n=30&p=1`;
    const apiRes = await fetch(saavnUrl, { 
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
      signal: AbortSignal.timeout(4000)
    });
    const json = await apiRes.json();
    if (json.results && Array.isArray(json.results) && json.results.length > 0) {
      externalTracks = json.results.map(item => {
        const fullAudioUrl = decryptSaavnMedia(item.encrypted_media_url);
        const img = (item.image || '').replace('150x150', '500x500').replace('50x50', '500x500').replace('.webp', '.jpg');
        const songTitle = (item.song || item.title || '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'");
        const artist = item.primary_artists || item.singers || 'Artist';
        const albumName = item.album ? item.album.replace(/&quot;/g, '"').replace(/&amp;/g, '&') : songTitle;
        const directStream = fullAudioUrl || `/api/yt/stream?id=${encodeURIComponent(item.id || '')}&q=${encodeURIComponent(songTitle + ' ' + artist)}`;

        return {
          id: item.id,
          name: songTitle,
          title: songTitle,
          model_type: 'track',
          artists: [{ name: artist, id: item.primary_artists_id }],
          artist: artist,
          album: {
            name: albumName,
            image: img
          },
          image: img,
          thumbnail: img,
          duration: parseInt(item.duration, 10) || 210,
          src: directStream,
          streamUrl: directStream,
          bitrate: '320kbps',
          language: item.language
        };
      });
    }
  } catch (e) {
    console.warn('JioSaavn search failed, trying AuraMusic fallback:', e.message);
  }

  // 2. Secondary Query: AuraMusic fallback if JioSaavn was empty
  if (externalTracks.length === 0) {
    try {
      const auraRes = await fetch(`https://auramusic-2026.vercel.app/api/search?q=${encodeURIComponent(query)}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
        signal: AbortSignal.timeout(4000)
      });
      if (auraRes.ok) {
        const auraTracks = await auraRes.json();
        if (Array.isArray(auraTracks) && auraTracks.length > 0) {
          externalTracks = auraTracks.map(item => {
            const title = item.name || item.title || '';
            const artist = item.artist || 'Artist';
            const img = item.image || item.rawImage || item.thumbnail || '';
            const directStream = item.streamUrl && item.streamUrl.startsWith('http') ? item.streamUrl : `/api/yt/stream?id=${encodeURIComponent(item.id || item.videoId || '')}&q=${encodeURIComponent(title + ' ' + artist)}`;

            return {
              id: item.id || item.videoId || Math.random().toString(36).substring(7),
              name: title,
              title: title,
              model_type: 'track',
              artists: [{ name: artist }],
              artist: artist,
              album: {
                name: item.album || title,
                image: img
              },
              image: img,
              thumbnail: img,
              duration: typeof item.duration === 'number' ? item.duration : (parseInt(item.duration, 10) || 210),
              src: directStream,
              streamUrl: directStream,
              bitrate: '320kbps'
            };
          });
        }
      }
    } catch (e) {
      console.error('AuraMusic search error:', e.message);
    }
  }

  // Derive Artists
  const artistMap = new Map();
  externalTracks.forEach(t => {
    const art = t.artists?.[0];
    if (art && art.name && !artistMap.has(art.name)) {
      artistMap.set(art.name, {
        id: art.id || Math.floor(Math.random() * 100000),
        name: art.name,
        model_type: 'artist',
        image: t.image
      });
    }
  });

  // Derive Albums
  const albumMap = new Map();
  externalTracks.forEach(t => {
    if (t.album && t.album.name && !albumMap.has(t.album.name)) {
      albumMap.set(t.album.name, {
        id: Math.floor(Math.random() * 100000),
        name: t.album.name,
        model_type: 'album',
        image: t.album.image || t.image,
        artists: t.artists
      });
    }
  });

  res.json({
    tracks: externalTracks.slice(0, 30),
    artists: Array.from(artistMap.values()).slice(0, 8),
    albums: Array.from(albumMap.values()).slice(0, 8),
    playlists: userPlaylists.filter(p => p.name.toLowerCase().includes(lowerQ))
  });
});

// 3. Synchronized Lyrics API (LRCLIB & JioSaavn Smart Dual Matcher)
app.get('/api/v1/lyrics', async (req, res) => {
  const rawTrack = (req.query.track || '').replace(/\(.*\)|\[.*\]|- Single|- From.*/g, '').replace(/&quot;/g, '"').trim();
  const rawArtist = (req.query.artist || '').split(/,|&|feat/i)[0].trim();
  const lyricsId = (req.query.id || '').trim();

  if (!rawTrack) {
    return res.status(400).json({ error: 'track name required' });
  }

  // 1. Try LRCLIB exact match
  try {
    const lrcUrl = `https://lrclib.net/api/get?track_name=${encodeURIComponent(rawTrack)}&artist_name=${encodeURIComponent(rawArtist)}`;
    const lrcRes = await fetch(lrcUrl, {
      headers: { 'User-Agent': 'NonStopMusic/1.0' },
      signal: AbortSignal.timeout(3000)
    });
    if (lrcRes.ok) {
      const json = await lrcRes.json();
      if (json.syncedLyrics || json.plainLyrics) {
        return res.json({
          found: true,
          plainLyrics: json.plainLyrics,
          syncedLyrics: json.syncedLyrics
        });
      }
    }
  } catch (e) {}

  // 2. Try LRCLIB search
  try {
    const lrcSearchUrl = `https://lrclib.net/api/search?q=${encodeURIComponent(rawTrack + ' ' + rawArtist)}`;
    const lrcSearchRes = await fetch(lrcSearchUrl, {
      headers: { 'User-Agent': 'NonStopMusic/1.0' },
      signal: AbortSignal.timeout(3000)
    });
    if (lrcSearchRes.ok) {
      const list = await lrcSearchRes.json();
      if (Array.isArray(list) && list.length > 0) {
        const match = list.find(item => item.syncedLyrics || item.plainLyrics) || list[0];
        if (match && (match.syncedLyrics || match.plainLyrics)) {
          return res.json({
            found: true,
            plainLyrics: match.plainLyrics,
            syncedLyrics: match.syncedLyrics
          });
        }
      }
    }
  } catch (e) {}

  // 3. Try JioSaavn official lyrics
  if (lyricsId) {
    try {
      const saavnLyricsUrl = `https://www.jiosaavn.com/api.php?__call=lyrics.getLyrics&_format=json&cc=in&_marker=0&lyrics_id=${encodeURIComponent(lyricsId)}`;
      const saavnRes = await fetch(saavnLyricsUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(2500)
      });
      if (saavnRes.ok) {
        const sJson = await saavnRes.json();
        if (sJson && sJson.lyrics) {
          const plain = sJson.lyrics.replace(/<br\s*\/?>/gi, '\n');
          return res.json({
            found: true,
            plainLyrics: plain,
            syncedLyrics: null
          });
        }
      }
    } catch (e) {}
  }

  return res.json({
    found: false,
    message: 'Lyrics not available for this track'
  });
});

// 4. Playlists API
app.get('/api/v1/playlists', (req, res) => {
  res.json({ playlists: userPlaylists });
});

app.post('/api/v1/playlists', (req, res) => {
  const { name, description } = req.body;
  const newPl = {
    id: 'pl-' + Date.now(),
    name: name || 'My Playlist #' + (userPlaylists.length + 1),
    description: description || 'Created on Freefy clone',
    image: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=500&auto=format&fit=crop&q=60',
    tracks: []
  };
  userPlaylists.push(newPl);
  res.json({ status: 'success', playlist: newPl });
});

// 5. Likes API
app.get('/api/v1/likes', (req, res) => {
  const catalog = getCatalog();
  const tracks = catalog.allTracks.filter(t => likedTrackIds.has(Number(t.id)) || likedTrackIds.has(String(t.id)));
  res.json({
    likedIds: Array.from(likedTrackIds),
    tracks: tracks
  });
});

app.post('/api/v1/likes/toggle', (req, res) => {
  const { trackId } = req.body;
  if (!trackId) return res.status(400).json({ error: 'trackId required' });
  
  const idNum = Number(trackId) || trackId;
  const isLiked = likedTrackIds.has(idNum);
  if (isLiked) {
    likedTrackIds.delete(idNum);
  } else {
    likedTrackIds.add(idNum);
  }
  res.json({ status: 'success', liked: !isLiked, count: likedTrackIds.size });
});

// --- In-Memory Caching for Blazing Fast Instant Search (<5ms) ---
const searchServerCache = new Map();
const suggestionsServerCache = new Map();
const SEARCH_CACHE_TTL = 3 * 60 * 1000; // 3 minutes

// Helper: Calculate Song Relevance Score (Prioritizes Original Official Releases over Slowed/Reverb/Remix)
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

  // 1. Heavy penalty for derivative/unofficial clutter (unless user explicitly searched for it)
  if (!isSlowedQuery && (fullStr.includes('slowed') || fullStr.includes('reverb') || fullStr.includes('slowed + reverb') || fullStr.includes('slowed & reverb'))) {
    score -= 160;
  }
  if (!isLofiQuery && (fullStr.includes('lofi') || fullStr.includes('lo-fi') || fullStr.includes('chillhop'))) {
    score -= 110;
  }
  // Sped Up / Speed Up penalty — always derivative, never original
  if (fullStr.includes('sped up') || fullStr.includes('speed up') || fullStr.includes('spedup')) {
    score -= 150;
  }
  if (!isRemixQuery && (fullStr.includes('remix') || fullStr.includes('hip hop mix') || fullStr.includes('dance mix') || fullStr.includes('club mix') || fullStr.includes('afro house') || fullStr.includes('mashup') || fullStr.includes('dj '))) {
    score -= 80;
  }
  if (!isCoverQuery && (fullStr.includes('cover') || fullStr.includes('karaoke') || fullStr.includes('instrumental') || fullStr.includes('tribute'))) {
    score -= 90;
  }
  if (fullStr.includes('8d audio') || fullStr.includes('3d audio') || fullStr.includes('bass boosted') || fullStr.includes('ringtone') || fullStr.includes('whatsapp status')) {
    score -= 200;
  }

  // 2. Exact Title Match Boost
  if (titleClean === qClean) {
    score += 130;
  } else if (titleClean.startsWith(qClean)) {
    score += 80;
  } else if (titleClean.includes(qClean)) {
    score += 50;
  }

  // 3. Official / Primary Artist Boost
  const famousArtists = ['king', 'arijit', 'pritam', 'atif', 'shreya', 'mohit chauhan', 'rahman', 'karan aujla', 'diljit', 'anirudh', 'badshah', 'vishal mishra', 'sonu nigam', 'jubin', 'neha kakkar', 'darshan raval', 'yo yo honey singh', 'sidhu moose wala', 'divine', 'mc stan', 'jasleen', 'b praak', 'guru randhawa', 'arman malik', 'kk', 'alka yagnik', 'kumar sanu', 'udit narayan', 'lata mangeshkar', 'kishore kumar', 'mohammed rafi'];
  if (famousArtists.some(fa => artistRaw.includes(fa))) {
    score += 40;
  }

  // 4. Boost if item came from top autocomplete hit (highest user CTR on JioSaavn)
  if (song.isTopAutocomplete) {
    score += 70;
  }

  // 5. Short title boost (Original songs have cleaner titles without keyword stuffing)
  if (titleRaw.length < 32) {
    score += 25;
  }

  return score;
}

// --- YouTube Music search (4th parallel source: fills the songs JioSaavn doesn't have) ---
const YT_MUSIC_SEARCH_TIMEOUT = 2200;
const YT_RANK_PENALTY = 40; // YouTube copies rank below an equally relevant JioSaavn 320kbps one
// derivative versions: skipped unless the user's own query asks for them
const YT_VARIANT_RE = /slowed|reverb|sped\s*up|speed\s*up|nightcore|8d\b|remix|mashup|bass\s*boosted|full\s*bass|hard\s*bass|\bdj\b|karaoke|instrumental|lo-?fi/i;
// never wanted as a song result
const YT_JUNK_RE = /ringtone|whatsapp\s*status|reaction|trailer|teaser|interview|behind the scenes|jukebox|greatest hits|best songs of|full album|non-?stop|compilation|subtitle|lyrics?\s*video|\btop\s*\d+\b|\bplaylist\b/i;
// rows in YouTube Music search that are not songs ("Album", "Artist", ...)
const YT_NON_SONG_TYPES = new Set(['album', 'single', 'ep', 'artist', 'playlist', 'podcast', 'episode', 'profile', 'station']);
const YT_DURATION_RE = /^(\d+:)?\d{1,2}:\d{2}$/;

// Returns the fetch promise (resolves to a Response or null), so it can sit in the same Promise.all as the other sources
function fetchYouTubeMusicSearch(q) {
  return fetch('https://music.youtube.com/youtubei/v1/search?prettyPrint=false', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0',
      'Origin': 'https://music.youtube.com',
      'Referer': 'https://music.youtube.com/'
    },
    body: JSON.stringify({
      context: { client: { clientName: 'WEB_REMIX', clientVersion: '1.20260707.12.00', hl: 'en', gl: 'IN' } },
      query: q
    }),
    signal: AbortSignal.timeout(YT_MUSIC_SEARCH_TIMEOUT)
  }).catch(() => null);
}

// Turns a YouTube Music search response into clean song objects (official songs first, derivative versions dropped)
function parseYouTubeMusicResults(json, query, limit) {
  const wantsVariant = YT_VARIANT_RE.test(query || '');
  const rows = [];
  const stack = [json];
  let guard = 0;
  while (stack.length && guard++ < 20000) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (Array.isArray(node)) {
      for (let i = node.length - 1; i >= 0; i--) stack.push(node[i]);
      continue;
    }
    if (node.musicResponsiveListItemRenderer) rows.push({ card: false, r: node.musicResponsiveListItemRenderer });
    if (node.musicCardShelfRenderer) rows.push({ card: true, r: node.musicCardShelfRenderer });
    for (const k in node) stack.push(node[k]);
  }

  const runsText = (runs) => (runs || []).map(x => (x && x.text) || '').join('');
  const items = [];
  for (const { card, r } of rows) {
    let titleRuns, subRuns, thumbs, videoId;
    if (card) {
      titleRuns = r.title && r.title.runs;
      subRuns = r.subtitle && r.subtitle.runs;
      thumbs = r.thumbnail && r.thumbnail.musicThumbnailRenderer && r.thumbnail.musicThumbnailRenderer.thumbnail && r.thumbnail.musicThumbnailRenderer.thumbnail.thumbnails;
    } else {
      const flex = r.flexColumns || [];
      const col = (i) => flex[i] && flex[i].musicResponsiveListItemFlexColumnRenderer && flex[i].musicResponsiveListItemFlexColumnRenderer.text && flex[i].musicResponsiveListItemFlexColumnRenderer.text.runs;
      titleRuns = col(0);
      subRuns = col(1);
      thumbs = r.thumbnail && r.thumbnail.musicThumbnailRenderer && r.thumbnail.musicThumbnailRenderer.thumbnail && r.thumbnail.musicThumbnailRenderer.thumbnail.thumbnails;
      videoId = r.playlistItemData && r.playlistItemData.videoId;
    }
    const nav = titleRuns && titleRuns[0] && titleRuns[0].navigationEndpoint;
    videoId = videoId || (nav && nav.watchEndpoint && nav.watchEndpoint.videoId);
    if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId) || !titleRuns || !subRuns) continue;

    // "Song • Artist • Album • 3:45"  or  "Video • Channel • 1.2M views • 3:45"
    const segs = [];
    let cur = '';
    for (const run of subRuns) {
      if (((run && run.text) || '').trim() === '•') { segs.push(cur.trim()); cur = ''; } else cur += (run && run.text) || '';
    }
    segs.push(cur.trim());
    const first = (segs[0] || '').toLowerCase();
    if (YT_NON_SONG_TYPES.has(first)) continue;
    const labelled = first === 'song' || first === 'video';
    const isSong = first === 'song';
    const isMetaSeg = (x) => !x || YT_DURATION_RE.test(x) || /^[\d.,]+\s*[KMB]?\s*(views?|plays?|likes?|subscribers?)$/i.test(x);
    const artist = segs.slice(labelled ? 1 : 0).find(x => !isMetaSeg(x)) || ''; // never a duration / view count
    const album = isSong && segs.length >= 4 && !YT_DURATION_RE.test(segs[2]) ? segs[2] : '';
    let durText = segs.slice().reverse().find(x => YT_DURATION_RE.test(x)) || '';
    if (!durText) { // some layouts keep the length in a separate column: look at every text in the row
      const st = [r];
      let g = 0;
      while (st.length && !durText && g++ < 400) {
        const n = st.pop();
        if (typeof n === 'string') { if (YT_DURATION_RE.test(n.trim())) durText = n.trim(); }
        else if (n && typeof n === 'object') for (const k in n) st.push(n[k]);
      }
    }
    const duration = durText ? durText.split(':').reduce((a, p) => a * 60 + Number(p), 0) : 0;

    const rawTitle = runsText(titleRuns).trim();
    if (!rawTitle || !artist) continue;
    const haystack = rawTitle + ' ' + artist;
    if (YT_JUNK_RE.test(haystack)) continue;
    if (!wantsVariant && YT_VARIANT_RE.test(haystack)) continue;
    if (duration && (duration < 60 || duration > 720)) continue; // ringtones / shorts / long mixes

    // "Song (Official Audio) | Label" -> "Song"
    const title = rawTitle
      .replace(/\s*[\(\[][^\)\]]*(official|audio|video|lyric|visuali[sz]er)[^\)\]]*[\)\]]/gi, '')
      .replace(/\s*\|.*$/, '')
      .trim() || rawTitle;

    let img = '';
    if (Array.isArray(thumbs) && thumbs.length) img = thumbs[thumbs.length - 1].url || '';
    if (img) img = img.replace(/=w\d+-h\d+[^&]*$/, '=w544-h544-l90-rj');
    else img = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

    // official songs first, then videos; videos that are lyric/full-video uploads after the clean ones
    const rank = (isSong ? 0 : 10) + (/official\s*video|lyrical|lyrics|full\s*video|\blive\b/i.test(rawTitle) ? 5 : 0);
    const streamUrl = `/api/yt/stream?id=${encodeURIComponent(videoId)}&q=${encodeURIComponent(title + ' ' + artist)}`;
    items.push({
      rank,
      song: {
        id: videoId,
        videoId: videoId,
        title: title,
        name: title,
        artists: artist.split(/\s*(?:,|&)\s*/).filter(Boolean).map(n => ({ name: n })),
        artist: artist,
        album: album,
        duration: duration || 210,
        thumbnail: img,
        image: img,
        streamUrl: streamUrl,
        src: streamUrl,
        source: 'youtube'
      }
    });
  }

  items.sort((a, b) => a.rank - b.rank); // stable: keeps YouTube's own order inside each rank
  const out = [];
  const seen = new Set();
  for (const { song } of items) {
    const key = song.title.toLowerCase().replace(/[^a-z0-9]/g, '') + ':::' + song.artist.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10);
    if (seen.has(song.id) || seen.has(key)) continue;
    seen.add(song.id);
    seen.add(key);
    out.push(song);
    if (out.length >= limit) break;
  }
  return out;
}

// --- Mochy Music Compatibility APIs ---
app.get('/api/search', async (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.json({ results: [], songs: [] });

  const cacheKey = 'v4:' + q.toLowerCase();
  const cached = searchServerCache.get(cacheKey);
  if (cached && (Date.now() - cached.timestamp) < SEARCH_CACHE_TTL) {
    return res.json({ results: cached.results, songs: cached.results });
  }

  let results = [];
  const existingIds = new Set();
  const seenSongKeys = new Set();

  function addSong(s) {
    if (!s) return;
    const cleanT = (s.title || s.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const cleanA = (s.artist || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10);
    const key = cleanT + ':::' + cleanA;
    if (seenSongKeys.has(key)) {
      // If the incoming song has a direct 320kbps MP4 link, upgrade the existing one
      if (s.streamUrl && s.streamUrl.startsWith('https://aac.saavncdn.com/')) {
        const existing = results.find(r => {
          const rT = (r.title || r.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
          const rA = (r.artist || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10);
          return (rT + ':::' + rA) === key;
        });
        if (existing) {
          existing.streamUrl = s.streamUrl;
          existing.src = s.streamUrl;
          if (s.thumbnail) existing.thumbnail = s.thumbnail;
        }
      }
      return;
    }
    seenSongKeys.add(key);
    results.push(s);
  }

  // 1. Parallel Multi-Source Search (Autocomplete Popularity + JioSaavn + AuraMusic Verified Catalog)
  try {
    const saavnUrl = `https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&cc=in&includeMetaTags=1&q=${encodeURIComponent(q)}&n=25&p=1`;
    const autoUrl = `https://www.jiosaavn.com/api.php?__call=autocomplete.get&query=${encodeURIComponent(q)}&_format=json&_marker=0&ctx=android`;
    const auraUrl = `https://auramusic-2026.vercel.app/api/search?q=${encodeURIComponent(q)}`;

    const [apiRes, autoRes, auraRes, ytMusicRes] = await Promise.all([
      fetch(saavnUrl, { 
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
        signal: AbortSignal.timeout(3500)
      }).catch(() => null),
      fetch(autoUrl, { 
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
        signal: AbortSignal.timeout(3500)
      }).catch(() => null),
      fetch(auraUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
        signal: AbortSignal.timeout(3500)
      }).catch(() => null),
      fetchYouTubeMusicSearch(q)
    ]);

    // A. Extract Top Popular Songs from Autocomplete FIRST (Gives direct JioSaavn 320kbps original streams for King, Arijit, etc.)
    if (autoRes && autoRes.ok) {
      try {
        const autoJson = await autoRes.json();
        const topAutoList = (autoJson?.songs?.data || []).slice(0, 5);
        const pids = topAutoList.map(s => s.id).filter(Boolean);
        if (pids.length > 0) {
          const detailPromises = pids.map(async (pid) => {
            try {
              const dUrl = `https://www.jiosaavn.com/api.php?__call=song.getDetails&cc=in&_marker=0%3F_marker%3D0&_format=json&pids=${encodeURIComponent(pid)}`;
              const dRes = await fetch(dUrl, { 
                headers: { 'User-Agent': 'Mozilla/5.0' },
                signal: AbortSignal.timeout(2800)
              });
              if (dRes.ok) {
                const dJson = await dRes.json();
                return dJson[pid] || Object.values(dJson)[0];
              }
            } catch (e) {}
            return null;
          });

          const detailItems = await Promise.all(detailPromises);
          for (const item of detailItems) {
            if (item && item.id && !existingIds.has(item.id)) {
              let img = (item.image || '').replace('150x150', '500x500').replace('50x50', '500x500').replace('.webp', '.jpg');
              const songTitle = (item.song || item.title || '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'");
              let artist = item.primary_artists || item.singers || 'Artist';
              let directStream = item.encrypted_media_url ? decryptSaavnMedia(item.encrypted_media_url) : '';
              if (!directStream) {
                directStream = `/api/yt/stream?id=${encodeURIComponent(item.id || '')}&q=${encodeURIComponent(songTitle + ' ' + artist)}`;
              }

              addSong({
                id: item.id,
                title: songTitle,
                name: songTitle,
                artists: artist.split('&').map(n => ({ name: n.trim() })),
                artist: artist,
                album: (item.album || '').replace(/&quot;/g, '"').replace(/&amp;/g, '&'),
                duration: parseInt(item.duration, 10) || 180,
                thumbnail: img,
                image: img,
                streamUrl: directStream,
                src: directStream,
                source: 'jiosaavn',
                isTopAutocomplete: true
              });
              existingIds.add(item.id);
            }
          }
        }
      } catch (errAuto) {}
    }

    // B. Process Standard search.getResults
    if (apiRes && apiRes.ok) {
      const json = await apiRes.json();
      if (json.results && Array.isArray(json.results) && json.results.length > 0) {
        for (const item of json.results) {
          if (existingIds.has(item.id)) continue;
          let img = (item.image || '').replace('150x150', '500x500').replace('50x50', '500x500').replace('.webp', '.jpg');
          const songTitle = (item.song || item.title || '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'");
          let artist = item.primary_artists || item.singers || 'Artist';
          let directStream = item.encrypted_media_url ? decryptSaavnMedia(item.encrypted_media_url) : '';
          if (!directStream) {
            directStream = `/api/yt/stream?id=${encodeURIComponent(item.id || '')}&q=${encodeURIComponent(songTitle + ' ' + artist)}`;
          }

          addSong({
            id: item.id,
            title: songTitle,
            name: songTitle,
            artists: artist.split('&').map(n => ({ name: n.trim() })),
            artist: artist,
            album: (item.album || '').replace(/&quot;/g, '"').replace(/&amp;/g, '&'),
            duration: parseInt(item.duration, 10) || 180,
            thumbnail: img,
            image: img,
            streamUrl: directStream,
            src: directStream,
            source: 'jiosaavn'
          });
          existingIds.add(item.id);
        }
      }
    }

    // C. Process AuraMusic Verified Catalog (Fills in missing tracks)
    if (auraRes && auraRes.ok) {
      try {
        const auraTracks = await auraRes.json();
        if (Array.isArray(auraTracks) && auraTracks.length > 0) {
          for (const item of auraTracks) {
            const id = item.id || item.videoId || Math.random().toString(36).substring(7);
            if (existingIds.has(id)) continue;
            const title = item.name || item.title || '';
            const artist = item.artist || 'Artist';
            const img = item.image || item.rawImage || item.thumbnail || '';
            const directStream = item.streamUrl && item.streamUrl.startsWith('http') ? item.streamUrl : `/api/yt/stream?id=${encodeURIComponent(item.id || item.videoId || '')}&q=${encodeURIComponent(title + ' ' + artist)}`;

            addSong({
              id: id,
              title: title,
              name: title,
              artist: artist,
              artists: [{ name: artist }],
              album: item.album || title,
              duration: typeof item.duration === 'number' ? item.duration : (parseInt(item.duration, 10) || 210),
              thumbnail: img,
              image: img,
              streamUrl: directStream,
              src: directStream
            });
            existingIds.add(id);
          }
        }
      } catch (errAura) {}
    }

    // D. Process YouTube Music (fills songs JioSaavn doesn't have; added last so a JioSaavn copy always wins the dedupe)
    if (ytMusicRes && ytMusicRes.ok) {
      try {
        const ytJson = await ytMusicRes.json();
        const saavnCount = results.filter(s => typeof s.streamUrl === 'string' && s.streamUrl.startsWith('https://aac.saavncdn.com/')).length;
        const ytCap = saavnCount < 8 ? 12 : 8;
        for (const item of parseYouTubeMusicResults(ytJson, q, ytCap)) {
          if (existingIds.has(item.id)) continue;
          addSong(item);
          existingIds.add(item.id);
        }
      } catch (errYt) {}
    }
  } catch (e) {
    console.warn('Search fetch error in /api/search:', e.message);
  }

  // If query is NOT asking for devotional/religious songs, filter out accidental devotional clutter
  const isDevotionalQuery = q.toLowerCase().match(/hanuman|chalisa|bhajan|aarti|krishna|shiva|ram|bhakti|mantra/);
  if (!isDevotionalQuery && results.length > 0) {
    results = results.filter(s => {
      const fullStr = ((s.title || s.name || '') + ' ' + (s.artist || '') + ' ' + (s.album || '')).toLowerCase();
      return !fullStr.match(/chalisa|bhajan|aarti|amritwani|gayatri|stotram|katha|jaap|mantra|shlok|hanuman chalisa/);
    });
  }

  // 2. PRIORITIZE ORIGINAL SONGS: Sort so that official, non-slowed releases appear at the top!
  if (results && results.length > 0) {
    const rankScore = (s) => calculateSongRelevanceScore(s, q) - (s.source === 'youtube' ? YT_RANK_PENALTY : 0);
    results.sort((a, b) => rankScore(b) - rankScore(a));
  }

  // 3. DEDUPLICATE by base title: remove (Sped Up), (Remix), (Hip Hop Mix) etc. copies of same song
  //    Keep only the highest-ranked version (the one that scored best = original)
  function getBaseTitleServer(title) {
    return (title || '')
      .toLowerCase()
      // Remove parenthetical/bracketed version markers
      .replace(/\s*[\(\[]\s*(sped\s*up|slowed[\s&+]*reverb|slowed|reverb|lofi|lo-fi|remix|hip\s*hop\s*mix|club\s*mix|dance\s*mix|mashup|extended|acoustic|unplugged|live\s*version|8d|bass\s*boosted|karaoke|cover|instrumental|ost|from\s+[^)]*|feat\.?\s+[^)]*)[^\)\]]*/gi, '')
      // Remove trailing "from MovieName" outside brackets
      .replace(/\s+from\s+["']?[^"']+["']?/gi, '')
      // Also strip feat., ft.
      .replace(/\s+(feat\.?|ft\.?)\s+.*/gi, '')
      .replace(/[\(\[\]\)]/g, '')
      .replace(/[^a-z0-9]/g, '');
  }
  const seenBaseTitlesServer = new Map(); // base title -> index in dedupedServer
  const dedupedServer = [];
  for (const s of results) {
    const base = getBaseTitleServer(s.title);
    if (!base || base.length < 4) { dedupedServer.push(s); continue; } // very short titles — keep
    if (!seenBaseTitlesServer.has(base)) {
      seenBaseTitlesServer.set(base, dedupedServer.length);
      dedupedServer.push(s);
      continue;
    }
    // Same song twice: a JioSaavn 320kbps copy replaces a YouTube one that happened to rank higher
    const keptIdx = seenBaseTitlesServer.get(base);
    if (dedupedServer[keptIdx].source === 'youtube' && typeof s.streamUrl === 'string' && s.streamUrl.startsWith('https://aac.saavncdn.com/')) {
      dedupedServer[keptIdx] = s;
    }
  }
  results = dedupedServer;


  if (results && results.length > 0) {
    searchServerCache.set(cacheKey, { results, timestamp: Date.now() });
    if (searchServerCache.size > 500) {
      const oldestKey = searchServerCache.keys().next().value;
      searchServerCache.delete(oldestKey);
    }
  }

  return res.json({ results, songs: results });
});

app.get('/api/song/:id/stream', async (req, res) => {
  const id = req.params.id;

  try {
    const url = `https://www.jiosaavn.com/api.php?__call=song.getDetails&cc=in&_marker=0%3F_marker%3D0&_format=json&pids=${encodeURIComponent(id)}`;
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(3000) });
    const json = await r.json();
    const song = json[id] || Object.values(json)[0];
    if (song && song.encrypted_media_url) {
      const streamUrl = decryptSaavnMedia(song.encrypted_media_url);
      if (streamUrl) return res.json({ status: 'success', streamUrl });
    }
  } catch (e) {}

  res.json({ status: 'error', message: 'Stream not found' });
});

const streamServerCache = new Map();

// --- YouTube video id -> stream URL, by exact id (InnerTube player; same clients AuraMusic / Mochy use) ---
// googlevideo links expire (~6h) and are locked to the IP that extracted them, so they live in their own TTL cache
// and are always played through the /api/yt/stream proxy on this server, never handed to the browser directly
const YT_INNERTUBE_TIMEOUT = 2500;
const YT_STREAM_TTL = 60 * 60 * 1000;
const ytStreamCache = new Map(); // videoId -> { url, ua, t }
const ytStreamInflight = new Map(); // videoId -> Promise, so concurrent taps share one extraction
let ytExtractDownUntil = 0; // YouTube refused every client (blocked IP / timeouts): skip it for a minute instead of delaying every tap

function isYouTubeVideoId(id) {
  return /^[a-zA-Z0-9_-]{11}$/.test(id) && !/^\d+$/.test(id) && !/^(hero|taste|yt)_/i.test(id);
}

const YT_INNERTUBE_CLIENTS = [
  { name: 'IOS', ua: 'com.google.ios.youtube/21.03.1 (iPhone16,2; U; CPU iOS 18_2 like Mac OS X;)',
    context: { client: { clientName: 'IOS', clientVersion: '21.03.1', osName: 'iOS', osVersion: '18.2.22C152', hl: 'en', gl: 'US' } } },
  { name: 'ANDROID_VR', ua: 'com.google.android.apps.youtube.vr.oculus/1.61.48 (Linux; U; Android 12; en_US; Oculus Quest 3; Build/SQ3A.220605.009.A1; Cronet/132.0.6808.3)',
    context: { client: { clientName: 'ANDROID_VR', clientVersion: '1.61.48', osName: 'Android', osVersion: '12', deviceMake: 'Oculus', deviceModel: 'Quest 3', androidSdkVersion: '32', hl: 'en', gl: 'US' } } },
  { name: 'ANDROID', ua: 'com.google.android.youtube/21.26.364 (Linux; U; Android 11) gzip',
    context: { client: { clientName: 'ANDROID', clientVersion: '21.26.364', osName: 'Android', osVersion: '11', hl: 'en', gl: 'US' } } }
];

// `blocked: true` marks "YouTube didn't answer" (HTTP error / timeout / network), as opposed to "this video has no audio for us"
async function extractYouTubeAudio(client, id) {
  let r;
  try {
    r = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': client.ua },
      body: JSON.stringify({ videoId: id, context: client.context, contentCheckOk: true, racyCheckOk: true }),
      signal: AbortSignal.timeout(YT_INNERTUBE_TIMEOUT)
    });
  } catch (e) {
    throw Object.assign(new Error('network'), { blocked: true });
  }
  if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { blocked: true });
  const data = await r.json();
  const formats = ((data.streamingData && data.streamingData.adaptiveFormats) || [])
    .filter(f => /^audio\//i.test(f.mimeType || '') && typeof f.url === 'string' && f.url.startsWith('http'));
  const rate = (f) => f.bitrate || f.averageBitrate || 0;
  // AAC (audio/mp4) plays in every browser incl. iOS; otherwise the best bitrate available
  const best = formats.filter(f => /audio\/mp4/i.test(f.mimeType)).sort((a, b) => rate(b) - rate(a))[0]
    || formats.sort((a, b) => rate(b) - rate(a))[0];
  if (!best) throw new Error('no audio format');
  return { url: best.url, ua: client.ua };
}

function resolveYouTubeStreamById(id) {
  const hit = ytStreamCache.get(id);
  if (hit && Date.now() - hit.t < YT_STREAM_TTL) return Promise.resolve(hit.url);
  if (Date.now() < ytExtractDownUntil) return Promise.resolve(null);
  if (ytStreamInflight.has(id)) return ytStreamInflight.get(id);
  const job = (async () => {
    let settled = false;
    try {
      // IOS + ANDROID_VR start together; the third client only joins after 300ms if neither has answered
      const lateClient = new Promise((resolve, reject) => setTimeout(() => {
        if (settled) return reject(new Error('not needed'));
        extractYouTubeAudio(YT_INNERTUBE_CLIENTS[2], id).then(resolve, reject);
      }, 300));
      const found = await Promise.any([
        extractYouTubeAudio(YT_INNERTUBE_CLIENTS[0], id),
        extractYouTubeAudio(YT_INNERTUBE_CLIENTS[1], id),
        lateClient
      ]);
      ytStreamCache.set(id, { url: found.url, ua: found.ua, t: Date.now() });
      if (ytStreamCache.size > 300) ytStreamCache.delete(ytStreamCache.keys().next().value);
      return found.url;
    } catch (e) {
      const errs = (e && e.errors) || [];
      if (errs.length && errs.every(x => x && (x.blocked || x.message === 'not needed'))) ytExtractDownUntil = Date.now() + 60 * 1000;
      return null;
    } finally {
      settled = true;
      ytStreamInflight.delete(id);
    }
  })();
  ytStreamInflight.set(id, job);
  return job;
}

// the URL came from the extractor above (so it only works from this server's IP)
function isExtractedYouTubeUrl(id, url) {
  const hit = ytStreamCache.get(id);
  return !!hit && hit.url === url;
}

// Helper: resolve stream URL without sending response
async function resolveStreamUrlInternal(id, q) {
  const cacheKey = `${id}:::${q}`.toLowerCase();
  if (streamServerCache.has(cacheKey)) return streamServerCache.get(cacheKey);

  // 0. A YouTube video id (what YouTube Music search results carry): extract that exact video first,
  //    so a title search never plays a different recording. If it fails, the original chain below runs unchanged.
  if (isYouTubeVideoId(id)) {
    const ytUrl = await resolveYouTubeStreamById(id);
    if (ytUrl) return ytUrl;
  }

  // 1. Try JioSaavn song details if id is a real JioSaavn PID (numeric or 8-char alphanumeric)
  if ((/^\d+$/.test(id) || /^[a-zA-Z0-9_-]{8}$/.test(id)) && !id.startsWith('yt_') && !id.startsWith('hero_') && !id.startsWith('taste_')) {
    try {
      const url = `https://www.jiosaavn.com/api.php?__call=song.getDetails&cc=in&_marker=0%3F_marker%3D0&_format=json&pids=${encodeURIComponent(id)}`;
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(2800) });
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

  const rawQ = (q || id)
    .replace(/^taste_|^hero_|^yt_/i, '')
    .replace(/_/g, ' ')
    .replace(/\(.*?\)/g, '')
    .replace(/\[.*?\]/g, '')
    .replace(/•.*/, '')
    .trim();

  const strippedQ = rawQ
    .replace(/Favourites|Top Romantic Songs|Party Hits|Romantic Hits|Best Dance|Love Anthems|Club Fire|Pure Melodies|Hits 2026|Nostalgia|Duets/gi, '')
    .trim();

  const lowerQ = rawQ.toLowerCase();
  const famousArtists = ['king', 'arijit', 'pritam', 'atif', 'shreya', 'mohit chauhan', 'rahman', 'karan aujla', 'diljit', 'anirudh', 'badshah', 'vishal mishra'];
  const expectedArtist = famousArtists.find(a => lowerQ.includes(a)) || '';

  // 2. Try JioSaavn autocomplete
  try {
    const autoQueries = [rawQ, strippedQ];
    for (const aq of autoQueries) {
      if (!aq) continue;
      const autoUrl = `https://www.jiosaavn.com/api.php?__call=autocomplete.get&query=${encodeURIComponent(aq)}&_format=json&_marker=0&ctx=android`;
      const autoRes = await fetch(autoUrl, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(2800) });
      if (autoRes.ok) {
        const autoJson = await autoRes.json();
        for (const s of (autoJson?.songs?.data || [])) {
          const sArtist = (s.more_info?.primary_artists || s.description || '').toLowerCase();
          if (expectedArtist && !sArtist.includes(expectedArtist)) continue;
          if (s.id) {
            const dUrl = `https://www.jiosaavn.com/api.php?__call=song.getDetails&cc=in&_marker=0%3F_marker%3D0&_format=json&pids=${encodeURIComponent(s.id)}`;
            const dRes = await fetch(dUrl, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(2800) });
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
  } catch (errAuto) {}

  // 3. JioSaavn search.getResults
  const titleOnly = rawQ.split('&')[0].trim();
  const words = strippedQ.split(/\s+/).filter(Boolean);
  const twoWords = words.slice(0, 2).join(' ');
  const threeWords = words.slice(0, 3).join(' ');
  const candidateQueries = Array.from(new Set([rawQ, strippedQ, titleOnly, threeWords, twoWords])).filter(s => s && s.length >= 2);

  for (const cand of candidateQueries) {
    try {
      const saavnUrl = `https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&cc=in&includeMetaTags=1&q=${encodeURIComponent(cand)}&n=10&p=1`;
      const apiRes = await fetch(saavnUrl, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }, signal: AbortSignal.timeout(3000) });
      const json = await apiRes.json();
      let searchItems = (json.results || []).filter(item => item && item.encrypted_media_url);
      if (expectedArtist) {
        searchItems.sort((a, b) => {
          const aMatch = ((a.primary_artists || a.singers || '').toLowerCase().includes(expectedArtist)) ? 1 : 0;
          const bMatch = ((b.primary_artists || b.singers || '').toLowerCase().includes(expectedArtist)) ? 1 : 0;
          return bMatch - aMatch;
        });
      }
      for (const item of searchItems) {
        const itemArtist = (item.primary_artists || item.singers || '').toLowerCase();
        if (expectedArtist && !itemArtist.includes(expectedArtist) && searchItems.some(i => (i.primary_artists || i.singers || '').toLowerCase().includes(expectedArtist))) continue;
        const fullUrl = decryptSaavnMedia(item.encrypted_media_url);
        if (fullUrl) {
          streamServerCache.set(cacheKey, fullUrl);
          if (streamServerCache.size > 500) { const firstK = streamServerCache.keys().next().value; streamServerCache.delete(firstK); }
          return fullUrl;
        }
      }
    } catch (e) {}
  }

  // 4. AuraMusic Fallback
  try {
    const auraRes = await fetch(`https://auramusic-2026.vercel.app/api/search?q=${encodeURIComponent(strippedQ || rawQ)}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
      signal: AbortSignal.timeout(3000)
    });
    if (auraRes.ok) {
      const tracks = await auraRes.json();
      if (Array.isArray(tracks) && tracks.length > 0) {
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

// /api/yt/resolve — returns JSON {url} for client-side pre-resolution
app.get('/api/yt/resolve', async (req, res) => {
  const id = (req.query.id || '').trim();
  const q = (req.query.q || '').trim();
  if (!id && !q) return res.status(400).json({ error: 'id or q required' });
  try {
    const url = await resolveStreamUrlInternal(id, q);
    if (url) {
      // an extracted YouTube link only plays from this server's IP: give the browser the proxy path instead
      if (isExtractedYouTubeUrl(id, url)) return res.json({ url: `/api/yt/stream?id=${encodeURIComponent(id)}&q=${encodeURIComponent(q)}` });
      return res.json({ url });
    }
    return res.status(404).json({ error: 'Stream not found' });
  } catch (e) {
    return res.status(500).json({ error: 'Internal error' });
  }
});

// /api/yt/stream — PROXY mode: streams audio bytes directly (no cross-origin redirect!)
app.get('/api/yt/stream', async (req, res) => {
  const id = (req.query.id || '').trim();
  const q = (req.query.q || '').trim();
  if (!id && !q) return res.status(404).send('Not found');

  const cacheKey = `${id}:::${q}`.toLowerCase();
  let resolvedUrl = null;
  if (streamServerCache.has(cacheKey)) {
    resolvedUrl = streamServerCache.get(cacheKey);
  } else {
    resolvedUrl = await resolveStreamUrlInternal(id, q);
  }

  if (!resolvedUrl) return res.status(404).json({ error: 'Stream not found' });

  // Proxy the audio — pipe bytes directly to client so mobile browsers don't hit cross-origin redirect blocks
  try {
    const rangeHeader = req.headers['range'];
    const fetchHeaders = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Accept': '*/*' };
    if (rangeHeader) fetchHeaders['Range'] = rangeHeader;

    if (isExtractedYouTubeUrl(id, resolvedUrl)) {
      fetchHeaders['User-Agent'] = ytStreamCache.get(id).ua;
      if (!rangeHeader) fetchHeaders['Range'] = 'bytes=0-'; // googlevideo refuses many un-ranged requests
    }
    let upstream = await fetch(resolvedUrl, { headers: fetchHeaders, signal: AbortSignal.timeout(10000) });
    if (!upstream.ok && upstream.status !== 206 && isExtractedYouTubeUrl(id, resolvedUrl)) {
      // expired, or extracted by another instance: extract again here, once
      ytStreamCache.delete(id);
      const fresh = await resolveYouTubeStreamById(id);
      if (fresh) {
        resolvedUrl = fresh;
        fetchHeaders['User-Agent'] = ytStreamCache.get(id).ua;
        if (!rangeHeader) fetchHeaders['Range'] = 'bytes=0-';
        upstream = await fetch(fresh, { headers: fetchHeaders, signal: AbortSignal.timeout(10000) });
      }
    }
    if (!upstream.ok && upstream.status !== 206) {
      // URL stale — bust cache and retry once
      console.warn('yt/stream upstream', upstream.status, id);
      streamServerCache.delete(cacheKey);
      ytStreamCache.delete(id);
      return res.status(502).send('Upstream error');
    }

    res.status(rangeHeader ? 206 : 200);
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'audio/mpeg');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('Access-Control-Allow-Origin', '*');

    const cl = upstream.headers.get('content-length');
    if (cl) res.setHeader('Content-Length', cl);
    const cr = upstream.headers.get('content-range');
    if (cr && rangeHeader) res.setHeader('Content-Range', cr);

    // Pipe response body
    if (upstream.body) {
      const reader = upstream.body.getReader();
      const pump = async () => {
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) { res.end(); break; }
            if (!res.writableEnded) res.write(value);
            else { reader.cancel(); break; }
          }
        } catch (e) { if (!res.writableEnded) res.end(); }
      };
      req.on('close', () => { try { reader.cancel(); } catch (e) {} });
      pump();
    } else {
      res.end();
    }
  } catch (err) {
    if (!res.headersSent) res.status(500).send('Stream error');
  }
});



// --- AuraMusic Autocomplete & Next-Word Suggestions API ---
const POPULAR_SEARCH_PRESETS = [
  "tu aake dekh le", "tum hi ho", "tum ho", "tum ho toh", "tu chahiye", "tu hai kahan", 
  "tu jaane na", "tu mileya", "tu mil jaye", "tu mera koi na hoke bhi kuch laage", 
  "tu hai to mujhe phir aur kya chahiye", "tum se hi", "tum kya mile", "tum mile",
  "kesariya", "tauba tauba", "saiyaara", "o maahi", "maan meri jaan", "kahani suno",
  "channa mereya", "apna bana le", "raataan lambiyan", "lut gaye", "dil diyan gallan",
  "agar tum saath ho", "hawayein", "gerua", "shayad", "chaleya", "heeriye",
  "satranga", "pehle bhi main", "arjan vailly", "tera yaar hoon main", "pal pal dil ke paas",
  "kaise hua", "bekhayali", "tujhe kitna chahne lage", "thodi jagah", "dua karo",
  "hona tha pyar", "dil sambhal ja zara", "jeene laga hoon", "pehli nazar mein",
  "main rang sharbaton ka", "tere sang yaara", "deva deva", "tera ban jaunga",
  "dil galti kar baitha hai", "meri aashiqui", "khairiyat", "tujhe dekha to ye jana sanam"
];

app.get('/api/suggestions', async (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.json({ suggestions: [] });

  const cacheKey = 'sugg_v3:' + q.toLowerCase();
  const cached = suggestionsServerCache.get(cacheKey);
  if (cached && (Date.now() - cached.timestamp) < SEARCH_CACHE_TTL) {
    return res.json({ suggestions: cached.suggestions });
  }

  const queryLower = q.toLowerCase();
  const suggestions = [];
  const seen = new Set();

  function addSuggestion(str) {
    if (!str) return;
    const clean = str
      .replace(/&quot;/g, '')
      .replace(/&amp;/g, '&')
      .replace(/&#039;/g, "'")
      .replace(/\(From\s*.*?\)/gi, '')
      .replace(/\[From\s*.*?\]/gi, '')
      .replace(/\(.*?\)/g, '')
      .replace(/\[.*?\]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!clean) return;
    const lower = clean.toLowerCase();
    if (seen.has(lower)) return;
    if (lower.includes('episode') || lower.includes('serial') || lower.includes('full movie') || lower.includes('vlog')) return;
    seen.add(lower);
    suggestions.push(clean);
  }

  // 1. Instant Prefix Matches from Popular Song Presets (e.g. "tu" -> "tu aake dekh le", "tum hi ho", "tum ho")
  for (const preset of POPULAR_SEARCH_PRESETS) {
    if (preset.startsWith(queryLower)) {
      addSuggestion(preset);
    }
  }

  // 2. Fetch YouTube Music Suggestions & JioSaavn in parallel
  try {
    const ytUrl = `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(q)}`;
    const saavnUrl = `https://www.jiosaavn.com/api.php?__call=autocomplete.get&query=${encodeURIComponent(q)}&_format=json&_marker=0&ctx=android`;

    const [ytRes, saavnRes] = await Promise.all([
      fetch(ytUrl, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(2500) }).then(r => r.json()).catch(() => null),
      fetch(saavnUrl, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(2500) }).then(r => r.json()).catch(() => null)
    ]);

    // Add YouTube Music real-time search queries
    if (ytRes && Array.isArray(ytRes[1])) {
      for (const item of ytRes[1]) {
        addSuggestion(item);
      }
    }

    // Add JioSaavn song titles
    if (saavnRes && saavnRes.songs && Array.isArray(saavnRes.songs.data)) {
      for (const item of saavnRes.songs.data) {
        addSuggestion(item.title || item.song);
      }
    }
  } catch (err) {}

  // 3. Fallback to containing matches in Popular Presets
  for (const preset of POPULAR_SEARCH_PRESETS) {
    if (preset.includes(queryLower)) {
      addSuggestion(preset);
    }
  }

  const finalSugg = suggestions.slice(0, 8);
  suggestionsServerCache.set(cacheKey, { suggestions: finalSugg, timestamp: Date.now() });
  if (suggestionsServerCache.size > 500) {
    const oldestKey = suggestionsServerCache.keys().next().value;
    suggestionsServerCache.delete(oldestKey);
  }

  res.json({ suggestions: finalSugg });
});

// --- AuraMusic Authentic Same-Taste AI Radio Engine (/api/recommendations) ---
app.get('/api/recommendations', async (req, res) => {
  const songId = (req.query.id || req.query.pid || req.query.videoId || '').trim();
  const artist = (req.query.artist || '').trim();
  const title = (req.query.title || '').trim();
  const cleanVideoId = songId.replace(/^yt[-_]/, '');

  let results = [];

  // 1. Primary Engine: Direct JioSaavn Similar Taste Recommendation (Authentic 320kbps Stream)
  if (artist || title) {
    try {
      const primaryArtist = (artist.split(/[,&]/)[0] || '').trim();
      const q = primaryArtist ? `${primaryArtist} hits` : title;
      const saavnUrl = `https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&cc=in&includeMetaTags=1&q=${encodeURIComponent(q)}&n=25&p=1`;
      const apiRes = await fetch(saavnUrl, { 
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
        signal: AbortSignal.timeout(4000)
      });
      const json = await apiRes.json();
      if (json.results && Array.isArray(json.results) && json.results.length > 0) {
        results = json.results.map(item => {
          let img = (item.image || '').replace('150x150', '500x500').replace('50x50', '500x500').replace('.webp', '.jpg');
          const songTitle = (item.song || item.title || '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'");
          let a = item.primary_artists || item.singers || 'Artist';
          let directStream = item.encrypted_media_url ? decryptSaavnMedia(item.encrypted_media_url) : '';
          if (!directStream) {
            directStream = `/api/yt/stream?id=${encodeURIComponent(item.id || '')}&q=${encodeURIComponent(songTitle + ' ' + a)}`;
          }

          return {
            id: item.id,
            title: songTitle,
            name: songTitle,
            artist: a,
            artists: a.split('&').map(n => ({ name: n.trim() })),
            album: (item.album || '').replace(/&quot;/g, '"').replace(/&amp;/g, '&'),
            duration: parseInt(item.duration, 10) || 180,
            thumbnail: img,
            image: img,
            streamUrl: directStream,
            src: directStream
          };
        });
      }
    } catch (e) {
      console.warn('JioSaavn recommendations failed, trying AuraMusic fallback:', e.message);
    }
  }

  // 2. Secondary Engine: AuraMusic Similar Songs fallback
  if (results.length === 0) {
    try {
      const params = new URLSearchParams();
      if (cleanVideoId && cleanVideoId.length === 11) params.append('videoId', cleanVideoId);
      if (title) params.append('title', title);
      if (artist) params.append('artist', artist);
      params.append('limit', '25');

      const auraUrl = `https://auramusic-2026.vercel.app/api/yt/similar?${params.toString()}`;
      const auraRes = await fetch(auraUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', Accept: 'application/json' },
        signal: AbortSignal.timeout(4500)
      });

      if (auraRes.ok) {
        const auraTracks = await auraRes.json();
        if (Array.isArray(auraTracks) && auraTracks.length > 0) {
          results = auraTracks.map(item => {
            const tTitle = item.name || item.title || '';
            const tArtist = item.artist || 'Artist';
            const img = item.image || item.rawImage || item.thumbnail || '';
            const stream = item.streamUrl || `/api/yt/stream?id=${encodeURIComponent(item.id || item.videoId || '')}&q=${encodeURIComponent(tTitle + ' ' + tArtist)}`;

            return {
              id: item.id || item.videoId || Math.random().toString(36).substring(7),
              title: tTitle,
              name: tTitle,
              artist: tArtist,
              artists: [{ name: tArtist }],
              album: item.album || tTitle,
              duration: typeof item.duration === 'number' ? item.duration : (parseInt(item.duration, 10) || 210),
              thumbnail: img,
              image: img,
              streamUrl: stream,
              src: stream
            };
          });
        }
      }
    } catch (e) {
      console.warn('AuraMusic similar error:', e.message);
    }
  }

  // Deduplicate by clean title to avoid repeating the exact same song
  // and filter out unwanted devotional/religious songs when user is listening to regular music
  const isDevotionalContext = (title + ' ' + artist).toLowerCase().match(/hanuman|chalisa|bhajan|aarti|krishna|shiva|ram|bhakti|mantra/);
  const seenTitleKeys = new Set();
  const cleanResults = [];
  for (const s of results) {
    const key = (s.title || '')
      .toLowerCase()
      .replace(/\(from.*?\)/gi, '')
      .replace(/\[from.*?\]/gi, '')
      .replace(/[^a-z0-9]/g, '')
      .trim();
    if (!key || seenTitleKeys.has(key)) continue;

    // Reject devotional songs if listening context is not devotional
    if (!isDevotionalContext) {
      const fullStr = ((s.title || '') + ' ' + (s.artist || '') + ' ' + (s.album || '')).toLowerCase();
      if (fullStr.match(/chalisa|bhajan|aarti|amritwani|gayatri|stotram|katha|jaap|mantra|shlok|hanuman/)) {
        continue;
      }
    }

    seenTitleKeys.add(key);
    cleanResults.push(s);
  }

  res.json({ results: cleanResults, songs: cleanResults, count: cleanResults.length });
});

// India-first SEO SSR routes, segmented XML sitemaps, and robots.txt
app.use(async (req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  try {
    const { handleSeoRequest } = await import('./src/seo.mjs');
    const seoRes = await handleSeoRequest(req.path);
    if (seoRes) {
      if (seoRes.status === 301 && seoRes.location) {
        return res.redirect(301, seoRes.location);
      }
      res.status(seoRes.status);
      res.setHeader('Content-Type', seoRes.contentType);
      res.setHeader('Cache-Control', seoRes.status === 200 ? 'public, max-age=1800' : 'no-store');
      return res.send(seoRes.body);
    }
  } catch (e) {}
  return next();
});

// Fallback to index.html for SPA routes
app.use((req, res) => {
  if (req.path === '/' && req.query && req.query.q) {
    res.setHeader('X-Robots-Tag', 'noindex, follow');
  }
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`🎵 Non Stop Music Server running with Live Global Search on port ${PORT}`);
  });
}

module.exports = app;
