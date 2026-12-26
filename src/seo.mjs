// India-First SEO & GEO SSR Module for Non Stop Music (https://nonstopmusic.in)
const SITE_ORIGIN = 'https://nonstopmusic.in';
const SITE_NAME = 'Non Stop Music';
const DEFAULT_IMAGE = `${SITE_ORIGIN}/app-icons/icon-13.jpg`;
const SEO_CACHE = new Map();
const SEO_CACHE_TTL = 30 * 60 * 1000;

export const SEO_ARTISTS = [
  { slug: 'arijit-singh', name: 'Arijit Singh', image: '/artists/arijit-singh.jpg', lang: 'Hindi', genre: 'Bollywood, Romantic', bio: 'Indian playback singer known for Bollywood romantic and soulful Hindi songs.' },
  { slug: 'atif-aslam', name: 'Atif Aslam', image: '/artists/atif-aslam.jpg', lang: 'Hindi', genre: 'Bollywood, Pop, Rock', bio: 'Renowned vocalist celebrated across India for Bollywood hits and indie rock.' },
  { slug: 'shreya-ghoshal', name: 'Shreya Ghoshal', image: '/artists/shreya-ghoshal.jpg', lang: 'Hindi', genre: 'Bollywood, Classical', bio: 'Indian playback singer known for Hindi, Bengali, Marathi, Tamil and Telugu film music.' },
  { slug: 'pritam', name: 'Pritam', image: '/artists/rd-burman.jpg', lang: 'Hindi', genre: 'Bollywood Soundtrack', bio: 'Indian music director and composer behind leading Bollywood film albums.' },
  { slug: 'diljit-dosanjh', name: 'Diljit Dosanjh', image: '/artists/diljit-dosanjh.jpg', lang: 'Punjabi', genre: 'Punjabi Pop, Bhangra', bio: 'Indian Punjabi singer and actor known for chart-topping Punjabi pop and film tracks.' },
  { slug: 'karan-aujla', name: 'Karan Aujla', image: '/artists/karan-aujla.jpg', lang: 'Punjabi', genre: 'Punjabi Pop, Hip-Hop', bio: 'Punjabi singer, lyricist and rapper popular across North India and global Indian listeners.' },
  { slug: 'shubh', name: 'Shubh', image: '/artists/shubh.jpg', lang: 'Punjabi', genre: 'Punjabi Hip-Hop', bio: 'Punjabi singer and songwriter known for modern Punjabi hip-hop and bass-driven tracks.' },
  { slug: 'ap-dhillon', name: 'AP Dhillon', image: '/artists/ap-dhillon.jpg', lang: 'Punjabi', genre: 'Punjabi Indie, Synth-Pop', bio: 'Punjabi-Canadian singer and producer known for Brown Munde, Excuses and Insane.' },
  { slug: 'sidhu-moose-wala', name: 'Sidhu Moose Wala', image: '/artists/sidhu-moose-wala.jpg', lang: 'Punjabi', genre: 'Punjabi Hip-Hop, Folk', bio: 'Influential Punjabi singer and songwriter blending folk vocals with hip-hop production.' },
  { slug: 'anuv-jain', name: 'Anuv Jain', image: '/artists/anuv-jain.jpg', lang: 'Hindi', genre: 'Indian Indie, Acoustic', bio: 'Indian indie singer-songwriter known for Baarishein, Husn and Jo Tum Mere Ho.' },
  { slug: 'jubin-nautiyal', name: 'Jubin Nautiyal', image: '/artists/jubin-nautiyal.jpg', lang: 'Hindi', genre: 'Bollywood, Romantic', bio: 'Indian playback singer popular for romantic Hindi film songs and devotional tracks.' },
  { slug: 'badshah', name: 'Badshah', image: '/artists/badshah.jpg', lang: 'Hindi', genre: 'Desi Hip-Hop, Party', bio: 'Indian rapper and music producer known for Bollywood party anthems and desi hip-hop.' },
  { slug: 'honey-singh', name: 'Yo Yo Honey Singh', image: '/artists/honey-singh.jpg', lang: 'Hindi', genre: 'Desi Hip-Hop, Punjabi Pop', bio: 'Indian rapper and music producer known for iconic Hindi and Punjabi party hits.' },
  { slug: 'guru-randhawa', name: 'Guru Randhawa', image: '/artists/guru-randhawa.jpg', lang: 'Punjabi', genre: 'Punjabi Pop, Bollywood', bio: 'Indian singer and songwriter known for High Rated Gabru, Lahore and Suit Suit.' },
  { slug: 'king', name: 'King', image: '/artists/king.jpg', lang: 'Hindi', genre: 'Indian Pop, Hip-Hop', bio: 'Indian singer-songwriter and rapper known for Maan Meri Jaan and Tu Aake Dekhle.' },
  { slug: 'neha-kakkar', name: 'Neha Kakkar', image: '/artists/neha-kakkar.jpg', lang: 'Hindi', genre: 'Bollywood, Dance', bio: 'Indian playback singer known for upbeat Bollywood dance and party songs.' },
  { slug: 'lata-mangeshkar', name: 'Lata Mangeshkar', image: '/artists/lata-mangeshkar.jpg', lang: 'Hindi', genre: 'Classic Bollywood', bio: 'Legendary Indian playback singer with decades of evergreen Hindi cinema classics.' },
  { slug: 'kishore-kumar', name: 'Kishore Kumar', image: '/artists/kishore-kumar.jpg', lang: 'Hindi', genre: 'Classic Bollywood', bio: 'Iconic Indian playback singer celebrated for timeless Hindi film melodies.' },
  { slug: 'mohammed-rafi', name: 'Mohammed Rafi', image: '/artists/mohammed-rafi.jpg', lang: 'Hindi', genre: 'Classic Bollywood, Ghazal', bio: 'Legendary Indian playback singer known for versatile Hindi classics and ghazals.' },
  { slug: 'asha-bhosle', name: 'Asha Bhosle', image: '/artists/asha-bhosle.jpg', lang: 'Hindi', genre: 'Classic Bollywood', bio: 'Renowned Indian playback singer known for evergreen Bollywood duets and solos.' },
  { slug: 'rd-burman', name: 'R.D. Burman', image: '/artists/rd-burman.jpg', lang: 'Hindi', genre: 'Classic Bollywood', bio: 'Pioneering Indian film composer behind classic Hindi soundtracks.' },
  { slug: 'jagjit-singh', name: 'Jagjit Singh', image: '/artists/jagjit-singh.jpg', lang: 'Hindi', genre: 'Ghazal, Classical', bio: 'Renowned Indian ghazal singer and composer celebrated for soulful Hindi and Urdu ghazals.' },
  { slug: 'mukesh', name: 'Mukesh', image: '/artists/mukesh.jpg', lang: 'Hindi', genre: 'Classic Bollywood', bio: 'Classic Indian playback singer remembered for heartfelt Hindi film songs.' }
];

export const SEO_COLLECTIONS = [
  {
    slug: 'hindi-bollywood-music',
    title: 'Hindi Bollywood Songs Online Free • 320kbps Ad-Free',
    h1: 'Hindi Bollywood Songs Online',
    description: 'Listen to popular Hindi and Bollywood songs online free on Non Stop Music in 320kbps HD audio with synced lyrics and zero ads.',
    query: 'Arijit Singh Bollywood Hindi Hits',
    intro: 'Stream curated Hindi film soundtracks, romantic Bollywood hits, and evergreen classics directly in your browser across India with no subscription or app install required.'
  },
  {
    slug: 'punjabi-music',
    title: 'Punjabi Songs & Pop Hits Online Free • Non Stop Music',
    h1: 'Punjabi Songs & Pop Hits',
    description: 'Stream latest Punjabi pop, bhangra, and desi hip-hop songs by Karan Aujla, Diljit Dosanjh, Shubh, AP Dhillon and Sidhu Moose Wala free online.',
    query: 'Diljit Dosanjh Karan Aujla Punjabi Hits',
    intro: 'Discover verified Punjabi hits, driving anthems, and Punjabi hip-hop tracks in crisp 320kbps browser audio with background playback.'
  },
  {
    slug: 'romantic-sad-songs',
    title: 'Romantic & Sad Hindi Songs Playlist Online • Non Stop Music',
    h1: 'Romantic & Sad Hindi Songs',
    description: 'Listen to soulful romantic and sad Bollywood songs by Arijit Singh, Atif Aslam, Jubin Nautiyal and Shreya Ghoshal free without ads.',
    query: 'Tum Hi Ho Arijit Singh Romantic Sad',
    intro: 'Curated late-night romantic melodies, heartbreak ballads, and acoustic Hindi tracks tailored for Indian listeners.'
  },
  {
    slug: 'online-music-player',
    title: 'Free Online Music Player India • Background Play & PWA',
    h1: 'Free Online Music Player for India',
    description: 'Use Non Stop Music as a fast, ad-free browser music player in India with background playback, synced lyrics, and zero app installation.',
    query: 'Bollywood Trending Hits 2026',
    intro: 'Built as a lightweight Progressive Web App (PWA), Non Stop Music lets you search songs, build playlists, read synced lyrics, and keep music playing in the background on Android, iOS, and desktop.'
  },
  {
    slug: 'genre/indian-indie',
    title: 'Indian Indie & Acoustic Songs Online • Non Stop Music',
    h1: 'Indian Indie & Acoustic Music',
    description: 'Listen to Indian indie and acoustic tracks by Anuv Jain, Prateek Kuhad and independent Hindi artists free online.',
    query: 'Anuv Jain Prateek Kuhad Indie',
    intro: 'Explore independent Indian singer-songwriters, mellow acoustic tracks, and modern Hindi indie favorites.'
  },
  {
    slug: 'genre/devotional-ghazal',
    title: 'Hindi Ghazals, Devotional & Classic Songs • Non Stop Music',
    h1: 'Ghazals, Classical & Devotional Music',
    description: 'Stream soulful Hindi ghazals by Jagjit Singh, classic melodies by Lata Mangeshkar and Mohammed Rafi, and devotional tracks.',
    query: 'Jagjit Singh Ghazal Classic',
    intro: 'Timeless ghazals, classic Bollywood gold, and peaceful devotional music in clean browser audio.'
  },
  {
    slug: 'genre/hip-hop-rap',
    title: 'Desi Hip-Hop & Indian Rap Songs Online • Non Stop Music',
    h1: 'Desi Hip-Hop & Indian Rap',
    description: 'Listen to Indian rap and desi hip-hop hits by Badshah, Yo Yo Honey Singh, King, Divine and Sidhu Moose Wala free online.',
    query: 'Badshah King Divine Desi Hip Hop',
    intro: 'High-energy Indian rap, gully hip-hop, and Punjabi trap hits ready to stream ad-free.'
  },
  {
    slug: 'genre/workout-party',
    title: 'Gym Workout & Party Hindi Punjabi Songs • Non Stop Music',
    h1: 'Workout, Gym & Party Songs',
    description: 'Power up your gym workout or house party with high-tempo Bollywood and Punjabi dance hits on Non Stop Music.',
    query: 'Badshah Diljit Party Gym Workout',
    intro: 'Upbeat Bollywood dance tracks and Punjabi bass anthems curated for workouts, travel, and parties.'
  }
];

function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/&quot;|&amp;|&#039;/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72) || 'track';
}

function decodeSaavnText(str) {
  return String(str || '')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#039;/g, "'")
    .trim();
}

function isOriginalTrackForSeo(t) {
  const combined = `${t.title || ''} ${t.album || ''} ${t.singers || ''}`.toLowerCase();
  return !/\b(cover|karaoke|instrumental|tribute|slowed|reverb|lofi|lo-fi|sped\s*up|speed\s*up|nightcore|remix|mashup|8d\s*audio|3d\s*audio|bass\s*boosted|ringtone|whatsapp\s*status|reprise|unplugged|acoustic\s*version)\b/.test(combined);
}

async function fetchSaavnSearchCached(query, limit = 12) {
  const key = `search:${query.toLowerCase()}:${limit}`;
  const hit = SEO_CACHE.get(key);
  if (hit && Date.now() - hit.ts < SEO_CACHE_TTL) return hit.data;

  try {
    const res = await fetch(`https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&cc=in&includeMetaTags=1&q=${encodeURIComponent(query)}&n=${limit}&p=1`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NonStopMusicSEO/1.0)' },
      signal: AbortSignal.timeout(4500)
    });
    if (!res.ok) return [];
    const json = await res.json().catch(() => ({}));
    const items = (Array.isArray(json.results) ? json.results : [])
      .filter(it => it && it.id && it.encrypted_media_url && (it.song || it.title))
      .map(it => ({
        id: String(it.id),
        title: decodeSaavnText(it.song || it.title),
        singers: decodeSaavnText(it.singers || it.primary_artists || ''),
        music: decodeSaavnText(it.music || ''),
        album: decodeSaavnText(it.album || ''),
        year: String(it.year || '').trim(),
        language: String(it.language || '').trim(),
        label: decodeSaavnText(it.label || ''),
        duration: parseInt(it.duration, 10) || 210,
        image: String(it.image || '').replace('150x150', '500x500').replace('50x50', '500x500').replace('.webp', '.jpg')
      }))
      .filter(isOriginalTrackForSeo);
    SEO_CACHE.set(key, { ts: Date.now(), data: items });
    if (SEO_CACHE.size > 150) SEO_CACHE.delete(SEO_CACHE.keys().next().value);
    return items;
  } catch (_) {
    return [];
  }
}

async function fetchSaavnSongByIdCached(id) {
  const cleanId = String(id || '').trim();
  if (!/^[a-zA-Z0-9_-]{4,24}$/.test(cleanId)) return null;
  const key = `song:${cleanId}`;
  const hit = SEO_CACHE.get(key);
  if (hit && Date.now() - hit.ts < SEO_CACHE_TTL) return hit.data;

  try {
    const res = await fetch(`https://www.jiosaavn.com/api.php?__call=song.getDetails&cc=in&_marker=0&_format=json&pids=${encodeURIComponent(cleanId)}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NonStopMusicSEO/1.0)' },
      signal: AbortSignal.timeout(4500)
    });
    if (!res.ok) return null;
    const json = await res.json().catch(() => ({}));
    const it = json[cleanId] || Object.values(json)[0];
    if (!it || !it.id || !it.encrypted_media_url || (!it.song && !it.title)) return null;
    const song = {
      id: String(it.id),
      title: decodeSaavnText(it.song || it.title),
      singers: decodeSaavnText(it.singers || it.primary_artists || ''),
      music: decodeSaavnText(it.music || ''),
      album: decodeSaavnText(it.album || ''),
      year: String(it.year || '').trim(),
      language: String(it.language || '').trim(),
      label: decodeSaavnText(it.label || ''),
      duration: parseInt(it.duration, 10) || 210,
      image: String(it.image || '').replace('150x150', '500x500').replace('50x50', '500x500').replace('.webp', '.jpg')
    };
    SEO_CACHE.set(key, { ts: Date.now(), data: song });
    return song;
  } catch (_) {
    return null;
  }
}

function renderLayout({ title, description, canonical, ogType = 'website', ogImage = DEFAULT_IMAGE, noindex = false, jsonLd = [], bodyHtml }) {
  const robotsContent = noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large';
  const ldScripts = jsonLd.map(obj => `<script type="application/ld+json">${JSON.stringify(obj)}</script>`).join('\n  ');
  return `<!DOCTYPE html>
<html lang="en-IN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="theme-color" content="#090a0f" />
  <title>${escHtml(title)}</title>
  <meta name="description" content="${escHtml(description)}" />
  <meta name="robots" content="${robotsContent}" />
  <link rel="canonical" href="${escHtml(canonical)}" />
  <meta property="og:type" content="${escHtml(ogType)}" />
  <meta property="og:locale" content="en_IN" />
  <meta property="og:site_name" content="${SITE_NAME}" />
  <meta property="og:title" content="${escHtml(title)}" />
  <meta property="og:description" content="${escHtml(description)}" />
  <meta property="og:image" content="${escHtml(ogImage)}" />
  <meta property="og:url" content="${escHtml(canonical)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escHtml(title)}" />
  <meta name="twitter:description" content="${escHtml(description)}" />
  <meta name="twitter:image" content="${escHtml(ogImage)}" />
  <link rel="preconnect" href="https://c.saavncdn.com" crossorigin />
  <link rel="icon" href="/favicon.png" />
  ${ldScripts}
  <style>
    :root{color-scheme:dark;--bg:#070b12;--card:rgba(255,255,255,0.04);--border:rgba(148,163,184,0.16);--text:#f1f5f9;--muted:#94a3b8;--accent:#1ed760;--sky:#7dd3fc}
    *{box-sizing:border-box}
    body{margin:0;background:radial-gradient(circle at top right,#0f2035 0%,var(--bg) 55%);color:var(--text);font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;line-height:1.6;min-height:100vh}
    a{color:var(--sky);text-decoration:none} a:hover{text-decoration:underline}
    .wrap{max-width:980px;margin:0 auto;padding:24px 18px 64px}
    .nav{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding-bottom:18px;border-bottom:1px solid var(--border);margin-bottom:24px}
    .brand{display:flex;align-items:center;gap:10px;font-weight:800;font-size:18px;color:#fff}
    .brand img{width:34px;height:34px;border-radius:10px;object-fit:cover}
    .nav-links{display:flex;gap:14px;flex-wrap:wrap;font-size:13.5px}
    .crumbs{font-size:12.5px;color:var(--muted);margin-bottom:14px}
    .hero{display:flex;gap:22px;align-items:center;flex-wrap:wrap;background:var(--card);border:1px solid var(--border);border-radius:20px;padding:22px;margin-bottom:26px}
    .hero img{width:140px;height:140px;border-radius:16px;object-fit:cover;flex-shrink:0}
    h1{margin:0 0 8px;font-size:clamp(1.5rem,3vw,2.2rem);line-height:1.2}
    .sub{color:var(--muted);margin:0 0 14px;font-size:15px}
    .cta{display:inline-flex;align-items:center;gap:8px;background:var(--accent);color:#04160a;font-weight:800;padding:10px 20px;border-radius:999px;font-size:14px}
    .cta:hover{text-decoration:none;filter:brightness(1.06)}
    .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px}
    .card{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:14px;display:flex;gap:12px;align-items:center}
    .card img{width:54px;height:54px;border-radius:10px;object-fit:cover;flex-shrink:0}
    .card-title{font-weight:700;font-size:14.5px;color:#fff;margin-bottom:2px}
    .card-sub{font-size:12.5px;color:var(--muted)}
    .meta-table{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:18px 0}
    .meta-box{background:var(--card);border:1px solid var(--border);border-radius:12px;padding:12px}
    .meta-k{font-size:11.5px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}
    .meta-v{font-weight:700;font-size:14px;margin-top:2px}
    .section{margin-top:28px}
    .section h2{font-size:1.2rem;margin:0 0 12px}
    footer{margin-top:44px;padding-top:18px;border-top:1px solid var(--border);font-size:13px;color:var(--muted);display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px}
  </style>
</head>
<body>
  <div class="wrap">
    <header class="nav">
      <a class="brand" href="/"><img src="/app-icons/icon-13.jpg" alt="Non Stop Music logo" width="34" height="34" /><span>Non Stop Music</span></a>
      <nav class="nav-links" aria-label="Primary">
        <a href="/">Web Player</a>
        <a href="/hindi-bollywood-music">Bollywood</a>
        <a href="/punjabi-music">Punjabi</a>
        <a href="/romantic-sad-songs">Romantic &amp; Sad</a>
        <a href="/online-music-player">Online Player</a>
        <a href="/faq">FAQ</a>
      </nav>
    </header>
    <main>${bodyHtml}</main>
    <footer>
      <span>&copy; 2026 Non Stop Music &bull; India-First Browser Music Streaming</span>
      <span style="display:flex;gap:14px;flex-wrap:wrap;">
        <a href="/about">About</a>
        <a href="/features">Features</a>
        <a href="/faq">FAQ</a>
        <a href="/contact">Contact</a>
        <a href="/dmca">DMCA</a>
        <a href="/privacy">Privacy</a>
        <a href="/terms">Terms</a>
        <a href="/sitemap.xml">Sitemap</a>
      </span>
    </footer>
  </div>
</body>
</html>`;
}

function renderTrackList(tracks) {
  if (!tracks.length) return '<p style="color:var(--muted)">No verified playable tracks found right now.</p>';
  return `<div class="grid">${tracks.map(t => {
    const href = `/song/${slugify(t.title)}--${encodeURIComponent(t.id)}`;
    const thumb = t.image || DEFAULT_IMAGE;
    return `<a class="card" href="${href}"><img src="${escHtml(thumb)}" alt="${escHtml(t.title)} cover art" width="54" height="54" loading="lazy" /><div><div class="card-title">${escHtml(t.title)}</div><div class="card-sub">${escHtml(t.singers || t.music || 'Artist')}${t.album ? ' &bull; ' + escHtml(t.album) : ''}</div></div></a>`;
  }).join('')}</div>`;
}

export async function handleSeoRequest(pathname) {
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return { status: 301, location: `${SITE_ORIGIN}${pathname.replace(/\/+$/, '')}` };
  }
  const cleanPath = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');

  // 1. robots.txt
  if (cleanPath === '/robots.txt') {
    const commonRules = [
      'Allow: /',
      'Disallow: /admin',
      'Disallow: /admin-ui',
      'Disallow: /api/',
      'Disallow: /*?q=*'
    ];
    const agents = ['*', 'Googlebot', 'OAI-SearchBot', 'GPTBot', 'ChatGPT-User', 'PerplexityBot', 'ClaudeBot'];
    const body = [
      ...agents.flatMap(ua => [`User-agent: ${ua}`, ...commonRules, '']),
      `Sitemap: ${SITE_ORIGIN}/sitemap.xml`
    ].join('\n');
    return { status: 200, contentType: 'text/plain; charset=utf-8', body };
  }

  // 2. Segmented Sitemaps
  if (cleanPath === '/sitemap.xml') {
    const today = '2026-12-06';
    const body = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap><loc>${SITE_ORIGIN}/sitemap-static.xml</loc><lastmod>${today}</lastmod></sitemap>
  <sitemap><loc>${SITE_ORIGIN}/sitemap-artists.xml</loc><lastmod>${today}</lastmod></sitemap>
  <sitemap><loc>${SITE_ORIGIN}/sitemap-songs.xml</loc><lastmod>${today}</lastmod></sitemap>
</sitemapindex>`;
    return { status: 200, contentType: 'application/xml; charset=utf-8', body };
  }

  if (cleanPath === '/sitemap-static.xml') {
    const urls = [
      '/',
      ...SEO_COLLECTIONS.map(c => `/${c.slug}`),
      '/about', '/features', '/faq', '/contact', '/dmca', '/privacy', '/terms'
    ];
    const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url><loc>${SITE_ORIGIN}${u}</loc><changefreq>weekly</changefreq><priority>${u === '/' ? '1.0' : '0.8'}</priority></url>`).join('\n')}
</urlset>`;
    return { status: 200, contentType: 'application/xml; charset=utf-8', body };
  }

  if (cleanPath === '/sitemap-artists.xml') {
    const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${SEO_ARTISTS.map(a => `  <url><loc>${SITE_ORIGIN}/artist/${a.slug}</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>`).join('\n')}
</urlset>`;
    return { status: 200, contentType: 'application/xml; charset=utf-8', body };
  }

  if (cleanPath === '/sitemap-songs.xml') {
    const songBatches = await Promise.all([
      fetchSaavnSearchCached('Arijit Singh Bollywood Hits', 12),
      fetchSaavnSearchCached('Diljit Dosanjh Karan Aujla Punjabi', 10),
      fetchSaavnSearchCached('Atif Aslam Shreya Ghoshal Classic', 10),
      fetchSaavnSearchCached('Anuv Jain Indie Hindi', 8)
    ]);
    const seen = new Set();
    const songUrls = [];
    for (const batch of songBatches) {
      for (const t of batch) {
        if (seen.has(t.id)) continue;
        seen.add(t.id);
        songUrls.push(`${SITE_ORIGIN}/song/${slugify(t.title)}--${encodeURIComponent(t.id)}`);
      }
    }
    const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${songUrls.map(u => `  <url><loc>${escHtml(u)}</loc><changefreq>monthly</changefreq><priority>0.7</priority></url>`).join('\n')}
</urlset>`;
    return { status: 200, contentType: 'application/xml; charset=utf-8', body };
  }

  // 3. Verified Song Detail Page: /song/<slug>--<id> (also supports legacy single-dash /song/<slug>-<id>)
  if (cleanPath.startsWith('/song/')) {
    const seg = cleanPath.slice('/song/'.length);
    const dblDash = seg.lastIndexOf('--');
    const lastDash = seg.lastIndexOf('-');
    let songId = dblDash !== -1
      ? decodeURIComponent(seg.slice(dblDash + 2))
      : (lastDash !== -1 ? decodeURIComponent(seg.slice(lastDash + 1)) : decodeURIComponent(seg));
    let song = await fetchSaavnSongByIdCached(songId);
    if (!song && dblDash === -1 && seg.length > 9 && seg[seg.length - 9] === '-') {
      songId = decodeURIComponent(seg.slice(-8));
      song = await fetchSaavnSongByIdCached(songId);
    }
    if (!song) {
      const html404 = renderLayout({
        title: 'Song Unavailable • Non Stop Music',
        description: 'This song recording is unavailable or could not be verified on Non Stop Music.',
        canonical: `${SITE_ORIGIN}${cleanPath}`,
        noindex: true,
        bodyHtml: `<h1>Song Unavailable</h1><p class="sub">We could not verify a playable recording for this URL. Try searching in the <a href="/">Non Stop Music web player</a>.</p>`
      });
      return { status: 404, contentType: 'text/html; charset=utf-8', body: html404 };
    }

    const canonicalPath = `/song/${slugify(song.title)}--${encodeURIComponent(song.id)}`;
    if (cleanPath !== canonicalPath) {
      return { status: 301, location: `${SITE_ORIGIN}${canonicalPath}` };
    }
    const canonical = `${SITE_ORIGIN}${canonicalPath}`;
    const primarySinger = (song.singers || song.music || 'Artist').split(',')[0].trim();
    const matchedArtist = SEO_ARTISTS.find(a => a.name.toLowerCase() === primarySinger.toLowerCase());
    const playHref = `/?q=${encodeURIComponent(`${song.title} - ${primarySinger}`)}`;
    const related = await fetchSaavnSearchCached(`${song.title} ${primarySinger}`, 6);
    const filteredRelated = related.filter(r => r.id !== song.id).slice(0, 6);

    const mins = Math.floor(song.duration / 60);
    const secs = String(song.duration % 60).padStart(2, '0');
    const isoDur = `PT${mins}M${song.duration % 60}S`;

    const desc = `Listen to ${song.title} by ${song.singers || primarySinger}${song.album ? ` from ${song.album}` : ''}${song.year ? ` (${song.year})` : ''} online on Non Stop Music in 320kbps browser audio with synced lyrics.`;
    const jsonLd = [
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` },
          ...(matchedArtist ? [{ '@type': 'ListItem', position: 2, name: matchedArtist.name, item: `${SITE_ORIGIN}/artist/${matchedArtist.slug}` }] : []),
          { '@type': 'ListItem', position: matchedArtist ? 3 : 2, name: song.title, item: canonical }
        ]
      },
      {
        '@context': 'https://schema.org',
        '@type': 'MusicRecording',
        name: song.title,
        url: canonical,
        duration: isoDur,
        ...(song.language ? { inLanguage: song.language } : {}),
        ...( /^\d{4}$/.test(song.year) ? { datePublished: song.year } : {} ),
        ...(song.singers ? { byArtist: { '@type': 'MusicGroup', name: primarySinger } } : {}),
        ...(song.album ? { inAlbum: { '@type': 'MusicAlbum', name: song.album } } : {})
      }
    ];

    const bodyHtml = `
      <div class="crumbs"><a href="/">Home</a> &rsaquo; ${matchedArtist ? `<a href="/artist/${matchedArtist.slug}">${escHtml(matchedArtist.name)}</a> &rsaquo; ` : ''}${escHtml(song.title)}</div>
      <section class="hero">
        <img src="${escHtml(song.image || DEFAULT_IMAGE)}" alt="${escHtml(song.title)} cover art" width="140" height="140" fetchpriority="high" />
        <div>
          <h1>${escHtml(song.title)} &mdash; ${escHtml(song.singers || primarySinger)}</h1>
          <p class="sub">${escHtml(desc)}</p>
          <a class="cta" href="${escHtml(playHref)}">&#9654; Listen in Web Player</a>
        </div>
      </section>
      <div class="meta-table">
        ${song.singers ? `<div class="meta-box"><div class="meta-k">Singer(s)</div><div class="meta-v">${matchedArtist ? `<a href="/artist/${matchedArtist.slug}">${escHtml(song.singers)}</a>` : escHtml(song.singers)}</div></div>` : ''}
        ${song.music ? `<div class="meta-box"><div class="meta-k">Composer</div><div class="meta-v">${escHtml(song.music)}</div></div>` : ''}
        ${song.album ? `<div class="meta-box"><div class="meta-k">Album / Movie</div><div class="meta-v">${escHtml(song.album)}</div></div>` : ''}
        ${song.year ? `<div class="meta-box"><div class="meta-k">Release Year</div><div class="meta-v">${escHtml(song.year)}</div></div>` : ''}
        ${song.language ? `<div class="meta-box"><div class="meta-k">Language</div><div class="meta-v" style="text-transform:capitalize">${escHtml(song.language)}</div></div>` : ''}
        <div class="meta-box"><div class="meta-k">Duration</div><div class="meta-v">${mins}:${secs}</div></div>
      </div>
      ${filteredRelated.length ? `<section class="section"><h2>Related Playable Tracks</h2>${renderTrackList(filteredRelated)}</section>` : ''}
    `;

    return {
      status: 200,
      contentType: 'text/html; charset=utf-8',
      body: renderLayout({
        title: `${song.title} - ${primarySinger} | Listen Free on Non Stop Music`,
        description: desc,
        canonical,
        ogType: 'music.song',
        ogImage: song.image || DEFAULT_IMAGE,
        jsonLd,
        bodyHtml
      })
    };
  }

  // 4. Artist Pages: /artist/:slug
  if (cleanPath.startsWith('/artist/')) {
    const slug = cleanPath.slice('/artist/'.length);
    const artist = SEO_ARTISTS.find(a => a.slug === slug);
    if (!artist) {
      return {
        status: 404,
        contentType: 'text/html; charset=utf-8',
        body: renderLayout({
          title: 'Artist Not Found • Non Stop Music',
          description: 'Artist page not found.',
          canonical: `${SITE_ORIGIN}${cleanPath}`,
          noindex: true,
          bodyHtml: `<h1>Artist Not Found</h1><p class="sub">Explore <a href="/hindi-bollywood-music">Bollywood</a> or <a href="/punjabi-music">Punjabi</a> artists on Non Stop Music.</p>`
        })
      };
    }

    const tracks = await fetchSaavnSearchCached(artist.name, 16);
    const canonical = `${SITE_ORIGIN}/artist/${artist.slug}`;
    const desc = `Listen to ${artist.name} songs online free on Non Stop Music (${artist.lang}, ${artist.genre}). Stream 320kbps tracks with synced lyrics and background play.`;
    const jsonLd = [
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` },
          { '@type': 'ListItem', position: 2, name: artist.name, item: canonical }
        ]
      },
      {
        '@context': 'https://schema.org',
        '@type': 'MusicGroup',
        name: artist.name,
        url: canonical,
        genre: artist.genre,
        image: `${SITE_ORIGIN}${artist.image}`
      }
    ];
    const bodyHtml = `
      <div class="crumbs"><a href="/">Home</a> &rsaquo; ${escHtml(artist.name)}</div>
      <section class="hero">
        <img src="${escHtml(artist.image)}" alt="${escHtml(artist.name)}" />
        <div>
          <h1>${escHtml(artist.name)} Songs</h1>
          <p class="sub">${escHtml(artist.bio)} (${escHtml(artist.lang)} &bull; ${escHtml(artist.genre)})</p>
          <a class="cta" href="/?q=${encodeURIComponent(artist.name)}">&#9654; Play ${escHtml(artist.name)} Mix</a>
        </div>
      </section>
      <section class="section">
        <h2>Verified Playable Tracks by ${escHtml(artist.name)}</h2>
        ${renderTrackList(tracks)}
      </section>
    `;
    return {
      status: 200,
      contentType: 'text/html; charset=utf-8',
      body: renderLayout({ title: `${artist.name} Songs • Listen Free on Non Stop Music`, description: desc, canonical, ogImage: `${SITE_ORIGIN}${artist.image}`, jsonLd, bodyHtml })
    };
  }

  // 5. Discovery / Category Pages
  const col = SEO_COLLECTIONS.find(c => `/${c.slug}` === cleanPath);
  if (col) {
    const tracks = await fetchSaavnSearchCached(col.query, 16);
    const canonical = `${SITE_ORIGIN}/${col.slug}`;
    const jsonLd = [
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` },
          { '@type': 'ListItem', position: 2, name: col.h1, item: canonical }
        ]
      }
    ];
    const artistChips = SEO_ARTISTS.slice(0, 12).map(a => `<a class="meta-box" href="/artist/${a.slug}" style="display:block"><div class="card-title">${escHtml(a.name)}</div><div class="card-sub">${escHtml(a.genre)}</div></a>`).join('');
    const bodyHtml = `
      <div class="crumbs"><a href="/">Home</a> &rsaquo; ${escHtml(col.h1)}</div>
      <section class="hero">
        <img src="/app-icons/icon-13.jpg" alt="${escHtml(col.h1)}" />
        <div>
          <h1>${escHtml(col.h1)}</h1>
          <p class="sub">${escHtml(col.intro)}</p>
          <a class="cta" href="/?q=${encodeURIComponent(col.query)}">&#9654; Open in Web Player</a>
        </div>
      </section>
      <section class="section"><h2>Featured Playable Songs</h2>${renderTrackList(tracks)}</section>
      <section class="section"><h2>Popular Indian Artists</h2><div class="grid">${artistChips}</div></section>
    `;
    return {
      status: 200,
      contentType: 'text/html; charset=utf-8',
      body: renderLayout({ title: col.title, description: col.description, canonical, jsonLd, bodyHtml })
    };
  }

  // 6. Trust, GEO & Policy Pages (/about, /features, /faq, /contact, /dmca, /privacy, /terms)
  if (cleanPath === '/about') {
    const canonical = `${SITE_ORIGIN}/about`;
    const bodyHtml = `
      <div class="crumbs"><a href="/">Home</a> &rsaquo; About Us</div>
      <h1>About Non Stop Music</h1>
      <p class="sub">Non Stop Music (nonstopmusic.in) is a lightweight, India-focused browser music discovery and streaming web application built for fast, reliable listening across Android, iOS, and desktop browsers.</p>
      <div class="meta-table">
        <div class="meta-box"><div class="meta-k">Primary Audience</div><div class="meta-v">India (Hindi, Punjabi, Hinglish, English)</div></div>
        <div class="meta-box"><div class="meta-k">Founder &amp; Developer</div><div class="meta-v">Pankaj (@pankaj_hr03)</div></div>
        <div class="meta-box"><div class="meta-k">Support Email</div><div class="meta-v"><a href="mailto:pankaj200721@gmail.com">pankaj200721@gmail.com</a></div></div>
        <div class="meta-box"><div class="meta-k">Platform Type</div><div class="meta-v">Progressive Web App (PWA)</div></div>
      </div>
      <section class="section">
        <h2>Our Mission &amp; Listening Experience</h2>
        <p>Many listeners across India face slow app downloads, heavy storage usage, and fragmented playlists. Non Stop Music solves this by providing an instant browser-first player with mood-based discovery (Romantic, Party, Late Night, Morning), time-synced lyrics, and MediaSession lockscreen controls without requiring a mandatory account or heavy native installation.</p>
      </section>
      <section class="section">
        <h2>Content Sources &amp; Rights Transparency</h2>
        <p>Non Stop Music does not claim copyright ownership over third-party musical recordings, album covers, or lyrics displayed through the player. Catalog metadata and playable streams are fetched from third-party public music APIs for personal, non-commercial listening. Copyright holders can submit takedown requests anytime via our <a href="/dmca">DMCA &amp; Copyright Policy</a> or <a href="/contact">Contact Us</a> page.</p>
      </section>
    `;
    return { status: 200, contentType: 'text/html; charset=utf-8', body: renderLayout({ title: 'About Us • Non Stop Music India Browser Platform', description: 'Learn about Non Stop Music (nonstopmusic.in), an India-focused browser music discovery platform with mood radio, synced lyrics, and PWA support.', canonical, bodyHtml }) };
  }

  if (cleanPath === '/features') {
    const canonical = `${SITE_ORIGIN}/features`;
    const bodyHtml = `
      <div class="crumbs"><a href="/">Home</a> &rsaquo; Features</div>
      <h1>Non Stop Music Features</h1>
      <p class="sub">Engineered for smooth, low-data music discovery and playback on Indian mobile and desktop browsers.</p>
      <div class="grid">
        <div class="meta-box"><div class="card-title">High-Bitrate Browser Streaming</div><div class="card-sub">Fast audio playback directly in Chrome, Safari, and Edge without extra plugins or heavy storage.</div></div>
        <div class="meta-box"><div class="card-title">Background &amp; Lockscreen Controls</div><div class="card-sub">MediaSession integration keeps Play, Pause, Next, and Previous controls active on your lock screen.</div></div>
        <div class="meta-box"><div class="card-title">Smart Taste Radio</div><div class="card-sub">Automatically queues similar Hindi, Bollywood, and Punjabi tracks while filtering out duplicate slowed/reverb copies.</div></div>
        <div class="meta-box"><div class="card-title">Synced Lyrics &amp; Equalizer</div><div class="card-sub">Follow time-synced lyrics where available and customize Bass Boost or presets in real time.</div></div>
        <div class="meta-box"><div class="card-title">Installable PWA</div><div class="card-sub">Add Non Stop Music to your home screen on Android or iOS for a clean, standalone app-like interface.</div></div>
        <div class="meta-box"><div class="card-title">Privacy-First Local Library</div><div class="card-sub">Liked songs, custom playlists, and listening history stay in your browser unless you sign in.</div></div>
      </div>
    `;
    return { status: 200, contentType: 'text/html; charset=utf-8', body: renderLayout({ title: 'Features • Non Stop Music Web Player', description: 'Explore Non Stop Music features: browser audio streaming, lockscreen controls, Smart Taste Radio, synced lyrics, equalizer, and installable PWA.', canonical, bodyHtml }) };
  }

  if (cleanPath === '/faq') {
    const canonical = `${SITE_ORIGIN}/faq`;
    const faqs = [
      { q: 'What is Non Stop Music (nonstopmusic.in)?', a: 'Non Stop Music is a free, browser-based music discovery and streaming web app built for Indian listeners, supporting Hindi, Bollywood, Punjabi, Haryanvi, and indie music.' },
      { q: 'Do I need to install an app to listen to music?', a: 'No. Non Stop Music runs directly in mobile and desktop browsers and can optionally be installed as a lightweight PWA via Add to Home Screen.' },
      { q: 'Does background playback work on mobile browsers?', a: 'Yes. Non Stop Music integrates with the browser MediaSession API so audio continues playing when you switch tabs or lock your screen, subject to your device battery saver settings.' },
      { q: 'How does Smart Search and Endless Taste Radio work?', a: 'When you play a song in Smart Search mode, Non Stop Music builds a same-vibe queue with fresh artists and filters out duplicate slowed, reverb, or cover versions.' },
      { q: 'How can I request account deletion or report a copyright issue?', a: 'You can email pankaj200721@gmail.com or visit our Contact Us and DMCA pages for account removal, privacy questions, or copyright takedown requests.' },
      { q: 'Hindi aur Punjabi gaane browser me kaise sune?', a: 'Aap nonstopmusic.in browser me khol kar apna pasandida gaana, movie ya singer search karke turant play kar sakte hain.' }
    ];
    const jsonLd = [{
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqs.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } }))
    }];
    const bodyHtml = `
      <div class="crumbs"><a href="/">Home</a> &rsaquo; FAQ</div>
      <h1>Frequently Asked Questions</h1>
      <p class="sub">Answers to common questions about browser streaming, background playback, privacy, and copyright policies on Non Stop Music.</p>
      <div class="section">${faqs.map(f => `<div class="meta-box" style="margin-bottom:12px"><h2 style="font-size:1rem;margin:0 0 6px">${escHtml(f.q)}</h2><p style="margin:0;color:var(--muted)">${escHtml(f.a)}</p></div>`).join('')}</div>
    `;
    return { status: 200, contentType: 'text/html; charset=utf-8', body: renderLayout({ title: 'FAQ & Help Guide • Non Stop Music India', description: 'Answers to common questions about Non Stop Music: free browser playback, background audio, PWA install, privacy, and Hindi/Punjabi music.', canonical, jsonLd, bodyHtml }) };
  }

  if (cleanPath === '/contact') {
    const canonical = `${SITE_ORIGIN}/contact`;
    const bodyHtml = `
      <div class="crumbs"><a href="/">Home</a> &rsaquo; Contact Us</div>
      <h1>Contact Us</h1>
      <p class="sub">Have a question, feedback, account deletion request, or copyright inquiry? Reach out to the Non Stop Music team directly.</p>
      <div class="meta-table">
        <div class="meta-box"><div class="meta-k">Support &amp; DMCA Email</div><div class="meta-v"><a href="mailto:pankaj200721@gmail.com">pankaj200721@gmail.com</a></div></div>
        <div class="meta-box"><div class="meta-k">WhatsApp Support</div><div class="meta-v"><a href="https://wa.me/919136877471" target="_blank" rel="noopener noreferrer">+91 91368 77471</a></div></div>
        <div class="meta-box"><div class="meta-k">Instagram</div><div class="meta-v"><a href="https://instagram.com/pankaj_hr03" target="_blank" rel="noopener noreferrer">@pankaj_hr03</a></div></div>
        <div class="meta-box"><div class="meta-k">Typical Response Time</div><div class="meta-v">24 to 48 Hours</div></div>
      </div>
      <section class="section">
        <h2>How We Can Help</h2>
        <ul>
          <li><strong>Copyright &amp; DMCA Takedowns:</strong> Rights holders requesting removal of specific tracks or metadata can review our <a href="/dmca">DMCA Policy</a> and email <a href="mailto:pankaj200721@gmail.com">pankaj200721@gmail.com</a>.</li>
          <li><strong>Privacy &amp; Account Deletion:</strong> Registered users can delete their account from Profile settings or email us from their registered address for prompt removal.</li>
          <li><strong>Bug Reports &amp; Playback Issues:</strong> Share your device model, browser name, and song title so we can investigate and fix playback issues quickly.</li>
        </ul>
      </section>
    `;
    return { status: 200, contentType: 'text/html; charset=utf-8', body: renderLayout({ title: 'Contact Us • Non Stop Music Support', description: 'Contact Non Stop Music (nonstopmusic.in) for user support, feedback, privacy/account requests, and DMCA copyright inquiries.', canonical, bodyHtml }) };
  }

  if (cleanPath === '/dmca') {
    const canonical = `${SITE_ORIGIN}/dmca`;
    const bodyHtml = `
      <div class="crumbs"><a href="/">Home</a> &rsaquo; DMCA &amp; Copyright Policy</div>
      <h1>DMCA &amp; Copyright Policy</h1>
      <p class="sub">Last updated: December 2026 &bull; Non Stop Music (nonstopmusic.in)</p>
      <section class="section">
        <h2>1. Intellectual Property &amp; Third-Party Content</h2>
        <p>Non Stop Music respects the intellectual property rights of artists, composers, lyricists, and record labels. Non Stop Music does not claim ownership over any third-party musical recordings, album artwork, or lyrics accessible through the platform. Track metadata and audio streams are retrieved dynamically from third-party public APIs and catalogs for personal, non-commercial listening and discovery.</p>
      </section>
      <section class="section">
        <h2>2. Reporting Copyright Infringement (Takedown Notice)</h2>
        <p>If you are a copyright owner or an authorized representative and believe that any content linked or displayed on nonstopmusic.in infringes your copyright, please send a written notice to <a href="mailto:pankaj200721@gmail.com">pankaj200721@gmail.com</a> containing:</p>
        <ul>
          <li>Your full name, organization/label name, and valid contact information.</li>
          <li>Identification of the copyrighted work claimed to have been infringed.</li>
          <li>The exact URL(s) or song title/ID on nonstopmusic.in where the material appears.</li>
          <li>A good-faith statement that the disputed use is not authorized by the copyright owner, its agent, or the law, and that the information in your notice is accurate.</li>
        </ul>
      </section>
      <section class="section">
        <h2>3. Action &amp; Response Timeline</h2>
        <p>Upon receiving a valid copyright notice, we review the request and remove or restrict access to the identified material or metadata within <strong>24 to 48 hours</strong>.</p>
      </section>
    `;
    return { status: 200, contentType: 'text/html; charset=utf-8', body: renderLayout({ title: 'DMCA & Copyright Policy • Non Stop Music', description: 'DMCA and Copyright Policy for Non Stop Music (nonstopmusic.in), including third-party content disclaimers and copyright takedown contact.', canonical, bodyHtml }) };
  }

  if (cleanPath === '/privacy') {
    const canonical = `${SITE_ORIGIN}/privacy`;
    const bodyHtml = `
      <div class="crumbs"><a href="/">Home</a> &rsaquo; Privacy Policy</div>
      <h1>Privacy Policy</h1>
      <p class="sub">Last updated: December 2026 &bull; Non Stop Music (nonstopmusic.in)</p>
      <section class="section">
        <h2>1. Information We Collect</h2>
        <p>When you create an account or sign in using Email OTP or Google Sign-In on Non Stop Music, we collect only essential account details: your display name, email address, chosen profile avatar, and authentication provider. Guests can also browse and listen to music without creating an account.</p>
      </section>
      <section class="section">
        <h2>2. Password, OTP &amp; Session Security</h2>
        <p>Passwords are never stored in plain text — every password is protected using cryptographic PBKDF2-SHA256 (100,000 iterations) with a unique per-user salt. Email verification OTP codes are hashed, rate-limited, and expire after 60 seconds. All traffic is served over HTTPS via Cloudflare.</p>
      </section>
      <section class="section">
        <h2>3. Local Storage &amp; Preferences</h2>
        <p>Your liked songs, recently played history, custom playlists, equalizer presets, and preferred app icon are stored locally in your browser storage for fast playback. Private user profiles and account data are never exposed to search engines.</p>
      </section>
      <section class="section">
        <h2>4. Google AdSense &amp; Third-Party Advertising Cookies</h2>
        <p>Non Stop Music uses Google AdSense to display advertisements. Third-party vendors, including Google, use cookies (such as the DoubleClick cookie) to serve ads based on a user's prior visits to this website or other websites on the internet. Users may opt out of personalized advertising by visiting <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">Google Ads Settings</a> or <a href="https://www.aboutads.info/choices/" target="_blank" rel="noopener noreferrer">aboutads.info</a>.</p>
      </section>
      <section class="section">
        <h2>5. Account Deletion &amp; Contact</h2>
        <p>You can delete your account anytime from Profile settings or email <a href="mailto:pankaj200721@gmail.com">pankaj200721@gmail.com</a>. See our <a href="/contact">Contact Us</a> page for full support details.</p>
      </section>
    `;
    return { status: 200, contentType: 'text/html; charset=utf-8', body: renderLayout({ title: 'Privacy Policy • Non Stop Music', description: 'Privacy Policy for Non Stop Music (nonstopmusic.in), covering account security, local storage, Google AdSense cookies, and user rights.', canonical, bodyHtml }) };
  }

  if (cleanPath === '/terms') {
    const canonical = `${SITE_ORIGIN}/terms`;
    const bodyHtml = `
      <div class="crumbs"><a href="/">Home</a> &rsaquo; Terms &amp; Conditions</div>
      <h1>Terms &amp; Conditions</h1>
      <p class="sub">Last updated: December 2026 &bull; Non Stop Music (nonstopmusic.in)</p>
      <section class="section">
        <h2>1. Acceptance of Terms</h2>
        <p>By accessing or using Non Stop Music (nonstopmusic.in), you agree to comply with these Terms &amp; Conditions and our <a href="/privacy">Privacy Policy</a>.</p>
      </section>
      <section class="section">
        <h2>2. Personal, Non-Commercial Use</h2>
        <p>Non Stop Music is provided for personal, non-commercial music discovery and listening. Automated scraping, API abuse, bypassing rate limits or security controls, and commercial redistribution of streams are strictly prohibited.</p>
      </section>
      <section class="section">
        <h2>3. Intellectual Property &amp; Third-Party Content</h2>
        <p>All trademarks, song recordings, album artwork, and lyrics belong to their respective copyright owners and record labels. Non Stop Music does not claim ownership of third-party audio content. For copyright takedowns, please see our <a href="/dmca">DMCA &amp; Copyright Policy</a>.</p>
      </section>
      <section class="section">
        <h2>4. Accounts &amp; Service Availability</h2>
        <p>You are responsible for keeping your account credentials secure. We may update features, suspend abusive accounts, or perform maintenance without prior notice. For assistance, visit <a href="/contact">Contact Us</a>.</p>
      </section>
    `;
    return { status: 200, contentType: 'text/html; charset=utf-8', body: renderLayout({ title: 'Terms & Conditions • Non Stop Music', description: 'Terms and Conditions for Non Stop Music (nonstopmusic.in), covering personal use, third-party copyright disclaimers, and account security.', canonical, bodyHtml }) };
  }

  return null;
}
