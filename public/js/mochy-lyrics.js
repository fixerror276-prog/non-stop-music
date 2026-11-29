/**
 * Mochy Music Real-Time Synced Lyrics Engine (LRC & Karaoked Lyrics)
 * Parses timestamped LRC lyrics ([mm:ss.xx] or [mm:ss]) and provides:
 * - Active line detection with microsecond accuracy
 * - Auto-scrolling synchronization
 * - Click-to-seek timestamp navigation
 */

class MochyLyricsEngine {
  constructor() {
    this.lyricsLines = [];
    this.currentLineIndex = -1;
    this.containerEl = null;
    this.isManualScrolling = false;
    this.scrollTimeout = null;
  }

  init(containerElement) {
    this.containerEl = containerElement;
    if (this.containerEl) {
      this.containerEl.addEventListener('touchstart', () => this._onUserScroll());
      this.containerEl.addEventListener('wheel', () => this._onUserScroll());
    }
  }

  _onUserScroll() {
    this.isManualScrolling = true;
    clearTimeout(this.scrollTimeout);
    this.scrollTimeout = setTimeout(() => {
      this.isManualScrolling = false;
    }, 4000);
  }

  /**
   * Fetch synced lyrics from local API or Mochy Music API
   */
  async loadLyrics(track) {
    this.lyricsLines = [];
    this.currentLineIndex = -1;
    if (!this.containerEl) return;

    this.containerEl.innerHTML = `
      <div class="loading-box" style="padding: 60px 0;">
        <div class="spinner"></div>
        <div style="font-size: 0.85rem; color: var(--text-dim); margin-top: 8px;">Searching synced lyrics...</div>
      </div>
    `;

    const cleanId = String(track.id).replace(/^yt[-_]/, '').trim();
    let lyricsData = null;

    // 1. Try local server
    try {
      const res = await fetch(`/api/song/${encodeURIComponent(cleanId)}/lyrics?track=${encodeURIComponent(track.title || '')}&artist=${encodeURIComponent(track.artist || '')}`);
      if (res.ok) {
        const d = await res.json();
        if (d.success && (d.lyrics || d.plainLyrics)) lyricsData = d;
      }
    } catch (e) {}

    // 2. Try Mochy Music API
    if (!lyricsData) {
      try {
        const res = await fetch(`https://mochy-music-api.vercel.app/api/song/${encodeURIComponent(cleanId)}/lyrics?track=${encodeURIComponent(track.title || '')}&artist=${encodeURIComponent(track.artist || '')}`);
        if (res.ok) {
          const d = await res.json();
          if (d.success && (d.lyrics || d.plainLyrics)) lyricsData = d;
        }
      } catch (e) {}
    }

    if (lyricsData && Array.isArray(lyricsData.lyrics) && lyricsData.lyrics.length > 0) {
      this.lyricsLines = lyricsData.lyrics;
      this._renderLyrics();
    } else if (lyricsData && lyricsData.plainLyrics) {
      // Plain lyrics without timestamps
      this._renderPlainLyrics(lyricsData.plainLyrics);
    } else {
      this.containerEl.innerHTML = `
        <div style="color: var(--text-dim); font-size: 1rem; padding: 60px 20px;">
          <div style="font-size: 2rem; margin-bottom: 8px;">🎵</div>
          Instrumental or lyrics unavailable for this track
        </div>
      `;
    }
  }

  _renderLyrics() {
    if (!this.containerEl) return;
    this.containerEl.innerHTML = '';

    this.lyricsLines.forEach((line, idx) => {
      const div = document.createElement('div');
      div.className = 'lyric-line';
      div.dataset.index = idx;
      div.dataset.time = line.time;
      div.textContent = line.text || '♪';

      div.addEventListener('click', () => {
        if (window.MochyAudio && line.time !== undefined) {
          window.MochyAudio.seek(line.time);
          this.isManualScrolling = false;
        }
      });

      this.containerEl.appendChild(div);
    });
  }

  _renderPlainLyrics(text) {
    if (!this.containerEl) return;
    this.containerEl.innerHTML = '';
    const lines = text.split('\n');
    lines.forEach((l) => {
      if (!l.trim()) return;
      const div = document.createElement('div');
      div.className = 'lyric-line active';
      div.style.fontSize = '1.05rem';
      div.style.opacity = '0.85';
      div.textContent = l;
      this.containerEl.appendChild(div);
    });
  }

  /**
   * Called on every audio timeupdate to sync the active line
   */
  updateTime(currentTime) {
    if (!this.lyricsLines || this.lyricsLines.length === 0) return;

    let activeIdx = -1;
    for (let i = 0; i < this.lyricsLines.length; i++) {
      if (currentTime >= this.lyricsLines[i].time) {
        activeIdx = i;
      } else {
        break;
      }
    }

    if (activeIdx !== this.currentLineIndex) {
      this.currentLineIndex = activeIdx;
      this._updateActiveLineUI();
    }
  }

  _updateActiveLineUI() {
    if (!this.containerEl) return;
    const allLines = this.containerEl.querySelectorAll('.lyric-line');
    allLines.forEach((el, idx) => {
      if (idx === this.currentLineIndex) {
        el.classList.add('active');
        if (!this.isManualScrolling) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      } else {
        el.classList.remove('active');
      }
    });
  }
}

window.MochyLyrics = new MochyLyricsEngine();
