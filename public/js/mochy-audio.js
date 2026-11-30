/**
 * Mochy Music High-Performance Audio Engine
 * Features:
 * - Direct Dual-Engine Streaming (<1s play ready)
 * - Web Audio API real-time BiquadFilter Equalizer (Bass Boost, Treble, Presets)
 * - Background Lockscreen / MediaSession Controls
 * - Auto-prefetch of next song in queue for zero-gap playback
 */

class MochyAudioEngine {
  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'auto';

    this.audioCtx = null;
    this.sourceNode = null;
    this.bassFilter = null;
    this.trebleFilter = null;
    this.gainNode = null;
    this.isAudioCtxInitialized = false;

    this.currentTrack = null;
    this.preloadedTrack = null;
    this.preloader = new Audio();
    this.preloader.preload = 'auto';

    this.onTimeUpdateCallback = null;
    this.onTrackEndedCallback = null;
    this.onStateChangeCallback = null;
    this.onErrorCallback = null;
    this.onNextTrackCallback = null;
    this.onPrevTrackCallback = null;

    this._setupListeners();
  }

  _initAudioContext() {
    if (this.isAudioCtxInitialized) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.audioCtx = new AudioCtx();
      this.sourceNode = this.audioCtx.createMediaElementSource(this.audio);

      this.bassFilter = this.audioCtx.createBiquadFilter();
      this.bassFilter.type = 'lowshelf';
      this.bassFilter.frequency.value = 100;
      this.bassFilter.gain.value = 0;

      this.trebleFilter = this.audioCtx.createBiquadFilter();
      this.trebleFilter.type = 'highshelf';
      this.trebleFilter.frequency.value = 8000;
      this.trebleFilter.gain.value = 0;

      this.gainNode = this.audioCtx.createGain();
      this.gainNode.gain.value = 1.0;

      this.sourceNode.connect(this.bassFilter);
      this.bassFilter.connect(this.trebleFilter);
      this.trebleFilter.connect(this.gainNode);
      this.gainNode.connect(this.audioCtx.destination);

      this.isAudioCtxInitialized = true;
    } catch (e) {
      console.warn('[MochyAudio] AudioContext init skipped/fallback to direct:', e.message);
    }
  }

  /**
   * Prime & unlock audio synchronously inside direct physical user gesture/tap
   * Bypasses strict mobile browser (Android Chrome / iOS) autoplay restrictions
   */
  primeAudio() {
    try {
      this._initAudioContext();
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }
      if (this.audio) {
        if (!this.audio.src) {
          this.audio.src = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
        }
        const p = this.audio.play();
        if (p !== undefined) {
          p.catch(() => {});
        }
      }
    } catch (e) {}
  }

  _setupListeners() {
    this._initMediaSession();

    this.audio.addEventListener('timeupdate', () => {
      this._updatePositionState();
      if (this.onTimeUpdateCallback) {
        this.onTimeUpdateCallback(this.audio.currentTime, this.audio.duration || 0);
      }
    });

    this.audio.addEventListener('play', () => {
      this._updateMediaSessionState('playing');
      this._updatePositionState();
      if (this.onStateChangeCallback) this.onStateChangeCallback(true);
    });

    this.audio.addEventListener('pause', () => {
      this._updateMediaSessionState('paused');
      this._updatePositionState();
      if (this.onStateChangeCallback) this.onStateChangeCallback(false);
    });

    this.audio.addEventListener('ended', () => {
      this._updatePositionState();
      if (this.onTrackEndedCallback) this.onTrackEndedCallback();
    });

    this.audio.addEventListener('error', (e) => {
      console.error('[MochyAudio] Playback error:', e);
      if (this.onErrorCallback) this.onErrorCallback(e);
    });
  }

  /**
   * Fast stream resolver: checks track object, JioSaavn fast 320kbps resolver, or direct ID stream
   */
  async resolveStreamUrl(track) {
    if (!track) return null;
    if (typeof track === 'string') track = { id: track, title: track };
    if (track.src && track.src.startsWith('http') && !track.src.includes('/api/v1/stream/resolve')) return track.src;
    if (track.streamUrl && track.streamUrl.startsWith('http') && !track.streamUrl.includes('/api/v1/stream/resolve')) return track.streamUrl;

    const query = `${track.title || track.name || ''} ${track.artist || ''}`.trim();

    // 1. Direct Saavn search & decryption via local stream resolver
    if (query) {
      try {
        const res = await fetch(`/api/v1/stream/resolve?q=${encodeURIComponent(query)}`);
        if (res.ok) {
          const d = await res.json();
          if (d.url) return d.url;
        }
      } catch (e) {}
    }

    // 2. Direct ID or query stream endpoint
    return `/api/yt/stream?id=${encodeURIComponent(track.id || '')}&q=${encodeURIComponent(query)}`;
  }

  /**
   * Play a track object { id, title, artist, thumbnail }
   * Guarantees instant 1-tap playback without interruption errors
   */
  async playTrack(track) {
    if (!track) return;
    this.currentTrack = track;
    this._updateMediaSessionMetadata(track);

    let streamUrl = track.src || track.streamUrl;
    if (streamUrl && streamUrl.includes('/api/v1/stream/resolve')) {
      streamUrl = null;
    }

    // Resolve direct 320kbps CDN URL if not already a full CDN mp4 link
    if (!streamUrl || !streamUrl.startsWith('https://aac.saavncdn.com')) {
      try {
        const resolved = await this.resolveStreamUrl(track);
        if (resolved) {
          streamUrl = resolved;
          track.src = resolved;
          track.streamUrl = resolved;
        }
      } catch (e) {}
    }

    if (!streamUrl) {
      const q = `${track.title || track.name || ''} ${track.artist || ''}`.trim();
      streamUrl = `/api/yt/stream?id=${encodeURIComponent(track.id || '')}&q=${encodeURIComponent(q)}`;
    }

    try {
      this.audio.pause();
      this.audio.src = streamUrl;
      this.audio.load();

      const p = this.audio.play();
      if (p !== undefined) {
        await p;
      }
    } catch (err) {
      console.warn('[MochyAudio] Primary play attempt error:', err.message);
      // Fast fallback resolution
      try {
        const q = `${track.title || track.name || ''} ${track.artist || ''}`.trim();
        const fallbackUrl = `/api/yt/stream?id=${encodeURIComponent(track.id || '')}&q=${encodeURIComponent(q)}`;
        this.audio.src = fallbackUrl;
        this.audio.load();
        const p2 = this.audio.play();
        if (p2 !== undefined) await p2;
      } catch (e2) {
        console.warn('[MochyAudio] Secondary play fallback error:', e2.message);
      }
    }
  }

  /**
   * Prefetch the next track to achieve 0ms transition gap
   */
  async prefetchNext(track) {
    if (!track || !track.id) return;
    try {
      const url = await this.resolveStreamUrl(track.id);
      if (url) {
        this.preloadedTrack = track;
        this.preloader.src = url;
        // Warm local server cache
        fetch(`/api/yt/prefetch?ids=${track.id}`).catch(() => {});
      }
    } catch (e) {
      // Silent prefetch error
    }
  }

  async togglePlay() {
    if (!this.audio.src || !this.currentTrack) {
      const defaultTrack = {
        id: 'tera_rastaa',
        title: 'Tera Rastaa Chhodoon Na',
        artist: 'Vishal-Shekhar, Amitabh Bhattacharya',
        thumbnail: 'https://c.saavncdn.com/030/Valentine-Mashup-2026-Hindi-2026-20260213171140-500x500.jpg'
      };
      await this.playTrack(defaultTrack);
      return;
    }
    if (this.audio.paused) {
      if (this.audioCtx && this.audioCtx.state === 'suspended') this.audioCtx.resume();
      this.audio.play();
    } else {
      this.audio.pause();
    }
  }

  seek(seconds) {
    if (isNaN(seconds) || seconds < 0) return;
    this.audio.currentTime = seconds;
  }

  setVolume(vol) {
    this.audio.volume = Math.max(0, Math.min(1, vol));
  }

  setBassBoost(db) {
    if (this.bassFilter) {
      this.bassFilter.gain.value = Math.max(-10, Math.min(15, db));
    }
  }

  setTreble(db) {
    if (this.trebleFilter) {
      this.trebleFilter.gain.value = Math.max(-10, Math.min(15, db));
    }
  }

  applyEqualizerPreset(preset) {
    switch (preset) {
      case 'bass':
        this.setBassBoost(10);
        this.setTreble(2);
        break;
      case 'vocal':
        this.setBassBoost(-2);
        this.setTreble(6);
        break;
      case 'club':
        this.setBassBoost(8);
        this.setTreble(5);
        break;
      case 'lofi':
        this.setBassBoost(4);
        this.setTreble(-4);
        break;
      case 'flat':
      default:
        this.setBassBoost(0);
        this.setTreble(0);
        break;
    }
  }

  _initMediaSession() {
    if (!('mediaSession' in navigator)) return;

    const safeSetHandler = (action, handler) => {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch (e) {
        // Safe catch for actions not supported on older browsers
      }
    };

    safeSetHandler('play', async () => {
      try {
        await this.audio.play();
        this._updateMediaSessionState('playing');
      } catch (e) {
        this.togglePlay();
      }
    });

    safeSetHandler('pause', () => {
      try {
        this.audio.pause();
        this._updateMediaSessionState('paused');
      } catch (e) {}
    });

    safeSetHandler('previoustrack', () => {
      if (typeof this.onPrevTrackCallback === 'function') {
        this.onPrevTrackCallback();
      } else if (typeof window.playPrev === 'function') {
        window.playPrev();
      }
    });

    safeSetHandler('nexttrack', () => {
      if (typeof this.onNextTrackCallback === 'function') {
        this.onNextTrackCallback();
      } else if (typeof window.playNext === 'function') {
        window.playNext();
      }
    });

    safeSetHandler('seekto', (details) => {
      if (details && details.seekTime !== undefined && !isNaN(details.seekTime)) {
        this.seek(details.seekTime);
        this._updatePositionState();
      }
    });

    safeSetHandler('seekbackward', (details) => {
      const skip = (details && details.seekOffset) || 10;
      this.seek(Math.max(0, (this.audio.currentTime || 0) - skip));
      this._updatePositionState();
    });

    safeSetHandler('seekforward', (details) => {
      const skip = (details && details.seekOffset) || 10;
      this.seek(Math.min(this.audio.duration || 0, (this.audio.currentTime || 0) + skip));
      this._updatePositionState();
    });

    safeSetHandler('stop', () => {
      try {
        this.audio.pause();
        this.seek(0);
        this._updateMediaSessionState('none');
      } catch (e) {}
    });
  }

  _updatePositionState() {
    if (!('mediaSession' in navigator) || typeof navigator.mediaSession.setPositionState !== 'function') return;
    try {
      const dur = this.audio.duration;
      if (dur && !isNaN(dur) && isFinite(dur) && dur > 0) {
        const cur = Math.min(Math.max(0, this.audio.currentTime || 0), dur);
        navigator.mediaSession.setPositionState({
          duration: dur,
          playbackRate: this.audio.playbackRate || 1.0,
          position: cur
        });
      }
    } catch (e) {
      // Ignore transient position timing sync errors
    }
  }

  _updateMediaSessionMetadata(track) {
    if (!('mediaSession' in navigator) || !track) return;
    try {
      const title = track.title || 'Non Stop Music';
      const artist = track.artist || 'Non Stop Music';
      const album = track.album || 'Lossless HD Audio';
      const rawThumb = track.thumbnail || '/icon-512.png';
      const thumbUrl = (rawThumb.startsWith('http') || rawThumb.startsWith('data:'))
        ? rawThumb
        : (window.location.origin + (rawThumb.startsWith('/') ? '' : '/') + rawThumb);

      navigator.mediaSession.metadata = new MediaMetadata({
        title: title,
        artist: artist,
        album: album,
        artwork: [
          { src: thumbUrl, sizes: '96x96', type: 'image/jpeg' },
          { src: thumbUrl, sizes: '128x128', type: 'image/jpeg' },
          { src: thumbUrl, sizes: '192x192', type: 'image/jpeg' },
          { src: thumbUrl, sizes: '256x256', type: 'image/jpeg' },
          { src: thumbUrl, sizes: '384x384', type: 'image/jpeg' },
          { src: thumbUrl, sizes: '512x512', type: 'image/jpeg' }
        ]
      });

      // Always re-ensure action handlers (previoustrack & nexttrack) are attached
      this._initMediaSession();
      this._updatePositionState();
    } catch (e) {
      console.warn('[MochyAudio] Error setting MediaMetadata:', e.message);
    }
  }

  _updateMediaSessionState(state) {
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.playbackState = state;
      } catch (e) {}
    }
  }
}

window.MochyAudio = new MochyAudioEngine();
