/**
 * Mochy Music Android Web App Controller
 * Replicates the Mochy Music Jetpack Compose experience 1:1
 */

(function () {
  'use strict';

  // Application State
  const DEFAULT_FALLBACK_SONGS = [
    {
      id: 'tu_chahiye',
      title: 'Tu Chahiye',
      artist: 'Pritam & Atif Aslam',
      album: 'Bajrangi Bhaijaan',
      duration: '04:33',
      thumbnail: 'https://c.saavncdn.com/128/Bajrangi-Bhaijaan-Hindi-2015-20260724191009-500x500.jpg'
    },
    {
      id: 'valentine_mashup_2026',
      title: 'Valentine Mashup 2026(Remix By Dynameets)',
      artist: 'Pritam',
      album: 'Valentine Mashup 2026',
      duration: '03:45',
      thumbnail: 'https://c.saavncdn.com/030/Valentine-Mashup-2026-Hindi-2026-20260213171140-500x500.jpg'
    },
    {
      id: 'chaleya_jawan',
      title: 'Chaleya',
      artist: 'Arijit Singh, Shilpa Rao',
      album: 'Jawan',
      duration: '03:20',
      thumbnail: 'https://c.saavncdn.com/047/Jawan-Hindi-2023-20230921190854-500x500.jpg'
    },
    {
      id: 'arjan_vailly',
      title: 'Arjan Vailly',
      artist: 'Bhupinder Babbal, Manan Bhardwaj',
      album: 'ANIMAL',
      duration: '03:02',
      thumbnail: 'https://c.saavncdn.com/092/ANIMAL-Hindi-2023-20260724191152-500x500.jpg'
    },
    {
      id: 'tauba_tauba',
      title: 'Tauba Tauba',
      artist: 'Karan Aujla',
      album: 'Bad Newz',
      duration: '03:27',
      thumbnail: 'https://c.saavncdn.com/992/Bad-Newz-Hindi-2024-20250730113701-500x500.jpg'
    },
    {
      id: 'tum_ho_rockstar',
      title: 'Tum Ho',
      artist: 'Mohit Chauhan, Suzanne D\'Mello',
      album: 'Rockstar',
      duration: '05:18',
      thumbnail: 'https://c.saavncdn.com/408/Rockstar-Hindi-2011-20221212023139-500x500.jpg'
    }
  ];

  let storedLiked = [];
  try {
    storedLiked = JSON.parse(localStorage.getItem('mochy_liked_songs') || '[]');
  } catch (e) {
    storedLiked = [];
  }
  if (!storedLiked || storedLiked.length === 0) {
    storedLiked = [...DEFAULT_FALLBACK_SONGS];
  }

  let storedHistory = [];
  try {
    storedHistory = JSON.parse(localStorage.getItem('mochy_history') || '[]');
  } catch (e) {
    storedHistory = [];
  }
  if (!storedHistory || storedHistory.length === 0) {
    storedHistory = [...DEFAULT_FALLBACK_SONGS];
  }

  // Restore last played track and queue from localStorage
  let lastPlayedSong = null;
  try {
    lastPlayedSong = JSON.parse(localStorage.getItem('mochy_last_played'));
  } catch (e) {}

  let lastQueue = null;
  try {
    lastQueue = JSON.parse(localStorage.getItem('mochy_last_queue'));
  } catch (e) {}

  let storedPlaylists = [];
  try {
    storedPlaylists = JSON.parse(localStorage.getItem('nonstop_custom_playlists') || '[]');
  } catch (e) {
    storedPlaylists = [];
  }

  const state = {
    currentScreen: 'home',
    queue: (Array.isArray(lastQueue) && lastQueue.length > 0) ? lastQueue : (lastPlayedSong ? [lastPlayedSong] : [...DEFAULT_FALLBACK_SONGS]),
    queueIndex: 0,
    likedSongs: storedLiked,
    history: storedHistory,
    customPlaylists: storedPlaylists,
    activePlaylistId: null,
    libraryFilter: 'all',
    librarySearchQuery: '',
    playHistoryStack: [],
    isShuffle: false,
    repeatMode: 'off',
    activeHeroSong: null,
    playerModalOpen: false,
    playerTab: 'cover'
  };

  if (lastPlayedSong) {
    state.queueIndex = state.queue.findIndex(s => s.id === lastPlayedSong.id);
    if (state.queueIndex === -1) {
      state.queue.unshift(lastPlayedSong);
      state.queueIndex = 0;
    }
  }

  let currentPlayRequestId = 0;
  let currentPlaylistLoadId = 0;
  let lastTapTimestamp = 0;
  let lastTappedId = null;

  const el = {};

  function initElements() {
    el.appContainer = document.getElementById('app-container');
    el.screenHome = document.getElementById('screen-home');
    el.screenSearch = document.getElementById('screen-search');
    el.screenLibrary = document.getElementById('screen-library');
    el.screenProfile = document.getElementById('screen-profile');

    // Hero elements
    el.heroBanner = document.getElementById('hero-banner');
    el.heroCarouselSlider = document.getElementById('hero-carousel-slider');
    el.heroDots = document.querySelectorAll('.hero-dot');
    el.heroMainTitle = document.getElementById('hero-main-title');
    el.heroPlayAction = document.getElementById('hero-play-action');
    el.heroCell1 = document.getElementById('hero-cell-1');
    el.heroCell2 = document.getElementById('hero-cell-2');

    // Horizontal Carousel Rows
    el.rowRecentlyPlayed = document.getElementById('row-recently-played');
    el.rowSuggestedPlaylists = document.getElementById('row-suggested-playlists');
    el.rowQuickPicks = document.getElementById('row-quick-picks');
    el.rowTrendingHits = document.getElementById('row-trending-hits');
    el.infiniteContainer = document.getElementById('infinite-recommendations-container');
    el.infiniteSentinel = document.getElementById('infinite-scroll-sentinel');

    // Search Hub, Suggestions & Aura Elements
    el.searchInput = document.getElementById('mochy-search-input');
    el.searchClearBtn = document.getElementById('search-clear-btn');
    el.searchBackBtn = document.getElementById('aura-search-back-btn');
    el.searchList = document.getElementById('search-list-container');
    el.searchResultsContainer = document.getElementById('search-results-container');
    el.searchPlaylistsSection = document.getElementById('search-playlists-section');
    el.rowSearchPlaylists = document.getElementById('row-search-playlists');
    el.searchHub = document.getElementById('search-hub-container');
    el.suggestionsRow = document.getElementById('aura-suggestions-row');
    el.topResultSpotlight = document.getElementById('top-result-spotlight');
    el.auraTopCard = document.getElementById('aura-top-card');
    el.topCardThumb = document.getElementById('top-card-thumb');
    el.topCardTitle = document.getElementById('top-card-title');
    el.topCardArtist = document.getElementById('top-card-artist');
    el.btnTopCardPlay = document.getElementById('btn-top-card-play');
    el.pillSongCount = document.getElementById('pill-song-count');
    el.recentChips = document.getElementById('recent-chips-container');
    el.btnClearRecent = document.getElementById('btn-clear-recent');
    el.btnClearHubRecent = document.getElementById('btn-clear-hub-recent');
    el.hubRecentChips = document.getElementById('hub-recent-chips');
    el.hubTrendingChips = document.getElementById('hub-trending-chips');
    el.hubSuggestedPlaylists = document.getElementById('hub-suggested-playlists');
    el.hubRecentSection = document.getElementById('hub-recent-section');

    // Library System Elements
    el.libHomeView = document.getElementById('lib-home-view');
    el.libPlaylistDetailView = document.getElementById('lib-playlist-detail-view');
    el.libraryList = document.getElementById('library-list-container');
    el.libPillAll = document.getElementById('lib-pill-all');
    el.libPillPlaylists = document.getElementById('lib-pill-playlists');
    el.libPillHistory = document.getElementById('lib-pill-history');
    el.libSearchInput = document.getElementById('lib-search-input');
    el.heroLikedSongsCard = document.getElementById('hero-liked-songs-card');
    el.heroLikedSongsCount = document.getElementById('hero-liked-songs-count');
    el.btnPlayLikedHero = document.getElementById('btn-play-liked-hero');
    el.btnCreatePlaylistTop = document.getElementById('btn-create-playlist-top');
    el.btnCreatePlaylistCard = document.getElementById('btn-create-playlist-card');
    el.libCustomPlaylistsGrid = document.getElementById('lib-custom-playlists-grid');
    el.btnPlaylistBack = document.getElementById('btn-playlist-back');
    el.btnPlPlayAll = document.getElementById('btn-pl-play-all');
    el.btnPlShuffle = document.getElementById('btn-pl-shuffle');
    el.playlistSongsList = document.getElementById('playlist-songs-list');
    el.plDetailBanner = document.getElementById('pl-detail-banner-card');
    el.plDetailThumbImg = document.getElementById('pl-detail-thumb-img');
    el.plDetailBadge = document.getElementById('pl-detail-badge');
    el.plDetailTitle = document.getElementById('pl-detail-title');
    el.plDetailSub = document.getElementById('pl-detail-sub');
    el.plDetailManageBtns = document.getElementById('pl-detail-manage-btns');

    // Mini Player
    el.miniPlayerBar = document.getElementById('mini-player-bar');
    el.miniPlayerCover = document.getElementById('mini-player-cover');
    el.miniCoverClick = document.getElementById('mini-cover-click');
    el.miniPlayerInfo = document.getElementById('mini-player-info');
    el.miniPlayerTitle = document.getElementById('mini-player-title');
    el.miniPlayerArtist = document.getElementById('mini-player-artist');
    el.miniLikeBtn = document.getElementById('mini-like-btn');
    el.miniPlaylistBtn = document.getElementById('mini-playlist-btn');
    el.miniProgressActive = document.getElementById('mini-progress-active');
    el.miniPlayToggle = document.getElementById('mini-play-toggle');
    el.miniIconState = document.getElementById('mini-icon-state');
    el.miniNextBtn = document.getElementById('mini-next-btn');

    // Fullscreen Player Modal
    el.fullscreenPlayer = document.getElementById('fullscreen-player');
    el.playerBlurBackdrop = document.getElementById('player-blur-backdrop');
    el.playerMinimizeBtn = document.getElementById('player-minimize-btn');
    el.playerLikeBtn = document.getElementById('player-like-btn');
    el.btnTabCover = document.getElementById('btn-tab-cover');
    el.btnTabLyrics = document.getElementById('btn-tab-lyrics');
    el.playerCoverDisplay = document.getElementById('player-cover-display');
    el.playerLyricsDisplay = document.getElementById('player-lyrics-display');
    el.playerModalImg = document.getElementById('player-modal-img');
    el.playerFullTitle = document.getElementById('player-full-title');
    el.playerFullArtist = document.getElementById('player-full-artist');
    el.playerScrubSlider = document.getElementById('player-scrub-slider');
    el.playerTimeElapsed = document.getElementById('player-time-elapsed');
    el.playerTimeDuration = document.getElementById('player-time-duration');
    el.btnPlayerShuffle = document.getElementById('btn-player-shuffle');
    el.btnPlayerPrev = document.getElementById('btn-player-prev');
    el.btnPlayerPlay = document.getElementById('btn-player-play');
    el.playerModalPlayIcon = document.getElementById('player-modal-play-icon');
    el.btnPlayerNext = document.getElementById('btn-player-next');
    el.btnPlayerRepeat = document.getElementById('btn-player-repeat');

    // Stadium Bottom Nav Items (Only tabs with data-screen attribute)
    el.navItems = document.querySelectorAll('.stadium-bottom-bar [data-screen]');
  }

  function formatTime(sec) {
    if (isNaN(sec) || sec < 0) return '00:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
  }

  // Switch Screen (Home, Search, Library, Profile, Settings)
  function switchScreen(screenName) {
    if (!screenName) return;
    state.currentScreen = screenName;

    // Dynamic per-page SEO title & meta description
    const SCREEN_META = {
      home: {
        title: 'Non Stop Music • Free 320kbps Ad-Free Music Streaming',
        desc: 'Stream unlimited Bollywood, Punjabi, Romantic, Lo-Fi & Party music in 320kbps lossless HD for free with zero ads.'
      },
      search: {
        title: 'Search Songs, Artists & Playlists • Non Stop Music',
        desc: 'Search and play any Bollywood, Punjabi, Hindi, or Lo-Fi track instantly in 320kbps lossless audio.'
      },
      library: {
        title: 'Your Library & Saved Playlists • Non Stop Music',
        desc: 'Access your liked songs, custom playlists, and offline-ready tracks on Non Stop Music.'
      },
      profile: {
        title: 'Profile, Preferences & About • Non Stop Music',
        desc: 'Manage your Non Stop Music profile, avatar, audio quality, FAQ, and privacy settings.'
      },
      settings: {
        title: 'Settings & App Icons • Non Stop Music',
        desc: 'Customize your Non Stop Music audio quality, custom icons, and app preferences.'
      }
    };
    const metaInfo = SCREEN_META[screenName] || SCREEN_META.home;
    document.title = metaInfo.title;
    const metaDescEl = document.querySelector('meta[name="description"]');
    if (metaDescEl) metaDescEl.setAttribute('content', metaInfo.desc);

    // Toggle body class for search screen specific layout (hides top bar on search)
    if (screenName === 'search') {
      document.body.classList.add('screen-is-search');
    } else {
      document.body.classList.remove('screen-is-search');
    }

    // Update active nav item
    el.navItems.forEach(tab => {
      tab.classList.toggle('active', tab.dataset.screen === screenName);
    });

    if (el.screenHome) el.screenHome.style.display = screenName === 'home' ? 'block' : 'none';
    if (el.screenSearch) el.screenSearch.style.display = screenName === 'search' ? 'block' : 'none';
    if (el.screenLibrary) el.screenLibrary.style.display = screenName === 'library' ? 'block' : 'none';
    if (el.screenProfile) el.screenProfile.style.display = screenName === 'profile' ? 'block' : 'none';
    if (el.screenSettings) el.screenSettings.style.display = screenName === 'settings' ? 'block' : 'none';
    window.switchScreen = switchScreen;

    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (screenName === 'library') renderLibrary();
    if (screenName === 'profile') renderProfileScreen();
    if (screenName === 'search') {
      if (el.searchInput && !el.searchInput.value.trim()) {
        if (el.searchHub) el.searchHub.style.display = 'block';
        if (el.searchResultsContainer) el.searchResultsContainer.style.display = 'none';
        if (el.suggestionsRow) el.suggestionsRow.style.display = 'none';
        const filterPills = document.getElementById('aura-filter-pills-bar');
        const headerQuickChips = document.getElementById('aura-header-quick-chips');
        if (filterPills) filterPills.style.display = 'none';
        if (headerQuickChips) headerQuickChips.style.display = 'flex';
      }
      if (el.searchInput) el.searchInput.focus();
    }
  }

  window.switchScreen = switchScreen;
  window.playSong = playSong;
  window.playNext = playNext;
  window.state = state;

  // Normalize song object from any backend format
  function normalizeSong(s) {
    if (!s) return null;
    // Preserve original ID for stream resolution — do NOT strip yt_ prefix here
    const id = s.id ? String(s.id) : (s.videoId || '');
    let thumb = s.thumbnail || s.image;
    if (!thumb && Array.isArray(s.thumbnails) && s.thumbnails.length > 0) {
      thumb = s.thumbnails[s.thumbnails.length - 1]?.url || s.thumbnails[0]?.url;
    }
    if (!thumb && id) thumb = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

    let artistName = s.artist || s.primary_artists || s.singers || s.subtitle;
    if (!artistName && Array.isArray(s.artists) && s.artists.length > 0) {
      artistName = s.artists.map(a => a.name || a).join(', ');
    }

    return {
      id: id,
      videoId: s.videoId || id,
      title: s.title || s.name || 'Untitled',
      artist: artistName || 'Artist',
      album: typeof s.album === 'object' ? s.album?.name : (s.album || ''),
      language: (s.language || '').toLowerCase(),
      duration: typeof s.duration === 'number' ? formatTime(s.duration) : (s.duration || '03:45'),
      thumbnail: thumb || '/icon-192.png',
      streamUrl: s.streamUrl || s.src || '',
      src: s.src || s.streamUrl || ''
    };
  }

  // Fast Search API fetcher (User's direct JioSaavn lossless endpoints with client caching & active abort)
  const clientSearchCache = new Map();
  let activeSearchAbortController = null;

  async function searchSongs(query) {
    if (!query || !query.trim()) return [];
    const qKey = query.trim().toLowerCase();
    if (clientSearchCache.has(qKey)) {
      return clientSearchCache.get(qKey);
    }

    if (activeSearchAbortController) {
      try { activeSearchAbortController.abort(); } catch (e) {}
    }
    activeSearchAbortController = new AbortController();
    const signal = activeSearchAbortController.signal;

    let raw = [];
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(query.trim())}`, { signal });
      if (res.ok) {
        const d = await res.json();
        raw = d.results || d.songs || [];
      }
    } catch (e) {
      if (e.name === 'AbortError') return [];
    }

    // Fallback to local /api/v1/search
    if (!raw || raw.length === 0) {
      try {
        const res = await fetch(`/api/v1/search?q=${encodeURIComponent(query.trim())}`, { signal });
        if (res.ok) {
          const d = await res.json();
          raw = d.tracks || [];
        }
      } catch (e) {}
    }

    const normalized = (raw || []).map(normalizeSong).filter(Boolean);
    if (normalized.length > 0) {
      clientSearchCache.set(qKey, normalized);
      if (clientSearchCache.size > 150) {
        const first = clientSearchCache.keys().next().value;
        clientSearchCache.delete(first);
      }
    }
    return normalized;
  }

  // AuraMusic Radio System: Fetch similar taste songs and build smart radio queue
  const SOUTH_INDIAN_LANGS_CLIENT = new Set(['tamil', 'telugu', 'malayalam', 'kannada', 'tulu']);

  // Hands-free Endless Radio + 40-50 min Natural Mood Drift
  const MOOD_ADJACENT_FLOW = {
    chill: ['sad', 'romantic', 'punjabi'],
    sad: ['chill', 'romantic', 'punjabi'],
    romantic: ['chill', 'sad', 'punjabi'],
    punjabi: ['party', 'chill', 'romantic'],
    party: ['punjabi', 'chill', 'romantic']
  };
  const autoSession = {
    startedAt: Date.now(),
    lastShiftAt: 0,
    baseMood: 'romantic',
    currentMood: 'romantic',
    page: 1,
    shiftStep: 0,
    isExtending: false
  };

  function inferSongMood(song) {
    if (!song) return 'romantic';
    const ctx = `${song.title || ''} ${song.artist || ''} ${song.album || ''}`.toLowerCase();
    const lang = (song.language || '').toLowerCase();
    if (lang === 'punjabi' || /\b(diljit|karan aujla|shubh|ap dhillon|sidhu|moose wala|gippy|harrdy|guru randhawa)\b/.test(ctx)) {
      return 'punjabi';
    }
    if (/\b(party|club|dj|remix|dance|badshah|honey singh|bhangra|tauba|kala chashma|saturday)\b/.test(ctx)) {
      return 'party';
    }
    if (/\b(sad|bewafa|dard|tanha|channa mereya|agar tum|kabira|hamari adhuri|bekhayali|tadap|judai|b praak|jaani)\b/.test(ctx)) {
      return 'sad';
    }
    if (/\b(lofi|lo-fi|chill|unplugged|acoustic|slowed|reverb|sukoon|raat|night)\b/.test(ctx)) {
      return 'chill';
    }
    return 'romantic';
  }

  function resetAutoSessionForUserPick(song) {
    const m = inferSongMood(song);
    autoSession.startedAt = Date.now();
    autoSession.lastShiftAt = 0;
    autoSession.baseMood = m;
    autoSession.currentMood = m;
    autoSession.page = 1;
    autoSession.shiftStep = 0;
  }

  function maybeDriftMoodAfter45Min() {
    const anchorTime = autoSession.lastShiftAt || autoSession.startedAt;
    const elapsedMinutes = (Date.now() - anchorTime) / 60000;
    if (elapsedMinutes >= 45) {
      const options = MOOD_ADJACENT_FLOW[autoSession.currentMood] || ['chill', 'sad', 'punjabi'];
      const nextMood = options[autoSession.shiftStep % options.length];
      autoSession.currentMood = nextMood;
      autoSession.lastShiftAt = Date.now();
      autoSession.shiftStep++;
      autoSession.page = 1;
      return true;
    }
    return false;
  }

  async function loadSimilarTasteQueue(currentSong) {
    if (!currentSong) return;
    try {
      const vid = currentSong.videoId || (String(currentSong.id || '').startsWith('yt_') ? String(currentSong.id).replace('yt_', '') : '');
      const seedLang = (currentSong.language || '').toLowerCase();
      const allowSouth = SOUTH_INDIAN_LANGS_CLIENT.has(seedLang);
      const qParams = new URLSearchParams({
        id: currentSong.id || '',
        videoId: vid || '',
        artist: currentSong.artist || '',
        title: currentSong.title || '',
        lang: seedLang,
        mode: state.searchQueueMode || 'mix',
        mood: autoSession.currentMood,
        page: '1'
      });
      const res = await fetch(`/api/recommendations?${qParams.toString()}`);
      if (!res.ok) return;
      if (!state.currentTrack || state.currentTrack.id !== currentSong.id) return;
      const data = await res.json();
      if (!state.currentTrack || state.currentTrack.id !== currentSong.id) return;
      const recs = (data.results || data.songs || []).map(normalizeSong).filter(Boolean);

      if (recs.length > 0) {
        // Filter out current song, South Indian tracks (unless seed is South Indian), & deduplicate by base title
        const currentTitleKey = getBaseTitleKey(currentSong.title) || (currentSong.title || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const seen = new Set([String(currentSong.id), currentTitleKey]);
        const cleanRecs = [];
        for (const r of recs) {
          if (!allowSouth && SOUTH_INDIAN_LANGS_CLIENT.has((r.language || '').toLowerCase())) continue;
          const tKey = getBaseTitleKey(r.title) || (r.title || '').toLowerCase().replace(/[^a-z0-9]/g, '');
          if (!seen.has(String(r.id)) && !seen.has(tKey)) {
            seen.add(String(r.id));
            seen.add(tKey);
            cleanRecs.push(r);
          }
        }

        if (cleanRecs.length > 0 && state.currentTrack && state.currentTrack.id === currentSong.id) {
          state.queue = [currentSong, ...cleanRecs];
          state.queueIndex = 0;
          autoSession.page = 2;

          try {
            localStorage.setItem('mochy_last_queue', JSON.stringify(state.queue));
          } catch (e) {}

          if (state.queue.length > 1 && window.MochyAudio) {
            window.MochyAudio.prefetchNext(state.queue[1]);
          }
        }
      }
    } catch (e) {
      console.warn('loadSimilarTasteQueue error:', e);
    }
  }

  // Extend queue dynamically infinitely when nearing end
  async function extendQueueWithSimilarTaste(currentSong) {
    if (!currentSong || autoSession.isExtending) return;
    autoSession.isExtending = true;
    try {
      const vid = currentSong.videoId || (String(currentSong.id || '').startsWith('yt_') ? String(currentSong.id).replace('yt_', '') : '');
      const seedLang = (currentSong.language || '').toLowerCase();
      const allowSouth = SOUTH_INDIAN_LANGS_CLIENT.has(seedLang);
      const existingIds = new Set(state.queue.map(s => String(s.id)));
      const existingTitles = new Set(state.queue.map(s => getBaseTitleKey(s.title) || (s.title || '').toLowerCase().replace(/[^a-z0-9]/g, '')));
      let newItems = [];

      // Try up to 2 pages (and adjacent mood fallback if needed) so queue never loops back to song 1
      for (let attempt = 0; attempt < 2 && newItems.length === 0; attempt++) {
        const pageToFetch = Math.max(2, autoSession.page);
        autoSession.page = pageToFetch + 1;
        const qParams = new URLSearchParams({
          id: currentSong.id || '',
          videoId: vid || '',
          artist: currentSong.artist || '',
          title: currentSong.title || '',
          lang: seedLang,
          mode: state.searchQueueMode || 'mix',
          mood: autoSession.currentMood,
          page: String(pageToFetch)
        });
        const res = await fetch(`/api/recommendations?${qParams.toString()}`);
        if (!res.ok) continue;
        const data = await res.json();
        const recs = (data.results || data.songs || []).map(normalizeSong).filter(Boolean);
        for (const r of recs) {
          if (!allowSouth && SOUTH_INDIAN_LANGS_CLIENT.has((r.language || '').toLowerCase())) continue;
          const tKey = getBaseTitleKey(r.title) || (r.title || '').toLowerCase().replace(/[^a-z0-9]/g, '');
          if (!existingIds.has(String(r.id)) && !existingTitles.has(tKey)) {
            existingIds.add(String(r.id));
            existingTitles.add(tKey);
            newItems.push(r);
          }
        }
        if (newItems.length === 0 && attempt === 0) {
          const options = MOOD_ADJACENT_FLOW[autoSession.currentMood] || ['chill', 'sad', 'punjabi'];
          autoSession.currentMood = options[autoSession.shiftStep % options.length];
          autoSession.shiftStep++;
          autoSession.page = 1;
        }
      }

      if (newItems.length > 0 && state.currentTrack) {
        state.queue.push(...newItems);
        try {
          localStorage.setItem('mochy_last_queue', JSON.stringify(state.queue));
        } catch (e) {}
        if (state.queueIndex + 1 < state.queue.length && window.MochyAudio) {
          window.MochyAudio.prefetchNext(state.queue[state.queueIndex + 1]);
        }
      }
    } catch (e) {
    } finally {
      autoSession.isExtending = false;
    }
  }

  // Dynamic Play / Pause State Synchronizers for Search Page
  function updateTopCardPlayState() {
    if (!el.btnTopCardPlay || !state.topResultSong) return;
    const isThis = state.currentTrack && (String(state.currentTrack.id) === String(state.topResultSong.id) || state.currentTrack.title === state.topResultSong.title);
    if (isThis && state.isPlaying) {
      el.btnTopCardPlay.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="#000000"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>`;
      el.btnTopCardPlay.title = 'Pause';
    } else {
      el.btnTopCardPlay.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="#000000"><polygon points="7 4 19 12 7 20 7 4"></polygon></svg>`;
      el.btnTopCardPlay.title = 'Play';
    }
  }

  function updateSearchRowsPlayState() {
    document.querySelectorAll('.aura-song-row').forEach(r => {
      const isThis = state.currentTrack && (r.dataset.id === String(state.currentTrack.id) || r.dataset.title === state.currentTrack.title);
      const isPlaying = isThis && state.isPlaying;
      r.classList.toggle('playing', !!isPlaying);
      r.classList.toggle('is-active', !!isThis);

      const overlay = r.querySelector('.aura-song-play-overlay');
      if (overlay) {
        if (isPlaying) {
          overlay.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="#1ed760"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>`;
        } else {
          overlay.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="#ffffff"><polygon points="8 5 19 12 8 19 8 5"></polygon></svg>`;
        }
      }
    });
  }

  // Play a song with instant UI response and race-condition elimination
  async function playSong(song, newQueue = null, isCuratedQueue = false, isPrevNav = false, isAutoNext = false) {
    if (!song) return;

    // Reset 45-min hands-free mood drift timer whenever user manually searches/picks a song
    if (!isAutoNext && !isPrevNav) {
      resetAutoSessionForUserPick(song);
    }

    // Invalidate any background taste playlist search
    currentPlaylistLoadId++;

    // Guard against rapid duplicate taps on the exact same song within 250ms
    const now = Date.now();
    if (lastTappedId === song.id && (now - lastTapTimestamp) < 250 && state.currentTrack && state.currentTrack.id === song.id) {
      return;
    }
    lastTappedId = song.id;
    lastTapTimestamp = now;

    const thisRequestId = ++currentPlayRequestId;

    // Track playback history stack for seamless backward traversal
    if (!isPrevNav && state.currentTrack && state.currentTrack.id !== song.id) {
      if (!Array.isArray(state.playHistoryStack)) state.playHistoryStack = [];
      state.playHistoryStack.push(state.currentTrack);
      if (state.playHistoryStack.length > 50) state.playHistoryStack.shift();
    }

    if (Array.isArray(newQueue) && newQueue.length > 0) {
      state.queue = [...newQueue];
      state.queueIndex = state.queue.findIndex(s => s.id === song.id);
      if (state.queueIndex === -1) {
        state.queue.unshift(song);
        state.queueIndex = 0;
      }
    } else if (newQueue && isCuratedQueue) {
      state.queue = [...newQueue];
      state.queueIndex = state.queue.findIndex(s => s.id === song.id);
      if (state.queueIndex === -1) {
        state.queue.unshift(song);
        state.queueIndex = 0;
      }
    } else {
      // AuraMusic Radio Engine:
      // Play immediately, and in background generate same-taste different songs queue!
      state.queue = [song];
      state.queueIndex = 0;
      loadSimilarTasteQueue(song);
    }

    // Save to history & last played
    state.currentTrack = song;
    state.isPlaying = true;
    state.history = state.history.filter(s => s.id !== song.id);
    state.history.unshift(song);
    if (state.history.length > 50) state.history.pop();
    try {
      localStorage.setItem('mochy_history', JSON.stringify(state.history));
      localStorage.setItem('mochy_last_played', JSON.stringify(song));
      localStorage.setItem('mochy_last_queue', JSON.stringify(state.queue));
    } catch (e) {}

    // INSTANT UI UPDATE (0ms) - Immediate visual confirmation of tap
    if (el.miniPlayerBar) el.miniPlayerBar.style.display = 'flex';
    if (el.miniPlayerTitle) el.miniPlayerTitle.textContent = song.title;
    if (el.miniPlayerArtist) el.miniPlayerArtist.textContent = song.artist;
    if (el.miniPlayerCover) el.miniPlayerCover.src = song.thumbnail;
    if (el.miniIconState) {
      el.miniIconState.innerHTML = `<rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect>`;
    }

    // Update Modal Player UI
    if (el.playerFullTitle) el.playerFullTitle.textContent = song.title;
    if (el.playerFullArtist) el.playerFullArtist.textContent = song.artist;
    if (el.playerModalImg) el.playerModalImg.src = song.thumbnail;
    if (el.playerBlurBackdrop) el.playerBlurBackdrop.style.backgroundImage = `url(${song.thumbnail})`;
    if (el.playerModalPlayIcon) {
      el.playerModalPlayIcon.innerHTML = `<rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect>`;
    }

    // Update Like status
    updateLikeStatus(song.id);
    updateTasteBadges(song.title, song);

    // Update active row highlighting across search list
    updateSearchRowsPlayState();
    updateTopCardPlayState();

    // Audio Playback
    await window.MochyAudio.playTrack(song);

    // Check if user tapped another song while audio was preparing/resolving
    if (thisRequestId !== currentPlayRequestId) {
      return;
    }

    // Synced Lyrics
    if (window.MochyLyrics) {
      window.MochyLyrics.loadLyrics(song);
    }

    // Prefetch next 2 tracks' direct CDN URLs for 0ms background transition
    if (state.queueIndex + 1 < state.queue.length) {
      window.MochyAudio.prefetchNext(state.queue[state.queueIndex + 1]);
    }
    if (state.queueIndex + 2 < state.queue.length) {
      window.MochyAudio.prefetchNext(state.queue[state.queueIndex + 2]);
    }

    // Proactively extend queue when near end so background playback never stalls
    if (state.queue.length > 0 && state.queueIndex >= state.queue.length - 2) {
      extendQueueWithSimilarTaste(song);
    }
  }

  async function playNext() {
    if (!state.queue || state.queue.length === 0) return;
    if (state.repeatMode === 'one') {
      window.MochyAudio.seek(0);
      if (window.MochyAudio.audio) {
        window.MochyAudio.userPaused = false;
        window.MochyAudio.audio.play().catch(() => {});
      }
      return;
    }

    // After 40-50 mins of uninterrupted hands-free play, smoothly drift to an adjacent mood
    const moodShifted = maybeDriftMoodAfter45Min();
    if (moodShifted && state.queueIndex < state.queue.length - 1) {
      state.queue = state.queue.slice(0, state.queueIndex + 1);
    }

    if (state.isShuffle && state.queue.length > 1) {
      let idx = Math.floor(Math.random() * state.queue.length);
      if (idx === state.queueIndex) idx = (idx + 1) % state.queue.length;
      state.queueIndex = idx;
      playSong(state.queue[idx], state.queue, true, false, true);
      return;
    }
    if (state.queueIndex + 1 < state.queue.length) {
      state.queueIndex++;
      playSong(state.queue[state.queueIndex], state.queue, true, false, true);

      // If near the end of queue, fetch more same-taste/mood songs
      if (state.queueIndex >= state.queue.length - 3) {
        extendQueueWithSimilarTaste(state.queue[state.queueIndex]);
      }
    } else if (state.repeatMode === 'all') {
      state.queueIndex = 0;
      playSong(state.queue[0], state.queue, true, false, true);
    } else {
      // Endless same-taste autoplay: fetch more tracks AND play the next one!
      const anchor = state.queue[state.queueIndex] || state.currentTrack;
      await extendQueueWithSimilarTaste(anchor);
      if (state.queueIndex + 1 < state.queue.length) {
        state.queueIndex++;
        playSong(state.queue[state.queueIndex], state.queue, true, false, true);
      } else if (state.queue.length > 0) {
        // Fallback wrap-around only if network/API is completely unreachable
        state.queueIndex = 0;
        playSong(state.queue[0], state.queue, true, false, true);
      }
    }
  }

  function playPrev() {
    // 1. If we are currently beyond index 0 in the active queue, go directly to previous song in queue
    if (state.queueIndex > 0 && Array.isArray(state.queue) && state.queue.length > 0) {
      state.queueIndex--;
      playSong(state.queue[state.queueIndex], state.queue, true, true);
      return;
    }

    // 2. If at index 0 of current queue, check songs played earlier in this session
    if (Array.isArray(state.playHistoryStack) && state.playHistoryStack.length > 0) {
      const prevTrack = state.playHistoryStack.pop();
      if (prevTrack && (!state.currentTrack || prevTrack.id !== state.currentTrack.id)) {
        const idx = state.queue ? state.queue.findIndex(s => s.id === prevTrack.id) : -1;
        if (idx !== -1) {
          state.queueIndex = idx;
          playSong(state.queue[state.queueIndex], state.queue, true, true);
        } else {
          playSong(prevTrack, null, false, true);
        }
        return;
      }
    }

    // 3. Fallback to persisted recent history (songs listened to before)
    if (Array.isArray(state.history) && state.history.length > 1) {
      const currentId = state.currentTrack ? state.currentTrack.id : null;
      const prevTrack = state.history.find(s => s.id !== currentId);
      if (prevTrack) {
        playSong(prevTrack, null, false, true);
        return;
      }
    }

    // 4. If repeatMode is 'all' and queue has multiple tracks, wrap around to last
    if (state.repeatMode === 'all' && Array.isArray(state.queue) && state.queue.length > 1) {
      state.queueIndex = state.queue.length - 1;
      playSong(state.queue[state.queueIndex], state.queue, true, true);
      return;
    }

    // 5. If this is truly the only song, seek to 0
    window.MochyAudio.seek(0);
  }

  function updateLikeStatus(id) {
    const isLiked = state.likedSongs.some(s => s.id === id);
    if (el.playerLikeBtn) {
      el.playerLikeBtn.innerHTML = isLiked
        ? `<svg viewBox="0 0 24 24" width="22" height="22" fill="#1ed760" stroke="#1ed760" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>`
        : `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>`;
    }
    if (el.miniLikeBtn) {
      el.miniLikeBtn.classList.toggle('liked', isLiked);
      el.miniLikeBtn.innerHTML = isLiked
        ? `<svg viewBox="0 0 24 24" width="20" height="20" fill="#1ed760" stroke="#1ed760" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>`
        : `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>`;
    }
  }

  function toggleLikeCurrent() {
    const song = state.queue[state.queueIndex];
    if (!song) return;
    const idx = state.likedSongs.findIndex(s => s.id === song.id);
    if (idx !== -1) {
      state.likedSongs.splice(idx, 1);
    } else {
      state.likedSongs.unshift(song);
    }
    localStorage.setItem('mochy_liked_songs', JSON.stringify(state.likedSongs));
    updateLikeStatus(song.id);
  }

  // Create Mochy Square Card (for Recently Played, Quick Picks, Trending)
  function createMochyCard(song, songList) {
    const card = document.createElement('div');
    card.className = 'mochy-square-card';
    card.dataset.id = song.id;

    card.innerHTML = `
      <div class="card-poster-wrap">
        <img class="card-poster-img" src="${song.thumbnail}" alt="${song.title}" loading="lazy" />
      </div>
      <div class="card-title-text">${song.title}</div>
      <div class="card-artist-text">${song.artist}</div>
    `;

    card.addEventListener('click', () => {
      playSong(song, songList);
    });

    return card;
  }

  function formatDur(sec) {
    if (!sec) return '3:45';
    if (typeof sec === 'string' && sec.includes(':')) return sec;
    const s = parseInt(sec, 10);
    if (isNaN(s)) return '3:45';
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${rem < 10 ? '0' : ''}${rem}`;
  }

  // Create Song Row Item (AuraMusic Style with Thumbnail, Title, Artist & Duration)
  function createSongRow(song, songList) {
    const row = document.createElement('div');
    const isThis = state.currentTrack && (String(state.currentTrack.id) === String(song.id) || state.currentTrack.title === song.title);
    const isPlaying = isThis && state.isPlaying;
    row.className = `aura-song-row song-row-item ${isThis ? 'is-active' : ''} ${isPlaying ? 'playing' : ''}`;
    row.dataset.id = song.id;
    row.dataset.title = song.title;

    const thumb = song.thumbnail || song.image || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300';
    const artist = song.artist || (song.artists && song.artists[0]?.name) || 'Artist';

    row.innerHTML = `
      <div class="aura-song-thumb-wrap">
        <img class="aura-song-thumb" src="${thumb}" alt="${song.title}" loading="lazy" />
        <div class="aura-song-play-overlay">
          ${isPlaying
            ? '<svg viewBox="0 0 24 24" width="16" height="16" fill="#1ed760"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>'
            : '<svg viewBox="0 0 24 24" width="16" height="16" fill="#ffffff"><polygon points="8 5 19 12 8 19 8 5"></polygon></svg>'
          }
        </div>
      </div>
      <div class="aura-song-meta">
        <div class="aura-song-title">${song.title}</div>
        <div class="aura-song-artist">${artist}</div>
      </div>
      <div class="aura-song-actions">
        <button class="aura-action-btn btn-like-song" title="Like">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
        </button>
        <button class="aura-action-btn btn-add-playlist" title="Add to Playlist">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="16"></line><line x1="8" y1="12" x2="16" y2="12"></line></svg>
        </button>
        <div class="aura-song-dur">${formatDur(song.duration)}</div>
      </div>
    `;

    row.addEventListener('click', (e) => {
      if (e.target.closest('.aura-action-btn')) return;
      // If playing from Search Results:
      // - 'mix' mode (default): use Smart Mix radio (1-2 same artist -> same language hits), NOT title-matching search list!
      // - 'artist' mode: play all songs of this singer/search in a row!
      if (songList && songList === state.currentSearchResults) {
        if (el.searchInput && el.searchInput.value.trim() && typeof window.saveRecentSearch === 'function') {
          window.saveRecentSearch(el.searchInput.value.trim());
        }
        if (state.isCurrentSearchSinger && (state.searchQueueMode || 'mix') === 'artist') {
          playSong(song, songList, true);
        } else {
          playSong(song);
        }
        return;
      }
      playSong(song, songList);
    });

    const likeBtn = row.querySelector('.btn-like-song');
    if (likeBtn) {
      const isLiked = state.likedSongs.some(s => s.id === song.id);
      likeBtn.style.color = isLiked ? '#fe4559' : '#a1a1aa';
      likeBtn.onclick = (e) => {
        e.stopPropagation();
        handleSongAddOrLike(song);
        const nowLiked = state.likedSongs.some(s => s.id === song.id);
        likeBtn.style.color = nowLiked ? '#fe4559' : '#a1a1aa';
      };
    }

    const addBtn = row.querySelector('.btn-add-playlist');
    if (addBtn) {
      addBtn.onclick = (e) => {
        e.stopPropagation();
        handleSongAddOrLike(song, true);
      };
    }

    return row;
  }

  // Default Recently Played items matching Mochy Music Android UI exactly
  const DEFAULT_RECENTLY_PLAYED = [
    {
      id: 'Yz5MzAgx',
      title: 'Tu Jo Mila',
      artist: 'Pritam, KK',
      album: 'Bajrangi Bhaijaan',
      thumbnail: 'https://c.saavncdn.com/128/Bajrangi-Bhaijaan-Hindi-2015-20260724191009-500x500.jpg'
    },
    {
      id: 'mB4sJKrB',
      title: 'Tum Ho',
      artist: 'Mohit Chauhan, A.R. Rahman',
      album: 'Rockstar',
      thumbnail: 'https://c.saavncdn.com/408/Rockstar-Hindi-2011-20221212023139-500x500.jpg'
    },
    {
      id: 'kesariya_brahmastra',
      title: 'Kesariya',
      artist: 'Pritam, Arijit Singh',
      album: 'Brahmastra',
      thumbnail: 'https://c.saavncdn.com/871/Brahmastra-Original-Motion-Picture-Soundtrack-Hindi-2022-20221006155213-500x500.jpg'
    },
    {
      id: 'tauba_tauba',
      title: 'Tauba Tauba',
      artist: 'Karan Aujla',
      album: 'Bad Newz',
      thumbnail: 'https://c.saavncdn.com/992/Bad-Newz-Hindi-2024-20250730113701-500x500.jpg'
    },
    {
      id: 'bholi_si_surat',
      title: 'Bholi Si Surat',
      artist: 'Lata Mangeshkar, Udit Narayan',
      album: 'Dil To Pagal Hai',
      thumbnail: 'https://c.saavncdn.com/410/Dil-To-Pagal-Hai-Hindi-1997-20190329145756-500x500.jpg'
    },
    {
      id: 'heeriye',
      title: 'Heeriye',
      artist: 'Jasleen Royal, Arijit Singh',
      album: 'Heeriye',
      thumbnail: 'https://c.saavncdn.com/022/Heeriye-feat-Arijit-Singh-Hindi-2023-20230928050405-500x500.jpg'
    }
  ];

  // Strip version suffixes to get base song title for deduplication
  // e.g. "Saturday Saturday (Sped Up)" -> "saturdaysaturday"
  function getBaseTitleKey(title) {
    return (title || '')
      .toLowerCase()
      .replace(/\s*[\(\[]\s*(sped\s*up|slowed|reverb|slowed\s*[\+&]\s*reverb|lofi|lo-fi|chillhop|remix|hip\s*hop\s*mix|club\s*mix|dance\s*mix|afro\s*house|dj\s*\w+|karaoke|cover|tribute|instrumental|8d\s*audio|bass\s*boosted|mashup|extended|acoustic|unplugged|live|ost|from\b.*|feat\b.*)[^\)\]]*/gi, '')
      .replace(/[\(\[\]\)]/g, '')
      .replace(/[^a-z0-9]/g, '');
  }

  // Deduplicate songs by thumbnail & title to guarantee 100% unique artwork per row
  // Also strips version copies (Sped Up, Slowed, Remix etc.) of the same base song
  function deduplicateUniqueArtwork(songList, maxCount = 8) {
    const seen = new Set();
    const seenTitles = new Set();
    const seenBaseTitles = new Set();
    const result = [];
    for (const s of songList) {
      if (!s) continue;
      const rawThumb = s.thumbnail || '';
      const thumbFile = rawThumb.split('/').pop().replace(/-\d+x\d+\.jpg$/, '');
      const titleKey = (s.title || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const baseTitle = getBaseTitleKey(s.title);
      if (thumbFile && seen.has(thumbFile)) continue;
      if (titleKey && seenTitles.has(titleKey)) continue;
      // Skip if same base song already in list (prevents Sped Up / Remix duplicates)
      if (baseTitle && baseTitle.length >= 4 && seenBaseTitles.has(baseTitle)) continue;
      if (thumbFile) seen.add(thumbFile);
      if (titleKey) seenTitles.add(titleKey);
      if (baseTitle && baseTitle.length >= 4) seenBaseTitles.add(baseTitle);
      result.push(s);
      if (result.length >= maxCount) break;
    }
    return result;
  }

  // ==========================================================================
  // SUGGESTED PLAYLISTS FOR YOUR TASTE (Pure Bollywood, Romance, Lo-Fi & Punjabi)
  // ==========================================================================
  const TASTE_PLAYLIST_COLLECTIONS = {
    romantic: [
      {
        title: 'Tu Jo Mila & Love Anthems',
        caption: 'Romantic Essentials',
        lang: 'Hindi',
        songsCount: '30 songs',
        query: 'Tu Jo Mila Bajrangi Bhaijaan KK',
        thumbnail: 'https://c.saavncdn.com/128/Bajrangi-Bhaijaan-Hindi-2015-20260724191009-500x500.jpg'
      },
      {
        title: 'Arijit Singh Soul Duets',
        caption: 'Soulful Love',
        lang: 'Hindi',
        songsCount: '35 songs',
        query: 'Arijit Singh Romantic Hits',
        thumbnail: 'https://c.saavncdn.com/047/Jawan-Hindi-2023-20230921190854-500x500.jpg'
      },
      {
        title: 'Bollywood Romance 2026',
        caption: 'Top Romantic Melodies',
        lang: 'Hindi',
        songsCount: '28 songs',
        query: 'Pritam Mohit Chauhan Romantic Hits',
        thumbnail: 'https://c.saavncdn.com/408/Rockstar-Hindi-2011-20221212023139-500x500.jpg'
      },
      {
        title: 'Valentine Mashup 2026',
        caption: 'Valentine Mashup',
        lang: 'Hindi',
        songsCount: '30 songs',
        query: 'Valentine Mashup 2026',
        thumbnail: 'https://c.saavncdn.com/030/Valentine-Mashup-2026-Hindi-2026-20260213171140-500x500.jpg'
      },
      {
        title: 'Tum Ho & Rockstar Nostalgia',
        caption: 'Midnight Soul',
        lang: 'Hindi',
        songsCount: '28 songs',
        query: 'Rockstar Tum Ho Mohit Chauhan',
        thumbnail: 'https://c.saavncdn.com/408/Rockstar-Hindi-2011-20221212023139-500x500.jpg'
      },
      {
        title: 'Shreya Ghoshal Melodies',
        caption: 'Golden Duets',
        lang: 'Hindi',
        songsCount: '30 songs',
        query: 'Shreya Ghoshal Romantic Hits',
        thumbnail: 'https://c.saavncdn.com/198/Shreya-Ghoshal-Romantic-Hits-Hindi-2026-20260623182752-500x500.jpg'
      },
      {
        title: 'Kesariya & Pure Melodies',
        caption: 'Modern Love',
        lang: 'Hindi',
        songsCount: '25 songs',
        query: 'Kesariya Brahmastra Arijit Singh',
        thumbnail: 'https://c.saavncdn.com/022/Heeriye-feat-Arijit-Singh-Hindi-2023-20230928050405-500x500.jpg'
      }
    ],
    party: [
      {
        title: 'Tauba Tauba Club Fire',
        caption: 'India Trending',
        lang: 'Hindi/Punjabi',
        songsCount: '30 songs',
        query: 'Tauba Tauba Karan Aujla Bad Newz',
        thumbnail: 'https://c.saavncdn.com/992/Bad-Newz-Hindi-2024-20250730113701-500x500.jpg'
      },
      {
        title: 'Diljit Dosanjh Global Wave',
        caption: 'Punjabi Hits',
        lang: 'Punjabi',
        songsCount: '25 songs',
        query: 'Diljit Dosanjh Best Dance Party Hits',
        thumbnail: 'https://c.saavncdn.com/707/Ghost-Punjabi-2023-20230928063004-500x500.jpg'
      },
      {
        title: 'Animal & Kabir Singh Energy',
        caption: 'High Octane',
        lang: 'Hindi',
        songsCount: '25 songs',
        query: 'Animal Movie Songs',
        thumbnail: 'https://c.saavncdn.com/092/ANIMAL-Hindi-2023-20260724191152-500x500.jpg'
      },
      {
        title: 'Bollywood Club Mania 2026',
        caption: 'Weekend Party',
        lang: 'Hindi',
        songsCount: '35 songs',
        query: 'Bollywood Club Party Hits 2026',
        thumbnail: 'https://c.saavncdn.com/346/Dilfek-Hindi-2026-20261005193449-500x500.jpg'
      }
    ],
    lofi: [
      {
        title: 'Late Night Lo-Fi Chill',
        caption: 'Chill Lo-Fi',
        lang: 'Hindi',
        songsCount: '35 songs',
        query: 'Lo-Fi Chill Hindi Slowed Reverb',
        thumbnail: 'https://c.saavncdn.com/262/Kebe-Aasi-Tu-Lo-Fi--Oriya-2021-20211213104926-500x500.jpg'
      },
      {
        title: 'Prateek Kuhad & Indie Chill',
        caption: 'Acoustic Coffee',
        lang: 'Indie',
        songsCount: '25 songs',
        query: 'Prateek Kuhad cold mess Kasoor',
        thumbnail: 'https://c.saavncdn.com/artists/Prateek_Kuhad_500x500.jpg'
      },
      {
        title: 'Midnight Rain Hindi Lo-Fi',
        caption: 'Deep Sleep',
        lang: 'Hindi',
        songsCount: '30 songs',
        query: 'Midnight Hindi Lo-Fi Slowed',
        thumbnail: 'https://c.saavncdn.com/504/Arz-Kiya-Hai-Coke-Studio-Bharat-Hindi-2025-20250818054005-500x500.jpg'
      }
    ],
    evergreen: [
      {
        title: '90s Evergreen Bollywood',
        caption: 'Golden Classics',
        lang: 'Hindi',
        songsCount: '40 songs',
        query: 'Kumar Sanu Alka Yagnik 90s Romantic Hits',
        thumbnail: 'https://c.saavncdn.com/artists/Kumar_Sanu_500x500.jpg'
      },
      {
        title: 'Bholi Si Surat & 90s Romance',
        caption: 'Dil To Pagal Hai & DDLJ',
        lang: 'Hindi',
        songsCount: '35 songs',
        query: 'Bholi Si Surat Dil To Pagal Hai Udit Narayan Lata Mangeshkar',
        thumbnail: 'https://c.saavncdn.com/410/Dil-To-Pagal-Hai-Hindi-1997-20190329145756-500x500.jpg'
      },
      {
        title: 'Udit Narayan & Alka Duets',
        caption: 'Timeless 90s Melodies',
        lang: 'Hindi',
        songsCount: '30 songs',
        query: 'Udit Narayan Alka Yagnik Best Romantic Songs',
        thumbnail: 'https://c.saavncdn.com/artists/Udit_Narayan_500x500.jpg'
      }
    ]
  };

  let activeTastePlaylists = [...TASTE_PLAYLIST_COLLECTIONS.romantic];

  let lastActiveTasteCollectionName = 'romantic';
  function updateTasteBadges(text, song = null) {
    if (!text) return;
    const clean = String(text).replace(/&quot;/g, '').replace(/\(.*\)/g, '').replace(/\[.*\]/g, '').trim();
    const label = clean.length > 16 ? clean.slice(0, 16) + '...' : clean;
    const hubPill = document.getElementById('hub-taste-pill');
    const homePill = document.getElementById('home-taste-pill');
    if (hubPill) hubPill.textContent = `✨ ${label}`;
    if (homePill) homePill.textContent = `✨ ${label}`;

    // Adapt Suggested Playlists directly to user's playing taste dynamically
    const songStr = ((text || '') + ' ' + (song?.artist || '') + ' ' + (song?.album || '')).toLowerCase();
    let collectionKey = 'romantic';
    if (songStr.match(/tauba|party|karan aujla|diljit|badshah|talli|dance|club|banger|punjabi/)) {
      collectionKey = 'party';
    } else if (songStr.match(/lo-fi|lofi|slowed|reverb|prateek|anuv|indie|sleep|chill/)) {
      collectionKey = 'lofi';
    } else if (songStr.match(/90s|kumar sanu|alka|udit narayan|lata|bholi si surat|evergreen|kishore/)) {
      collectionKey = 'evergreen';
    }

    let changed = false;
    if (collectionKey !== lastActiveTasteCollectionName) {
      lastActiveTasteCollectionName = collectionKey;
      activeTastePlaylists = [...TASTE_PLAYLIST_COLLECTIONS[collectionKey]];
      changed = true;
    }

    // If song has an artist, prepend a dynamic artist-specific playlist card
    if (song && song.artist) {
      const mainArtist = song.artist.split(/,|&|feat/i)[0].trim();
      const dynamicTitle = `${mainArtist} Favourites`;
      if (!activeTastePlaylists.some(p => p.title === dynamicTitle)) {
        const dynamicArtistCard = {
          title: dynamicTitle,
          caption: 'Made for your taste',
          lang: 'Hindi',
          songsCount: '30 songs',
          query: `${mainArtist} Romantic Hits`,
          thumbnail: song.thumbnail || 'https://c.saavncdn.com/047/Jawan-Hindi-2023-20230921190854-500x500.jpg',
          initialSong: song
        };
        activeTastePlaylists = [dynamicArtistCard, ...activeTastePlaylists.filter(p => p.title !== dynamicArtistCard.title)];
        changed = true;
      }
    }

    if (changed) {
      loadSuggestedPlaylists();
    }
  }

  function createTastePlaylistCard(pl) {
    const card = document.createElement('div');
    card.className = 'aura-taste-playlist-card winter-frost winter-frost-sm';
    card.dataset.q = pl.query;
    card.innerHTML = `
      <div class="aura-taste-art-wrap">
        <span class="aura-taste-badge-left">Playlist</span>
        <span class="aura-taste-badge-right">${pl.lang || 'Hindi'}</span>
        <img class="aura-taste-art-img" src="${pl.thumbnail}" alt="${pl.title}" loading="lazy" onerror="this.src='https://c.saavncdn.com/408/Rockstar-Hindi-2011-20221212023139-500x500.jpg'" />
        <div class="aura-taste-art-caption">${pl.caption || pl.title}</div>
      </div>
      <div class="aura-taste-card-title">${pl.title}</div>
      <div class="aura-taste-card-songs">${pl.songsCount || '25 songs'}</div>
    `;

    const handleTasteClick = (e) => {
      e.preventDefault();
      e.stopPropagation();

      // 1. Gently update pill badges without wiping DOM mid-interaction
      const clean = String(pl.title).replace(/&quot;/g, '').replace(/\(.*\)/g, '').replace(/\[.*\]/g, '').trim();
      const label = clean.length > 16 ? clean.slice(0, 16) + '...' : clean;
      const hubPill = document.getElementById('hub-taste-pill');
      const homePill = document.getElementById('home-taste-pill');
      if (hubPill) hubPill.textContent = `✨ ${label}`;
      if (homePill) homePill.textContent = `✨ ${label}`;

      if (window.showToast) window.showToast(`Playing ${pl.title}...`);

      const cleanTitle = pl.title.split('&')[0].replace(/Favourites/i, '').trim();
      const directSearchQuery = cleanTitle || (pl.query || '').split(/\s+/).slice(0, 3).join(' ');
      const seedSong = pl.initialSong || {
        id: 'taste_' + (pl.query || pl.title).toLowerCase().replace(/[^a-z0-9]/g, '_'),
        title: cleanTitle || pl.title,
        artist: pl.caption || 'AuraMusic Playlist',
        thumbnail: pl.thumbnail,
        streamUrl: `/api/yt/stream?q=${encodeURIComponent(directSearchQuery)}`,
        src: `/api/yt/stream?q=${encodeURIComponent(directSearchQuery)}`
      };

      // 2. PLAY INSTANTLY on 1-tap in the synchronous user activation frame!
      playSong(seedSong, [seedSong], true);

      // 3. Load full 25+ songs in background without interrupting playback
      (async () => {
        try {
          let songs = await searchSongs(pl.query);
          if (!songs || songs.length === 0) {
            songs = await searchSongs(directSearchQuery);
          }
          // Deduplicate: remove same-base-title duplicates (Sped Up, Remix etc.)
          if (songs && songs.length > 0) {
            songs = deduplicateUniqueArtwork(songs, 30);
          }
          if (songs && songs.length > 0) {
            state.queue = songs;
            if (state.currentTrack && state.currentTrack.id === seedSong.id) {
              const realSong = songs[0];
              state.currentTrack = realSong;
              if (window.MochyAudio && window.MochyAudio.audio && (window.MochyAudio.audio.paused || window.MochyAudio.audio.error)) {
                playSong(realSong, songs, true);
                return;
              }
              if (el.miniPlayerTitle) el.miniPlayerTitle.textContent = realSong.title;
              if (el.miniPlayerArtist) el.miniPlayerArtist.textContent = realSong.artist;
              if (el.miniPlayerCover) el.miniPlayerCover.src = realSong.thumbnail;
              if (el.playerFullTitle) el.playerFullTitle.textContent = realSong.title;
              if (el.playerFullArtist) el.playerFullArtist.textContent = realSong.artist;
              if (el.playerModalImg) el.playerModalImg.src = realSong.thumbnail;
            }
            try {
              localStorage.setItem('mochy_last_queue', JSON.stringify(state.queue));
            } catch (e) {}
            if (songs.length > 1 && window.MochyAudio) {
              window.MochyAudio.prefetchNext(songs[1]);
            }
          }
        } catch (err) {
          console.warn('Suggested playlist background queue load error:', err);
        }
      })();
    };

    card.addEventListener('click', handleTasteClick);
    return card;
  }

  function loadSuggestedPlaylists() {
    // 1. Home screen scroller
    if (el.rowSuggestedPlaylists) {
      el.rowSuggestedPlaylists.innerHTML = '';
      activeTastePlaylists.forEach(pl => {
        el.rowSuggestedPlaylists.appendChild(createTastePlaylistCard(pl));
      });
    }
    // 2. Search hub screen scroller
    if (el.hubSuggestedPlaylists) {
      el.hubSuggestedPlaylists.innerHTML = '';
      activeTastePlaylists.forEach(pl => {
        el.hubSuggestedPlaylists.appendChild(createTastePlaylistCard(pl));
      });
    }
  }

  // Load Home Content
  async function loadHome() {
    try {
      // 1. Recently Played (from local history or default songs, deduplicated)
      let recent = deduplicateUniqueArtwork(state.history.length > 0 ? state.history : DEFAULT_RECENTLY_PLAYED);
      if (el.rowRecentlyPlayed) {
        el.rowRecentlyPlayed.innerHTML = '';
        recent.forEach(s => el.rowRecentlyPlayed.appendChild(createMochyCard(s, recent)));
      }

      // 2. Suggested Playlists for Your Taste
      loadSuggestedPlaylists();

      // 3. Quick Picks (Deduplicated unique artwork)
      const rawQuick = await searchSongs('Pritam Arijit Singh Romance', 'songs');
      const quick = deduplicateUniqueArtwork(rawQuick.length > 0 ? rawQuick : DEFAULT_RECENTLY_PLAYED);
      if (el.rowQuickPicks) {
        el.rowQuickPicks.innerHTML = '';
        quick.forEach(s => el.rowQuickPicks.appendChild(createMochyCard(s, quick)));
      }

      // 4. Trending Now (Deduplicated unique artwork)
      const rawTrending = await searchSongs('Bollywood Hindi Trending Hits 2024', 'songs');
      const trending = deduplicateUniqueArtwork(rawTrending.length > 0 ? rawTrending : DEFAULT_RECENTLY_PLAYED);
      if (el.rowTrendingHits) {
        el.rowTrendingHits.innerHTML = '';
        trending.forEach(s => el.rowTrendingHits.appendChild(createMochyCard(s, trending)));
      }

      // 5. Hero Carousel Setup by Mood (Auto time-of-day or custom selection)
      refreshHeroByMood('auto');

      // Preload initial track metadata into mini player & full modal
      const initSong = lastPlayedSong || (state.queue.length > 0 ? state.queue[state.queueIndex || 0] : null);
      if (initSong && el.miniPlayerBar) {
        if (el.miniPlayerCover) {
          el.miniPlayerCover.src = initSong.thumbnail;
          el.miniPlayerCover.style.display = 'block';
        }
        if (el.miniPlayerTitle) el.miniPlayerTitle.textContent = initSong.title;
        if (el.miniPlayerArtist) el.miniPlayerArtist.textContent = initSong.artist;
        if (el.playerFullTitle) el.playerFullTitle.textContent = initSong.title;
        if (el.playerFullArtist) el.playerFullArtist.textContent = initSong.artist;
        if (el.playerModalImg) el.playerModalImg.src = initSong.thumbnail;
        if (el.playerBlurBackdrop) el.playerBlurBackdrop.style.backgroundImage = `url(${initSong.thumbnail})`;
        updateLikeStatus(initSong.id);
      }

      // 6. Setup Infinite Scroll & Preload First Dynamic Sections
      setupInfiniteScroll();
      await loadNextRecommendationSection();
      await loadNextRecommendationSection();
    } catch (e) {
      console.warn('Error loading home data:', e);
    }
  }

  // ==========================================================================
  // ==========================================================================
  // DYNAMIC MOOD HERO BANNER ARCHITECTURE (Guaranteed Hit Songs & Fast Tap-to-Play)
  // ==========================================================================
  const MOOD_HERO_PRESETS = {
    romantic: [
      {
        query: 'Kesariya Brahmastra Arijit Singh',
        title: 'Kesariya • Arijit Singh & Pritam (Lossless HD)',
        subtitle: 'Because you love romantic melodies',
        artistName: 'Arijit Singh',
        artistAvatar: 'https://c.saavncdn.com/artists/Arijit_Singh_500x500.jpg',
        img: 'https://c.saavncdn.com/871/Brahmastra-Original-Motion-Picture-Soundtrack-Hindi-2022-20221006155213-500x500.jpg'
      },
      {
        query: 'Chaleya Jawan Arijit Singh',
        title: 'Chaleya • Arijit Singh Romance Hits',
        subtitle: 'Soulful Voice of India',
        artistName: 'Arijit Singh',
        artistAvatar: 'https://c.saavncdn.com/artists/Arijit_Singh_500x500.jpg',
        img: 'https://c.saavncdn.com/047/Jawan-Hindi-2023-20230921190854-500x500.jpg'
      },
      {
        query: 'Tu Jo Mila Bajrangi Bhaijaan KK',
        title: 'Tu Jo Mila • Pritam & KK (Lossless HD)',
        subtitle: 'Pure Romance Blockbuster',
        artistName: 'KK & Pritam',
        artistAvatar: 'https://c.saavncdn.com/128/Bajrangi-Bhaijaan-Hindi-2015-20260724191009-500x500.jpg',
        img: 'https://c.saavncdn.com/128/Bajrangi-Bhaijaan-Hindi-2015-20260724191009-500x500.jpg'
      },
      {
        query: 'Shreya Ghoshal Romantic Hits',
        title: 'Shreya Ghoshal • Soul Stirring Melodies',
        subtitle: 'Golden Voice Romance Special',
        artistName: 'Shreya Ghoshal',
        artistAvatar: 'https://c.saavncdn.com/198/Shreya-Ghoshal-Romantic-Hits-Hindi-2026-20260623182752-500x500.jpg',
        img: 'https://c.saavncdn.com/198/Shreya-Ghoshal-Romantic-Hits-Hindi-2026-20260623182752-500x500.jpg'
      }
    ],
    party: [
      {
        query: 'Tauba Tauba Karan Aujla Bad Newz',
        title: 'Tauba Tauba & Bad Newz • High Octane Club Fire',
        subtitle: 'India Top Trending Party',
        artistName: 'Karan Aujla',
        artistAvatar: 'https://c.saavncdn.com/992/Bad-Newz-Hindi-2024-20250730113701-500x500.jpg',
        img: 'https://c.saavncdn.com/992/Bad-Newz-Hindi-2024-20250730113701-500x500.jpg'
      },
      {
        query: 'Diljit Dosanjh Lover',
        title: 'Diljit Dosanjh • Punjabi Global Wave',
        subtitle: 'Non-stop Dance Floor Madness',
        artistName: 'Diljit Dosanjh',
        artistAvatar: 'https://c.saavncdn.com/209/MoonChild-Era-Punjabi-2021-20240715073449-500x500.jpg',
        img: 'https://c.saavncdn.com/209/MoonChild-Era-Punjabi-2021-20240715073449-500x500.jpg'
      },
      {
        query: 'Arjan Vailly Animal Bhupinder Babbal',
        title: 'Animal • Raw & Unstoppable Fire',
        subtitle: 'High-Energy Soundtracks',
        artistName: 'Bhupinder Babbal',
        artistAvatar: 'https://c.saavncdn.com/092/ANIMAL-Hindi-2023-20260724191152-500x500.jpg',
        img: 'https://c.saavncdn.com/092/ANIMAL-Hindi-2023-20260724191152-500x500.jpg'
      },
      {
        query: 'Saturday Saturday Humpty Sharma Ki Dulhania',
        title: 'Saturday Saturday • Bollywood Club Mania',
        subtitle: 'Weekend Party Anthems',
        artistName: 'Badshah & Indeep Bakshi',
        artistAvatar: 'https://c.saavncdn.com/540/Humpty-Sharma-Ki-Dulhania-Hindi-2014-20190618095042-500x500.jpg',
        img: 'https://c.saavncdn.com/540/Humpty-Sharma-Ki-Dulhania-Hindi-2014-20190618095042-500x500.jpg'
      }
    ],
    night: [
      {
        query: 'Tum Ho Mohit Chauhan Rockstar',
        title: 'Tum Ho • Late Night Soul & Nostalgia',
        subtitle: 'Because you listen late at night',
        artistName: 'A.R. Rahman & Mohit Chauhan',
        artistAvatar: 'https://c.saavncdn.com/408/Rockstar-Hindi-2011-20221212023139-500x500.jpg',
        img: 'https://c.saavncdn.com/408/Rockstar-Hindi-2011-20221212023139-500x500.jpg'
      },
      {
        query: 'Pehle Bhi Main Animal Vishal Mishra',
        title: 'Pehle Bhi Main • Midnight Melancholy',
        subtitle: 'Deep Soul & Relaxing Beats',
        artistName: 'Vishal Mishra',
        artistAvatar: 'https://c.saavncdn.com/092/ANIMAL-Hindi-2023-20260724191152-500x500.jpg',
        img: 'https://c.saavncdn.com/092/ANIMAL-Hindi-2023-20260724191152-500x500.jpg'
      },
      {
        query: 'Husn Anuv Jain',
        title: 'Husn • Anuv Jain Stargazing Indie',
        subtitle: 'Acoustic Guitar Whispers',
        artistName: 'Anuv Jain',
        artistAvatar: 'https://c.saavncdn.com/436/Husn-Hindi-2023-20231129054140-500x500.jpg',
        img: 'https://c.saavncdn.com/436/Husn-Hindi-2023-20231129054140-500x500.jpg'
      },
      {
        query: 'Channa Mereya Arijit Singh Ae Dil Hai Mushkil',
        title: 'Channa Mereya • Deep Sad Classics',
        subtitle: 'Emotional Healing Favourites',
        artistName: 'Arijit Singh & Pritam',
        artistAvatar: 'https://c.saavncdn.com/257/Ae-Dil-Hai-Mushkil-Hindi-2016-500x500.jpg',
        img: 'https://c.saavncdn.com/257/Ae-Dil-Hai-Mushkil-Hindi-2016-500x500.jpg'
      }
    ],
    morning: [
      {
        query: 'Heeriye Jasleen Royal Arijit Singh',
        title: 'Heeriye • Soulful Acoustic Warmth',
        subtitle: 'Start your morning with peace',
        artistName: 'Arijit Singh & Jasleen Royal',
        artistAvatar: 'https://c.saavncdn.com/022/Heeriye-feat-Arijit-Singh-Hindi-2023-20230928050405-500x500.jpg',
        img: 'https://c.saavncdn.com/022/Heeriye-feat-Arijit-Singh-Hindi-2023-20230928050405-500x500.jpg'
      },
      {
        query: 'Aankhon Mein Tum Ho Kumar Sanu',
        title: 'Aankhon Mein Tum Ho • 90s Golden Hits',
        subtitle: 'Evergreen Morning Radio',
        artistName: 'Kumar Sanu & Alka Yagnik',
        artistAvatar: 'https://c.saavncdn.com/485/Ankhon-Mein-Tum-Ho-Hindi-1997-500x500.jpg',
        img: 'https://c.saavncdn.com/485/Ankhon-Mein-Tum-Ho-Hindi-1997-500x500.jpg'
      },
      {
        query: 'cold mess Prateek Kuhad',
        title: 'cold/mess • Prateek Kuhad Indie Vibe',
        subtitle: 'Positive Morning Focus',
        artistName: 'Prateek Kuhad',
        artistAvatar: 'https://c.saavncdn.com/artists/Prateek_Kuhad_500x500.jpg',
        img: 'https://c.saavncdn.com/artists/Prateek_Kuhad_500x500.jpg'
      },
      {
        query: 'Kun Faya Kun AR Rahman Rockstar',
        title: 'Kun Faya Kun • Calm Morning Chants',
        subtitle: 'Peaceful Energy for the Day',
        artistName: 'A.R. Rahman & Javed Ali',
        artistAvatar: 'https://c.saavncdn.com/408/Rockstar-Hindi-2011-20221212023139-500x500.jpg',
        img: 'https://c.saavncdn.com/408/Rockstar-Hindi-2011-20221212023139-500x500.jpg'
      }
    ]
  };

  // Daily Rotating Top Singers Pool (Changes automatically every 24 hours — 100% matched poster, title & song!)
  const DAILY_TOP_SINGERS_POOL = [
    {
      query: '295 Sidhu Moose Wala',
      title: '295 • Sidhu Moose Wala',
      subtitle: 'Daily Top Artist Spotlight',
      artistName: 'Sidhu Moose Wala',
      artistAvatar: 'https://c.saavncdn.com/609/Moosetape-Punjabi-2021-20260626155141-500x500.jpg',
      img: 'https://c.saavncdn.com/609/Moosetape-Punjabi-2021-20260626155141-500x500.jpg'
    },
    {
      query: 'Bol Do Na Zara Armaan Malik',
      title: 'Bol Do Na Zara • Armaan Malik',
      subtitle: 'Daily Top Artist Spotlight',
      artistName: 'Armaan Malik',
      artistAvatar: 'https://c.saavncdn.com/633/Azhar-1-Hindi-2016-500x500.jpg',
      img: 'https://c.saavncdn.com/633/Azhar-1-Hindi-2016-500x500.jpg'
    },
    {
      query: 'Tauba Tauba Karan Aujla',
      title: 'Tauba Tauba • Karan Aujla',
      subtitle: 'Trending Artist of the Day',
      artistName: 'Karan Aujla',
      artistAvatar: 'https://c.saavncdn.com/992/Bad-Newz-Hindi-2024-20250730113701-500x500.jpg',
      img: 'https://c.saavncdn.com/992/Bad-Newz-Hindi-2024-20250730113701-500x500.jpg'
    },
    {
      query: 'Chaleya Jawan Arijit Singh',
      title: 'Chaleya • Arijit Singh',
      subtitle: 'India Most Streamed Voice',
      artistName: 'Arijit Singh',
      artistAvatar: 'https://c.saavncdn.com/047/Jawan-Hindi-2023-20230921190854-500x500.jpg',
      img: 'https://c.saavncdn.com/047/Jawan-Hindi-2023-20230921190854-500x500.jpg'
    },
    {
      query: 'Maan Meri Jaan King',
      title: 'Maan Meri Jaan • King',
      subtitle: 'Daily Top Artist Spotlight',
      artistName: 'King',
      artistAvatar: 'https://c.saavncdn.com/734/Champagne-Talk-Hindi-2022-20221008011951-500x500.jpg',
      img: 'https://c.saavncdn.com/734/Champagne-Talk-Hindi-2022-20221008011951-500x500.jpg'
    },
    {
      query: 'Lover Diljit Dosanjh',
      title: 'Lover • Diljit Dosanjh',
      subtitle: 'Global Punjabi Icon',
      artistName: 'Diljit Dosanjh',
      artistAvatar: 'https://c.saavncdn.com/209/MoonChild-Era-Punjabi-2021-20240715073449-500x500.jpg',
      img: 'https://c.saavncdn.com/209/MoonChild-Era-Punjabi-2021-20240715073449-500x500.jpg'
    },
    {
      query: 'Cheques Shubh',
      title: 'Cheques • Shubh',
      subtitle: 'Daily Top Artist Spotlight',
      artistName: 'Shubh',
      artistAvatar: 'https://c.saavncdn.com/704/Still-Rollin-Punjabi-2023-20230512121542-500x500.jpg',
      img: 'https://c.saavncdn.com/704/Still-Rollin-Punjabi-2023-20230512121542-500x500.jpg'
    },
    {
      query: 'Shreya Ghoshal Romantic Hits',
      title: 'Maheroo Maheroo • Shreya Ghoshal',
      subtitle: 'Timeless Voice Spotlight',
      artistName: 'Shreya Ghoshal',
      artistAvatar: 'https://c.saavncdn.com/198/Shreya-Ghoshal-Romantic-Hits-Hindi-2026-20260623182752-500x500.jpg',
      img: 'https://c.saavncdn.com/198/Shreya-Ghoshal-Romantic-Hits-Hindi-2026-20260623182752-500x500.jpg'
    },
    {
      query: 'California Love Cheema Y',
      title: 'California Love • Cheema Y',
      subtitle: 'Daily Top Artist Spotlight',
      artistName: 'Cheema Y',
      artistAvatar: 'https://c.saavncdn.com/647/ANYWAY-Punjabi-2023-20260507164257-500x500.jpg',
      img: 'https://c.saavncdn.com/647/ANYWAY-Punjabi-2023-20260507164257-500x500.jpg'
    },
    {
      query: 'Tum Ho Mohit Chauhan Rockstar',
      title: 'Tum Ho • Mohit Chauhan & A.R. Rahman',
      subtitle: 'Daily Top Artist Spotlight',
      artistName: 'Mohit Chauhan',
      artistAvatar: 'https://c.saavncdn.com/408/Rockstar-Hindi-2011-20221212023139-500x500.jpg',
      img: 'https://c.saavncdn.com/408/Rockstar-Hindi-2011-20221212023139-500x500.jpg'
    },
    {
      query: 'Pehle Bhi Main Animal Vishal Mishra',
      title: 'Pehle Bhi Main • Vishal Mishra',
      subtitle: 'Daily Top Artist Spotlight',
      artistName: 'Vishal Mishra',
      artistAvatar: 'https://c.saavncdn.com/092/ANIMAL-Hindi-2023-20260724191152-500x500.jpg',
      img: 'https://c.saavncdn.com/092/ANIMAL-Hindi-2023-20260724191152-500x500.jpg'
    },
    {
      query: 'Heeriye Jasleen Royal Arijit Singh',
      title: 'Heeriye • Jasleen Royal & Arijit',
      subtitle: 'Daily Top Artist Spotlight',
      artistName: 'Jasleen Royal',
      artistAvatar: 'https://c.saavncdn.com/022/Heeriye-feat-Arijit-Singh-Hindi-2023-20230928050405-500x500.jpg',
      img: 'https://c.saavncdn.com/022/Heeriye-feat-Arijit-Singh-Hindi-2023-20230928050405-500x500.jpg'
    }
  ];

  function getAutoMood() {
    const hr = new Date().getHours();
    if (hr >= 5 && hr < 12) return 'morning';
    if (hr >= 12 && hr < 18) return 'romantic';
    if (hr >= 18 && hr < 23) return 'party';
    return 'night';
  }

  function refreshHeroByMood(requestedMood = 'auto') {
    const activeMood = (requestedMood === 'auto') ? getAutoMood() : requestedMood;
    const dayIndex = Math.floor(Date.now() / (24 * 60 * 60 * 1000));
    let slides;
    if (requestedMood === 'auto') {
      // Rotate 5 different top singers every 24 hours!
      const poolLen = DAILY_TOP_SINGERS_POOL.length;
      const startIdx = (dayIndex * 5) % poolLen;
      slides = [];
      for (let i = 0; i < 5; i++) {
        slides.push(DAILY_TOP_SINGERS_POOL[(startIdx + i) % poolLen]);
      }
    } else {
      const moodList = MOOD_HERO_PRESETS[activeMood] || MOOD_HERO_PRESETS.romantic;
      const offset = dayIndex % moodList.length;
      slides = [...moodList.slice(offset), ...moodList.slice(0, offset)];
    }

    if (!el.heroCarouselSlider) return;
    el.heroCarouselSlider.innerHTML = '';

    slides.forEach((slide, idx) => {
      const slideDiv = document.createElement('div');
      slideDiv.className = `hero-slide ${idx === 0 ? 'active' : ''}`;
      slideDiv.dataset.index = idx;
      slideDiv.dataset.query = slide.query;
      slideDiv.innerHTML = `
        <div class="hero-bg-single-wrap">
          <img class="hero-bg-single" src="${slide.img}" alt="${slide.title}" />
        </div>
        <div class="hero-vignette-overlay"></div>
        <div class="hero-content">
          <div class="hero-recommendation-tag">
            <span>${slide.subtitle}</span>
            <img class="hero-artist-avatar" src="${slide.artistAvatar}" alt="${slide.artistName}" onerror="this.onerror=null;this.src='/app-icons/icon-13.jpg'" />
            <span class="hero-artist-name">${slide.artistName}</span>
          </div>
          <h1 class="hero-title">${slide.title}</h1>
          <button class="hero-view-btn" data-query="${slide.query}">
            <span>View</span>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
          </button>
        </div>
      `;
      el.heroCarouselSlider.appendChild(slideDiv);
    });

    document.querySelectorAll('.home-mood-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mood === requestedMood);
    });

    initHeroCarousel();
  }

  // ==========================================================================
  // HERO CAROUSEL SWIPER CONTROLLER
  // ==========================================================================
  let heroAutoTimer = null;

  function initHeroCarousel() {
    if (!el.heroCarouselSlider) return;

    const slides = el.heroCarouselSlider.querySelectorAll('.hero-slide');
    const dots = document.querySelectorAll('.hero-dot');

    function updateActiveDot(idx) {
      dots.forEach((d, i) => {
        d.classList.toggle('active', i === idx);
      });
    }

    // Scroll-snap detection
    el.heroCarouselSlider.addEventListener('scroll', () => {
      const slideWidth = el.heroCarouselSlider.clientWidth || window.innerWidth;
      const currentIdx = Math.round(el.heroCarouselSlider.scrollLeft / slideWidth);
      updateActiveDot(currentIdx);
    }, { passive: true });

    // Click dot to navigate
    dots.forEach((dot, idx) => {
      dot.addEventListener('click', (e) => {
        e.stopPropagation();
        const slideWidth = el.heroCarouselSlider.clientWidth || window.innerWidth;
        el.heroCarouselSlider.scrollTo({
          left: idx * slideWidth,
          behavior: 'smooth'
        });
        updateActiveDot(idx);
        resetAutoTimer();
      });
    });

    // Make entire hero slide (big photo banner) clickable to play immediately
    slides.forEach((slide) => {
      slide.style.cursor = 'pointer';
      const playSlideSong = (e) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }

        const query = slide.dataset.query || slide.querySelector('.hero-view-btn')?.dataset.query || slide.querySelector('.hero-title')?.textContent || '';
        const title = (slide.querySelector('.hero-title')?.textContent || '').split('•')[0].replace(/\(.*?\)/g, '').trim();
        const artist = (slide.querySelector('.hero-artist-name')?.textContent || '').trim();
        const img = slide.querySelector('.hero-bg-single')?.src || '/icon-192.png';

        if (window.showToast) window.showToast(`Playing ${title || 'featured song'}...`);

        const cleanSearch = (query || title).replace(/\(.*?\)/g, '').replace(/•.*/, '').trim();
        const seedSong = {
          id: 'hero_' + (query || title).toLowerCase().replace(/[^a-z0-9]/g, '_'),
          title: title || 'Featured Song',
          artist: artist || 'Featured Artist',
          thumbnail: img,
          streamUrl: `/api/yt/stream?q=${encodeURIComponent(cleanSearch)}`,
          src: `/api/yt/stream?q=${encodeURIComponent(cleanSearch)}`
        };

        // 1. PLAY IMMEDIATELY on user tap (0ms) within synchronous user gesture!
        playSong(seedSong, [seedSong], true);

        // 2. Fetch official matching track in background & build clean multi-singer same-taste radio!
        (async () => {
          try {
            let songs = await searchSongs(cleanSearch || query);
            if (!songs || songs.length === 0) {
              songs = await searchSongs(`${title} ${artist}`);
            }
            if (songs && songs.length > 0) {
              const titleLow = (title || '').toLowerCase();
              const artistLow = (artist || '').toLowerCase().split(/[,&]/)[0].trim();
              const badRe = /\b(cover|recreate|recreated|karaoke|ringtone|8d|instrumental|bgm|status|tribute|slowed|reverb|lofi|lo-fi|mashup|remix|dj )\b/i;

              const scored = songs.map(s => {
                const st = (s.title || '').toLowerCase();
                const sa = (s.artist || '').toLowerCase();
                let score = 0;
                if (titleLow && st.includes(titleLow)) score += 10;
                if (artistLow && sa.includes(artistLow)) score += 8;
                if (badRe.test(`${s.title || ''} ${s.album || ''}`)) score -= 15;
                return { s, score };
              }).sort((a, b) => b.score - a.score);

              const realSong = scored[0].s;
              if (state.currentTrack && state.currentTrack.id === seedSong.id) {
                // Play realSong WITHOUT passing raw search results as queue — let loadSimilarTasteQueue build clean diverse radio!
                playSong(realSong, null, false, false, false);
              }
            }
          } catch (err) {}
        })();
      };

      slide.addEventListener('click', playSlideSong);

      const btn = slide.querySelector('.hero-view-btn');
      if (btn) {
        btn.addEventListener('click', playSlideSong);
      }
    });

    function resetAutoTimer() {
      clearInterval(heroAutoTimer);
      heroAutoTimer = setInterval(() => {
        if (state.currentScreen !== 'home') return;
        const slideWidth = el.heroCarouselSlider.clientWidth || window.innerWidth;
        const currentIdx = Math.round(el.heroCarouselSlider.scrollLeft / slideWidth);
        const nextIdx = (currentIdx + 1) % slides.length;
        el.heroCarouselSlider.scrollTo({
          left: nextIdx * slideWidth,
          behavior: 'smooth'
        });
        updateActiveDot(nextIdx);
      }, 4000);
    }

    el.heroCarouselSlider.addEventListener('touchstart', () => clearInterval(heroAutoTimer), { passive: true });
    el.heroCarouselSlider.addEventListener('touchend', () => resetAutoTimer(), { passive: true });

    resetAutoTimer();
  }

  // ==========================================================================
  // DYNAMIC INFINITE RECOMMENDATIONS STREAM
  // ==========================================================================
  const INFINITE_THEMES = [
    { title: 'Top 50 India • Viral Chartbusters', query: 'Top 50 India' },
    { title: 'Romantic Heartbeats • Dil Ke Paas', query: 'Bollywood Romantic Hits' },
    { title: 'Punjabi Club & Party Bangers', query: 'Punjabi Party Songs' },
    { title: 'Late Night Lo-Fi & Chill Sessions', query: 'Lo-Fi Hindi Beats' },
    { title: '90s Golden Nostalgia (Kumar Sanu, Alka Yagnik)', query: '90s Bollywood Hits' },
    { title: 'Arijit Singh Soul Hits', query: 'Arijit Singh Romantic Songs' },
    { title: 'Gym & High-Octane Workout Energy', query: 'Workout Punjabi Hindi' },
    { title: 'Bollywood Dance Floor Party Mix', query: 'Bollywood Dance Party' },
    { title: 'Sufi & Ghazal Serenity (Nusrat & Rahat)', query: 'Sufi Rahat Fateh Ali Khan' },
    { title: 'A.R. Rahman Magic Anthology', query: 'AR Rahman Masterpieces' },
    { title: 'Acoustic Cafe & Unplugged Sessions', query: 'Bollywood Acoustic Unplugged' },
    { title: 'Karan Aujla & Sidhu Moose Wala Anthems', query: 'Sidhu Moose Wala Karan Aujla' },
    { title: 'Monsoon Melodies & Rainy Evening Vibes', query: 'Rain Romantic Bollywood' },
    { title: 'Feel-Good Road Trip Classics', query: 'Road Trip Bollywood Hindi' },
    { title: 'English Global Hot 100 Hits', query: 'English Pop Billboard Hits' },
    { title: 'Soulful Sad & Heartbreak Hits', query: 'Sad Hindi Songs Heartbreak' },
    { title: 'Retro 70s & 80s Kishore Kumar Magic', query: 'Kishore Kumar RD Burman' }
  ];

  let themeIndex = 0;
  let isLoadingInfinite = false;

  async function loadNextRecommendationSection() {
    if (isLoadingInfinite || !el.infiniteContainer) return;
    isLoadingInfinite = true;

    if (el.infiniteSentinel) el.infiniteSentinel.style.display = 'flex';

    const theme = INFINITE_THEMES[themeIndex % INFINITE_THEMES.length];
    themeIndex++;

    try {
      const rawSongs = await searchSongs(theme.query);
      let songs = deduplicateUniqueArtwork(rawSongs, 8);

      // If deduplication left fewer than 5 songs because many came from same album,
      // fetch a complementary query to ensure 6-8 distinct, beautiful album covers!
      if (songs.length < 5) {
        const extra = await searchSongs(`${theme.query} Best Hits`);
        songs = deduplicateUniqueArtwork([...songs, ...extra], 8);
      }

      if (songs && songs.length > 0) {
        const sec = document.createElement('section');
        sec.className = 'home-section animate-fadeIn';
        sec.innerHTML = `
          <div class="home-section-header">
            <h2 class="home-section-title">
              ${theme.title} <span class="chevron">›</span>
            </h2>
          </div>
          <div class="carousel-scroll-row"></div>
        `;
        const row = sec.querySelector('.carousel-scroll-row');
        songs.forEach(s => {
          row.appendChild(createMochyCard(s, songs));
        });
        el.infiniteContainer.appendChild(sec);
      }
    } catch (err) {
      console.warn('Infinite scroll error:', err);
    } finally {
      isLoadingInfinite = false;
    }
  }

  function setupInfiniteScroll() {
    if (!el.infiniteSentinel) return;

    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting && state.currentScreen === 'home') {
          loadNextRecommendationSection();
        }
      }, { rootMargin: '300px' });
      observer.observe(el.infiniteSentinel);
    }

    // Scroll listener fallback for mobile web
    window.addEventListener('scroll', () => {
      if (state.currentScreen !== 'home' || isLoadingInfinite) return;
      const scrollY = window.scrollY || window.pageYOffset;
      const totalHeight = document.documentElement.scrollHeight;
      const viewportHeight = window.innerHeight;
      if (scrollY + viewportHeight >= totalHeight - 400) {
        loadNextRecommendationSection();
      }
    }, { passive: true });
  }

  // ==========================================================================
  // PLAYLISTS & LIBRARY MANAGEMENT SYSTEM (Non Stop Music 1:1)
  // ==========================================================================
  let draggedPlIndex = null;

  function saveCustomPlaylists() {
    try {
      localStorage.setItem('nonstop_custom_playlists', JSON.stringify(state.customPlaylists));
    } catch (e) {}
  }

  function createCustomPlaylist(name, initialSong = null) {
    const trimmed = (name || '').trim();
    if (!trimmed) return null;
    const newPl = {
      id: 'pl_' + Date.now(),
      name: trimmed,
      createdAt: Date.now(),
      songs: initialSong ? [initialSong] : []
    };
    if (!Array.isArray(state.customPlaylists)) state.customPlaylists = [];
    state.customPlaylists.unshift(newPl);
    saveCustomPlaylists();
    if (window.showToast) {
      window.showToast(`Playlist "${newPl.name}" created! 🎉`);
    }
    renderLibrary();
    return newPl;
  }

  function deleteCustomPlaylist(playlistId) {
    const idx = state.customPlaylists.findIndex(p => p.id === playlistId);
    if (idx !== -1) {
      const name = state.customPlaylists[idx].name;
      state.customPlaylists.splice(idx, 1);
      saveCustomPlaylists();
      if (state.activePlaylistId === playlistId) {
        state.activePlaylistId = null;
      }
      if (window.showToast) {
        window.showToast(`Deleted playlist "${name}"`);
      }
      renderLibrary();
    }
  }

  function addSongToCustomPlaylist(playlistId, song) {
    const pl = state.customPlaylists.find(p => p.id === playlistId);
    if (!pl) return;
    if (!Array.isArray(pl.songs)) pl.songs = [];
    if (!pl.songs.some(s => s.id === song.id)) {
      pl.songs.unshift(song);
      saveCustomPlaylists();
      if (window.showToast) {
        window.showToast(`Added to "${pl.name}"`);
      }
    }
  }

  function removeSongFromCustomPlaylist(playlistId, songId) {
    const pl = state.customPlaylists.find(p => p.id === playlistId);
    if (!pl || !Array.isArray(pl.songs)) return;
    pl.songs = pl.songs.filter(s => s.id !== songId);
    saveCustomPlaylists();
    if (state.activePlaylistId === playlistId) {
      renderPlaylistDetail(playlistId);
    }
  }

  function updateHeroLikedCount() {
    const countEl = document.getElementById('hero-liked-songs-count');
    if (countEl) {
      const count = Array.isArray(state.likedSongs) ? state.likedSongs.length : 0;
      countEl.textContent = `${count} liked song${count === 1 ? '' : 's'}`;
    }
  }

  function showCreatePlaylistPrompt(callback) {
    const existing = document.getElementById('create-playlist-prompt-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'create-playlist-prompt-modal';
    modal.className = 'aura-install-overlay';
    modal.style.cssText = 'position: fixed; inset: 0; z-index: 99999999; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,0.85); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); padding: 16px;';

    modal.innerHTML = `
      <div class="aura-install-card" style="width: 100%; max-width: 340px; background: #181922; border: 1px solid rgba(255,255,255,0.15); border-radius: 22px; padding: 24px 20px; box-shadow: 0 20px 50px rgba(0,0,0,0.9); text-align: center; box-sizing: border-box;">
        <h3 style="font-size: 1.25rem; font-weight: 800; color: #fff; margin: 0 0 4px;">New Playlist</h3>
        <p style="font-size: 0.8rem; color: #8e8e93; margin: 0 0 16px;">Give your playlist a name</p>

        <input type="text" id="input-new-pl-name" placeholder="e.g. My Favorites, Gym Energy" autofocus style="width: 100%; box-sizing: border-box; background: rgba(255,255,255,0.07); border: 1.5px solid rgba(255,255,255,0.15); border-radius: 12px; padding: 12px 14px; color: #fff; font-size: 0.92rem; outline: none; margin-bottom: 20px; font-family: inherit;" />

        <div style="display: flex; gap: 10px;">
          <button type="button" id="btn-cancel-create-pl" style="flex: 1; padding: 11px; border-radius: 99px; background: rgba(255,255,255,0.08); color: #aaa; border: none; font-weight: 700; font-size: 0.85rem; cursor: pointer;">Cancel</button>
          <button type="button" id="btn-confirm-create-pl" style="flex: 1; padding: 11px; border-radius: 99px; background: #1ed760; color: #000; border: none; font-weight: 800; font-size: 0.88rem; cursor: pointer;">Create</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
    const input = modal.querySelector('#input-new-pl-name');
    input.focus();

    const close = () => modal.remove();
    modal.querySelector('#btn-cancel-create-pl').onclick = close;

    const confirm = () => {
      const val = input.value.trim();
      close();
      if (val) {
        if (callback) callback(val);
        else createCustomPlaylist(val);
      }
    };

    modal.querySelector('#btn-confirm-create-pl').onclick = confirm;
    input.onkeydown = (e) => {
      if (e.key === 'Enter') confirm();
      if (e.key === 'Escape') close();
    };

    modal.addEventListener('click', (e) => {
      if (e.target === modal) close();
    });
  }

  // Smart Add to Playlist or Auto-Like Dispatcher
  function handleSongAddOrLike(song, forceModal = false) {
    if (!song) return;

    // Rule: Auto like to Liked Songs until user creates a custom playlist
    if ((!state.customPlaylists || state.customPlaylists.length === 0) && !forceModal) {
      const isLiked = state.likedSongs.some(s => s.id === song.id);
      if (isLiked) {
        state.likedSongs = state.likedSongs.filter(s => s.id !== song.id);
        if (window.showToast) window.showToast('Removed from Liked Songs');
      } else {
        state.likedSongs.unshift(song);
        if (window.showToast) window.showToast('Added to Liked Songs ❤️');
      }
      localStorage.setItem('mochy_liked_songs', JSON.stringify(state.likedSongs));
      updateLikeStatus(song.id);
      updateHeroLikedCount();
      if (state.currentScreen === 'library') renderLibrary();
      return;
    }

    // User has custom playlists (or explicitly pressed +): open the Add to Playlist modal!
    showAddToPlaylistModal(song);
  }

  // "Add to playlist" Modal matching Screenshot 2
  function showAddToPlaylistModal(song) {
    if (!song) return;
    const existing = document.getElementById('add-to-playlist-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'add-to-playlist-modal';
    modal.className = 'aura-install-overlay';
    modal.style.cssText = 'position: fixed; inset: 0; z-index: 9999999; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,0.82); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); padding: 16px;';

    const renderModalContent = (lastActionMessage = '') => {
      const currentlyLiked = state.likedSongs.some(s => s.id === song.id);

      modal.innerHTML = `
        <div class="aura-install-card" style="position: relative; width: 100%; max-width: 370px; background: #161720; border: 1px solid rgba(255,255,255,0.14); border-radius: 24px; padding: 22px 20px; box-shadow: 0 24px 60px rgba(0,0,0,0.9); box-sizing: border-box;">
          
          <button id="btn-modal-pl-close-x" style="position: absolute; top: 16px; right: 16px; background: rgba(255,255,255,0.08); border: none; border-radius: 50%; width: 30px; height: 30px; color: #fff; cursor: pointer; display: flex; align-items: center; justify-content: center;">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>

          <h3 style="font-size: 1.25rem; font-weight: 800; color: #ffffff; margin: 0 0 4px;">Add to playlist</h3>
          <p style="font-size: 0.8rem; color: #9e9eb0; margin: 0 0 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 290px;">
            "${song.title} - ${song.artist || ''}"
          </p>

          ${lastActionMessage ? `
            <div style="background: rgba(30, 215, 96, 0.15); border: 1px solid rgba(30, 215, 96, 0.3); color: #1ed760; font-weight: 700; font-size: 0.8rem; padding: 8px 12px; border-radius: 10px; margin-bottom: 14px; text-align: center;">
              ${lastActionMessage}
            </div>
          ` : (currentlyLiked ? `
            <div style="background: rgba(30, 215, 96, 0.15); border: 1px solid rgba(30, 215, 96, 0.3); color: #1ed760; font-weight: 700; font-size: 0.8rem; padding: 8px 12px; border-radius: 10px; margin-bottom: 14px; text-align: center;">
              ✓ Added to Liked Songs
            </div>
          ` : '')}

          <!-- Destinations List -->
          <div style="max-height: 250px; overflow-y: auto; margin-bottom: 18px; display: flex; flex-direction: column; gap: 8px;" class="custom-scroll">
            
            <!-- Option 1: Liked Songs -->
            <div class="modal-pl-row ${currentlyLiked ? 'is-selected' : ''}" id="row-toggle-liked" style="display: flex; align-items: center; justify-content: space-between; padding: 10px 12px; border-radius: 14px; background: rgba(255,255,255,0.04); cursor: pointer; border: 1px solid ${currentlyLiked ? 'rgba(30, 215, 96, 0.4)' : 'rgba(255,255,255,0.06)'}; transition: all 0.15s ease;">
              <div style="display: flex; align-items: center; gap: 12px; min-width: 0;">
                <div style="width: 42px; height: 42px; border-radius: 10px; background: linear-gradient(135deg, #4f39b8, #7c58d3); display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-shadow: 0 4px 12px rgba(79, 57, 184, 0.4);">
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="#ffffff"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
                </div>
                <div style="min-width: 0;">
                  <div style="font-weight: 700; font-size: 0.92rem; color: #fff;">Liked Songs</div>
                  <div style="font-size: 0.74rem; color: #8e8e93;">${state.likedSongs.length} tracks • Auto Sync</div>
                </div>
              </div>
              <div class="modal-pl-check" style="width: 24px; height: 24px; border-radius: 50%; border: 2px solid ${currentlyLiked ? '#1ed760' : 'rgba(255,255,255,0.25)'}; background: ${currentlyLiked ? '#1ed760' : 'transparent'}; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
                ${currentlyLiked ? '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#000" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>' : ''}
              </div>
            </div>

            <!-- Custom Playlists -->
            ${(state.customPlaylists || []).map(pl => {
              const inPl = pl.songs && pl.songs.some(s => s.id === song.id);
              const plThumb = pl.songs && pl.songs[0] ? pl.songs[0].thumbnail : '/app-icons/icon-13.jpg';
              return `
                <div class="modal-pl-row ${inPl ? 'is-selected' : ''}" data-plid="${pl.id}" style="display: flex; align-items: center; justify-content: space-between; padding: 10px 12px; border-radius: 14px; background: rgba(255,255,255,0.04); cursor: pointer; border: 1px solid ${inPl ? 'rgba(30, 215, 96, 0.4)' : 'rgba(255,255,255,0.06)'}; transition: all 0.15s ease;">
                  <div style="display: flex; align-items: center; gap: 12px; min-width: 0;">
                    <img src="${plThumb}" style="width: 42px; height: 42px; border-radius: 10px; object-fit: cover; flex-shrink: 0; background: #222;" />
                    <div style="min-width: 0;">
                      <div style="font-weight: 700; font-size: 0.92rem; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 190px;">${pl.name}</div>
                      <div style="font-size: 0.74rem; color: #8e8e93;">${pl.songs ? pl.songs.length : 0} tracks</div>
                    </div>
                  </div>
                  <div class="modal-pl-check" style="width: 24px; height: 24px; border-radius: 50%; border: 2px solid ${inPl ? '#1ed760' : 'rgba(255,255,255,0.25)'}; background: ${inPl ? '#1ed760' : 'transparent'}; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
                    ${inPl ? '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#000" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>' : ''}
                  </div>
                </div>
              `;
            }).join('')}

            ${(!state.customPlaylists || state.customPlaylists.length === 0) ? `
              <div style="text-align: center; color: #8e8e93; font-size: 0.8rem; padding: 12px 0;">
                No custom playlists yet. Create one below!
              </div>
            ` : ''}

          </div>

          <!-- Bottom Action Buttons: + New playlist & Done -->
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px;">
            <button type="button" id="btn-modal-new-pl" style="flex: 1; padding: 11px 14px; border-radius: 99px; background: rgba(255,255,255,0.07); color: #ffffff; border: 1px solid rgba(255,255,255,0.15); font-weight: 700; font-size: 0.84rem; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 6px;">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
              <span>New playlist</span>
            </button>
            <button type="button" id="btn-modal-done" style="padding: 11px 24px; border-radius: 99px; background: #ffffff; color: #000000; border: none; font-weight: 800; font-size: 0.88rem; cursor: pointer;">
              Done
            </button>
          </div>
        </div>
      `;

      // Wire close buttons
      const close = () => {
        modal.remove();
        updateLikeStatus(song.id);
        updateHeroLikedCount();
        if (state.currentScreen === 'library') renderLibrary();
      };
      const closeX = modal.querySelector('#btn-modal-pl-close-x');
      if (closeX) closeX.onclick = close;
      const doneBtn = modal.querySelector('#btn-modal-done');
      if (doneBtn) doneBtn.onclick = close;

      // Toggle Liked
      const rowLiked = modal.querySelector('#row-toggle-liked');
      if (rowLiked) {
        rowLiked.onclick = () => {
          const idx = state.likedSongs.findIndex(s => s.id === song.id);
          let msg = '';
          if (idx !== -1) {
            state.likedSongs.splice(idx, 1);
            msg = 'Removed from Liked Songs';
          } else {
            state.likedSongs.unshift(song);
            msg = 'Added to Liked Songs ❤️';
          }
          localStorage.setItem('mochy_liked_songs', JSON.stringify(state.likedSongs));
          updateLikeStatus(song.id);
          renderModalContent(msg);
        };
      }

      // Toggle Custom Playlists
      modal.querySelectorAll('.modal-pl-row[data-plid]').forEach(row => {
        row.onclick = () => {
          const plId = row.dataset.plid;
          const pl = state.customPlaylists.find(p => p.id === plId);
          if (pl) {
            if (!Array.isArray(pl.songs)) pl.songs = [];
            const idx = pl.songs.findIndex(s => s.id === song.id);
            let msg = '';
            if (idx !== -1) {
              pl.songs.splice(idx, 1);
              msg = `Removed from "${pl.name}"`;
            } else {
              pl.songs.unshift(song);
              msg = `Added to "${pl.name}" 🎉`;
            }
            saveCustomPlaylists();
            renderModalContent(msg);
          }
        };
      });

      // New Playlist Prompt
      const btnNew = modal.querySelector('#btn-modal-new-pl');
      if (btnNew) {
        btnNew.onclick = () => {
          showCreatePlaylistPrompt((newName) => {
            if (newName) {
              createCustomPlaylist(newName, song);
              renderModalContent(`Created & Added to "${newName}" 🎉`);
            }
          });
        };
      }
    };

    renderModalContent();
    document.body.appendChild(modal);

    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.remove();
        updateLikeStatus(song.id);
        updateHeroLikedCount();
        if (state.currentScreen === 'library') renderLibrary();
      }
    });
  }

  // Reordering Logic: Drag & Drop and Mobile Arrow Buttons
  function movePlaylistItem(playlistId, fromIdx, toIdx) {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0) return;
    if (playlistId === 'liked') {
      if (fromIdx >= state.likedSongs.length || toIdx >= state.likedSongs.length) return;
      const [item] = state.likedSongs.splice(fromIdx, 1);
      state.likedSongs.splice(toIdx, 0, item);
      localStorage.setItem('mochy_liked_songs', JSON.stringify(state.likedSongs));
      renderPlaylistDetail('liked');
    } else {
      const pl = state.customPlaylists.find(p => p.id === playlistId);
      if (!pl || !Array.isArray(pl.songs) || fromIdx >= pl.songs.length || toIdx >= pl.songs.length) return;
      const [item] = pl.songs.splice(fromIdx, 1);
      pl.songs.splice(toIdx, 0, item);
      saveCustomPlaylists();
      renderPlaylistDetail(playlistId);
    }
  }

  // Render Playlist Detail View (Liked Songs or Custom Playlist)
  function renderPlaylistDetail(playlistId) {
    const isLiked = playlistId === 'liked';
    let title = 'Liked Songs';
    let songs = [];
    let thumb = '/app-icons/icon-13.jpg';

    if (isLiked) {
      songs = state.likedSongs || [];
      thumb = songs.length > 0 ? songs[0].thumbnail : '/app-icons/icon-13.jpg';
      if (el.plDetailBanner) el.plDetailBanner.classList.add('is-liked-banner');
      if (el.plDetailBadge) el.plDetailBadge.textContent = 'PLAYLIST';
      if (el.plDetailTitle) el.plDetailTitle.textContent = 'Liked Songs';
      if (el.plDetailSub) el.plDetailSub.textContent = `${songs.length} liked songs • Non Stop Music`;
      if (el.plDetailThumbImg) el.plDetailThumbImg.src = thumb;
      if (el.plDetailManageBtns) el.plDetailManageBtns.innerHTML = '';
    } else {
      const pl = state.customPlaylists.find(p => p.id === playlistId);
      if (!pl) {
        state.activePlaylistId = null;
        renderLibrary();
        return;
      }
      title = pl.name;
      songs = pl.songs || [];
      thumb = songs.length > 0 ? songs[0].thumbnail : '/app-icons/icon-13.jpg';
      if (el.plDetailBanner) el.plDetailBanner.classList.remove('is-liked-banner');
      if (el.plDetailBadge) el.plDetailBadge.textContent = 'CUSTOM PLAYLIST';
      if (el.plDetailTitle) el.plDetailTitle.textContent = pl.name;
      if (el.plDetailSub) el.plDetailSub.textContent = `${songs.length} songs • Non Stop Music`;
      if (el.plDetailThumbImg) el.plDetailThumbImg.src = thumb;

      if (el.plDetailManageBtns) {
        el.plDetailManageBtns.innerHTML = `
          <button type="button" class="pl-detail-back-btn" id="btn-delete-pl-action" style="color: #fe4559; border-color: rgba(254,69,89,0.3);">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
            <span>Delete</span>
          </button>
        `;
        const delBtn = document.getElementById('btn-delete-pl-action');
        if (delBtn) {
          delBtn.onclick = () => {
            if (confirm(`Are you sure you want to delete "${pl.name}"?`)) {
              deleteCustomPlaylist(playlistId);
            }
          };
        }
      }
    }

    // Play All Button
    if (el.btnPlPlayAll) {
      el.btnPlPlayAll.onclick = () => {
        if (songs.length > 0) {
          state.isShuffle = false;
          playSong(songs[0], songs, true);
        } else {
          if (window.showToast) window.showToast('No songs in this playlist!');
        }
      };
    }

    // Shuffle Play Button
    if (el.btnPlShuffle) {
      el.btnPlShuffle.onclick = () => {
        if (songs.length > 0) {
          const shuffled = [...songs].sort(() => Math.random() - 0.5);
          state.isShuffle = true;
          playSong(shuffled[0], shuffled, true);
          if (window.showToast) window.showToast(`🔀 Shuffling ${title}`);
        } else {
          if (window.showToast) window.showToast('No songs in this playlist!');
        }
      };
    }

    // Back Button
    if (el.btnPlaylistBack) {
      el.btnPlaylistBack.onclick = () => {
        state.activePlaylistId = null;
        renderLibrary();
      };
    }

    // Render Songs List with Drag & Drop and Mobile Arrows
    const listContainer = document.getElementById('playlist-songs-list');
    if (!listContainer) return;
    listContainer.innerHTML = '';

    if (songs.length === 0) {
      listContainer.innerHTML = `
        <div style="text-align: center; padding: 48px 20px; color: #8e8e93;">
          <div style="font-size: 2.2rem; margin-bottom: 8px;">🎵</div>
          <div style="font-weight: 700; color: #fff; margin-bottom: 4px;">No songs in this playlist yet</div>
          <p style="font-size: 0.82rem; margin: 0;">Tap the (+) button on any song to add it here!</p>
        </div>
      `;
      return;
    }

    songs.forEach((song, idx) => {
      const row = document.createElement('div');
      row.className = 'pl-song-item';
      row.draggable = true;
      row.dataset.index = idx;

      const isThis = state.currentTrack && state.currentTrack.id === song.id;

      row.innerHTML = `
        <div class="pl-drag-handle" title="Hold & Drag to reorder">☰</div>
        <div class="pl-mobile-arrows">
          <button type="button" class="pl-arrow-btn btn-move-up" title="Move Up" ${idx === 0 ? 'disabled style="opacity:0.2;"' : ''}>▲</button>
          <button type="button" class="pl-arrow-btn btn-move-down" title="Move Down" ${idx === songs.length - 1 ? 'disabled style="opacity:0.2;"' : ''}>▼</button>
        </div>
        <img src="${song.thumbnail || '/app-icons/icon-13.jpg'}" class="pl-song-thumb" alt="${song.title}" loading="lazy" />
        <div class="pl-song-meta">
          <div class="pl-song-title" style="${isThis ? 'color: #1ed760;' : ''}">${song.title}</div>
          <div class="pl-song-artist">${song.artist || 'Unknown Artist'}</div>
        </div>
        <div class="pl-song-dur">${formatDur(song.duration)}</div>
        <button type="button" class="pl-remove-btn" title="Remove song">×</button>
      `;

      // Tap to play
      row.querySelector('.pl-song-meta').onclick = () => {
        playSong(song, songs, true);
      };
      row.querySelector('.pl-song-thumb').onclick = () => {
        playSong(song, songs, true);
      };

      // Arrow move
      row.querySelector('.btn-move-up').onclick = (e) => {
        e.stopPropagation();
        movePlaylistItem(playlistId, idx, idx - 1);
      };
      row.querySelector('.btn-move-down').onclick = (e) => {
        e.stopPropagation();
        movePlaylistItem(playlistId, idx, idx + 1);
      };

      // Remove button
      row.querySelector('.pl-remove-btn').onclick = (e) => {
        e.stopPropagation();
        if (isLiked) {
          state.likedSongs.splice(idx, 1);
          localStorage.setItem('mochy_liked_songs', JSON.stringify(state.likedSongs));
          updateLikeStatus(song.id);
          renderPlaylistDetail('liked');
        } else {
          removeSongFromCustomPlaylist(playlistId, song.id);
        }
      };

      // HTML5 Drag & Drop
      row.ondragstart = (e) => {
        draggedPlIndex = idx;
        row.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', idx);
      };

      row.ondragend = () => {
        row.classList.remove('dragging');
        document.querySelectorAll('.pl-song-item').forEach(el => {
          el.classList.remove('drag-over-top', 'drag-over-bottom');
        });
      };

      row.ondragover = (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        const rect = row.getBoundingClientRect();
        const mid = rect.top + rect.height / 2;
        if (e.clientY < mid) {
          row.classList.add('drag-over-top');
          row.classList.remove('drag-over-bottom');
        } else {
          row.classList.add('drag-over-bottom');
          row.classList.remove('drag-over-top');
        }
      };

      row.ondragleave = () => {
        row.classList.remove('drag-over-top', 'drag-over-bottom');
      };

      row.ondrop = (e) => {
        e.preventDefault();
        row.classList.remove('drag-over-top', 'drag-over-bottom');
        const rect = row.getBoundingClientRect();
        const mid = rect.top + rect.height / 2;
        const targetIdx = (e.clientY < mid) ? idx : Math.min(songs.length - 1, idx + 1);
        if (draggedPlIndex !== null && draggedPlIndex !== targetIdx) {
          movePlaylistItem(playlistId, draggedPlIndex, targetIdx);
        }
        draggedPlIndex = null;
      };

      listContainer.appendChild(row);
    });
  }

  // Render Full Library System
  function renderLibrary() {
    const homeView = document.getElementById('lib-home-view');
    const detailView = document.getElementById('lib-playlist-detail-view');
    const listContainer = document.getElementById('library-list-container');
    const heroCard = document.getElementById('hero-liked-songs-card');
    const playlistsGrid = document.getElementById('lib-custom-playlists-grid');

    // 1. If currently inside a playlist detail view, display detail view
    if (state.activePlaylistId) {
      if (homeView) homeView.style.display = 'none';
      if (detailView) detailView.style.display = 'block';
      renderPlaylistDetail(state.activePlaylistId);
      return;
    }

    // 2. Otherwise show Library Home View
    if (homeView) homeView.style.display = 'block';
    if (detailView) detailView.style.display = 'none';
    updateHeroLikedCount();

    // Wire Liked Songs Hero Card click -> open Liked detail
    if (heroCard) {
      heroCard.onclick = (e) => {
        if (e.target.closest('#btn-play-liked-hero')) return;
        state.activePlaylistId = 'liked';
        renderLibrary();
      };
    }

    // Wire Liked Songs Hero Play button -> play all liked songs
    const playLikedBtn = document.getElementById('btn-play-liked-hero');
    if (playLikedBtn) {
      playLikedBtn.onclick = (e) => {
        e.stopPropagation();
        if (state.likedSongs && state.likedSongs.length > 0) {
          playSong(state.likedSongs[0], state.likedSongs, true);
        } else {
          if (window.showToast) window.showToast('No liked songs yet!');
        }
      };
    }

    // Wire Top & Card "+ Create playlist" buttons
    const btnTopCreate = document.getElementById('btn-create-playlist-top');
    if (btnTopCreate) {
      btnTopCreate.onclick = () => showCreatePlaylistPrompt();
    }
    const btnCardCreate = document.getElementById('btn-create-playlist-card');
    if (btnCardCreate) {
      btnCardCreate.onclick = () => showCreatePlaylistPrompt();
    }

    // Filter pills wiring
    const pillAll = document.getElementById('lib-pill-all');
    const pillPlaylists = document.getElementById('lib-pill-playlists');
    const pillHistory = document.getElementById('lib-pill-history');

    const updatePills = (activePill) => {
      [pillAll, pillPlaylists, pillHistory].forEach(p => {
        if (p) p.classList.toggle('active', p === activePill);
      });
    };

    if (pillAll) {
      pillAll.onclick = () => {
        state.libraryFilter = 'all';
        updatePills(pillAll);
        renderLibrary();
      };
    }
    if (pillPlaylists) {
      pillPlaylists.onclick = () => {
        state.libraryFilter = 'playlists';
        updatePills(pillPlaylists);
        renderLibrary();
      };
    }
    if (pillHistory) {
      pillHistory.onclick = () => {
        state.libraryFilter = 'history';
        updatePills(pillHistory);
        renderLibrary();
      };
    }

    // Search input in Library
    const searchInput = document.getElementById('lib-search-input');
    if (searchInput) {
      searchInput.oninput = (e) => {
        state.librarySearchQuery = e.target.value.toLowerCase().trim();
        renderLibraryGrid();
      };
    }

    renderLibraryGrid();

    function renderLibraryGrid() {
      // If History view
      if (state.libraryFilter === 'history') {
        if (heroCard) heroCard.style.display = 'none';
        if (playlistsGrid) playlistsGrid.style.display = 'none';
        if (listContainer) {
          listContainer.style.display = 'block';
          listContainer.innerHTML = '';
          const hist = state.history || [];
          if (hist.length === 0) {
            listContainer.innerHTML = `<div style="text-align:center; padding: 40px; color:#888;">No listening history yet!</div>`;
          } else {
            hist.forEach(s => listContainer.appendChild(createSongRow(s, hist)));
          }
        }
        return;
      }

      // If All or Playlists view
      if (listContainer) listContainer.style.display = 'none';
      if (heroCard) heroCard.style.display = 'block';
      if (playlistsGrid) playlistsGrid.style.display = 'grid';

      // Keep the Create Playlist Card at position 0
      const createCardHtml = `
        <div class="lib-card-create-dashed" id="btn-create-playlist-card" title="Create Playlist">
          <div class="create-circle-icon">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
          </div>
          <div class="create-card-title">Create playlist</div>
          <div class="create-card-sub">Build your own ad-free collection</div>
        </div>
      `;

      let filteredPls = state.customPlaylists || [];
      if (state.librarySearchQuery) {
        filteredPls = filteredPls.filter(p => p.name.toLowerCase().includes(state.librarySearchQuery));
      }

      const customCardsHtml = filteredPls.map(pl => {
        const thumb = (pl.songs && pl.songs[0]) ? pl.songs[0].thumbnail : '/app-icons/icon-13.jpg';
        return `
          <div class="lib-playlist-card" data-plid="${pl.id}" title="${pl.name}">
            <img src="${thumb}" class="lib-playlist-thumb" alt="${pl.name}" loading="lazy" />
            <button type="button" class="lib-playlist-play-badge btn-quick-play-pl" data-plid="${pl.id}" title="Play Playlist">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="#000"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>
            </button>
            <div class="lib-playlist-name">${pl.name}</div>
            <div class="lib-playlist-meta">${(pl.songs || []).length} songs</div>
          </div>
        `;
      }).join('');

      playlistsGrid.innerHTML = createCardHtml + customCardsHtml;

      // Re-bind create playlist card
      const cCard = document.getElementById('btn-create-playlist-card');
      if (cCard) cCard.onclick = () => showCreatePlaylistPrompt();

      // Bind custom playlist card clicks -> open detail view
      playlistsGrid.querySelectorAll('.lib-playlist-card').forEach(card => {
        card.onclick = (e) => {
          if (e.target.closest('.btn-quick-play-pl')) return;
          const plId = card.dataset.plid;
          state.activePlaylistId = plId;
          renderLibrary();
        };
      });

      // Bind quick play button on playlist cards
      playlistsGrid.querySelectorAll('.btn-quick-play-pl').forEach(btn => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const plId = btn.dataset.plid;
          const pl = state.customPlaylists.find(p => p.id === plId);
          if (pl && pl.songs && pl.songs.length > 0) {
            playSong(pl.songs[0], pl.songs, true);
          } else {
            if (window.showToast) window.showToast('No songs in this playlist!');
          }
        };
      });
    }
  }

  // ==========================================================================
  // PROFILE & EDIT SYSTEM (AuraMusic Profile & Avatar Architecture)
  // ==========================================================================
  const OFFICIAL_AVATARS = [
    { id: 'p1', name: 'Neon Headset', url: '/avatars/p1.jpg' },
    { id: 'p2', name: 'Retro Vibes', url: '/avatars/p2.jpg' },
    { id: 'p3', name: 'Chill Beats', url: '/avatars/p3.jpg' },
    { id: 'p4', name: 'Cyber Music', url: '/avatars/p4.jpg' },
    { id: 'p5', name: 'Sound Explorer', url: '/avatars/p5.jpg' }
  ];

  let selectedProfileAvatar = '/avatars/p2.jpg';

  function isUserSignedIn() {
    try {
      const raw = localStorage.getItem('mochy_user') || localStorage.getItem('aura_auth_user') || localStorage.getItem('auramusic_current_user');
      if (raw) {
        const u = JSON.parse(raw);
        if (u && u.isSignedIn === true && !u.isGuest && (u.email || u.phone)) {
          return true;
        }
      }
    } catch (e) {}
    return false;
  }

  function getUserProfile() {
    try {
      const raw = localStorage.getItem('mochy_user') || localStorage.getItem('aura_auth_user') || localStorage.getItem('auramusic_current_user');
      if (raw) {
        const u = JSON.parse(raw);
        if (u && (u.name || u.avatar)) return u;
      }
    } catch (e) {}
    return {
      id: 'guest',
      name: 'Guest Listener',
      email: '',
      avatar: '',
      isGuest: true
    };
  }

  function updateTopBarAvatar() {
    const guestIcon = document.getElementById('top-profile-guest-icon');
    const userImg = document.getElementById('top-profile-img');
    const searchGuestIcon = document.getElementById('search-profile-guest-icon');
    const searchUserImg = document.getElementById('search-profile-img');
    const signedIn = isUserSignedIn();
    const user = getUserProfile();

    if (signedIn && user.avatar) {
      if (guestIcon) guestIcon.style.display = 'none';
      if (userImg) {
        userImg.src = user.avatar;
        userImg.style.display = 'block';
      }
      if (searchGuestIcon) searchGuestIcon.style.display = 'none';
      if (searchUserImg) {
        searchUserImg.src = user.avatar;
        searchUserImg.style.display = 'block';
      }
    } else {
      if (guestIcon) guestIcon.style.display = 'block';
      if (userImg) {
        userImg.src = '';
        userImg.style.display = 'none';
      }
      if (searchGuestIcon) searchGuestIcon.style.display = 'block';
      if (searchUserImg) {
        searchUserImg.src = '';
        searchUserImg.style.display = 'none';
      }
    }
  }

  function saveUserProfile(newData) {
    const current = getUserProfile();
    const updated = { ...current, ...newData, isCustomized: true, isSignedIn: true };
    try {
      localStorage.setItem('mochy_user', JSON.stringify(updated));
      localStorage.setItem('aura_auth_user', JSON.stringify(updated));
      localStorage.setItem('auramusic_current_user', JSON.stringify(updated));
    } catch (e) {}

    updateTopBarAvatar();

    const heroAvatar = document.getElementById('profile-hero-avatar');
    if (heroAvatar) heroAvatar.src = updated.avatar;
    const heroName = document.getElementById('profile-hero-name');
    if (heroName) heroName.textContent = updated.name;
    const heroEmail = document.getElementById('profile-hero-email');
    if (heroEmail && updated.email) heroEmail.textContent = updated.email;

    // Sync updated name & PFP (avatar) to NeonDB nsm_users when signed in
    try {
      const token = localStorage.getItem('auramusic_token') || localStorage.getItem('aura_auth_token') || '';
      if (token && updated.email) {
        fetch('/api/v1/auth/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
          body: JSON.stringify({ name: updated.name, avatar: updated.avatar })
        }).catch(() => {});
      }
    } catch (e) {}

    return updated;
  }

  function setProfileSubTab(tabName) {
    // Buttons
    document.querySelectorAll('.profile-subtab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.subtab === tabName);
    });
    // Panels
    const panels = ['overview', 'edit', 'settings', 'about'];
    panels.forEach(p => {
      const elP = document.getElementById(`profile-panel-${p}`);
      if (elP) elP.style.display = p === tabName ? 'block' : 'none';
    });
    if (tabName === 'edit') {
      populateProfileEditForm();
    }
    if (tabName === 'settings') {
      renderAppIconSelector();
    }
  }

  function populateProfileEditForm() {
    const user = getUserProfile();
    selectedProfileAvatar = user.avatar || '/avatars/p2.jpg';
    const nameInput = document.getElementById('profile-edit-name-input');
    if (nameInput) nameInput.value = user.name || 'Listener';

    const grid = document.getElementById('profile-avatar-presets-grid');
    if (!grid) return;
    grid.innerHTML = '';

    OFFICIAL_AVATARS.forEach(av => {
      const isSelected = selectedProfileAvatar === av.url;
      const opt = document.createElement('div');
      opt.className = `profile-avatar-option ${isSelected ? 'selected' : ''}`;
      opt.title = av.name;
      opt.innerHTML = `
        <img src="${av.url}" alt="${av.name}" />
        <div class="avatar-check-badge">
          <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
        </div>
      `;
      opt.addEventListener('click', () => {
        selectedProfileAvatar = av.url;
        grid.querySelectorAll('.profile-avatar-option').forEach(o => o.classList.remove('selected'));
        opt.classList.add('selected');
        const heroAvatar = document.getElementById('profile-hero-avatar');
        if (heroAvatar) heroAvatar.src = av.url;
        const uploadStatus = document.getElementById('profile-upload-status');
        if (uploadStatus) uploadStatus.textContent = '';
      });
      grid.appendChild(opt);
    });

    // Custom File upload handler
    const fileInput = document.getElementById('profile-custom-avatar-file');
    if (fileInput && !fileInput.dataset.bound) {
      fileInput.dataset.bound = 'true';
      fileInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        if (!file.type.startsWith('image/')) {
          alert('Please select a valid image file.');
          return;
        }
        const reader = new FileReader();
        reader.onload = (ev) => {
          selectedProfileAvatar = ev.target.result;
          grid.querySelectorAll('.profile-avatar-option').forEach(o => o.classList.remove('selected'));
          const heroAvatar = document.getElementById('profile-hero-avatar');
          if (heroAvatar) heroAvatar.src = selectedProfileAvatar;
          const uploadStatus = document.getElementById('profile-upload-status');
          if (uploadStatus) uploadStatus.textContent = `Selected: ${file.name.slice(0, 15)}...`;
        };
        reader.readAsDataURL(file);
      });
    }

    // Form submit handler
    const form = document.getElementById('profile-edit-form');
    if (form && !form.dataset.bound) {
      form.dataset.bound = 'true';
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const newName = (nameInput.value || '').trim();
        const alertBox = document.getElementById('profile-edit-alert');
        if (!newName) {
          if (alertBox) {
            alertBox.style.display = 'block';
            alertBox.style.background = 'rgba(239, 68, 68, 0.2)';
            alertBox.style.color = '#fca5a5';
            alertBox.style.border = '1px solid rgba(239, 68, 68, 0.4)';
            alertBox.textContent = 'Name cannot be empty.';
          }
          return;
        }

        saveUserProfile({
          name: newName,
          avatar: selectedProfileAvatar
        });

        if (alertBox) {
          alertBox.style.display = 'block';
          alertBox.style.background = 'rgba(30, 215, 96, 0.2)';
          alertBox.style.color = '#1ed760';
          alertBox.style.border = '1px solid rgba(30, 215, 96, 0.4)';
          alertBox.textContent = '✓ Profile saved successfully!';
        }

        if (window.showToast) window.showToast('Profile updated!');

        setTimeout(() => {
          if (alertBox) alertBox.style.display = 'none';
          setProfileSubTab('overview');
          renderProfileScreen();
        }, 1200);
      });
    }

    // Cancel button
    const cancelBtn = document.getElementById('btn-profile-edit-cancel');
    if (cancelBtn && !cancelBtn.dataset.bound) {
      cancelBtn.dataset.bound = 'true';
      cancelBtn.addEventListener('click', () => {
        setProfileSubTab('overview');
      });
    }
  }

  function renderProfileScreen() {
    const user = getUserProfile();
    const signedIn = isUserSignedIn();

    // Sync header avatar
    updateTopBarAvatar();

    // Hero card data
    const heroGuestIcon = document.getElementById('profile-hero-guest-icon');
    const heroAvatar = document.getElementById('profile-hero-avatar');
    const heroName = document.getElementById('profile-hero-name');
    const heroEmail = document.getElementById('profile-hero-email');
    const loginBtn = document.getElementById('btn-profile-login');
    const logoutBtn = document.getElementById('btn-profile-logout');

    const quickEditBtn = document.getElementById('btn-profile-tab-edit-quick');
    const avatarEditBtn = document.getElementById('profile-hero-avatar-edit-btn');
    const editSubtabBtn = document.querySelector('.profile-subtab-btn[data-subtab="edit"]');

    if (signedIn && user.avatar) {
      if (heroGuestIcon) heroGuestIcon.style.display = 'none';
      if (heroAvatar) {
        heroAvatar.src = user.avatar;
        heroAvatar.style.display = 'block';
      }
      if (heroName) heroName.textContent = user.name || 'Listener';
      if (heroEmail) heroEmail.textContent = user.email || 'Signed In Listener';
      if (loginBtn) loginBtn.style.display = 'none';
      if (quickEditBtn) quickEditBtn.style.display = 'inline-flex';
      if (logoutBtn) logoutBtn.style.display = 'flex';
      if (avatarEditBtn) avatarEditBtn.style.display = 'flex';
      if (editSubtabBtn) editSubtabBtn.style.display = 'inline-flex';
    } else {
      if (heroGuestIcon) heroGuestIcon.style.display = 'block';
      if (heroAvatar) {
        heroAvatar.src = '';
        heroAvatar.style.display = 'none';
      }
      if (heroName) heroName.textContent = 'Guest Listener';
      if (heroEmail) heroEmail.textContent = 'Sign up to sync your liked songs and playlists across devices';
      if (loginBtn) {
        loginBtn.style.display = 'inline-flex';
        loginBtn.textContent = 'Sign Up / Sign In';
        if (!loginBtn.dataset.bound) {
          loginBtn.dataset.bound = 'true';
          loginBtn.addEventListener('click', () => {
            if (window.openAuraAuthModal) {
              window.openAuraAuthModal();
            }
          });
        }
      }
      if (quickEditBtn) quickEditBtn.style.display = 'none'; // Guest cannot edit, must sign up
      if (logoutBtn) logoutBtn.style.display = 'none';
      if (avatarEditBtn) avatarEditBtn.style.display = 'none';
      if (editSubtabBtn) editSubtabBtn.style.display = 'none';
    }

    const likedCount = document.getElementById('profile-liked-count');
    if (likedCount) likedCount.textContent = `${state.likedSongs ? state.likedSongs.length : 0} Liked Songs`;
    const plCount = document.getElementById('profile-playlists-count');
    if (plCount) plCount.textContent = `${state.playlists ? state.playlists.length : 0} Playlists`;

    // Overview Liked Songs list
    const likedContainer = document.getElementById('profile-liked-songs-list');
    if (likedContainer) {
      likedContainer.innerHTML = '';
      const songs = (state.likedSongs || []).slice(0, 8);
      if (songs.length === 0) {
        likedContainer.innerHTML = `
          <div style="grid-column: 1 / -1; padding: 24px; text-align: center; color: #727272; font-size: 0.85rem; background: #181818; border-radius: 12px; border: 1px solid rgba(255,255,255,0.05);">
            No liked songs yet. Tap the heart icon on any song to save it here!
          </div>
        `;
      } else {
        songs.forEach(s => {
          const sTitle = s.name || s.title || 'Track';
          const sArtist = s.artist || s.singers || 'Artist';
          const sImage = s.image || s.cover || s.thumbnail || '/spiderman-logo.png';
          const item = document.createElement('div');
          item.style.cssText = 'display:flex; align-items:center; gap:12px; background:#181818; padding:10px 14px; border-radius:10px; cursor:pointer; transition:background 0.15s; border:1px solid rgba(255,255,255,0.05);';
          item.onmouseover = () => item.style.background = '#282828';
          item.onmouseout = () => item.style.background = '#181818';
          item.innerHTML = `
            <img src="${sImage}" alt="" style="width:44px; height:44px; border-radius:6px; object-fit:cover; flex-shrink:0;" onerror="this.src='/spiderman-logo.png'" />
            <div style="flex:1; min-width:0;">
              <div style="font-size:0.85rem; font-weight:700; color:#fff; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${sTitle}</div>
              <div style="font-size:0.75rem; color:#b3b3b3; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${sArtist}</div>
            </div>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="#1ed760"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
          `;
          item.addEventListener('click', () => {
            playSong(s, state.likedSongs);
          });
          likedContainer.appendChild(item);
        });
      }
    }

    // Overview Playlists
    const plContainer = document.getElementById('profile-playlists-list');
    if (plContainer) {
      plContainer.innerHTML = `
        <div style="grid-column: 1 / -1; padding: 24px; text-align: center; color: #727272; font-size: 0.85rem; background: #181818; border-radius: 12px; border: 1px solid rgba(255,255,255,0.05);">
          No custom playlists created yet.
        </div>
      `;
    }

    // Wire buttons in profile hero
    if (quickEditBtn && !quickEditBtn.dataset.bound) {
      quickEditBtn.dataset.bound = 'true';
      quickEditBtn.addEventListener('click', () => setProfileSubTab('edit'));
    }
    if (avatarEditBtn && !avatarEditBtn.dataset.bound) {
      avatarEditBtn.dataset.bound = 'true';
      avatarEditBtn.addEventListener('click', () => setProfileSubTab('edit'));
    }

    // Logout button
    if (logoutBtn && !logoutBtn.dataset.bound) {
      logoutBtn.dataset.bound = 'true';
      logoutBtn.addEventListener('click', () => {
        if (confirm('Log out of this session?')) {
          const token = localStorage.getItem('auramusic_token') || localStorage.getItem('aura_auth_token') || '';
          localStorage.removeItem('mochy_user');
          localStorage.removeItem('aura_auth_user');
          localStorage.removeItem('auramusic_user');
          localStorage.removeItem('auramusic_current_user');
          localStorage.removeItem('freefy_user');
          localStorage.removeItem('auramusic_token');
          localStorage.removeItem('aura_auth_token');
          try { window.google?.accounts?.id?.disableAutoSelect?.(); } catch (e) {}
          if (token) {
            fetch('/api/v1/auth/logout', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }
            }).catch(() => {});
          }
          if (window.FreefyAuth && typeof window.FreefyAuth.logout === 'function') {
            try { window.FreefyAuth.logout(); } catch (e) {}
          }
          updateTopBarAvatar();
          renderProfileScreen();
          if (window.showToast) window.showToast('Logged out');
        }
      });
    }

    // Wire subtab navigation buttons
    document.querySelectorAll('.profile-subtab-btn').forEach(btn => {
      if (!btn.dataset.bound) {
        btn.dataset.bound = 'true';
        btn.addEventListener('click', () => {
          setProfileSubTab(btn.dataset.subtab);
        });
      }
    });
  }

  // Sync avatar & profile screen immediately on load and on any login/signup/logout event
  try {
    updateTopBarAvatar();
    window.addEventListener('auramusic:auth-change', () => {
      updateTopBarAvatar();
      renderProfileScreen();
    });
  } catch (e) {}

  // Setup Event Listeners
  function setupEvents() {
    // Navigation items
    el.navItems.forEach(tab => {
      tab.addEventListener('click', () => switchScreen(tab.dataset.screen));
    });

    // Top logo
    const topLogo = document.getElementById('top-mochy-logo');
    if (topLogo) topLogo.addEventListener('click', () => switchScreen('home'));

    // Top profile button -> Open Auth Modal for Guest, or Profile for signed-in user
    const openUserAuthOrProfile = () => {
      if (!isUserSignedIn()) {
        if (typeof window.openAuraAuthModal === 'function') {
          window.openAuraAuthModal();
          return;
        }
      }
      switchScreen('profile');
    };

    const topProfile = document.getElementById('top-profile-btn');
    if (topProfile) {
      topProfile.addEventListener('click', openUserAuthOrProfile);
    }

    // Dynamic Home Mood Selector Buttons
    document.querySelectorAll('.home-mood-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        refreshHeroByMood(btn.dataset.mood);
      });
    });

    // Hero Action
    if (el.heroPlayAction) {
      el.heroPlayAction.addEventListener('click', () => {
        if (state.activeHeroSong) playSong(state.activeHeroSong);
      });
    }

    // Fast-Scroll & Momentum Detection: Prevents accidental opening of Full Player Modal during fast scrolls
    let lastGlobalScrollTime = 0;
    let isScrollingActive = false;
    let scrollDebounceTimer = null;

    const onGlobalScroll = () => {
      lastGlobalScrollTime = Date.now();
      isScrollingActive = true;
      clearTimeout(scrollDebounceTimer);
      scrollDebounceTimer = setTimeout(() => {
        isScrollingActive = false;
      }, 350);
    };

    window.addEventListener('scroll', onGlobalScroll, { capture: true, passive: true });
    document.addEventListener('scroll', onGlobalScroll, { capture: true, passive: true });

    // Touch gesture tracking on mini player to distinguish swipe/scroll from stationary tap
    let miniTouchStartX = 0;
    let miniTouchStartY = 0;
    let miniTouchStartTime = 0;
    let miniTouchMoved = false;

    if (el.miniPlayerBar) {
      el.miniPlayerBar.addEventListener('touchstart', (e) => {
        if (e.touches && e.touches[0]) {
          miniTouchStartX = e.touches[0].clientX;
          miniTouchStartY = e.touches[0].clientY;
          miniTouchStartTime = Date.now();
          miniTouchMoved = false;
        }
      }, { passive: true });

      el.miniPlayerBar.addEventListener('touchmove', (e) => {
        if (e.touches && e.touches[0]) {
          const dx = Math.abs(e.touches[0].clientX - miniTouchStartX);
          const dy = Math.abs(e.touches[0].clientY - miniTouchStartY);
          if (dx > 6 || dy > 6) {
            miniTouchMoved = true;
          }
        }
      }, { passive: true });
    }

    const triggerSafePlayerOpen = (e) => {
      if (e) {
        if (e.target.closest('.mini-btn') || e.target.closest('.mini-action-icon-btn') || e.target.closest('#mini-progress-fill')) {
          return;
        }
      }
      const now = Date.now();
      // Block if user dragged or swiped their finger
      if (miniTouchMoved) return;
      // Block if page is actively scrolling or momentum scrolling finished < 350ms ago
      if (isScrollingActive || (now - lastGlobalScrollTime < 350)) return;
      // Block if long press or held down
      if (miniTouchStartTime > 0 && (now - miniTouchStartTime > 450)) return;

      openPlayerModal();
    };

    // Mini Player Click -> Safe Open Modal
    if (el.miniPlayerBar) {
      el.miniPlayerBar.addEventListener('click', (e) => {
        triggerSafePlayerOpen(e);
      });
    }

    // Mini Like Button
    if (el.miniLikeBtn) {
      el.miniLikeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const curSong = state.queue[state.queueIndex] || state.currentTrack;
        if (curSong) handleSongAddOrLike(curSong);
      });
    }

    // Mini Playlist Button (+)
    if (el.miniPlaylistBtn) {
      el.miniPlaylistBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const curSong = state.queue[state.queueIndex] || state.currentTrack;
        if (curSong) handleSongAddOrLike(curSong, true);
      });
    }

    function openPlayerModal() {
      state.playerModalOpen = true;
      if (el.fullscreenPlayer) el.fullscreenPlayer.classList.add('open');
      document.body.classList.add('player-open');
      if (el.miniPlayerBar) el.miniPlayerBar.style.display = 'none';
      const nav = document.querySelector('.stadium-bottom-bar');
      if (nav) nav.style.display = 'none';
    }

    function closePlayerModal() {
      state.playerModalOpen = false;
      if (el.fullscreenPlayer) el.fullscreenPlayer.classList.remove('open');
      document.body.classList.remove('player-open');
      if (el.miniPlayerBar) el.miniPlayerBar.style.display = 'flex';
      const nav = document.querySelector('.stadium-bottom-bar');
      if (nav) nav.style.display = 'flex';
    }

    // Mini Cover & Info Click to open Full Player (via safe gesture check)
    if (el.miniCoverClick) {
      el.miniCoverClick.addEventListener('click', (e) => {
        e.stopPropagation();
        triggerSafePlayerOpen(e);
      });
    }
    if (el.miniPlayerInfo) {
      el.miniPlayerInfo.addEventListener('click', (e) => {
        e.stopPropagation();
        triggerSafePlayerOpen(e);
      });
    }

    // Player Modal Minimize
    if (el.playerMinimizeBtn) {
      el.playerMinimizeBtn.addEventListener('click', () => {
        closePlayerModal();
      });
    }

    // Play/Pause Toggles
    const toggleHandler = (e) => {
      e.stopPropagation();
      window.MochyAudio.togglePlay();
    };
    if (el.miniPlayToggle) el.miniPlayToggle.addEventListener('click', toggleHandler);
    if (el.btnPlayerPlay) el.btnPlayerPlay.addEventListener('click', toggleHandler);

    // Prev / Next
    if (el.miniNextBtn) el.miniNextBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      playNext();
    });
    if (el.btnPlayerNext) el.btnPlayerNext.addEventListener('click', playNext);
    if (el.btnPlayerPrev) el.btnPlayerPrev.addEventListener('click', playPrev);

    // Player Like
    if (el.playerLikeBtn) {
      el.playerLikeBtn.addEventListener('click', () => {
        const curSong = state.queue[state.queueIndex] || state.currentTrack;
        if (curSong) handleSongAddOrLike(curSong);
      });
    }

    // Shuffle & Repeat
    if (el.btnPlayerShuffle) {
      el.btnPlayerShuffle.addEventListener('click', () => {
        state.isShuffle = !state.isShuffle;
        el.btnPlayerShuffle.style.color = state.isShuffle ? 'var(--accent-purple)' : '#ffffff';
      });
    }
    if (el.btnPlayerRepeat) {
      el.btnPlayerRepeat.addEventListener('click', () => {
        state.repeatMode = state.repeatMode === 'off' ? 'all' : (state.repeatMode === 'all' ? 'one' : 'off');
        el.btnPlayerRepeat.style.color = state.repeatMode !== 'off' ? 'var(--accent-purple)' : '#ffffff';
      });
    }

    // Scrub Timeline & Tap-to-Seek ("song jitna ho gya utna fill hote jaye or tap pr bhi song bade")
    if (el.playerScrubSlider) {
      const updateSliderVisual = (val, max) => {
        const pct = max > 0 ? Math.max(0, Math.min(100, (val / max) * 100)) : 0;
        el.playerScrubSlider.style.background = `linear-gradient(to right, #ffffff 0%, #ffffff ${pct}%, rgba(255, 255, 255, 0.22) ${pct}%, rgba(255, 255, 255, 0.22) 100%)`;
      };

      el.playerScrubSlider.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        const dur = parseFloat(el.playerScrubSlider.max) || (window.MochyAudio.audio.duration || 0);
        updateSliderVisual(val, dur);
        if (el.playerTimeElapsed) el.playerTimeElapsed.textContent = formatTime(val);
      });

      el.playerScrubSlider.addEventListener('change', (e) => {
        const val = parseFloat(e.target.value);
        window.MochyAudio.seek(val);
        const dur = parseFloat(el.playerScrubSlider.max) || (window.MochyAudio.audio.duration || 0);
        updateSliderVisual(val, dur);
      });

      // Tap / Click anywhere on the progress bar to instantly seek
      const seekFromPosition = (clientX) => {
        const rect = el.playerScrubSlider.getBoundingClientRect();
        if (rect.width <= 0) return;
        const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
        const dur = window.MochyAudio.audio.duration || parseFloat(el.playerScrubSlider.max) || 0;
        if (dur > 0) {
          const newTime = ratio * dur;
          window.MochyAudio.seek(newTime);
          el.playerScrubSlider.value = newTime;
          updateSliderVisual(newTime, dur);
          if (el.playerTimeElapsed) el.playerTimeElapsed.textContent = formatTime(newTime);
        }
      };

      el.playerScrubSlider.addEventListener('click', (e) => {
        seekFromPosition(e.clientX);
      });

      el.playerScrubSlider.addEventListener('touchstart', (e) => {
        if (e.touches && e.touches[0]) seekFromPosition(e.touches[0].clientX);
      }, { passive: true });
    }

    // Modal Tabs (Cover / Lyrics)
    if (el.btnTabCover && el.btnTabLyrics) {
      el.btnTabCover.addEventListener('click', () => {
        el.btnTabCover.classList.add('active');
        el.btnTabLyrics.classList.remove('active');
        if (el.playerCoverDisplay) el.playerCoverDisplay.style.display = 'block';
        if (el.playerLyricsDisplay) el.playerLyricsDisplay.classList.remove('active');
      });
      el.btnTabLyrics.addEventListener('click', () => {
        el.btnTabLyrics.classList.add('active');
        el.btnTabCover.classList.remove('active');
        if (el.playerCoverDisplay) el.playerCoverDisplay.style.display = 'none';
        if (el.playerLyricsDisplay) el.playerLyricsDisplay.classList.add('active');
        if (window.MochyLyrics && state.currentTrack) {
          if (!el.playerLyricsDisplay.innerHTML.trim() || el.playerLyricsDisplay.querySelector('.spinner')) {
            window.MochyLyrics.loadLyrics(state.currentTrack);
          }
        }
      });
    }

    // ========================================================================
    // SEARCH HUB (Private Per-Device/User Recent Searches, Trending & Categories)
    // ========================================================================
    const DEFAULT_RECENT_SEARCHES = [];
    const TRENDING_SEARCHES = ["Arijit Singh", "Karan Aujla", "Diljit Dosanjh", "Saiyaara", "Bollywood Workout", "Hindi Sad Songs", "Punjabi Party", "Chill Lo-Fi", "90s Bollywood"];

    function getRecentSearchesKey() {
      try {
        const u = JSON.parse(localStorage.getItem('mochy_user') || localStorage.getItem('freefy_user') || 'null');
        const uid = u && (u.id || u.email || u.identifier) ? String(u.id || u.email || u.identifier).toLowerCase().replace(/[^a-z0-9]/g, '_') : 'device';
        return `mochy_recent_searches_${uid}`;
      } catch (e) {
        return 'mochy_recent_searches_device';
      }
    }

    function getRecentSearches() {
      try {
        const stored = localStorage.getItem(getRecentSearchesKey());
        if (stored !== null) {
          const parsed = JSON.parse(stored);
          return Array.isArray(parsed) ? parsed : [];
        }
        return DEFAULT_RECENT_SEARCHES;
      } catch (e) {
        return [];
      }
    }

    window.saveRecentSearch = saveRecentSearch;
    function saveRecentSearch(q) {
      if (!q || !q.trim()) return;
      const clean = q.trim();
      if (clean.length < 2) return;
      let list = getRecentSearches().filter(item => item.toLowerCase() !== clean.toLowerCase());
      list.unshift(clean);
      if (list.length > 8) list.pop(); // Keep 8 recent items max, changing dynamically!
      try {
        localStorage.setItem(getRecentSearchesKey(), JSON.stringify(list));
      } catch (e) {}
      renderRecentSearches();
    }

    function deleteRecentSearch(itemToDelete) {
      let list = getRecentSearches().filter(item => item.toLowerCase() !== itemToDelete.toLowerCase());
      try {
        localStorage.setItem(getRecentSearchesKey(), JSON.stringify(list));
      } catch (e) {}
      renderRecentSearches();
    }

    function renderRecentSearches() {
      const list = getRecentSearches();
      const clearBtn = document.getElementById('btn-clear-hub-recent');
      if (clearBtn) {
        clearBtn.style.display = list.length > 0 ? 'inline-flex' : 'none';
      }

      if (el.hubRecentChips) {
        el.hubRecentChips.innerHTML = '';
        if (list.length === 0) {
          el.hubRecentChips.innerHTML = '<span style="font-size:0.8rem; color:#71717a; padding:6px 2px;">No recent searches</span>';
        } else {
          list.forEach(item => {
            const chip = document.createElement('div');
            chip.className = 'hub-chip hub-recent-chip';
            chip.dataset.q = item;
            chip.style.display = 'inline-flex';
            chip.style.alignItems = 'center';
            chip.style.gap = '6px';
            chip.innerHTML = `
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#1ed760" stroke-width="2.5"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
              <span class="chip-query-label" style="cursor: pointer;">${item}</span>
              <button class="chip-delete-btn" title="Remove" style="background: none; border: none; padding: 2px 4px; margin-left: 2px; color: rgba(255,255,255,0.45); cursor: pointer; display: flex; align-items: center; border-radius: 50%;">
                <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
              </button>
            `;
            chip.querySelector('.chip-query-label').addEventListener('click', () => {
              triggerSearch(item, true);
            });
            chip.querySelector('.chip-delete-btn').addEventListener('click', (e) => {
              e.stopPropagation();
              deleteRecentSearch(item);
            });
            el.hubRecentChips.appendChild(chip);
          });
        }
      }
      if (el.recentChips) {
        el.recentChips.innerHTML = '';
        list.forEach(item => {
          const chip = document.createElement('span');
          chip.className = 'search-chip hub-recent-chip';
          chip.dataset.q = item;
          chip.innerHTML = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#1ed760" stroke-width="2.5"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg><span>${item}</span>`;
          chip.addEventListener('click', () => {
            triggerSearch(item, true);
          });
          el.recentChips.appendChild(chip);
        });
      }
    }

    function renderTrendingSearches() {
      if (!el.hubTrendingChips) return;
      el.hubTrendingChips.innerHTML = '';
      TRENDING_SEARCHES.forEach(item => {
        const chip = document.createElement('div');
        chip.className = 'hub-chip hub-trending-chip';
        chip.dataset.q = item;
        chip.textContent = item; // Clean text pill, no redundant icon inside (Matches Screenshot 1)
        chip.addEventListener('click', () => {
          triggerSearch(item, true);
        });
        el.hubTrendingChips.appendChild(chip);
      });
    }

    const CLIENT_POPULAR_PRESETS = [
      "arijit singh", "arijit singh romantic songs", "cheema y", "cheema y all songs",
      "karan aujla", "diljit dosanjh", "atif aslam", "shreya ghoshal", "shubh",
      "ap dhillon", "sidhu moose wala", "jubin nautiyal", "mohit chauhan",
      "vishal mishra", "darshan raval", "armaan malik", "guru randhawa", "b praak",
      "arjan dhillon", "talwiinder", "california love cheema y", "wavy karan aujla",
      "tu aake dekh le", "tum hi ho", "tum ho", "tum ho toh", "tu chahiye", "tu hai kahan", 
      "tu jaane na", "tu mileya", "tu mil jaye", "tu mera koi na hoke bhi kuch laage", 
      "tu hai to mujhe phir aur kya chahiye", "tum se hi", "tum kya mile", "tum mile",
      "kesariya", "tauba tauba", "saiyaara", "o maahi", "maan meri jaan", "kahani suno",
      "channa mereya", "apna bana le", "raataan lambiyan", "lut gaye", "dil diyan gallan",
      "agar tum saath ho", "hawayein", "gerua", "shayad", "chaleya", "heeriye",
      "satranga", "pehle bhi main", "arjan vailly"
    ];

    const clientSuggestionsCache = new Map();
    let suggestionAbortController = null;
    async function renderSuggestions(query) {
      if (!el.suggestionsRow) return;
      if (!query || !query.trim()) {
        el.suggestionsRow.style.display = 'none';
        el.suggestionsRow.innerHTML = '';
        return;
      }
      const q = query.trim();
      const qKey = q.toLowerCase();

      const renderChips = (list) => {
        el.suggestionsRow.innerHTML = list.map(s => `
          <div class="aura-suggestion-chip" data-q="${s}">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
            <span>${s}</span>
          </div>
        `).join('');
        el.suggestionsRow.style.display = 'flex';

        el.suggestionsRow.querySelectorAll('.aura-suggestion-chip').forEach(chip => {
          chip.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const targetQ = chip.dataset.q;
            if (targetQ) {
              triggerSearch(targetQ, true);
            }
          });
        });
      };

      if (clientSuggestionsCache.has(qKey)) {
        renderChips(clientSuggestionsCache.get(qKey));
        return;
      }

      // Immediate 0ms prefix suggestions matching user query (e.g. "tu" -> "tu aake dekh le", "tum hi ho", "tum ho")
      const instantMatches = CLIENT_POPULAR_PRESETS.filter(p => p.startsWith(qKey) || p.includes(qKey)).slice(0, 5);
      if (instantMatches.length > 0) {
        renderChips(instantMatches);
      }

      // Live next-word autocomplete suggestions from server API
      try {
        if (suggestionAbortController) suggestionAbortController.abort();
        suggestionAbortController = new AbortController();
        const res = await fetch(`/api/suggestions?q=${encodeURIComponent(q)}`, { signal: suggestionAbortController.signal });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.suggestions) && data.suggestions.length > 0) {
            clientSuggestionsCache.set(qKey, data.suggestions);
            if (clientSuggestionsCache.size > 150) {
              const first = clientSuggestionsCache.keys().next().value;
              clientSuggestionsCache.delete(first);
            }
            renderChips(data.suggestions);
          }
        }
      } catch (e) {
        // Ignored
      }
    }

    let activeSearchSessionId = 0;
    async function triggerSearch(query, updateInput = false, saveHistory = true) {
      window.triggerSearch = triggerSearch;
      if (!el.searchInput) return;
      if (updateInput && el.searchInput.value !== query) {
        el.searchInput.value = query;
      }
      if (el.searchClearBtn) el.searchClearBtn.style.display = 'block';
      if (el.searchHub) el.searchHub.style.display = 'none';
      if (el.searchResultsContainer) el.searchResultsContainer.style.display = 'block';

      const filterPills = document.getElementById('aura-filter-pills-bar');
      const headerQuickChips = document.getElementById('aura-header-quick-chips');
      if (filterPills) filterPills.style.display = 'flex';
      if (headerQuickChips) headerQuickChips.style.display = 'none';

      renderSuggestions(query);

      const searchId = ++activeSearchSessionId;

      if (el.searchList) {
        el.searchList.innerHTML = '<div style="padding:24px; color:var(--text-secondary); text-align:center;">Searching songs...</div>';
      }

      if (saveHistory) {
        saveRecentSearch(query);
      }

      try {
        const rawSongs = await searchSongs(query);
        if (searchId !== activeSearchSessionId) return; // Outdated search, ignore

        // Client-side relevance sorting to guarantee original official releases always come first
        const rankSongRelevance = (s) => {
          const qClean = (query || '').toLowerCase().replace(/[^a-z0-9]/g, '');
          const title = (s.title || '').toLowerCase();
          const artist = (s.artist || '').toLowerCase();
          const album = (s.album || '').toLowerCase();
          const full = `${title} ${album} ${artist}`;
          const titleClean = title.replace(/[^a-z0-9]/g, '');

          let score = 100;
          const isSlowed = qClean.includes('slowed') || qClean.includes('reverb');
          const isLofi = qClean.includes('lofi');
          const isRemix = qClean.includes('remix') || qClean.includes('mix') || qClean.includes('mashup');
          const isCover = qClean.includes('cover') || qClean.includes('karaoke');

          if (!isSlowed && (full.includes('slowed') || full.includes('reverb') || full.includes('slowed + reverb'))) score -= 160;
          if (!isLofi && (full.includes('lofi') || full.includes('lo-fi') || full.includes('chillhop'))) score -= 110;
          if (!isRemix && (full.includes('remix') || full.includes('afro house') || full.includes('mashup') || full.includes('dj '))) score -= 80;
          if (!isCover && (full.includes('cover') || full.includes('karaoke') || full.includes('tribute') || full.includes('instrumental'))) score -= 90;

          if (titleClean === qClean) score += 130;
          else if (titleClean.startsWith(qClean)) score += 80;
          else if (titleClean.includes(qClean)) score += 50;

          const famous = ['king', 'arijit', 'pritam', 'atif', 'shreya', 'mohit chauhan', 'rahman', 'karan aujla', 'diljit', 'anirudh', 'badshah', 'vishal mishra'];
          if (famous.some(f => artist.includes(f))) score += 40;
          if (s.isTopAutocomplete) score += 70;
          if (title.length < 32) score += 25;
          return score;
        };

        const sortedRaw = [...(rawSongs || [])].sort((a, b) => rankSongRelevance(b) - rankSongRelevance(a));
        const songs = deduplicateUniqueArtwork(sortedRaw, 25);

        if (el.pillSongCount) el.pillSongCount.textContent = songs.length;

        // Show Smart Search / All Search toggle ONLY when user searched a singer's name (not a song title like "Tum Ho")
        const qModeBar = document.getElementById('search-queue-mode-bar');
        const qNorm = (query || '').toLowerCase().trim();
        const qClean = qNorm.replace(/[^a-z0-9]/g, '');
        const KNOWN_SINGERS = [
          'arijit', 'atif', 'cheema y', 'karan aujla', 'diljit', 'shubh', 'ap dhillon',
          'sidhu moose', 'shreya ghoshal', 'mohit chauhan', 'jubin', 'vishal mishra',
          'darshan raval', 'armaan malik', 'sonu nigam', 'kk', 'pritam', 'rahman',
          'honey singh', 'badshah', 'guru randhawa', 'b praak', 'arjan dhillon',
          'talwiinder', 'kumar sanu', 'udit narayan', 'alka yagnik', 'lata mangeshkar',
          'kishore kumar', 'neha kakkar', 'sunidhi', 'anirudh', 'prateek kuhad',
          'anuv jain', 'king', 'mc stan', 'divine', 'raftaar', 'krsna', 'rito riba',
          'parmish verma', 'sachet', 'mithoon', 'sachin jigar', 'bintu pabra'
        ];
        const topTitleClean = (songs[0]?.title || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const artistMatchCount = songs.slice(0, 6).filter(s => (s.artist || '').toLowerCase().includes(qNorm)).length;
        const isSingerSearch = songs.length > 0 && (
          KNOWN_SINGERS.some(singer => qNorm === singer || qNorm.startsWith(singer + ' ') || singer.replace(/\s+/g, '') === qClean) ||
          (artistMatchCount >= 3 && topTitleClean !== qClean)
        );
        state.isCurrentSearchSinger = isSingerSearch;
        if (qModeBar) {
          qModeBar.style.display = isSingerSearch ? 'flex' : 'none';
        }

        // Populate Top Result Card
        if (songs.length > 0) {
          const top = songs[0];
          state.topResultSong = top;
          state.currentSearchResults = songs;
          if (el.topResultSpotlight) el.topResultSpotlight.style.display = 'block';
          if (el.topCardThumb) el.topCardThumb.src = top.thumbnail;
          if (el.topCardTitle) el.topCardTitle.textContent = top.title;
          if (el.topCardArtist) el.topCardArtist.innerHTML = `${top.artist} <span class="badge-song">SONG</span>`;
          if (el.auraTopCard) {
            el.auraTopCard.onclick = () => {
              if (el.searchInput && el.searchInput.value.trim() && typeof window.saveRecentSearch === 'function') window.saveRecentSearch(el.searchInput.value.trim());
              if (state.isCurrentSearchSinger && (state.searchQueueMode || 'mix') === 'artist') {
                playSong(top, songs, true);
              } else {
                playSong(top);
              }
            };
          }
          if (el.btnTopCardPlay) {
            el.btnTopCardPlay.onclick = (e) => {
              e.stopPropagation();
              if (el.searchInput && el.searchInput.value.trim() && typeof window.saveRecentSearch === 'function') window.saveRecentSearch(el.searchInput.value.trim());
              if (state.currentTrack && String(state.currentTrack.id) === String(top.id)) {
                window.MochyAudio.togglePlay();
              } else if (state.isCurrentSearchSinger && (state.searchQueueMode || 'mix') === 'artist') {
                playSong(top, songs, true);
              } else {
                playSong(top);
              }
            };
          }
          updateTopCardPlayState();
        } else {
          state.topResultSong = null;
          if (el.topResultSpotlight) el.topResultSpotlight.style.display = 'none';
        }

        // Populate Songs List
        if (el.searchList) {
          el.searchList.innerHTML = '';
          if (songs.length === 0) {
            el.searchList.innerHTML = '<div style="padding:24px; color:var(--text-muted); text-align:center;">No songs found for "' + query + '". Tap a suggestion above or try another name.</div>';
            return;
          }
          songs.forEach(s => el.searchList.appendChild(createSongRow(s, songs)));
        }

        // Populate Related Playlists & Albums Scroller in Search
        if (el.searchPlaylistsSection && el.rowSearchPlaylists) {
          el.rowSearchPlaylists.innerHTML = '';
          const plTracks = songs.slice(1, 9);
          if (plTracks.length >= 2) {
            el.searchPlaylistsSection.style.display = 'block';
            plTracks.forEach(s => {
              const plCard = document.createElement('div');
              plCard.className = 'mochy-square-card';
              plCard.innerHTML = `
                <div class="card-poster-wrap">
                  <img class="card-poster-img" src="${s.thumbnail}" alt="${s.title}" loading="lazy" />
                  <div class="card-play-overlay">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="#ffffff"><polygon points="8 5 19 12 8 19 8 5"></polygon></svg>
                  </div>
                </div>
                <div class="card-title-text">${s.title}</div>
                <div class="card-artist-text">${s.album || s.artist}</div>
              `;
              plCard.addEventListener('click', () => {
                if ((state.searchQueueMode || 'mix') === 'artist') {
                  playSong(s, songs, true);
                } else {
                  playSong(s);
                }
              });
              el.rowSearchPlaylists.appendChild(plCard);
            });
          } else {
            el.searchPlaylistsSection.style.display = 'none';
          }
        }
      } catch (err) {
        console.error('Search failure:', err);
        if (searchId === activeSearchSessionId && el.searchList) {
          el.searchList.innerHTML = '<div style="padding:24px; color:var(--text-muted); text-align:center;">Network error searching songs. <button onclick="window.triggerSearch(\'' + query.replace(/'/g, "\\'") + '\', false)" style="background:var(--accent-green); color:#000; border:none; padding:6px 14px; border-radius:12px; margin-top:8px; font-weight:700; cursor:pointer;">Retry</button></div>';
        }
      }
    }

    // Initialize Recent & Trending Searches
    renderRecentSearches();
    renderTrendingSearches();

    // Wire Search Queue Mode Toggle (Smart Mix vs All Singer Songs)
    state.searchQueueMode = localStorage.getItem('mochy_search_queue_mode') || 'mix';
    const btnQMix = document.getElementById('btn-qmode-mix');
    const btnQArtist = document.getElementById('btn-qmode-artist');
    const syncQueueModeUI = () => {
      if (btnQMix) btnQMix.classList.toggle('active', state.searchQueueMode === 'mix');
      if (btnQArtist) btnQArtist.classList.toggle('active', state.searchQueueMode === 'artist');
    };
    syncQueueModeUI();

    if (btnQMix) {
      btnQMix.addEventListener('click', () => {
        state.searchQueueMode = 'mix';
        try { localStorage.setItem('mochy_search_queue_mode', 'mix'); } catch (e) {}
        syncQueueModeUI();
        if (window.showToast) window.showToast('Smart Search: 1-2 songs then same-language hits');
        if (state.currentTrack) loadSimilarTasteQueue(state.currentTrack);
      });
    }
    if (btnQArtist) {
      btnQArtist.addEventListener('click', () => {
        state.searchQueueMode = 'artist';
        try { localStorage.setItem('mochy_search_queue_mode', 'artist'); } catch (e) {}
        syncQueueModeUI();
        if (window.showToast) window.showToast('All Search: Playing all search results in order');
        if (Array.isArray(state.currentSearchResults) && state.currentSearchResults.length > 0) {
          const queueToUse = state.currentSearchResults;
          if (state.currentTrack && queueToUse.some(s => String(s.id) === String(state.currentTrack.id))) {
            state.queue = [...queueToUse];
            state.queueIndex = state.queue.findIndex(s => String(s.id) === String(state.currentTrack.id));
            if (state.queueIndex + 1 < state.queue.length && window.MochyAudio) {
              window.MochyAudio.prefetchNext(state.queue[state.queueIndex + 1]);
            }
          } else {
            playSong(queueToUse[0], queueToUse, true);
          }
        }
      });
    }

    // Back button listener in search
    if (el.searchBackBtn) {
      el.searchBackBtn.addEventListener('click', () => {
        if (el.searchInput && el.searchInput.value.trim()) {
          el.searchInput.value = '';
          if (el.searchClearBtn) el.searchClearBtn.style.display = 'none';
          if (el.searchResultsContainer) el.searchResultsContainer.style.display = 'none';
          if (el.suggestionsRow) el.suggestionsRow.style.display = 'none';
          if (el.searchHub) el.searchHub.style.display = 'block';
          const filterPills = document.getElementById('aura-filter-pills-bar');
          const headerQuickChips = document.getElementById('aura-header-quick-chips');
          if (filterPills) filterPills.style.display = 'none';
          if (headerQuickChips) headerQuickChips.style.display = 'flex';
        } else {
          switchScreen('home');
        }
      });
    }

    // Filter Pills Bar (All, Songs, Playlists, etc.)
    document.querySelectorAll('.aura-filter-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        document.querySelectorAll('.aura-filter-pill').forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        const q = el.searchInput ? el.searchInput.value.trim() : '';
        if (q) triggerSearch(q, false);
      });
    });

    // Quick genre pills inside header box
    document.querySelectorAll('.browse-quick-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const q = chip.dataset.q;
        if (q) triggerSearch(q, true);
      });
    });

    // Search header profile button
    const searchProfile = document.getElementById('search-profile-btn');
    if (searchProfile) {
      searchProfile.addEventListener('click', openUserAuthOrProfile);
    }

    // Search Input Listener (PREVENTS SPACEBAR DELETION / OVERWRITE, ADDS ENTER KEY FAST SEARCH)
    let searchTimer = null;
    if (el.searchInput) {
      el.searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          clearTimeout(searchTimer);
          const q = el.searchInput.value.trim();
          if (q) {
            el.searchInput.blur();
            triggerSearch(q, false);
          }
        }
      });

      el.searchInput.addEventListener('input', (e) => {
        const raw = e.target.value;
        const q = raw.trim();
        clearTimeout(searchTimer);
        if (el.searchClearBtn) el.searchClearBtn.style.display = raw ? 'block' : 'none';
        if (!raw) {
          if (el.searchResultsContainer) el.searchResultsContainer.style.display = 'none';
          if (el.suggestionsRow) el.suggestionsRow.style.display = 'none';
          if (el.searchHub) el.searchHub.style.display = 'block';
          const filterPills = document.getElementById('aura-filter-pills-bar');
          const headerQuickChips = document.getElementById('aura-header-quick-chips');
          if (filterPills) filterPills.style.display = 'none';
          if (headerQuickChips) headerQuickChips.style.display = 'flex';
          return;
        }
        if (!q) return; // user typed spaces only, don't trigger backend search yet
        const filterPills = document.getElementById('aura-filter-pills-bar');
        const headerQuickChips = document.getElementById('aura-header-quick-chips');
        if (filterPills) filterPills.style.display = 'flex';
        if (headerQuickChips) headerQuickChips.style.display = 'none';
        renderSuggestions(q);
        searchTimer = setTimeout(() => {
          // Pass updateInput = false and saveHistory = false so typing prefixes never pollute Recent Searches!
          triggerSearch(q, false, false);
        }, 300);
      });
    }

    // Clear Search Input Button
    if (el.searchClearBtn) {
      el.searchClearBtn.addEventListener('click', () => {
        if (el.searchInput) el.searchInput.value = '';
        el.searchClearBtn.style.display = 'none';
        if (el.searchResultsContainer) el.searchResultsContainer.style.display = 'none';
        if (el.suggestionsRow) el.suggestionsRow.style.display = 'none';
        if (el.searchHub) el.searchHub.style.display = 'block';
        const filterPills = document.getElementById('aura-filter-pills-bar');
        const headerQuickChips = document.getElementById('aura-header-quick-chips');
        if (filterPills) filterPills.style.display = 'none';
        if (headerQuickChips) headerQuickChips.style.display = 'flex';
      });
    }

    // Clear All Recent Searches
    const clearSearchesHandler = () => {
      try {
        localStorage.setItem(getRecentSearchesKey(), '[]');
        localStorage.removeItem('mochy_recent_searches');
      } catch (e) {}
      renderRecentSearches();
      if (window.showToast) window.showToast('Recent searches cleared');
    };
    if (el.btnClearRecent) el.btnClearRecent.addEventListener('click', clearSearchesHandler);
    if (el.btnClearHubRecent) el.btnClearHubRecent.addEventListener('click', clearSearchesHandler);

    // Browse Category Cards & Quick Chips Click Listeners
    document.querySelectorAll('.browse-cat-card, .browse-quick-chip').forEach(card => {
      card.addEventListener('click', () => {
        triggerSearch(card.dataset.q, true);
      });
    });

    // Library Filter Tabs
    if (el.libFilterLiked && el.libFilterHistory) {
      el.libFilterLiked.addEventListener('click', () => {
        el.libFilterLiked.classList.add('active');
        el.libFilterHistory.classList.remove('active');
        renderLibrary();
      });
      el.libFilterHistory.addEventListener('click', () => {
        el.libFilterHistory.classList.add('active');
        el.libFilterLiked.classList.remove('active');
        renderLibrary();
      });
    }

    // Audio Engine Callbacks
    window.MochyAudio.onTimeUpdateCallback = (curr, dur) => {
      if (el.playerScrubSlider && dur > 0) {
        el.playerScrubSlider.max = dur;
        el.playerScrubSlider.value = curr;
        const pct = Math.max(0, Math.min(100, (curr / dur) * 100));
        el.playerScrubSlider.style.background = `linear-gradient(to right, #ffffff 0%, #ffffff ${pct}%, rgba(255, 255, 255, 0.22) ${pct}%, rgba(255, 255, 255, 0.22) 100%)`;
      }
      if (el.playerTimeElapsed) el.playerTimeElapsed.textContent = formatTime(curr);
      if (el.playerTimeDuration && dur > 0) el.playerTimeDuration.textContent = formatTime(dur);

      if (el.miniProgressActive && dur > 0) {
        el.miniProgressActive.style.width = `${Math.min(100, (curr / dur) * 100)}%`;
      }

      if (window.MochyLyrics) {
        window.MochyLyrics.updateTime(curr);
      }
    };

    window.MochyAudio.onStateChangeCallback = (isPlaying) => {
      state.isPlaying = isPlaying;
      const playIconSvg = `<svg viewBox="0 0 24 24"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>`;
      const pauseIconSvg = `<svg viewBox="0 0 24 24"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>`;

      if (el.miniIconState) el.miniIconState.innerHTML = isPlaying ? pauseIconSvg : playIconSvg;
      if (el.playerModalPlayIcon) el.playerModalPlayIcon.innerHTML = isPlaying ? pauseIconSvg : playIconSvg;

      updateTopCardPlayState();
      updateSearchRowsPlayState();
    };

    let consecutivePlayErrors = 0;
    window.MochyAudio.onTrackEndedCallback = () => {
      consecutivePlayErrors = 0;
      playNext();
    };

    window.MochyAudio.onErrorCallback = () => {
      if (window.MochyAudio.userPaused) return;
      consecutivePlayErrors++;
      if (consecutivePlayErrors <= 3 && state.queue && state.queue.length > 1) {
        console.warn('[MochyApp] Track error, auto-advancing to next song...');
        playNext();
      }
    };

    window.MochyAudio.onNextTrackCallback = () => {
      playNext();
    };

    window.MochyAudio.onPrevTrackCallback = () => {
      playPrev();
    };

    // Expose for external and lockscreen handlers
    window.playNext = playNext;
    window.playPrev = playPrev;
  }

  // =========================================================================
  // 14 APP ICON PRESETS & CUSTOMIZATION SYSTEM
  // =========================================================================
  const APP_ICONS = [
    { id: 1, name: "Tanjiro Red Music", src: "/app-icons/icon-1.jpg" },
    { id: 2, name: "Spider Neon Beats", src: "/app-icons/icon-2.jpg" },
    { id: 3, name: "Levi Dark Music", src: "/app-icons/icon-3.jpg" },
    { id: 4, name: "Spider-Man Spotify", src: "/app-icons/icon-4.jpg" },
    { id: 5, name: "Flork King Beats", src: "/app-icons/icon-5.jpg" },
    { id: 6, name: "Kaneki Soundwave", src: "/app-icons/icon-6.jpg" },
    { id: 7, name: "Itachi Akatsuki", src: "/app-icons/icon-7.jpg" },
    { id: 8, name: "L Lawliet Sound", src: "/app-icons/icon-8.jpg" },
    { id: 9, name: "Megumi Green Beats", src: "/app-icons/icon-9.jpg" },
    { id: 10, name: "Sasuke Chidori", src: "/app-icons/icon-10.jpg" },
    { id: 11, name: "Spider-Man Street", src: "/app-icons/icon-11.jpg" },
    { id: 12, name: "Spider-Man Holiday", src: "/app-icons/icon-12.jpg" },
    { id: 13, name: "Miles Morales Cyber", src: "/app-icons/icon-13.jpg" },
    { id: 14, name: "Killua Lightning", src: "/app-icons/icon-14.jpg" }
  ];

  function getActiveAppIconId() {
    const saved = localStorage.getItem('nonstop_app_icon');
    return saved ? parseInt(saved, 10) : 13; // Default to Icon 13
  }

  function applyAppIcon(iconId, persist = true) {
    const id = parseInt(iconId, 10) || 13;
    const found = APP_ICONS.find(i => i.id === id) || APP_ICONS[12]; // default 13

    if (persist) {
      // 100% individual client-side preference - strictly local to this device
      localStorage.setItem('nonstop_app_icon', found.id.toString());
      if (window.showToast) {
        window.showToast(`App icon changed to #${found.id} ${found.name}`);
      }
    }

    // Update all app-brand-logo-img elements
    document.querySelectorAll('.app-brand-logo-img').forEach(img => {
      img.src = found.src;
    });

    const aboutLogo = document.getElementById('profile-about-logo');
    if (aboutLogo) aboutLogo.src = found.src;

    // Update favicon & apple-touch-icon
    const favicon = document.getElementById('app-favicon');
    if (favicon) favicon.href = found.src;
    const appleIcon = document.getElementById('app-apple-icon');
    if (appleIcon) appleIcon.href = found.src;

    // Dynamically update PWA / WebAPK manifest with selected icon & title
    let manifestEl = document.getElementById('app-manifest-link') || document.querySelector('link[rel="manifest"]');
    if (!manifestEl) {
      manifestEl = document.createElement('link');
      manifestEl.id = 'app-manifest-link';
      manifestEl.rel = 'manifest';
      document.head.appendChild(manifestEl);
    }
    const manifestUrl = `/api/manifest.json?icon=${found.id}&v=${Date.now()}`;
    manifestEl.href = manifestUrl;
    fetch(manifestUrl).catch(() => {});
    document.title = 'Non Stop Music';

    // Update current badge in Settings
    const badge = document.getElementById('current-icon-badge');
    if (badge) {
      badge.textContent = `Icon ${found.id} Active`;
    }

    // Refresh active state in grid immediately
    renderAppIconSelector(found.id);
  }

  function renderAppIconSelector(activeId) {
    const grid = document.getElementById('app-icon-selector-grid');
    if (!grid) return;

    const currentId = activeId || getActiveAppIconId();

    grid.innerHTML = APP_ICONS.map(icon => {
      const isActive = icon.id === currentId;
      return `
        <div class="app-icon-card ${isActive ? 'active' : ''}" 
             onclick="window.applyAppIcon(${icon.id})" 
             style="cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 6px; border-radius: 12px; transition: transform 0.18s ease, background 0.18s ease; ${isActive ? 'background: rgba(254,69,89,0.14);' : 'background: rgba(255,255,255,0.03);'}"
             onmouseover="this.style.transform='translateY(-2px)'"
             onmouseout="this.style.transform='translateY(0)'">
          <div style="position: relative; width: 62px; height: 62px; border-radius: 16px; overflow: hidden; border: ${isActive ? '2.5px solid #fe4559' : '1px solid rgba(255,255,255,0.1)'}; box-shadow: ${isActive ? '0 0 14px rgba(254,69,89,0.5)' : 'none'};">
            <img src="${icon.src}" alt="${icon.name}" style="width: 100%; height: 100%; object-fit: cover; display: block;" />
            ${isActive ? `
              <div style="position: absolute; bottom: 2px; right: 2px; width: 18px; height: 18px; border-radius: 50%; background: #fe4559; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 6px rgba(0,0,0,0.6);">
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="20 6 9 17 4 12"></polyline>
                </svg>
              </div>
            ` : ''}
          </div>
          <span style="font-size: 0.68rem; font-weight: ${isActive ? '700' : '500'}; color: ${isActive ? '#ffffff' : '#a0a0a0'}; text-align: center; max-width: 72px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
            #${icon.id}
          </span>
        </div>
      `;
    }).join('');
  }

  window.applyAppIcon = applyAppIcon;
  window.renderAppIconSelector = renderAppIconSelector;

  document.addEventListener('DOMContentLoaded', () => {
    initElements();
    if (window.MochyLyrics && el.playerLyricsDisplay) {
      window.MochyLyrics.init(el.playerLyricsDisplay);
    }
    setupEvents();
    // Apply user selected or default Icon 13 immediately
    applyAppIcon(getActiveAppIconId(), false);
    loadHome();
    try {
      if (!sessionStorage.getItem('nsm_guest_tracked')) {
        sessionStorage.setItem('nsm_guest_tracked', '1');
        fetch('/api/v1/guest/track', { method: 'POST' }).catch(() => {});
      }
      fetch('/api/v1/site-config').then(r => r.ok ? r.json() : null).then(cfg => {
        if (!cfg) return;
        if (cfg.maintenanceMode) {
          const ov = document.createElement('div');
          ov.id = 'nsm-maintenance-overlay';
          ov.style.cssText = 'position:fixed;inset:0;z-index:999999;background:#070709;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;';
          const h = document.createElement('h2');
          h.textContent = 'Non Stop Music • Under Maintenance';
          h.style.cssText = 'font-size:1.4rem;font-weight:800;margin-bottom:10px;color:#fe4559;';
          const p = document.createElement('p');
          p.textContent = cfg.maintenanceMessage || 'We are upgrading our servers. Back shortly!';
          p.style.cssText = 'color:#cbd5e1;max-width:420px;line-height:1.5;';
          ov.appendChild(h);
          ov.appendChild(p);
          document.body.appendChild(ov);
        } else if (cfg.announcement) {
          const bar = document.createElement('div');
          bar.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:9999;background:linear-gradient(90deg,#fe4559,#9333ea);color:#fff;font-size:0.78rem;font-weight:700;text-align:center;padding:6px 32px 6px 12px;';
          bar.textContent = cfg.announcement;
          const x = document.createElement('button');
          x.textContent = '×';
          x.style.cssText = 'position:absolute;right:10px;top:2px;background:none;border:none;color:#fff;font-size:1.1rem;cursor:pointer;';
          x.onclick = () => bar.remove();
          bar.appendChild(x);
          document.body.appendChild(bar);
        }
        // Apply live About & Social links managed from Admin Panel
        const vEl = document.getElementById('about-version-text');
        if (vEl && cfg.appVersion) vEl.textContent = cfg.appVersion;
        const dEl = document.getElementById('about-desc-text');
        if (dEl && cfg.aboutDescription) dEl.textContent = cfg.aboutDescription;
        const cEl = document.getElementById('about-creator-text');
        if (cEl && cfg.creatorName) cEl.textContent = cfg.creatorName;
        if (cfg.instagramHandle) {
          const cleanIg = cfg.instagramHandle.replace(/^@/, '').trim();
          const igLink = document.getElementById('about-insta-link');
          const igHandle = document.getElementById('about-insta-handle');
          if (igLink) igLink.href = `https://instagram.com/${encodeURIComponent(cleanIg)}`;
          if (igHandle) igHandle.textContent = cfg.instagramHandle.startsWith('@') ? cfg.instagramHandle : `@${cleanIg}`;
        }
        if (cfg.whatsappNumber) {
          const cleanWa = cfg.whatsappNumber.replace(/[^0-9]/g, '');
          const waLink = document.getElementById('about-wa-link');
          const waNum = document.getElementById('about-wa-number');
          if (waLink && cleanWa) waLink.href = `https://wa.me/${cleanWa}?text=Hello%2C%20I%20am%20using%20Non%20Stop%20Music`;
          if (waNum) waNum.textContent = cfg.whatsappNumber;
        }
        if (cfg.supportEmail) {
          const mLink = document.getElementById('about-mail-link');
          const mTxt = document.getElementById('about-mail-text');
          if (mLink) mLink.href = `mailto:${cfg.supportEmail}?subject=Non%20Stop%20Music%20Support%20%26%20Feedback`;
          if (mTxt) mTxt.textContent = cfg.supportEmail;
        }
        // Dynamic Google Analytics (GA4) — waits for cookie consent (Check 12.2)
        window.__nsmGaId = cfg.googleAnalyticsId || '';
        const loadGaIfConsented = () => {
          const gaId = window.__nsmGaId;
          if (!gaId || !/^G-[A-Z0-9]+$/i.test(gaId) || window.__nsmGaLoaded) return;
          if (localStorage.getItem('nsm_cookie_consent') !== 'accepted') return;
          window.__nsmGaLoaded = true;
          const s = document.createElement('script');
          s.async = true;
          s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
          document.head.appendChild(s);
          window.dataLayer = window.dataLayer || [];
          window.gtag = function () { window.dataLayer.push(arguments); };
          window.gtag('js', new Date());
          window.gtag('config', gaId);
        };
        loadGaIfConsented();
      }).catch(() => {});
      // Sleek Cookie & Storage Consent Banner (shown once until accepted)
      if (!localStorage.getItem('nsm_cookie_consent')) {
        const cb = document.createElement('div');
        cb.id = 'nsm-cookie-banner';
        cb.style.cssText = 'position:fixed;left:12px;right:12px;bottom:154px;max-width:520px;margin:0 auto;z-index:10050;background:rgba(18,18,22,0.97);border:1px solid rgba(255,255,255,0.16);border-radius:14px;padding:12px 14px;display:flex;align-items:center;justify-content:space-between;gap:12px;box-shadow:0 12px 32px rgba(0,0,0,0.75);backdrop-filter:blur(12px);';
        cb.innerHTML = `<div style="font-size:0.76rem;color:#e2e8f0;line-height:1.4;">We use cookies &amp; local storage for playback, login &amp; analytics. <a href="/privacy.html" style="color:#fe4559;font-weight:700;text-decoration:none;">Privacy</a> • <a href="/terms.html" style="color:#cbd5e1;font-weight:600;text-decoration:none;">Terms</a></div><div style="display:flex;gap:6px;flex-shrink:0;"><button type="button" id="nsm-cookie-accept" style="padding:7px 12px;border-radius:99px;border:none;background:#fe4559;color:#fff;font-size:0.74rem;font-weight:800;cursor:pointer;">Accept</button></div>`;
        document.body.appendChild(cb);
        document.getElementById('nsm-cookie-accept')?.addEventListener('click', () => {
          try { localStorage.setItem('nsm_cookie_consent', 'accepted'); } catch (e) {}
          cb.remove();
          if (typeof window.__nsmGaId === 'string' && /^G-[A-Z0-9]+$/i.test(window.__nsmGaId) && !window.__nsmGaLoaded) {
            window.__nsmGaLoaded = true;
            const s = document.createElement('script');
            s.async = true;
            s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(window.__nsmGaId)}`;
            document.head.appendChild(s);
            window.dataLayer = window.dataLayer || [];
            window.gtag = function () { window.dataLayer.push(arguments); };
            window.gtag('js', new Date());
            window.gtag('config', window.__nsmGaId);
          }
        });
      }
      // Wire self-service account deletion (Check 12.3)
      document.getElementById('btn-delete-account')?.addEventListener('click', async () => {
        const token = localStorage.getItem('auramusic_token') || localStorage.getItem('aura_auth_token') || '';
        if (!token) {
          if (window.showToast) window.showToast('Please sign in first to delete your account.');
          return;
        }
        if (!confirm('Permanently delete your Non Stop Music account and data? This cannot be undone.')) return;
        try {
          const r = await fetch('/api/v1/auth/delete-account', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}` }
          });
          if (r.ok) {
            ['mochy_user', 'aura_auth_user', 'auramusic_user', 'auramusic_current_user', 'freefy_user', 'auramusic_token', 'aura_auth_token'].forEach(k => localStorage.removeItem(k));
            updateTopBarAvatar();
            renderProfileScreen();
            if (window.showToast) window.showToast('Account permanently deleted.');
          }
        } catch (e) {}
      });
    } catch (e) {}
  });
})();
