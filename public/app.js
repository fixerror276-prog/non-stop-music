// Freefy Reverse-Engineered Client Application
(function () {
  // State
  const state = {
    channels: [],
    allTracks: [],
    queue: [],
    queueIndex: 0,
    currentTrack: null,
    isPlaying: false,
    isShuffle: false,
    repeatMode: 'off',
    volume: 0.8,
    isMuted: false,
    likedIds: new Set(),
    userPlaylists: [],
    currentView: 'discover',
    lyrics: [],
    activeLyricIndex: -1,
    activeColor: { r: 254, g: 69, b: 89 }
  };

  // DOM Elements
  const audio = document.getElementById('audio-engine');
  const contentArea = document.getElementById('content-area');
  const ambientBg = document.getElementById('dynamic-ambient-bg');
  const canvas = document.getElementById('color-extractor-canvas');
  const ctx = canvas.getContext('2d');

  // Player Elements
  const playPauseBtn = document.getElementById('play-pause-btn');
  const playIcon = document.getElementById('play-icon');
  const pauseIcon = document.getElementById('pause-icon');
  const prevBtn = document.getElementById('prev-btn');
  const nextBtn = document.getElementById('next-btn');
  const shuffleBtn = document.getElementById('shuffle-btn');
  const repeatBtn = document.getElementById('repeat-btn');
  const playerCover = document.getElementById('player-thumb');
  const playerTitle = document.getElementById('player-title');
  const playerArtist = document.getElementById('player-artist');
  const playerLikeBtn = document.getElementById('player-like-btn');
  const seekbarTrack = document.getElementById('seekbar-track');
  const seekbarFill = document.getElementById('seekbar-fill');
  const seekbarThumb = document.getElementById('seekbar-thumb');
  const currentTimeLabel = document.getElementById('current-time');
  const totalDurationLabel = document.getElementById('total-duration');
  const volumeSlider = document.getElementById('volume-slider');
  const muteBtn = document.getElementById('mute-btn');
  const volHighIcon = document.getElementById('vol-high-icon');
  const volMuteIcon = document.getElementById('vol-mute-icon');

  // Drawers
  const toggleLyricsBtn = document.getElementById('toggle-lyrics-btn');
  const lyricsDrawer = document.getElementById('lyrics-drawer');
  const closeLyricsBtn = document.getElementById('close-lyrics-btn');
  const lyricsContainer = document.getElementById('lyrics-container');
  const lyricsSongTitle = document.getElementById('lyrics-song-title');

  const toggleQueueBtn = document.getElementById('toggle-queue-btn');
  const queueDrawer = document.getElementById('queue-drawer');
  const closeQueueBtn = document.getElementById('close-queue-btn');
  const queueListContainer = document.getElementById('queue-list-container');

  // Nav & Search
  const navItems = document.querySelectorAll('.nav-item');
  const topSearchInput = document.getElementById('top-search-input');
  const clearSearchBtn = document.getElementById('clear-search-btn');
  const brandLogoBtn = document.getElementById('brand-logo-btn');
  const likedCountBadge = document.getElementById('liked-count-badge');
  const sidebarPlaylists = document.getElementById('sidebar-playlists');
  const createPlaylistBtn = document.getElementById('create-playlist-btn');

  function formatTime(seconds) {
    if (isNaN(seconds) || seconds < 0) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  }

  // --- Dynamic Color Extraction ---
  function extractBestColorFromData(data) {
    const counts = {};
    let best = { r: 128, g: 128, b: 128, score: 0 };
    for (let i = 0; i < data.length; i += 16) {
      const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
      if (a < 128) continue;
      const key = `${Math.floor(r / 10) * 10},${Math.floor(g / 10) * 10},${Math.floor(b / 10) * 10}`;
      counts[key] = (counts[key] || 0) + 1;
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      const sat = max === 0 ? 0 : (max - min) / max;
      const lum = (r + g + b) / 3;
      let score = counts[key];
      if (sat < 0.15 || lum < 40 || lum > 230) {
        score *= 0.1;
      } else {
        score *= 1 + 3 * sat;
      }
      if (score > best.score) {
        best = { r, g, b, score };
      }
    }
    return best;
  }

  function optimizeColorForGradient(r, g, b) {
    let lum = (r + g + b) / 3;
    if (lum < 50) {
      r = Math.min(255, r * 1.5);
      g = Math.min(255, g * 1.5);
      b = Math.min(255, b * 1.5);
    }
    return { r: Math.round(r), g: Math.round(g), b: Math.round(b) };
  }

  function setAmbientGradient(r, g, b) {
    state.activeColor = { r, g, b };
    ambientBg.style.background = `linear-gradient(180deg, rgba(${r}, ${g}, ${b}, 0.35) 0%, rgba(18, 18, 18, 0) 100%)`;
  }

  function extractColorFromImage(imageUrl) {
    if (!imageUrl) return;
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.src = imageUrl;
    img.onload = () => {
      try {
        ctx.clearRect(0, 0, 64, 64);
        ctx.drawImage(img, 0, 0, 64, 64);
        const imgData = ctx.getImageData(0, 0, 64, 64).data;
        const color = extractBestColorFromData(imgData);
        const opt = optimizeColorForGradient(color.r, color.g, color.b);
        setAmbientGradient(opt.r, opt.g, opt.b);
      } catch (e) {
        setAmbientGradient(254, 69, 89);
      }
    };
    img.onerror = () => setAmbientGradient(254, 69, 89);
  }

  // --- Audio Engine Handlers ---
  async function loadTrack(track, shouldPlay = true) {
    if (!track) return;
    state.currentTrack = track;
    playerTitle.textContent = track.name || 'Unknown Track';
    const artistName = (track.artists && track.artists.length) ? track.artists.map(a => a.name).join(', ') : 'Non Stop Music Artist';
    playerArtist.textContent = artistName;
    const coverUrl = track.image || track.album?.image || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=150';
    playerCover.src = coverUrl;

    updateLikeButton(track.id);
    extractColorFromImage(coverUrl);

    // Dynamic 320kbps full stream resolution (avoids 30s preview limit)
    const is30sPreview = !track.src || track.src.includes('itunes-assets') || track.src.includes('AudioPreview') || track.src.includes('preview.saavncdn');
    if (is30sPreview) {
      try {
        const queryTerm = `${track.name} ${artistName}`.trim();
        const res = await fetch(`/api/v1/stream/resolve?q=${encodeURIComponent(queryTerm)}`);
        if (res.ok) {
          const data = await res.json();
          if (data.url) {
            track.src = data.url;
            track.duration = data.duration || track.duration;
            track.bitrate = '320kbps';
          }
        }
      } catch (err) {
        console.warn('Full stream resolution fallback:', err);
      }
    }

    // Audio stream source
    audio.src = track.src || 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3';
    audio.load();

    fetchLyrics(track.name, artistName);

    if (shouldPlay) {
      playAudio();
    }

    renderQueue();
    updateActiveRow();
  }

  function playAudio() {
    audio.play().then(() => {
      state.isPlaying = true;
      playIcon.classList.add('hidden');
      pauseIcon.classList.remove('hidden');
    }).catch(err => {
      console.warn('Playback error / interaction needed:', err);
      state.isPlaying = false;
      playIcon.classList.remove('hidden');
      pauseIcon.classList.add('hidden');
    });
  }

  function pauseAudio() {
    audio.pause();
    state.isPlaying = false;
    playIcon.classList.remove('hidden');
    pauseIcon.classList.add('hidden');
  }

  function togglePlay() {
    if (!state.currentTrack) {
      if (state.queue.length > 0) {
        loadTrack(state.queue[0], true);
      } else if (state.allTracks.length > 0) {
        setQueue(state.allTracks, 0);
      }
      return;
    }
    if (audio.paused) {
      playAudio();
    } else {
      pauseAudio();
    }
  }

  function nextTrack() {
    if (state.queue.length === 0) return;
    if (state.isShuffle) {
      state.queueIndex = Math.floor(Math.random() * state.queue.length);
    } else {
      state.queueIndex = (state.queueIndex + 1) % state.queue.length;
    }
    loadTrack(state.queue[state.queueIndex], true);
  }

  function prevTrack() {
    if (state.queue.length === 0) return;
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    state.queueIndex = (state.queueIndex - 1 + state.queue.length) % state.queue.length;
    loadTrack(state.queue[state.queueIndex], true);
  }

  function setQueue(tracks, startIndex = 0) {
    if (!tracks || tracks.length === 0) return;
    state.queue = [...tracks];
    state.queueIndex = Math.max(0, Math.min(startIndex, tracks.length - 1));
    loadTrack(state.queue[state.queueIndex], true);
  }

  audio.addEventListener('timeupdate', () => {
    if (!audio.duration) return;
    const current = audio.currentTime;
    const duration = audio.duration;
    currentTimeLabel.textContent = formatTime(current);
    totalDurationLabel.textContent = formatTime(duration);
    const pct = (current / duration) * 100;
    seekbarFill.style.width = `${pct}%`;
    seekbarThumb.style.left = `${pct}%`;

    updateSyncedLyrics(current);
  });

  audio.addEventListener('loadedmetadata', () => {
    totalDurationLabel.textContent = formatTime(audio.duration);
  });

  audio.addEventListener('ended', () => {
    if (state.repeatMode === 'one') {
      audio.currentTime = 0;
      playAudio();
    } else {
      nextTrack();
    }
  });

  audio.addEventListener('play', () => {
    state.isPlaying = true;
    playIcon.classList.add('hidden');
    pauseIcon.classList.remove('hidden');
  });

  audio.addEventListener('pause', () => {
    state.isPlaying = false;
    playIcon.classList.remove('hidden');
    pauseIcon.classList.add('hidden');
  });

  audio.addEventListener('error', (e) => {
    console.error('Audio playback error:', e);
  });

  // Seekbar Click & Drag
  let isSeeking = false;
  function handleSeek(e) {
    const rect = seekbarTrack.getBoundingClientRect();
    const pos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekbarFill.style.width = `${pos * 100}%`;
    seekbarThumb.style.left = `${pos * 100}%`;
    if (audio.duration) {
      audio.currentTime = pos * audio.duration;
    }
  }

  seekbarTrack.addEventListener('mousedown', (e) => {
    isSeeking = true;
    handleSeek(e);
  });

  window.addEventListener('mousemove', (e) => {
    if (isSeeking) handleSeek(e);
  });

  window.addEventListener('mouseup', () => {
    if (isSeeking) isSeeking = false;
  });

  // Volume
  volumeSlider.addEventListener('input', (e) => {
    const val = parseFloat(e.target.value);
    audio.volume = val;
    state.volume = val;
    state.isMuted = val === 0;
    updateVolumeIcon();
  });

  muteBtn.addEventListener('click', () => {
    state.isMuted = !state.isMuted;
    if (state.isMuted) {
      audio.volume = 0;
      volumeSlider.value = 0;
    } else {
      audio.volume = state.volume || 0.8;
      volumeSlider.value = state.volume || 0.8;
    }
    updateVolumeIcon();
  });

  function updateVolumeIcon() {
    if (state.isMuted || audio.volume === 0) {
      volHighIcon.classList.add('hidden');
      volMuteIcon.classList.remove('hidden');
    } else {
      volHighIcon.classList.remove('hidden');
      volMuteIcon.classList.add('hidden');
    }
  }

  // Shuffle & Repeat
  shuffleBtn.addEventListener('click', () => {
    state.isShuffle = !state.isShuffle;
    shuffleBtn.classList.toggle('active', state.isShuffle);
  });

  repeatBtn.addEventListener('click', () => {
    if (state.repeatMode === 'off') {
      state.repeatMode = 'all';
      repeatBtn.classList.add('active');
    } else if (state.repeatMode === 'all') {
      state.repeatMode = 'one';
      repeatBtn.classList.add('active');
      repeatBtn.title = 'Repeat One';
    } else {
      state.repeatMode = 'off';
      repeatBtn.classList.remove('active');
      repeatBtn.title = 'Repeat Off';
    }
  });

  // Likes System
  function updateLikeButton(trackId) {
    const isLiked = state.likedIds.has(Number(trackId)) || state.likedIds.has(String(trackId));
    playerLikeBtn.classList.toggle('liked', isLiked);
    playerLikeBtn.querySelector('svg').setAttribute('fill', isLiked ? 'var(--primary)' : 'none');
  }

  function toggleLike(trackId) {
    fetch('/api/v1/likes/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trackId })
    })
      .then(r => r.json())
      .then(res => {
        const idNum = Number(trackId);
        if (res.liked) {
          state.likedIds.add(idNum);
        } else {
          state.likedIds.delete(idNum);
        }
        updateLikeButton(trackId);
        likedCountBadge.textContent = state.likedIds.size;
        if (state.currentView === 'liked') {
          renderLikedView();
        }
      });
  }

  playerLikeBtn.addEventListener('click', () => {
    if (state.currentTrack) {
      toggleLike(state.currentTrack.id);
    }
  });

  // Synced Lyrics
  function parseLrc(lrcText) {
    if (!lrcText) return [];
    const lines = lrcText.split('\n');
    const result = [];
    const timeRegex = /\[(\d{2}):(\d{2})\.(\d{2,3})\](.*)/;
    lines.forEach(line => {
      const match = line.match(timeRegex);
      if (match) {
        const mins = parseInt(match[1], 10);
        const secs = parseInt(match[2], 10);
        const ms = parseFloat('0.' + match[3]);
        const time = mins * 60 + secs + ms;
        const text = match[4].trim();
        if (text) {
          result.push({ time, text });
        }
      }
    });
    return result;
  }

  function fetchLyrics(trackName, artistName) {
    lyricsSongTitle.textContent = `${trackName} – ${artistName}`;
    lyricsContainer.innerHTML = '<div class="lyrics-placeholder">Loading synced lyrics...</div>';
    
    fetch(`/api/v1/lyrics?track=${encodeURIComponent(trackName)}&artist=${encodeURIComponent(artistName)}`)
      .then(r => r.json())
      .then(res => {
        if (res.syncedLyrics) {
          state.lyrics = parseLrc(res.syncedLyrics);
          renderLyricsLines();
        } else if (res.plainLyrics) {
          lyricsContainer.innerHTML = `<div style="white-space: pre-wrap; line-height: 1.8; color: #ddd;">${res.plainLyrics}</div>`;
          state.lyrics = [];
        } else {
          lyricsContainer.innerHTML = '<div class="lyrics-placeholder">No lyrics available for this track.</div>';
          state.lyrics = [];
        }
      })
      .catch(() => {
        lyricsContainer.innerHTML = '<div class="lyrics-placeholder">Could not load lyrics.</div>';
      });
  }

  function renderLyricsLines() {
    lyricsContainer.innerHTML = '';
    state.lyrics.forEach((item, idx) => {
      const lineEl = document.createElement('div');
      lineEl.className = 'lyrics-line';
      lineEl.textContent = item.text;
      lineEl.id = `lyric-${idx}`;
      lineEl.addEventListener('click', () => {
        audio.currentTime = item.time;
        playAudio();
      });
      lyricsContainer.appendChild(lineEl);
    });
  }

  function updateSyncedLyrics(currentTime) {
    if (!state.lyrics || state.lyrics.length === 0) return;
    let activeIdx = -1;
    for (let i = 0; i < state.lyrics.length; i++) {
      if (currentTime >= state.lyrics[i].time) {
        activeIdx = i;
      } else {
        break;
      }
    }

    if (activeIdx !== state.activeLyricIndex) {
      if (state.activeLyricIndex !== -1) {
        const prev = document.getElementById(`lyric-${state.activeLyricIndex}`);
        if (prev) prev.classList.remove('active');
      }
      state.activeLyricIndex = activeIdx;
      if (activeIdx !== -1) {
        const curr = document.getElementById(`lyric-${activeIdx}`);
        if (curr) {
          curr.classList.add('active');
          curr.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    }
  }

  toggleLyricsBtn.addEventListener('click', () => {
    lyricsDrawer.classList.toggle('closed');
    toggleLyricsBtn.classList.toggle('active', !lyricsDrawer.classList.contains('closed'));
    if (!queueDrawer.classList.contains('closed')) {
      queueDrawer.classList.add('closed');
      toggleQueueBtn.classList.remove('active');
    }
  });

  closeLyricsBtn.addEventListener('click', () => {
    lyricsDrawer.classList.add('closed');
    toggleLyricsBtn.classList.remove('active');
  });

  toggleQueueBtn.addEventListener('click', () => {
    queueDrawer.classList.toggle('closed');
    toggleQueueBtn.classList.toggle('active', !queueDrawer.classList.contains('closed'));
    if (!lyricsDrawer.classList.contains('closed')) {
      lyricsDrawer.classList.add('closed');
      toggleLyricsBtn.classList.remove('active');
    }
    renderQueue();
  });

  closeQueueBtn.addEventListener('click', () => {
    queueDrawer.classList.add('closed');
    toggleQueueBtn.classList.remove('active');
  });

  function renderQueue() {
    queueListContainer.innerHTML = '';
    if (state.queue.length === 0) {
      queueListContainer.innerHTML = '<div style="color: var(--text-sub); text-align: center; margin-top: 30px;">Queue is empty</div>';
      return;
    }
    state.queue.forEach((track, idx) => {
      const item = document.createElement('div');
      item.className = `queue-item ${idx === state.queueIndex ? 'current' : ''}`;
      const img = track.image || track.album?.image || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=100';
      const artist = (track.artists && track.artists.length) ? track.artists.map(a => a.name).join(', ') : '';
      item.innerHTML = `
        <img src="${img}" class="queue-thumb" alt="">
        <div class="queue-meta">
          <div class="queue-title">${track.name}</div>
          <div class="queue-artist">${artist}</div>
        </div>
      `;
      item.addEventListener('click', () => {
        state.queueIndex = idx;
        loadTrack(state.queue[idx], true);
      });
      queueListContainer.appendChild(item);
    });
  }

  playPauseBtn.addEventListener('click', togglePlay);
  prevBtn.addEventListener('click', prevTrack);
  nextBtn.addEventListener('click', nextTrack);

  // --- Views ---

  // 1. Discover View
  function renderDiscoverView() {
    state.currentView = 'discover';
    const hour = new Date().getHours();
    const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

    contentArea.innerHTML = `
      <!-- Mobile Category Chips (AuraMusic / Android Style) -->
      <div class="mobile-filter-chips">
        <button class="filter-chip active" data-filter="all">All</button>
        <button class="filter-chip" data-filter="Romantic">Romantic</button>
        <button class="filter-chip" data-filter="Midnight Drive">Midnight Drive</button>
        <button class="filter-chip" data-filter="Punjabi">Punjabi</button>
        <button class="filter-chip" data-filter="Arijit Singh">Arijit Singh</button>
        <button class="filter-chip" data-filter="Chill">Chillout</button>
        <button class="filter-chip" data-filter="Party">Party</button>
      </div>

      <!-- Quick Access Greeting Header & 2-Col Grid (Android Base) -->
      <div class="mobile-greeting-section">
        <h2 class="mobile-greeting-title">${greeting}</h2>
        <div class="mobile-quick-grid">
          <div class="quick-card" id="quick-liked-card">
            <div class="quick-card-thumb-liked">
              <svg viewBox="0 0 24 24" fill="white" width="20" height="20">
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
              </svg>
            </div>
            <div class="quick-card-meta">
              <div class="quick-card-title">Liked Songs</div>
              <div class="quick-card-sub">${state.likedIds.size} songs</div>
            </div>
          </div>

          <div class="quick-card" id="quick-hits-card">
            <div class="quick-card-thumb-hits">
              <svg viewBox="0 0 24 24" fill="white" width="20" height="20">
                <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/>
              </svg>
            </div>
            <div class="quick-card-meta">
              <div class="quick-card-title">Top Music 2026</div>
              <div class="quick-card-sub">Trending now</div>
            </div>
          </div>
        </div>
      </div>

      <section class="hero-banner">
        <div class="hero-text">
          <h1>Listen to music for free</h1>
          <p>Find and listen to millions of songs, albums and artists, completely free with no audio ads on Non Stop Music.</p>
        </div>
        <div class="hero-cta">
          <button class="btn-primary" id="hero-play-all-btn">▶ Play Top Hits</button>
        </div>
      </section>
      <div id="channels-container"></div>
    `;

    // Chip click listeners
    contentArea.querySelectorAll('.filter-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const query = chip.dataset.filter;
        if (query === 'all') {
          renderDiscoverView();
        } else {
          setActiveNav('search');
          topSearchInput.value = query;
          performSearch(query);
        }
      });
    });

    const quickLiked = document.getElementById('quick-liked-card');
    if (quickLiked) {
      quickLiked.addEventListener('click', () => {
        setActiveNav('liked');
        renderLikedView();
      });
    }

    const quickHits = document.getElementById('quick-hits-card');
    if (quickHits) {
      quickHits.addEventListener('click', () => {
        if (state.allTracks.length > 0) setQueue(state.allTracks, 0);
      });
    }

    document.getElementById('hero-play-all-btn').addEventListener('click', () => {
      if (state.allTracks.length > 0) {
        setQueue(state.allTracks, 0);
      }
    });

    const channelsContainer = document.getElementById('channels-container');

    state.channels.forEach(channel => {
      if (!channel.items || channel.items.length === 0) return;

      const sec = document.createElement('section');
      sec.className = 'channel-section';

      const isTrackList = channel.name.includes('Popular Tracks') || channel.name.includes("Today's Top Hits");

      if (isTrackList) {
        sec.innerHTML = `
          <div class="channel-header">
            <h2 class="channel-title">${channel.name}</h2>
          </div>
          <table class="track-table">
            <thead>
              <tr>
                <th style="width: 40px">#</th>
                <th>TITLE</th>
                <th>ALBUM</th>
                <th>DURATION</th>
                <th style="text-align: right">ACTION</th>
              </tr>
            </thead>
            <tbody id="track-table-body-${channel.id}"></tbody>
          </table>
        `;
        channelsContainer.appendChild(sec);

        const tbody = document.getElementById(`track-table-body-${channel.id}`);
        const tracksOnly = channel.items.filter(i => i.model_type === 'track');
        tracksOnly.forEach((track, idx) => {
          const tr = document.createElement('tr');
          tr.className = `track-row ${state.currentTrack && state.currentTrack.id === track.id ? 'active' : ''}`;
          tr.id = `track-row-${track.id}`;
          const img = track.image || track.album?.image || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=100';
          const artist = (track.artists && track.artists.length) ? track.artists.map(a => a.name).join(', ') : 'Artist';
          const album = track.album?.name || 'Single';
          const duration = formatTime(track.duration || 180);
          const isLiked = state.likedIds.has(Number(track.id));

          tr.innerHTML = `
            <td class="track-cell-num">${idx + 1}</td>
            <td>
              <div class="track-cell-main">
                <img src="${img}" class="track-thumb" alt="" onerror="this.src='https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=100'">
                <div>
                  <div class="track-cell-title">${track.name}</div>
                  <div class="track-cell-artist">${artist}</div>
                </div>
              </div>
            </td>
            <td class="track-cell-album">${album}</td>
            <td>${duration}</td>
            <td class="track-cell-action">
              <button class="btn-icon-subtle ${isLiked ? 'liked' : ''}" data-like="${track.id}">♥</button>
            </td>
          `;

          tr.addEventListener('click', (e) => {
            if (e.target.dataset.like) return;
            setQueue(tracksOnly, idx);
          });

          const likeBtn = tr.querySelector('[data-like]');
          likeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleLike(track.id);
            likeBtn.classList.toggle('liked');
          });

          tbody.appendChild(tr);
        });

      } else {
        sec.innerHTML = `
          <div class="channel-header">
            <h2 class="channel-title">${channel.name}</h2>
          </div>
          <div class="channel-grid" id="grid-${channel.id}"></div>
        `;
        channelsContainer.appendChild(sec);

        const grid = document.getElementById(`grid-${channel.id}`);
        channel.items.slice(0, 10).forEach(item => {
          const card = document.createElement('div');
          card.className = 'media-card';

          const isArtist = item.model_type === 'artist';
          const isGenre = item.model_type === 'genre';
          const img = item.image || item.album?.image || (isGenre ? 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300' : 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=300');
          const title = item.name || item.title || 'Music';
          const subtitle = (item.artists && item.artists.length) ? item.artists.map(a => a.name).join(', ') : (item.model_type || 'Freefy');

          card.innerHTML = `
            <div class="card-img-wrapper">
              <img src="${img}" class="card-img ${isArtist ? 'artist-circle' : ''}" alt="${title}" onerror="this.src='https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300'">
              <button class="card-play-btn" title="Play">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
                  <path d="M8 5v14l11-7z"/>
                </svg>
              </button>
            </div>
            <div class="card-title">${title}</div>
            <div class="card-subtitle">${subtitle}</div>
          `;

          card.addEventListener('mouseenter', () => {
            extractColorFromImage(img);
          });

          card.addEventListener('click', () => {
            if (item.model_type === 'track') {
              setQueue([item], 0);
            } else if (item.model_type === 'artist') {
              // Search for this artist's tracks
              topSearchInput.value = item.name;
              setActiveNav('search');
              renderSearchView(item.name);
            } else {
              setQueue(state.allTracks.slice(0, 15), 0);
            }
          });

          grid.appendChild(card);
        });
      }
    });
  }

  // --- Recent Searches Manager ---
  const RECENT_SEARCHES_KEY = 'nonstop_recent_searches';
  const DEFAULT_RECENT = ['Kesariya', 'Arijit Singh', 'Taylor Swift', 'Karan Aujla', 'Diljit Dosanjh', 'Eminem', 'Lo-Fi Chill'];

  function getRecentSearches() {
    try {
      const val = localStorage.getItem(RECENT_SEARCHES_KEY);
      if (val) {
        const arr = JSON.parse(val);
        if (Array.isArray(arr) && arr.length > 0) return arr;
      }
    } catch (e) {}
    return [...DEFAULT_RECENT];
  }

  function saveRecentSearch(q) {
    if (!q) return;
    const clean = q.trim();
    if (!clean) return;
    let list = getRecentSearches();
    list = [clean, ...list.filter(item => item.toLowerCase() !== clean.toLowerCase())].slice(0, 15);
    try {
      localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(list));
    } catch (e) {}
  }

  function removeRecentSearch(q) {
    let list = getRecentSearches().filter(item => item.toLowerCase() !== q.toLowerCase());
    try {
      localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(list));
    } catch (e) {}
    renderRecentSearchesContainer();
  }

  function clearAllRecentSearches() {
    try {
      localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify([]));
    } catch (e) {}
    renderRecentSearchesContainer();
  }

  // Curated A to Z Genres & Categories
  const BROWSE_CATEGORIES = [
    { title: 'Bollywood Hits', subtitle: 'Arijit, Pritam, Shreya', query: 'Bollywood hits', color: 'linear-gradient(135deg, #fe4559 0%, #ff758c 100%)', icon: '🎬' },
    { title: 'Punjabi Pop', subtitle: 'Karan Aujla, Diljit, AP', query: 'Punjabi hits', color: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)', icon: '🔥' },
    { title: 'Romantic Melodies', subtitle: 'Love songs & duets', query: 'romantic hindi', color: 'linear-gradient(135deg, #ec4899 0%, #be185d 100%)', icon: '💖' },
    { title: 'Lo-Fi & Chill', subtitle: 'Focus & midnight study', query: 'lo-fi beats', color: 'linear-gradient(135deg, #6366f1 0%, #4338ca 100%)', icon: '☕' },
    { title: 'Global Pop & Hits', subtitle: 'Taylor Swift, The Weeknd', query: 'pop hits', color: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)', icon: '🌍' },
    { title: 'Hip-Hop & Rap', subtitle: 'Eminem, Drake, Kendrick', query: 'hip hop', color: 'linear-gradient(135deg, #10b981 0%, #047857 100%)', icon: '🎤' },
    { title: 'Party & Dance', subtitle: 'Club & EDM bangers', query: 'party songs', color: 'linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)', icon: '🎉' },
    { title: 'Midnight Drive', subtitle: 'Smooth late-night beats', query: 'night drive music', color: 'linear-gradient(135deg, #14b8a6 0%, #0f766e 100%)', icon: '🚗' },
    { title: 'Workout & Gym Hype', subtitle: 'High-energy motivation', query: 'gym workout songs', color: 'linear-gradient(135deg, #ef4444 0%, #b91c1c 100%)', icon: '⚡' },
    { title: 'Bhakti & Devotional', subtitle: 'Peaceful spiritual mantras', query: 'devotional songs', color: 'linear-gradient(135deg, #eab308 0%, #ca8a04 100%)', icon: '🕉️' },
    { title: 'Indie & Acoustic', subtitle: 'Raw vocals & acoustic chords', query: 'indie acoustic', color: 'linear-gradient(135deg, #a855f7 0%, #7e22ce 100%)', icon: '🎸' },
    { title: '90s Golden Classics', subtitle: 'Nostalgic evergreen hits', query: '90s hindi hits', color: 'linear-gradient(135deg, #06b6d4 0%, #0e7490 100%)', icon: '📻' }
  ];

  function renderRecentSearchesContainer() {
    const container = document.getElementById('recent-searches-box');
    if (!container) return;
    const list = getRecentSearches();

    if (list.length === 0) {
      container.innerHTML = `
        <div class="recent-searches-header">
          <h3 class="recent-searches-title">Recent searches</h3>
        </div>
        <p style="color: var(--text-sub); font-size: 0.85rem;">No recent searches yet. Search any artist or song above!</p>
      `;
      return;
    }

    container.innerHTML = `
      <div class="recent-searches-header">
        <h3 class="recent-searches-title">Recent searches</h3>
        <button class="recent-clear-btn" id="recent-clear-all-btn">Clear all</button>
      </div>
      <div class="recent-chips-container" id="recent-chips-list"></div>
    `;

    document.getElementById('recent-clear-all-btn')?.addEventListener('click', clearAllRecentSearches);

    const chipsList = document.getElementById('recent-chips-list');
    list.forEach(q => {
      const chip = document.createElement('div');
      chip.className = 'recent-chip';
      chip.innerHTML = `
        <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" style="opacity: 0.6; flex-shrink: 0;">
          <path d="M13 3c-4.97 0-9 4.03-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42C8.27 19.99 10.51 21 13 21c4.97 0 9-4.03 9-9s-4.03-9-9-9zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z"/>
        </svg>
        <span>${q}</span>
        <button class="recent-chip-remove" title="Remove">&times;</button>
      `;

      chip.querySelector('span').addEventListener('click', () => {
        topSearchInput.value = q;
        clearSearchBtn.classList.remove('hidden');
        performSearch(q);
      });

      chip.querySelector('svg').addEventListener('click', () => {
        topSearchInput.value = q;
        clearSearchBtn.classList.remove('hidden');
        performSearch(q);
      });

      chip.querySelector('.recent-chip-remove').addEventListener('click', (e) => {
        e.stopPropagation();
        removeRecentSearch(q);
      });

      chipsList.appendChild(chip);
    });
  }

  // 2. Search View with Live Global API + Recent Searches + Categories
  function renderSearchView(query = '') {
    state.currentView = 'search';
    setActiveNav('search');

    if (!query) {
      contentArea.innerHTML = `
        <div style="margin-bottom: 28px;">
          <h1 style="font-size: 2rem; font-weight: 800; margin-bottom: 8px;">Search</h1>
          <p style="color: var(--text-muted);">Search any song, artist, album, or genre worldwide with full lossless audio.</p>
        </div>

        <!-- Recent Searches Section -->
        <div class="recent-searches-section" id="recent-searches-box"></div>

        <!-- Browse All Categories (A to Z) -->
        <div style="margin-top: 36px;">
          <h2 style="font-size: 1.35rem; font-weight: 700; color: #ffffff; margin-bottom: 16px;">Browse all categories (A to Z)</h2>
          <div class="browse-categories-grid" id="browse-categories-container"></div>
        </div>
      `;

      renderRecentSearchesContainer();

      const catContainer = document.getElementById('browse-categories-container');
      BROWSE_CATEGORIES.forEach(cat => {
        const card = document.createElement('div');
        card.className = 'category-card';
        card.style.background = cat.color;
        card.innerHTML = `
          <div class="category-card-title">${cat.title}</div>
          <div class="category-card-subtitle">${cat.subtitle}</div>
          <div class="category-card-icon">${cat.icon}</div>
        `;
        card.addEventListener('click', () => {
          topSearchInput.value = cat.query;
          clearSearchBtn.classList.remove('hidden');
          saveRecentSearch(cat.title);
          performSearch(cat.query);
        });
        catContainer.appendChild(card);
      });
    } else {
      contentArea.innerHTML = `
        <div style="margin-bottom: 24px;">
          <h1 style="font-size: 2rem; font-weight: 800; margin-bottom: 8px;">Search</h1>
          <p style="color: var(--text-muted);">Results for <strong style="color: #fff;">"${query}"</strong></p>
        </div>
        <div id="search-results-container"></div>
      `;
      performSearch(query);
    }
  }

  function performSearch(query) {
    if (!query) {
      renderSearchView('');
      return;
    }

    saveRecentSearch(query);

    const resultsContainer = document.getElementById('search-results-container');
    if (!resultsContainer) {
      renderSearchView(query);
      return;
    }

    resultsContainer.innerHTML = '<div style="color: var(--text-muted); text-align: center; margin-top: 50px; font-size: 1.1rem;"><div class="auth-spinner" style="margin: 0 auto 12px; width: 28px; height: 28px; border-width: 3px;"></div>Searching full 320kbps catalog...</div>';

    fetch(`/api/v1/search?q=${encodeURIComponent(query)}`)
      .then(r => r.json())
      .then(data => {
        if (!data.tracks.length && !data.artists.length && !data.albums.length) {
          resultsContainer.innerHTML = `
            <div style="color: var(--text-muted); text-align: center; margin-top: 60px;">
              <p style="font-size: 1.2rem; margin-bottom: 8px;">No results found for "${query}"</p>
              <p style="font-size: 0.9rem; color: var(--text-sub);">Please check spelling or try searching for another artist or song.</p>
            </div>
          `;
          return;
        }

        const topTrack = data.tracks[0];

        resultsContainer.innerHTML = `
          ${topTrack ? `
            <!-- Top Result Spotlight -->
            <div style="margin-bottom: 24px;">
              <h2 style="font-size: 1.35rem; font-weight: 700; color: #ffffff; margin-bottom: 14px;">Top result</h2>
              <div class="top-result-card" id="top-result-banner">
                <img src="${topTrack.image || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=200'}" class="top-result-thumb" alt="">
                <div class="top-result-info">
                  <div class="top-result-tag">
                    <span class="pulse-dot" style="width: 6px; height: 6px;"></span>
                    <span>320 KBPS LOSSLESS AUDIO</span>
                  </div>
                  <div class="top-result-title">${topTrack.name}</div>
                  <div class="top-result-artist">${topTrack.artists?.map(a => a.name).join(', ') || 'Artist'} • ${topTrack.album?.name || 'Single'}</div>
                </div>
                <button class="top-result-play-btn" title="Play Now">
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="white">
                    <path d="M8 5v14l11-7z"/>
                  </svg>
                </button>
              </div>
            </div>
          ` : ''}

          ${data.tracks.length > 0 ? `
            <section class="channel-section">
              <div class="channel-header">
                <h2 class="channel-title">Songs (${data.tracks.length})</h2>
                <button class="btn-primary" id="play-all-search-btn" style="padding: 6px 18px; font-size: 0.82rem;">▶ Play All</button>
              </div>
              <table class="track-table">
                <thead>
                  <tr>
                    <th style="width: 40px">#</th>
                    <th>TITLE</th>
                    <th>ALBUM</th>
                    <th>DURATION</th>
                    <th style="text-align: right">ACTION</th>
                  </tr>
                </thead>
                <tbody id="search-tracks-tbody"></tbody>
              </table>
            </section>
          ` : ''}

          ${data.artists.length > 0 ? `
            <section class="channel-section" style="margin-top: 32px;">
              <h2 class="channel-title">Artists</h2>
              <div class="channel-grid" id="search-artists-grid"></div>
            </section>
          ` : ''}

          ${data.albums.length > 0 ? `
            <section class="channel-section" style="margin-top: 32px;">
              <h2 class="channel-title">Albums</h2>
              <div class="channel-grid" id="search-albums-grid"></div>
            </section>
          ` : ''}
        `;

        if (topTrack) {
          document.getElementById('top-result-banner')?.addEventListener('click', () => {
            setQueue(data.tracks, 0);
          });
        }

        if (data.tracks.length > 0) {
          const tbody = document.getElementById('search-tracks-tbody');
          data.tracks.forEach((track, idx) => {
            const tr = document.createElement('tr');
            tr.className = `track-row ${state.currentTrack && state.currentTrack.id === track.id ? 'active' : ''}`;
            const img = track.image || track.album?.image || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=100';
            const artist = (track.artists && track.artists.length) ? track.artists.map(a => a.name).join(', ') : 'Artist';
            const isLiked = state.likedIds.has(Number(track.id)) || state.likedIds.has(String(track.id));
            tr.innerHTML = `
              <td class="track-cell-num">${idx + 1}</td>
              <td>
                <div class="track-cell-main">
                  <img src="${img}" class="track-thumb" alt="">
                  <div>
                    <div class="track-cell-title">${track.name}</div>
                    <div class="track-cell-artist">${artist}</div>
                  </div>
                </div>
              </td>
              <td class="track-cell-album">${track.album?.name || 'Single'}</td>
              <td>${formatTime(track.duration || 210)}</td>
              <td class="track-cell-action">
                <button class="btn-icon-subtle ${isLiked ? 'liked' : ''}" data-like="${track.id}">♥</button>
              </td>
            `;

            tr.addEventListener('click', (e) => {
              if (e.target.dataset.like) return;
              setQueue(data.tracks, idx);
            });

            const likeBtn = tr.querySelector('[data-like]');
            likeBtn.addEventListener('click', (e) => {
              e.stopPropagation();
              toggleLike(track.id);
              likeBtn.classList.toggle('liked');
            });

            tbody.appendChild(tr);
          });

          document.getElementById('play-all-search-btn')?.addEventListener('click', () => {
            setQueue(data.tracks, 0);
          });
        }

        if (data.artists.length > 0) {
          const grid = document.getElementById('search-artists-grid');
          data.artists.forEach(artist => {
            const card = document.createElement('div');
            card.className = 'media-card';
            card.innerHTML = `
              <div class="card-img-wrapper">
                <img src="${artist.image || 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=300'}" class="card-img artist-circle" alt="">
              </div>
              <div class="card-title">${artist.name}</div>
              <div class="card-subtitle">Artist</div>
            `;
            card.addEventListener('click', () => {
              topSearchInput.value = artist.name;
              clearSearchBtn.classList.remove('hidden');
              saveRecentSearch(artist.name);
              performSearch(artist.name);
            });
            grid.appendChild(card);
          });
        }

        if (data.albums.length > 0) {
          const grid = document.getElementById('search-albums-grid');
          data.albums.forEach(album => {
            const card = document.createElement('div');
            card.className = 'media-card';
            card.innerHTML = `
              <div class="card-img-wrapper">
                <img src="${album.image || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300'}" class="card-img" alt="">
                <button class="card-play-btn">▶</button>
              </div>
              <div class="card-title">${album.name}</div>
              <div class="card-subtitle">${album.artists?.[0]?.name || 'Album'}</div>
            `;
            card.addEventListener('click', () => {
              topSearchInput.value = album.name;
              clearSearchBtn.classList.remove('hidden');
              saveRecentSearch(album.name);
              performSearch(album.name);
            });
            grid.appendChild(card);
          });
        }
      });
  }

  // 3. Liked Songs View
  function renderLikedView() {
    state.currentView = 'liked';
    fetch('/api/v1/likes')
      .then(r => r.json())
      .then(res => {
        const tracks = res.tracks || [];
        contentArea.innerHTML = `
          <div class="playlist-hero">
            <img src="https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=400" class="playlist-cover-large" alt="Liked Songs">
            <div class="playlist-info">
              <h4>PLAYLIST</h4>
              <h1>Liked Songs</h1>
              <p style="color: var(--text-muted);">${tracks.length} songs saved to your library</p>
              <div class="playlist-meta-row">
                <button class="btn-primary" id="play-liked-btn" ${tracks.length === 0 ? 'disabled' : ''}>
                  ▶ Play Liked Songs
                </button>
              </div>
            </div>
          </div>

          ${tracks.length > 0 ? `
            <table class="track-table">
              <thead>
                <tr>
                  <th style="width: 40px">#</th>
                  <th>TITLE</th>
                  <th>ALBUM</th>
                  <th>DURATION</th>
                  <th style="text-align: right">ACTION</th>
                </tr>
              </thead>
              <tbody id="liked-table-body"></tbody>
            </table>
          ` : '<div style="color: var(--text-sub); text-align: center; margin-top: 40px;">No liked songs yet. Click the ♥ icon on any song to add it!</div>'}
        `;

        if (tracks.length > 0) {
          const tbody = document.getElementById('liked-table-body');
          tracks.forEach((track, idx) => {
            const tr = document.createElement('tr');
            tr.className = 'track-row';
            const img = track.image || track.album?.image || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=100';
            const artist = (track.artists && track.artists.length) ? track.artists.map(a => a.name).join(', ') : 'Artist';
            tr.innerHTML = `
              <td class="track-cell-num">${idx + 1}</td>
              <td>
                <div class="track-cell-main">
                  <img src="${img}" class="track-thumb" alt="">
                  <div>
                    <div class="track-cell-title">${track.name}</div>
                    <div class="track-cell-artist">${artist}</div>
                  </div>
                </div>
              </td>
              <td class="track-cell-album">${track.album?.name || 'Single'}</td>
              <td>${formatTime(track.duration || 180)}</td>
              <td class="track-cell-action">
                <button class="btn-icon-subtle liked" data-like="${track.id}">♥</button>
              </td>
            `;
            tr.addEventListener('click', (e) => {
              if (e.target.dataset.like) return;
              setQueue(tracks, idx);
            });
            const likeBtn = tr.querySelector('[data-like]');
            likeBtn.addEventListener('click', (e) => {
              e.stopPropagation();
              toggleLike(track.id);
            });
            tbody.appendChild(tr);
          });

          document.getElementById('play-liked-btn')?.addEventListener('click', () => {
            setQueue(tracks, 0);
          });
        }
      });
  }

  // 4. Radio View
  function renderRadioView() {
    state.currentView = 'radio';
    contentArea.innerHTML = `
      <div style="margin-bottom: 28px;">
        <h1 style="font-size: 2rem; font-weight: 800; margin-bottom: 8px;">Radio Stations</h1>
        <p style="color: var(--text-muted);">Endless streaming radio stations based on your favorite artists and genres.</p>
      </div>
      <div class="channel-grid">
        ${[
          { name: 'Pop Hits Radio', desc: 'Non-stop top chart music', img: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300', query: 'pop hits' },
          { name: 'Hip-Hop Vibes Radio', desc: 'Drake, Future, Kendrick & more', img: 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=300', query: 'hip hop' },
          { name: 'Chillout & Ambient Radio', desc: 'Focus, relax, and code', img: 'https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=300', query: 'chillout' },
          { name: 'Bollywood Hits Radio', desc: 'Arijit, Pritam, Shreya & more', img: 'https://images.unsplash.com/photo-1498038432885-c6f3f1b912ee?w=300', query: 'arijit singh' }
        ].map(r => `
          <div class="media-card" onclick="window.playRadioStation('${r.query}')">
            <div class="card-img-wrapper">
              <img src="${r.img}" class="card-img" alt="">
              <button class="card-play-btn">▶</button>
            </div>
            <div class="card-title">${r.name}</div>
            <div class="card-subtitle">${r.desc}</div>
          </div>
        `).join('')}
      </div>
    `;
  }

  window.playRadioStation = function (query) {
    fetch(`/api/v1/search?q=${encodeURIComponent(query)}`)
      .then(r => r.json())
      .then(data => {
        if (data.tracks && data.tracks.length > 0) {
          state.isShuffle = true;
          shuffleBtn.classList.add('active');
          setQueue(data.tracks, 0);
        }
      });
  };

  // 5. Podcasts View
  function renderPodcastsView() {
    state.currentView = 'podcasts';
    contentArea.innerHTML = `
      <div style="margin-bottom: 28px;">
        <h1 style="font-size: 2rem; font-weight: 800; margin-bottom: 8px;">Podcasts</h1>
        <p style="color: var(--text-muted);">Explore trending talk shows, tech, comedy, and audio stories.</p>
      </div>
      <div class="channel-grid">
        ${[
          { name: 'Tech Talk Daily', host: 'AI & Engineering', img: 'https://images.unsplash.com/photo-1590602847861-f357a9332bbc?w=300' },
          { name: 'Music Makers Podcast', host: 'Interviews with producers', img: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300' },
          { name: 'Mindset & Motivation', host: 'Daily inspiration', img: 'https://images.unsplash.com/photo-1506126613408-eca07ce68773?w=300' }
        ].map(p => `
          <div class="media-card" onclick="window.playRadioStation('podcast')">
            <div class="card-img-wrapper">
              <img src="${p.img}" class="card-img" alt="">
              <button class="card-play-btn">▶</button>
            </div>
            <div class="card-title">${p.name}</div>
            <div class="card-subtitle">${p.host}</div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function updateActiveRow() {
    if (!state.currentTrack) return;
    document.querySelectorAll('.track-row').forEach(row => row.classList.remove('active'));
    const activeRow = document.getElementById(`track-row-${state.currentTrack.id}`);
    if (activeRow) activeRow.classList.add('active');
  }

  // --- Search Input Listener (Debounce + Enter key) ---
  let searchTimeout = null;
  topSearchInput.addEventListener('input', (e) => {
    const val = e.target.value.trim();
    clearSearchBtn.classList.toggle('hidden', val.length === 0);
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => {
      if (val.length > 0) {
        if (state.currentView !== 'search') {
          setActiveNav('search');
          renderSearchView(val);
        } else {
          performSearch(val);
        }
      } else if (state.currentView === 'search') {
        renderSearchView('');
      }
    }, 250);
  });

  topSearchInput.addEventListener('focus', () => {
    if (state.currentView !== 'search') {
      setActiveNav('search');
      renderSearchView(topSearchInput.value.trim());
    }
  });

  topSearchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      clearTimeout(searchTimeout);
      const val = topSearchInput.value.trim();
      if (val) {
        setActiveNav('search');
        performSearch(val);
      }
    }
  });

  clearSearchBtn.addEventListener('click', () => {
    topSearchInput.value = '';
    clearSearchBtn.classList.add('hidden');
    setActiveNav('search');
    renderSearchView('');
  });

  function setActiveNav(viewName) {
    document.querySelectorAll('.nav-item, .mobile-nav-item').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });
  }

  document.querySelectorAll('.nav-item, .mobile-nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const view = btn.dataset.view;
      setActiveNav(view);
      if (view === 'discover') renderDiscoverView();
      else if (view === 'search') renderSearchView(topSearchInput.value.trim());
      else if (view === 'liked') renderLikedView();
      else if (view === 'radio') renderRadioView();
      else if (view === 'podcasts') renderPodcastsView();
    });
  });

  const mobileBrandTitle = document.getElementById('mobile-brand-title');
  if (mobileBrandTitle) {
    mobileBrandTitle.addEventListener('click', () => {
      setActiveNav('discover');
      renderDiscoverView();
    });
  }

  brandLogoBtn.addEventListener('click', (e) => {
    e.preventDefault();
    setActiveNav('discover');
    renderDiscoverView();
  });

  createPlaylistBtn.addEventListener('click', () => {
    const name = prompt('Enter a name for your new playlist:');
    if (name) {
      fetch('/api/v1/playlists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name })
      })
        .then(r => r.json())
        .then(() => loadSidebarPlaylists());
    }
  });

  function loadSidebarPlaylists() {
    fetch('/api/v1/playlists')
      .then(r => r.json())
      .then(res => {
        state.userPlaylists = res.playlists || [];
        sidebarPlaylists.innerHTML = '';
        state.userPlaylists.forEach(pl => {
          const btn = document.createElement('button');
          btn.className = 'playlist-nav-item';
          btn.textContent = pl.name;
          btn.addEventListener('click', () => {
            if (pl.tracks && pl.tracks.length > 0) {
              setQueue(pl.tracks, 0);
            } else if (state.allTracks.length > 0) {
              setQueue(state.allTracks.slice(0, 5), 0);
            }
          });
          sidebarPlaylists.appendChild(btn);
        });
      });
  }

  // ==========================================================================
  // Non Stop Music - Authentication & OTP Client Controller
  // ==========================================================================
  const authState = {
    user: null,
    token: localStorage.getItem('nonstop_auth_token') || null,
    mode: 'login', // 'login' | 'register'
    stage: 'input', // 'input' | 'otp' | 'success'
    currentIdentifier: '',
    resendInterval: null,
    resendSeconds: 0,
    loading: false
  };

  // Auth Elements
  const authModal = document.getElementById('auth-modal');
  const authModalClose = document.getElementById('auth-modal-close');
  const authStageInput = document.getElementById('auth-stage-input');
  const authStageOtp = document.getElementById('auth-stage-otp');
  const authStageSuccess = document.getElementById('auth-stage-success');
  const authHeading = document.getElementById('auth-heading');
  const authSubheading = document.getElementById('auth-subheading');
  const authNameField = document.getElementById('auth-name-field');
  const authNameInput = document.getElementById('auth-name-input');
  const authIdentifierInput = document.getElementById('auth-identifier-input');
  const authTermsField = document.getElementById('auth-terms-field');
  const authTermsCheckbox = document.getElementById('auth-terms-checkbox');
  const authSubmitBtn = document.getElementById('auth-submit-btn');
  const authSubmitBtnText = document.getElementById('auth-submit-btn-text');
  const authSubmitSpinner = document.getElementById('auth-submit-spinner');
  const authAlertMessage = document.getElementById('auth-alert-message');
  const authFooterPrompt = document.getElementById('auth-footer-prompt');
  const authSwitchModeBtn = document.getElementById('auth-switch-mode-btn');

  const otpTargetDisplay = document.getElementById('otp-target-display');
  const otpAlertMessage = document.getElementById('otp-alert-message');
  const otpBoxes = Array.from(document.querySelectorAll('.otp-box'));
  const otpChangeIdBtn = document.getElementById('otp-change-id-btn');
  const otpTimerLabel = document.getElementById('otp-timer-label');
  const otpCountdown = document.getElementById('otp-countdown');
  const otpResendBtn = document.getElementById('otp-resend-btn');
  const otpVerifyBtn = document.getElementById('otp-verify-btn');
  const otpVerifyBtnText = document.getElementById('otp-verify-btn-text');
  const otpVerifySpinner = document.getElementById('otp-verify-spinner');

  const topbarLoginBtn = document.getElementById('topbar-login-btn');
  const topbarUserProfile = document.getElementById('topbar-user-profile');
  const userProfileToggle = document.getElementById('user-profile-toggle');
  const userAvatarText = document.getElementById('user-avatar-text');
  const userNameDisplay = document.getElementById('user-name-display');
  const profileDropdown = document.getElementById('profile-dropdown');
  const dropdownName = document.getElementById('dropdown-name');
  const dropdownId = document.getElementById('dropdown-id');
  const dropdownLogoutBtn = document.getElementById('dropdown-logout-btn');

  function setAlert(msg, type = 'error', target = 'auth') {
    const el = target === 'auth' ? authAlertMessage : otpAlertMessage;
    if (!el) return;
    if (!msg) {
      el.className = 'auth-alert hidden';
      el.textContent = '';
      return;
    }
    el.className = `auth-alert ${type}`;
    el.innerHTML = `
      <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" style="flex-shrink:0;">
        ${type === 'error' 
          ? '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/>'
          : '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>'
        }
      </svg>
      <span>${msg}</span>
    `;
  }

  function openAuthModal(mode = 'login') {
    authState.mode = mode;
    authState.stage = 'input';
    updateAuthModalView();
    setAlert('');
    setAlert('', 'error', 'otp');
    if (authModal) {
      authModal.classList.remove('hidden');
      setTimeout(() => authIdentifierInput?.focus(), 100);
    }
  }

  function closeAuthModal() {
    if (authModal) {
      authModal.classList.add('hidden');
    }
    if (authState.resendInterval) {
      clearInterval(authState.resendInterval);
      authState.resendInterval = null;
    }
  }

  function updateAuthModalView() {
    if (authState.stage === 'input') {
      authStageInput.classList.remove('hidden');
      authStageOtp.classList.add('hidden');
      authStageSuccess.classList.add('hidden');

      if (authState.mode === 'register') {
        authHeading.textContent = 'Create a new account';
        authSubheading.textContent = 'Sign up with your email or phone to get uninterrupted music.';
        authNameField.style.display = 'block';
        authTermsField.style.display = 'flex';
        authSubmitBtnText.textContent = 'Create Account';
        authFooterPrompt.textContent = 'Already have an account?';
        authSwitchModeBtn.textContent = 'Sign in.';
      } else {
        authHeading.textContent = 'Sign in to your account';
        authSubheading.textContent = 'Enter your email or phone number to receive a one-time verification code.';
        authNameField.style.display = 'none';
        authTermsField.style.display = 'none';
        authSubmitBtnText.textContent = 'Continue';
        authFooterPrompt.textContent = "Don't have an account?";
        authSwitchModeBtn.textContent = 'Sign up.';
      }
    } else if (authState.stage === 'otp') {
      authStageInput.classList.add('hidden');
      authStageOtp.classList.remove('hidden');
      authStageSuccess.classList.add('hidden');
      otpTargetDisplay.textContent = authState.currentIdentifier;
      otpBoxes.forEach(b => { b.value = ''; b.classList.remove('filled'); });
      setTimeout(() => otpBoxes[0]?.focus(), 150);
    } else if (authState.stage === 'success') {
      authStageInput.classList.add('hidden');
      authStageOtp.classList.add('hidden');
      authStageSuccess.classList.remove('hidden');
    }
  }

  function startResendTimer(seconds = 60) {
    if (authState.resendInterval) clearInterval(authState.resendInterval);
    authState.resendSeconds = seconds;
    otpTimerLabel.classList.remove('hidden');
    otpResendBtn.classList.add('hidden');
    otpCountdown.textContent = `${authState.resendSeconds}s`;

    authState.resendInterval = setInterval(() => {
      authState.resendSeconds--;
      if (authState.resendSeconds <= 0) {
        clearInterval(authState.resendInterval);
        authState.resendInterval = null;
        otpTimerLabel.classList.add('hidden');
        otpResendBtn.classList.remove('hidden');
      } else {
        otpCountdown.textContent = `${authState.resendSeconds}s`;
      }
    }, 1000);
  }

  async function handleRequestOtp() {
    const identifier = (authIdentifierInput.value || '').trim();
    if (!identifier) {
      setAlert('Please enter your email or phone number.');
      authIdentifierInput.focus();
      return;
    }

    if (authState.mode === 'register' && authTermsCheckbox && !authTermsCheckbox.checked) {
      setAlert('Please accept the Terms of Service to create an account.');
      return;
    }

    setAlert('');
    authSubmitBtn.disabled = true;
    authSubmitSpinner.classList.remove('hidden');
    authSubmitBtnText.textContent = 'Requesting OTP...';

    try {
      const res = await fetch('/api/v1/auth/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, mode: authState.mode })
      });
      const data = await res.json();

      if (!res.ok) {
        setAlert(data.error || 'Failed to request OTP. Please try again.');
        return;
      }

      authState.currentIdentifier = identifier;
      authState.stage = 'otp';
      updateAuthModalView();
      startResendTimer(data.resendCooldown || 60);
      setAlert(data.message || 'OTP sent successfully!', 'info', 'otp');

      if (data.debugOtp) {
        console.log(`%c[Non Stop Music] Verification OTP: ${data.debugOtp}`, 'background:#fe4559;color:#fff;font-weight:bold;padding:4px 8px;border-radius:4px;');
      }
    } catch (err) {
      setAlert('Network error while requesting OTP. Please check your connection.');
    } finally {
      authSubmitBtn.disabled = false;
      authSubmitSpinner.classList.add('hidden');
      authSubmitBtnText.textContent = authState.mode === 'register' ? 'Create Account' : 'Continue';
    }
  }

  async function handleVerifyOtp() {
    const code = otpBoxes.map(b => b.value.trim()).join('');
    if (code.length < 6) {
      setAlert('Please enter the complete 6-digit verification code.', 'error', 'otp');
      const firstEmpty = otpBoxes.find(b => !b.value.trim());
      if (firstEmpty) firstEmpty.focus();
      return;
    }

    setAlert('', 'error', 'otp');
    otpVerifyBtn.disabled = true;
    otpVerifySpinner.classList.remove('hidden');
    otpVerifyBtnText.textContent = 'Verifying...';

    try {
      const res = await fetch('/api/v1/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: authState.currentIdentifier, code })
      });
      const data = await res.json();

      if (!res.ok) {
        setAlert(data.error || 'Invalid OTP code. Please try again.', 'error', 'otp');
        otpBoxes.forEach(b => {
          b.classList.add('has-error');
          setTimeout(() => b.classList.remove('has-error'), 800);
        });
        return;
      }

      // Success!
      handleAuthSuccess(data.token, data.user);
    } catch (err) {
      setAlert('Network error during verification. Please try again.', 'error', 'otp');
    } finally {
      otpVerifyBtn.disabled = false;
      otpVerifySpinner.classList.add('hidden');
      otpVerifyBtnText.textContent = 'Verify & Continue';
    }
  }

  async function handleResendOtp() {
    otpResendBtn.disabled = true;
    try {
      const res = await fetch('/api/v1/auth/otp/resend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: authState.currentIdentifier })
      });
      const data = await res.json();
      if (!res.ok) {
        setAlert(data.error || 'Failed to resend code.', 'error', 'otp');
        return;
      }

      startResendTimer(data.resendCooldown || 60);
      setAlert(data.message || 'A fresh code was sent!', 'info', 'otp');
      if (data.debugOtp) {
        console.log(`%c[Non Stop Music] Resent OTP: ${data.debugOtp}`, 'background:#fe4559;color:#fff;font-weight:bold;padding:4px 8px;border-radius:4px;');
      }
    } catch (err) {
      setAlert('Failed to resend OTP.', 'error', 'otp');
    }
  }

  function handleAuthSuccess(token, user) {
    authState.token = token;
    authState.user = user;
    localStorage.setItem('nonstop_auth_token', token);
    localStorage.setItem('nonstop_user', JSON.stringify(user));

    authState.stage = 'success';
    updateAuthModalView();
    updateAuthUI();

    setTimeout(() => {
      closeAuthModal();
    }, 1500);
  }

  function updateAuthUI() {
    if (authState.user) {
      topbarLoginBtn?.classList.add('hidden');
      topbarUserProfile?.classList.remove('hidden');
      if (userNameDisplay) userNameDisplay.textContent = authState.user.name || 'Listener';
      if (userAvatarText) userAvatarText.textContent = (authState.user.name || 'U')[0].toUpperCase();
      if (dropdownName) dropdownName.textContent = authState.user.name || 'Listener';
      if (dropdownId) dropdownId.textContent = authState.user.identifier || '';
    } else {
      topbarLoginBtn?.classList.remove('hidden');
      topbarUserProfile?.classList.add('hidden');
      profileDropdown?.classList.add('hidden');
    }
  }

  async function checkSession() {
    const token = localStorage.getItem('nonstop_auth_token');
    if (!token) {
      updateAuthUI();
      return;
    }

    try {
      const res = await fetch('/api/v1/auth/session', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.authenticated && data.user) {
        authState.token = token;
        authState.user = data.user;
        updateAuthUI();
      } else {
        localStorage.removeItem('nonstop_auth_token');
        localStorage.removeItem('nonstop_user');
        authState.token = null;
        authState.user = null;
        updateAuthUI();
      }
    } catch (err) {
      console.warn('Failed to verify session token:', err);
    }
  }

  async function logout() {
    const token = authState.token;
    if (token) {
      try {
        await fetch('/api/v1/auth/logout', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ token })
        });
      } catch (e) {}
    }

    localStorage.removeItem('nonstop_auth_token');
    localStorage.removeItem('nonstop_user');
    authState.token = null;
    authState.user = null;
    updateAuthUI();
    if (profileDropdown) profileDropdown.classList.add('hidden');
  }

  function setupAuthEvents() {
    topbarLoginBtn?.addEventListener('click', () => openAuthModal('login'));
    
    userProfileToggle?.addEventListener('click', (e) => {
      e.stopPropagation();
      profileDropdown?.classList.toggle('hidden');
    });

    document.addEventListener('click', (e) => {
      if (!profileDropdown?.contains(e.target) && !userProfileToggle?.contains(e.target)) {
        profileDropdown?.classList.add('hidden');
      }
    });

    dropdownLogoutBtn?.addEventListener('click', logout);

    authModalClose?.addEventListener('click', closeAuthModal);
    authModal?.addEventListener('click', (e) => {
      if (e.target === authModal) closeAuthModal();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && authModal && !authModal.classList.contains('hidden')) {
        closeAuthModal();
      }
    });

    authSwitchModeBtn?.addEventListener('click', () => {
      authState.mode = authState.mode === 'login' ? 'register' : 'login';
      setAlert('');
      updateAuthModalView();
    });

    authSubmitBtn?.addEventListener('click', handleRequestOtp);
    authIdentifierInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleRequestOtp();
    });

    otpVerifyBtn?.addEventListener('click', handleVerifyOtp);
    otpResendBtn?.addEventListener('click', handleResendOtp);
    otpChangeIdBtn?.addEventListener('click', () => {
      authState.stage = 'input';
      updateAuthModalView();
      setAlert('');
    });

    otpBoxes.forEach((box, idx) => {
      box.addEventListener('input', (e) => {
        const val = e.target.value.replace(/[^0-9]/g, '');
        e.target.value = val ? val[val.length - 1] : '';
        if (e.target.value) {
          box.classList.add('filled');
          if (idx < otpBoxes.length - 1) {
            otpBoxes[idx + 1].focus();
          }
        } else {
          box.classList.remove('filled');
        }

        const fullCode = otpBoxes.map(b => b.value).join('');
        if (fullCode.length === 6) {
          handleVerifyOtp();
        }
      });

      box.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace') {
          if (!box.value && idx > 0) {
            otpBoxes[idx - 1].focus();
            otpBoxes[idx - 1].value = '';
            otpBoxes[idx - 1].classList.remove('filled');
          } else {
            box.value = '';
            box.classList.remove('filled');
          }
        } else if (e.key === 'ArrowLeft' && idx > 0) {
          otpBoxes[idx - 1].focus();
        } else if (e.key === 'ArrowRight' && idx < otpBoxes.length - 1) {
          otpBoxes[idx + 1].focus();
        } else if (e.key === 'Enter') {
          handleVerifyOtp();
        }
      });

      box.addEventListener('paste', (e) => {
        e.preventDefault();
        const pasteData = (e.clipboardData || window.clipboardData).getData('text').trim();
        const digits = pasteData.replace(/[^0-9]/g, '').slice(0, 6);
        if (digits.length > 0) {
          digits.split('').forEach((d, i) => {
            if (otpBoxes[i]) {
              otpBoxes[i].value = d;
              otpBoxes[i].classList.add('filled');
            }
          });
          const nextIdx = Math.min(digits.length, 5);
          otpBoxes[nextIdx].focus();
          if (digits.length === 6) {
            handleVerifyOtp();
          }
        }
      });
    });

    const checkHashRoute = () => {
      const hash = window.location.hash.toLowerCase();
      if (hash === '#login') {
        openAuthModal('login');
      } else if (hash === '#register' || hash === '#signup') {
        openAuthModal('register');
      }
    };
    window.addEventListener('hashchange', checkHashRoute);
    checkHashRoute();
  }

  // --- Initial Bootstrap ---
  function init() {
    setupAuthEvents();
    checkSession();

    fetch('/api/v1/channel/discover')
      .then(r => r.json())
      .then(data => {
        state.channels = data.channels || [];
        const tracks = [];
        state.channels.forEach(c => {
          (c.items || []).forEach(item => {
            if (item.model_type === 'track') tracks.push(item);
          });
        });
        state.allTracks = tracks;

        fetch('/api/v1/likes')
          .then(r => r.json())
          .then(likeData => {
            state.likedIds = new Set(likeData.likedIds || []);
            likedCountBadge.textContent = state.likedIds.size;
          });

        loadSidebarPlaylists();
        renderDiscoverView();

        if (state.allTracks.length > 0) {
          state.queue = [...state.allTracks];
          state.queueIndex = 0;
          loadTrack(state.allTracks[0], false);
        }
      })
      .catch(err => {
        console.error('Failed to load catalog:', err);
        contentArea.innerHTML = '<div style="color: red; padding: 20px;">Failed to connect to music server.</div>';
      });
  }

  init();
})();
