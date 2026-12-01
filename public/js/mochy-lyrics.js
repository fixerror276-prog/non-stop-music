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
      this.containerEl.addEventListener('touchstart', () => this._onUserScroll(), { passive: true });
      this.containerEl.addEventListener('wheel', () => this._onUserScroll(), { passive: true });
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
   * Fetch synced lyrics from local API or external providers
   */
  async loadLyrics(track) {
    this.lyricsLines = [];
    this.currentLineIndex = -1;
    if (!this.containerEl) return;

    this.containerEl.innerHTML = `
      <div class="loading-box" style="padding: 60px 0; text-align: center;">
        <div class="spinner" style="width: 24px; height: 24px; border: 2.5px solid rgba(255,255,255,0.15); border-top-color: #1ed760; border-radius: 50%; animation: spin 0.8s linear infinite; margin: 0 auto 10px;"></div>
        <div style="font-size: 0.85rem; color: var(--text-dim);">Syncing lyrics...</div>
      </div>
    `;

    const cleanTitle = (track.title || track.name || '').replace(/\(.*\)|\[.*\]|- Single|- From.*/g, '').trim();
    const cleanArtist = (track.artist || '').split(/,|&|feat/i)[0].trim();
    const cleanId = String(track.id || '').replace(/^yt[-_]/, '').trim();

    let lyricsData = null;

    // 1. Local /api/v1/lyrics
    try {
      const res = await fetch(`/api/v1/lyrics?track=${encodeURIComponent(cleanTitle)}&artist=${encodeURIComponent(cleanArtist)}&id=${encodeURIComponent(cleanId)}`, {
        signal: AbortSignal.timeout(4000)
      });
      if (res.ok) {
        const d = await res.json();
        if (d.found && (d.syncedLyrics || d.plainLyrics)) {
          lyricsData = d;
        }
      }
    } catch (e) {}

    // 2. Direct Saavn Dev Lyrics API if song has an ID
    if (!lyricsData || !lyricsData.syncedLyrics) {
      if (cleanId && !cleanId.startsWith('http')) {
        try {
          const res = await fetch(`https://saavn.dev/api/lyrics?id=${encodeURIComponent(cleanId)}`);
          if (res.ok) {
            const d = await res.json();
            if (d.data && d.data.lyrics) {
              lyricsData = { plainLyrics: d.data.lyrics.replace(/<br\s*\/?>/gi, '\n') };
            }
          }
        } catch (e) {}
      }
    }

    if (lyricsData && lyricsData.syncedLyrics) {
      this.lyricsLines = this._parseLrc(lyricsData.syncedLyrics);
      this._renderLyrics();
    } else if (lyricsData && lyricsData.plainLyrics) {
      this._renderPlainLyrics(lyricsData.plainLyrics);
    } else {
      this.containerEl.innerHTML = `
        <div style="color: var(--text-dim); font-size: 0.95rem; padding: 60px 20px; text-align: center;">
          <div style="font-size: 2.2rem; margin-bottom: 10px;">🎵</div>
          <div style="font-weight: 700; color: #ffffff; margin-bottom: 4px;">${track.title || 'Playing Audio'}</div>
          <div style="font-size: 0.85rem; color: #9ca3af;">Instrumental or lyrics unavailable for this track</div>
        </div>
      `;
    }
  }

  _parseLrc(lrcText) {
    const lines = lrcText.split('\n');
    const result = [];
    const timeRegex = /\[(\d{2}):(\d{2})(?:\.(\d{2,3}))?\]/;

    lines.forEach((line) => {
      const match = timeRegex.exec(line);
      if (match) {
        const min = parseInt(match[1], 10);
        const sec = parseInt(match[2], 10);
        const ms = match[3] ? parseInt(match[3].padEnd(3, '0').substring(0, 3), 10) : 0;
        const time = min * 60 + sec + ms / 1000;
        const text = line.replace(/\[\d{2}:\d{2}(?:\.\d{2,3})?\]/g, '').trim();
        if (text) {
          result.push({ time, text });
        }
      }
    });

    return result;
  }

  _renderLyrics() {
    if (!this.containerEl) return;
    this.containerEl.innerHTML = '';

    const list = document.createElement('div');
    list.className = 'lyrics-scroll-container';
    list.style.cssText = 'padding: 40px 20px 80px 20px; text-align: center;';

    this.lyricsLines.forEach((line, idx) => {
      const div = document.createElement('div');
      div.className = 'lyric-line';
      div.dataset.index = idx;
      div.dataset.time = line.time;
      div.textContent = line.text || '♪';
      div.style.cssText = 'padding: 10px 0; font-size: 1.15rem; font-weight: 700; color: rgba(255,255,255,0.4); cursor: pointer; transition: all 0.25s ease;';

      div.addEventListener('click', () => {
        if (window.MochyAudio && line.time !== undefined) {
          window.MochyAudio.seek(line.time);
        }
      });

      list.appendChild(div);
    });

    this.containerEl.appendChild(list);
  }

  _renderPlainLyrics(plainText) {
    if (!this.containerEl) return;
    this.containerEl.innerHTML = `
      <div style="padding: 30px 20px 70px 20px; white-space: pre-wrap; line-height: 1.8; font-size: 1rem; color: #e2e8f0; text-align: center; font-weight: 500;">
        ${plainText}
      </div>
    `;
  }

  /**
   * Alias for backward compatibility with mochy-app.js
   */
  updateTime(currentTime) {
    return this.updateCurrentTime(currentTime);
  }

  /**
   * Sync active line with audio currentTime
   */
  updateCurrentTime(currentTime) {
    if (!this.lyricsLines || this.lyricsLines.length === 0 || !this.containerEl) return;

    let activeIndex = -1;
    for (let i = 0; i < this.lyricsLines.length; i++) {
      if (currentTime >= this.lyricsLines[i].time) {
        activeIndex = i;
      } else {
        break;
      }
    }

    if (activeIndex !== this.currentLineIndex) {
      this.currentLineIndex = activeIndex;

      const lines = this.containerEl.querySelectorAll('.lyric-line');
      lines.forEach((l, idx) => {
        if (idx === activeIndex) {
          l.style.color = '#ffffff';
          l.style.fontSize = '1.35rem';
          l.style.fontWeight = '800';
          l.style.transform = 'scale(1.05)';
          l.style.textShadow = '0 0 16px rgba(30, 215, 96, 0.6)';

          if (!this.isManualScrolling) {
            l.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        } else {
          l.style.color = 'rgba(255,255,255,0.35)';
          l.style.fontSize = '1.15rem';
          l.style.fontWeight = '600';
          l.style.transform = 'scale(1)';
          l.style.textShadow = 'none';
        }
      });
    }
  }
}

window.MochyLyrics = new MochyLyricsEngine();
