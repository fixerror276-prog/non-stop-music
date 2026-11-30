// AuraMusic WebAPK & PWA Installation Manager
(function() {
  let deferredPrompt = null;
  const APK_DOWNLOAD_URL = 'https://github.com/fixerror276-prog/auramusic/releases/download/apk-latest/AuraMusic.apk';

  // Standalone PWA / WebAPK Detection
  function isStandaloneMode() {
    // 1. Session Storage flag (persisted for the WebAPK window session)
    let isSession = false;
    try {
      isSession = sessionStorage.getItem('nonstop_is_webapk') === 'true';
    } catch(e) {}

    // 2. Query params when launched from home screen / WebAPK
    const search = window.location.search || '';
    const isUrl = search.includes('mode=standalone') ||
                  search.includes('standalone') ||
                  search.includes('webapk') ||
                  search.includes('pwa');

    // 3. Media query display-mode checks
    const isStandaloneMQ = window.matchMedia && (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      window.matchMedia('(display-mode: minimal-ui)').matches ||
      window.matchMedia('(display-mode: window-controls-overlay)').matches
    );

    // 4. iOS Safari standalone
    const isNavStandalone = window.navigator && window.navigator.standalone === true;

    // 5. Android TWA / WebAPK referrer
    const isAndroidTWA = document.referrer && document.referrer.includes('android-app://');

    // 6. Mobile viewport check: launched without browser address bar (Android WebAPK / Shortcut)
    const isMobileNoAddressBar = (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) &&
      (window.screen.availHeight > 450) &&
      (window.screen.availHeight - window.innerHeight < 35);

    // 7. Check if document element already tagged
    const hasClass = document.documentElement.classList.contains('is-standalone-pwa') ||
                     (document.body && document.body.classList.contains('is-standalone-pwa'));

    const result = Boolean(isSession || isUrl || isStandaloneMQ || isNavStandalone || isAndroidTWA || isMobileNoAddressBar || hasClass);

    if (result) {
      try {
        sessionStorage.setItem('nonstop_is_webapk', 'true');
      } catch(e) {}
    }

    return result;
  }

  function applyStandaloneUI() {
    const standalone = isStandaloneMode();
    const stadiumBtn = document.getElementById('btn-stadium-install');
    const headerInstallBtn = document.getElementById('aura-header-install-btn');

    if (standalone) {
      document.documentElement.classList.add('is-standalone-pwa');
      if (document.body) document.body.classList.add('is-standalone-pwa');
      if (stadiumBtn) stadiumBtn.style.setProperty('display', 'none', 'important');
      if (headerInstallBtn) headerInstallBtn.style.setProperty('display', 'none', 'important');
    } else {
      document.documentElement.classList.remove('is-standalone-pwa');
      if (document.body) document.body.classList.remove('is-standalone-pwa');
      if (stadiumBtn) stadiumBtn.style.display = 'flex';
      if (headerInstallBtn) headerInstallBtn.style.display = 'flex';
    }
  }

  // Run detection immediately and on load
  applyStandaloneUI();
  if (window.matchMedia) {
    try {
      window.matchMedia('(display-mode: standalone)').addEventListener('change', applyStandaloneUI);
    } catch (e) {}
  }

  // 1. Register Service Worker for full PWA / WebAPK support
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      applyStandaloneUI();
      navigator.serviceWorker.register('/sw.js')
        .then((reg) => {
          console.log('✅ [WebAPK] Service Worker registered:', reg.scope);
        })
        .catch((err) => {
          console.warn('⚠️ [WebAPK] Service Worker registration failed:', err);
        });
    });
  }

  // 2. Capture native beforeinstallprompt (WebAPK hook)
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    console.log('📱 [WebAPK] Native install prompt captured!');
    const btn = document.getElementById('btn-stadium-install') || document.getElementById('aura-header-install-btn');
    if (btn && !isStandaloneMode()) {
      btn.classList.add('ready-prompt');
    }
  });

  window.addEventListener('appinstalled', () => {
    console.log('🎉 [WebAPK] Non Stop Music successfully installed as native WebAPK!');
    localStorage.setItem('nonstop_pwa_installed', 'true');
    deferredPrompt = null;
    applyStandaloneUI();
  });

  // 3. Show App Feature & Install Modal
  function showAppInstallModal() {
    if (document.getElementById('aura-feature-modal')) return;

    const modal = document.createElement('div');
    modal.id = 'aura-feature-modal';
    modal.className = 'aura-install-overlay';
    modal.innerHTML = `
      <div class="aura-install-card">
        <button id="aura-feature-close-btn" class="aura-install-close-btn" title="Close">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>

        <div class="aura-install-icon-wrapper">
          <img src="/icon-192.png" alt="AuraMusic" class="aura-install-app-icon" />
          <span class="aura-install-hd-badge">HD</span>
        </div>

        <h3 class="aura-install-title">Non Stop Music</h3>
        <p class="aura-install-subtitle">Official Android App • WebAPK • 100% Free</p>

        <div class="aura-install-features">
          <div class="aura-feat-item">
            <span class="aura-feat-check">✓</span>
            <span>Background & Screen Off Audio Playback</span>
          </div>
          <div class="aura-feat-item">
            <span class="aura-feat-check">✓</span>
            <span>Offline Song Download to Phone Storage</span>
          </div>
          <div class="aura-feat-item">
            <span class="aura-feat-check">✓</span>
            <span>320kbps Lossless Sound & Zero Ads</span>
          </div>
          <div class="aura-feat-item">
            <span class="aura-feat-check">✓</span>
            <span>Lock Screen Controls & Notifications</span>
          </div>
        </div>

        <div class="aura-install-actions" style="display: flex; flex-direction: column; gap: 10px; width: 100%;">
          <button id="aura-modal-webapk-btn" class="aura-install-btn primary" style="width: 100%;">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3m9 12v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4m4-9 5 5 5-5"/></svg>
            <span>Install Web App (Instant)</span>
          </button>
          <a href="${APK_DOWNLOAD_URL}" download="NonStopMusic.apk" class="aura-install-btn secondary" style="width: 100%; text-decoration: none; box-sizing: border-box; display: flex; align-items: center; justify-content: center; gap: 8px; padding: 12px; border-radius: 99px; background: rgba(255,255,255,0.08); color: #ffffff; font-weight: 700; font-size: 0.88rem; border: 1px solid rgba(255,255,255,0.16);">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
            <span>Download Android APK (.apk)</span>
          </a>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.remove();
    });

    const closeBtn = modal.querySelector('#aura-feature-close-btn');
    if (closeBtn) closeBtn.addEventListener('click', () => modal.remove());

    const webApkBtn = modal.querySelector('#aura-modal-webapk-btn');
    if (webApkBtn) {
      webApkBtn.addEventListener('click', async () => {
        if (deferredPrompt) {
          deferredPrompt.prompt();
          const { outcome } = await deferredPrompt.userChoice;
          console.log('[WebAPK] User response to install prompt:', outcome);
          deferredPrompt = null;
          modal.remove();
        } else {
          const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
          if (isIOS) {
            alert('To install on iOS: Tap Share (⬆) and select "Add to Home Screen".');
          } else {
            alert('To install WebAPK: Tap your browser menu (⋮) at top right and choose "Install app" or "Add to Home screen".');
          }
        }
      });
    }
  }

  // 4. Attach click listener to stadium bottom bar install button
  function initInstallButton() {
    applyStandaloneUI();
    const installBtns = [
      document.getElementById('btn-stadium-install'),
      document.getElementById('aura-header-install-btn')
    ].filter(Boolean);

    installBtns.forEach(btn => {
      btn.onclick = async function(e) {
        e.preventDefault();
        e.stopPropagation();
        if (deferredPrompt) {
          deferredPrompt.prompt();
          const { outcome } = await deferredPrompt.userChoice;
          console.log('[WebAPK] User response:', outcome);
          if (outcome === 'accepted') {
            localStorage.setItem('nonstop_pwa_installed', 'true');
            applyStandaloneUI();
          }
          deferredPrompt = null;
        } else {
          showAppInstallModal();
        }
      };
    });
  }

  // Expose globally
  window.AuraPWA = {
    showAppInstallModal,
    isStandalone: isStandaloneMode,
    getDeferredPrompt: () => deferredPrompt,
    triggerInstallPrompt: async () => {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        try {
          const { outcome } = await deferredPrompt.userChoice;
          console.log('[WebAPK] User response:', outcome);
          if (outcome === 'accepted') {
            localStorage.setItem('nonstop_pwa_installed', 'true');
            applyStandaloneUI();
          }
        } catch (e) {}
        deferredPrompt = null;
      } else {
        showAppInstallModal();
      }
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initInstallButton);
  } else {
    initInstallButton();
  }
})();
