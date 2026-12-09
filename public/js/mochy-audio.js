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
    this.audio.playsInline = true;
    this.audio.setAttribute('playsinline', '');
    this.audio.volume = 1.0;
    this.audio.muted = false;

    this.currentTrack = null;
    this.preloadedTrack = null;
    this.preloader = new Audio();
    this.preloader.preload = 'auto';
    this.preloader.playsInline = true;
    this.preloader.setAttribute('playsinline', '');
    this.preloader.volume = 0;

    this.playSequenceId = 0;
    this.streamAbortController = null;
    this.userPaused = false;
    this.isTransitioning = false;
    this._stallTimer = null;
    this._endedFiredForSeq = -1;
    this._keepAliveNode = null;
    this._bgWatchdog = null;
    this._interruptedBySystem = false;
    this._resyncingCall = false;

    this.onTimeUpdateCallback = null;
    this.onTrackEndedCallback = null;
    this.onStateChangeCallback = null;
    this.onErrorCallback = null;
    this.onNextTrackCallback = null;
    this.onPrevTrackCallback = null;

    this._setupListeners();
  }

  _startKeepAlive() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!this.audioCtx) this.audioCtx = new AC();
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      if (!this._keepAliveNode) {
        const buf = this.audioCtx.createBuffer(1, this.audioCtx.sampleRate, this.audioCtx.sampleRate);
        const src = this.audioCtx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const gain = this.audioCtx.createGain();
        gain.gain.value = 0.0001;
        src.connect(gain);
        gain.connect(this.audioCtx.destination);
        src.start(0);
        this._keepAliveNode = src;
      }
    } catch (e) {}
    if (!this._bgWatchdog) {
      this._bgWatchdog = setInterval(() => {
        if (this.userPaused || !this.currentTrack || this.isTransitioning) return;
        if (this.audio.ended && this._endedFiredForSeq !== this.playSequenceId) {
          this._endedFiredForSeq = this.playSequenceId;
          if (this.onTrackEndedCallback) this.onTrackEndedCallback();
        } else if (this.audio.paused && this.audio.src && !this.audio.ended) {
          try {
            const p = this.audio.play();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } catch (e) {}
        }
      }, 2000);
    }
  }

  _stopKeepAlive() {
    if (this._bgWatchdog) {
      clearInterval(this._bgWatchdog);
      this._bgWatchdog = null;
    }
    try {
      if (this._keepAliveNode) {
        this._keepAliveNode.stop();
        this._keepAliveNode.disconnect();
        this._keepAliveNode = null;
      }
    } catch (e) {}
  }

  _bindDeckEvents(deck) {
    deck.addEventListener('timeupdate', () => {
      if (deck !== this.audio) return;
      if (this._stallTimer) {
        clearTimeout(this._stallTimer);
        this._stallTimer = null;
      }
      const now = Date.now();
      if (!this._lastPosSync || now - this._lastPosSync >= 3000) {
        this._lastPosSync = now;
        this._updatePositionState();
      }
      if (this.onTimeUpdateCallback) {
        this.onTimeUpdateCallback(this.audio.currentTime, this.audio.duration || 0);
      }

      // Move to the next song just BEFORE the natural end, while the element is still playing.
      // If the element is allowed to reach "ended" with the screen locked, Android drops the
      // lock-screen controls / background priority, so the next song only plays its buffered
      // part and then everything stops. Swapping src while still playing keeps the session alive
      // (same as pressing "next" on the lock screen). The normal 'ended' event stays as fallback.
      const dur = this.audio.duration;
      if (
        !this.userPaused && !this.isTransitioning && this.currentTrack &&
        !this.audio.paused && isFinite(dur) && dur > 5 &&
        this._endedFiredForSeq !== this.playSequenceId
      ) {
        const remaining = dur - (this.audio.currentTime || 0);
        if (remaining > 0 && remaining <= 0.4) {
          const seq = this.playSequenceId;
          this._endedFiredForSeq = seq;
          if (this.onTrackEndedCallback) this.onTrackEndedCallback();
          // Repeat-one restarts the same track (no new playTrack): allow its next end to fire again
          if (this.playSequenceId === seq && (this.audio.currentTime || 0) < 1) {
            this._endedFiredForSeq = -1;
          }
        }
      }
    });

    const syncPositionMeta = () => {
      if (deck !== this.audio) return;
      this._updatePositionState();
    };
    deck.addEventListener('loadedmetadata', syncPositionMeta);
    deck.addEventListener('durationchange', syncPositionMeta);
    deck.addEventListener('canplay', syncPositionMeta);
    deck.addEventListener('seeked', syncPositionMeta);

    deck.addEventListener('playing', () => {
      if (deck !== this.audio) return;
      this.isTransitioning = false;
      this.userPaused = false;
      if (this._interruptedBySystem && !this._resyncingCall) {
        this._interruptedBySystem = false;
        this._resyncingCall = true;
        this._startKeepAlive();
        try {
          if (this.audioCtx && this.audioCtx.state === 'suspended') {
            this.audioCtx.resume().catch(() => {});
          }
          const cur = this.audio.currentTime || 0;
          this.isTransitioning = true;
          this.audio.pause();
          if (cur > 0.15) this.audio.currentTime = cur;
          setTimeout(() => {
            this.isTransitioning = false;
            this.audio.play().catch(() => {});
            setTimeout(() => { this._resyncingCall = false; }, 400);
          }, 80);
        } catch (e) {
          this.isTransitioning = false;
          this._resyncingCall = false;
        }
      }
      if (this._stallTimer) {
        clearTimeout(this._stallTimer);
        this._stallTimer = null;
      }
      this._updateMediaSessionState('playing');
      this._updatePositionState();
      if (this.onStateChangeCallback) this.onStateChangeCallback(true);
    });

    deck.addEventListener('play', () => {
      if (deck !== this.audio) return;
      this.userPaused = false;
      this._updateMediaSessionState('playing');
      this._updatePositionState();
      if (this.onStateChangeCallback) this.onStateChangeCallback(true);
    });

    deck.addEventListener('pause', () => {
      if (deck !== this.audio) return;
      if (this.isTransitioning) return;
      if (this.userPaused) {
        this._updateMediaSessionState('paused');
        this._updatePositionState();
        if (this.onStateChangeCallback) this.onStateChangeCallback(false);
        return;
      }
      if (!this.audio.ended) {
        // Unexpected pause (network stall or transient focus dip while screen locked):
        // Keep _keepAliveNode & MediaSession 'playing' alive and attempt immediate resume!
        this._interruptedBySystem = true;
        this._startKeepAlive();
        setTimeout(() => {
          if (!this.userPaused && !this.isTransitioning && this.currentTrack && this.audio.paused && !this.audio.ended) {
            try {
              const p = this.audio.play();
              if (p && typeof p.catch === 'function') p.catch(() => {});
            } catch (e) {}
          }
        }, 350);
      }
    });

    const handleStallOrWaiting = () => {
      if (deck !== this.audio) return;
      if (this.userPaused || !this.currentTrack || this.audio.ended) return;
      if (this._stallTimer) clearTimeout(this._stallTimer);
      this._stallTimer = setTimeout(() => {
        if (this.userPaused || !this.currentTrack || this.audio.ended) return;
        if (this.audio.readyState < 3 || this.audio.paused) {
          try {
            const p = this.audio.play();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } catch (e) {}
        }
      }, 2500);
    };
    deck.addEventListener('waiting', handleStallOrWaiting);
    deck.addEventListener('stalled', handleStallOrWaiting);

    deck.addEventListener('ended', () => {
      if (deck !== this.audio) return;
      if (this._stallTimer) {
        clearTimeout(this._stallTimer);
        this._stallTimer = null;
      }
      if (this._endedFiredForSeq === this.playSequenceId) return;
      this._endedFiredForSeq = this.playSequenceId;
      // Keep MediaSession & transition lock active BEFORE callback so OS never drops lockscreen controls
      this.isTransitioning = true;
      this._updateMediaSessionState('playing');
      if (this.onTrackEndedCallback) this.onTrackEndedCallback();
    });

    deck.addEventListener('error', (e) => {
      if (deck !== this.audio) return;
      console.error('[MochyAudio] Playback error:', e);
      if (this._stallTimer) {
        clearTimeout(this._stallTimer);
        this._stallTimer = null;
      }
      if (this.onErrorCallback) this.onErrorCallback(e);
    });
  }

  _setupListeners() {
    this._initMediaSession();
    this._bindDeckEvents(this.audio);
    this._bindDeckEvents(this.preloader);

    // When returning from app-lock or another app, recover if playback got stalled or ended while suspended
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.currentTrack && !this.userPaused) {
        if (this.audio.ended && this._endedFiredForSeq !== this.playSequenceId) {
          this._endedFiredForSeq = this.playSequenceId;
          if (this.onTrackEndedCallback) this.onTrackEndedCallback();
        } else if (this.audio.paused && this.audio.src) {
          try {
            const p = this.audio.play();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } catch (e) {}
        }
      }
    });
  }

  /**
   * Fast stream resolver: returns direct CDN URL (/api/media/c/m046)
   * Avoids slow serverless proxy so mobile background & app-switch playback never stutters.
   */
  async resolveStreamUrl(track, signal = null) {
    if (!track) return null;
    if (typeof track === 'string') track = { id: track, title: track };
    if (track.src && track.src.startsWith('http') && !track.src.includes('/api/v1/stream/resolve') && !track.src.includes('/api/yt/stream')) return track.src;
    if (track.streamUrl && track.streamUrl.startsWith('http') && !track.streamUrl.includes('/api/v1/stream/resolve') && !track.streamUrl.includes('/api/yt/stream')) return track.streamUrl;

    const query = `${track.title || track.name || ''} ${track.artist || ''}`.trim();

    // Extract query/id from relative /api/yt/stream URL if present
    let targetId = track.id || '';
    let targetQ = query;
    const rawUrl = track.streamUrl || track.src || '';
    if (rawUrl.includes('/api/yt/stream')) {
      try {
        const u = new URL(rawUrl, window.location.origin);
        targetId = u.searchParams.get('id') || targetId;
        targetQ = u.searchParams.get('q') || targetQ;
      } catch (e) {}
    }

    // 0. Native Android APK Bridge (runs YouTube InnerTube directly from phone IP — bypasses server bot-blocks!)
    if (window.AndroidYouTubeBridge && typeof window.AndroidYouTubeBridge.resolveAudioUrl === 'function') {
      const cleanYtId = String(targetId || track.videoId || '').replace(/^yt[-_]/, '').trim();
      if (cleanYtId.length === 11) {
        try {
          const nativeUrl = window.AndroidYouTubeBridge.resolveAudioUrl(cleanYtId);
          if (nativeUrl && nativeUrl.startsWith('http')) {
            track.src = nativeUrl;
            track.streamUrl = nativeUrl;
            return nativeUrl;
          }
        } catch (e) {}
      }
    }

    // 1. Fast JSON resolve to get direct CDN URL (no serverless audio proxy bottleneck)
    if (targetId || targetQ) {
      try {
        const fetchOpts = signal ? { signal } : {};
        const res = await fetch(`/api/yt/resolve?id=${encodeURIComponent(targetId)}&q=${encodeURIComponent(targetQ)}`, fetchOpts);
        if (res.ok) {
          const d = await res.json();
          if (d && d.url && d.url.startsWith('http')) {
            track.src = d.url;
            track.streamUrl = d.url;
            return d.url;
          }
        }
      } catch (e) {}
    }

    // 2. Fallback Saavn stream resolver
    if (targetQ) {
      try {
        const fetchOpts = signal ? { signal } : {};
        const res = await fetch(`/api/v1/stream/resolve?q=${encodeURIComponent(targetQ)}`, fetchOpts);
        if (res.ok) {
          const d = await res.json();
          if (d.url && d.url.startsWith('http')) {
            track.src = d.url;
            track.streamUrl = d.url;
            return d.url;
          }
        }
      } catch (e) {}
    }

    // 3. Last resort proxy stream endpoint
    return `/api/yt/stream?id=${encodeURIComponent(targetId)}&q=${encodeURIComponent(targetQ)}`;
  }

  /**
   * Play a track object { id, title, artist, thumbnail }
   * Uses direct CDN URLs + synchronous swap on track end for uninterrupted background playback
   */
  async playTrack(track) {
    if (!track) return;
    const currentSeq = ++this.playSequenceId;
    this.userPaused = false;
    this.isTransitioning = true;
    if (this._stallTimer) {
      clearTimeout(this._stallTimer);
      this._stallTimer = null;
    }

    // Abort any pending fetch from previous song tap
    if (this.streamAbortController) {
      try { this.streamAbortController.abort(); } catch (e) {}
    }
    this.streamAbortController = new AbortController();
    const signal = this.streamAbortController.signal;

    this.currentTrack = track;
    this._lastPosSync = 0;
    this._updateMediaSessionMetadata(track);
    this._updateMediaSessionState('playing');
    this._startKeepAlive();

    let streamUrl = track.src || track.streamUrl;
    if (streamUrl && streamUrl.includes('/api/v1/stream/resolve')) {
      streamUrl = null;
    }

    // Already-resolved URL (/api/media/stream?t=... or direct https CDN) plays synchronously with zero async gap!
    const isReadyStream = streamUrl && (
      streamUrl.startsWith('/api/media/stream') ||
      (streamUrl.startsWith('http') && !streamUrl.includes('/api/yt/stream'))
    );
    if (!isReadyStream) {
      const resolved = await this.resolveStreamUrl(track, signal);
      if (this.playSequenceId !== currentSeq) return;
      if (resolved) {
        streamUrl = resolved;
      } else {
        const q = `${track.title || track.name || ''} ${track.artist || ''}`.trim();
        streamUrl = `/api/yt/stream?id=${encodeURIComponent(track.id || '')}&q=${encodeURIComponent(q)}`;
      }
      track.src = streamUrl;
      track.streamUrl = streamUrl;
    }

    if (this._transitionGuardTimer) clearTimeout(this._transitionGuardTimer);
    this._transitionGuardTimer = setTimeout(() => {
      this.isTransitioning = false;
    }, 12000);

    try {
      // Always keep playback on the single primary this.audio element so Android MediaSession lockscreen banner never detaches!
      this.preloadedTrack = null;
      this.audio.volume = 1.0;
      this.audio.muted = false;
      try { this.audio.currentTime = 0; } catch (e) {}
      // Do NOT call this.audio.pause() before swapping src — keeps Android AudioFocus & background session alive!
      this.audio.src = streamUrl;
      const p = this.audio.play();
      if (p !== undefined) {
        await p;
      }
      this.isTransitioning = false;
      if (this._transitionGuardTimer) {
        clearTimeout(this._transitionGuardTimer);
        this._transitionGuardTimer = null;
      }
      this._updateMediaSessionMetadata(track);
      this._updateMediaSessionState('playing');
      this._lastPosSync = Date.now();
      this._updatePositionState();
      if (this.playSequenceId !== currentSeq) {
        return;
      }
    } catch (err) {
      this.isTransitioning = false;
      if (this.playSequenceId !== currentSeq) return;
      if (err.name === 'AbortError' || (err.message && err.message.includes('interrupted'))) {
        return;
      }
      console.warn('[MochyAudio] Primary play attempt error:', err.message);
      // Fast fallback resolution via proxy if direct CDN failed
      try {
        const q = `${track.title || track.name || ''} ${track.artist || ''}`.trim();
        const fallbackUrl = `/api/yt/stream?id=${encodeURIComponent(track.id || '')}&q=${encodeURIComponent(q)}`;
        this.audio.volume = 1.0;
        this.audio.muted = false;
        this.audio.src = fallbackUrl;
        const p2 = this.audio.play();
        if (p2 !== undefined) await p2;
      } catch (e2) {
        if (this.playSequenceId !== currentSeq) return;
        console.warn('[MochyAudio] Secondary play fallback error:', e2.message);
        if (this.onErrorCallback) this.onErrorCallback(e2);
      }
    }
  }

  /**
   * Prefetch the next track's direct CDN URL & warm audio buffer for 0ms background transition
   */
  async prefetchNext(track) {
    if (!track || (!track.id && !track.title)) return;
    try {
      const existing = track.src || track.streamUrl || '';
      const url = existing.startsWith('/api/media/stream')
        ? existing
        : await this.resolveStreamUrl(track);
      if (url) {
        track.src = url;
        track.streamUrl = url;
        this.preloadedTrack = track;
        // Warm first 128KB in HTTP cache without using a second <audio> element that competes for mobile AudioFocus
        fetch(url, { headers: { Range: 'bytes=0-131071' } }).catch(() => {});
      }
    } catch (e) {
      // Silent prefetch error
    }
  }

  async togglePlay() {
    if (!this.audio.src) {
      const target = this.currentTrack || {
        id: 'tera_rastaa',
        title: 'Tera Rastaa Chhodoon Na',
        artist: 'Vishal-Shekhar, Amitabh Bhattacharya',
        thumbnail: '/api/media/c/m001'
      };
      await this.playTrack(target);
      return;
    }
    if (this.audio.paused) {
      this.userPaused = false;
      this._startKeepAlive();
      this.audio.play();
    } else {
      this.userPaused = true;
      this._stopKeepAlive();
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
        this.userPaused = false;
        this._startKeepAlive();
        await this.audio.play();
        this._updateMediaSessionState('playing');
      } catch (e) {
        this.togglePlay();
      }
    });

    safeSetHandler('pause', () => {
      try {
        this.userPaused = true;
        this._stopKeepAlive();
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

    // Clear seekbackward/seekforward/stop so Android & iOS lockscreens always show Previous & Next track skip buttons
    safeSetHandler('seekbackward', null);
    safeSetHandler('seekforward', null);
    safeSetHandler('stop', null);
  }

  _updatePositionState() {
    if (!('mediaSession' in navigator) || typeof navigator.mediaSession.setPositionState !== 'function') return;
    try {
      const rawDur = this.audio.duration;
      const dur = (rawDur && !isNaN(rawDur) && isFinite(rawDur) && rawDur > 0)
        ? rawDur
        : (Number(this.currentTrack?.duration) > 0 ? Number(this.currentTrack.duration) : 0);
      if (dur > 0) {
        const cur = Math.min(Math.max(0, this.audio.currentTime || 0), dur);
        navigator.mediaSession.setPositionState({
          duration: dur,
          playbackRate: this.audio.paused ? 0 : (this.audio.playbackRate || 1.0),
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
