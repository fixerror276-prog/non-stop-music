// AuraMusic WebAPK & PWA Installation Manager
(function() {
  let deferredPrompt = null;
  const APK_DOWNLOAD_URL = 'https://github.com/fixerror276-prog/auramusic/releases/download/apk-latest/AuraMusic.apk';

  // 1. Register Service Worker for full PWA / WebAPK support
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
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
    const btn = document.getElementById('aura-header-install-btn');
    if (btn) {
      btn.classList.add('ready-prompt');
    }
  });

  window.addEventListener('appinstalled', () => {
    console.log('🎉 [WebAPK] AuraMusic successfully installed as native WebAPK!');
    deferredPrompt = null;
    const btn = document.getElementById('aura-header-install-btn');
    if (btn) {
      btn.innerHTML = `
        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M20 6L9 17l-5-5"/>
        </svg>
        <span>Installed</span>
      `;
      btn.style.opacity = '0.7';
    }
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

        <div class="aura-install-actions">
          <button id="aura-modal-webapk-btn" class="aura-install-btn primary">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3m9 12v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4m4-9 5 5 5-5"/></svg>
            <span>Install WebAPK / App</span>
          </button>
          
          <a href="${APK_DOWNLOAD_URL}" download="AuraMusic.apk" target="_blank" id="aura-modal-apk-btn" class="aura-install-btn secondary">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            <span>Download Android APK (Direct)</span>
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
          // If native prompt is not active yet (e.g. running inside desktop Chrome or iOS Safari)
          const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
          if (isIOS) {
            alert('To install on iOS: Tap Share (⬆) and select "Add to Home Screen".');
          } else {
            alert('To install WebAPK: Tap browser menu (⋮) at top right and choose "Install app" or "Add to Home screen".\n\nOr click "Download Android APK" to get the APK directly!');
          }
        }
      });
    }

    const apkBtn = modal.querySelector('#aura-modal-apk-btn');
    if (apkBtn) {
      apkBtn.addEventListener('click', () => {
        setTimeout(() => modal.remove(), 1200);
      });
    }
  }

  // 4. Attach click listener to top bar install button
  function initInstallButton() {
    const installBtn = document.getElementById('aura-header-install-btn');
    if (!installBtn) return;

    installBtn.onclick = function(e) {
      e.preventDefault();
      e.stopPropagation();
      showAppInstallModal();
    };
  }

  // Expose globally
  window.AuraPWA = {
    showAppInstallModal,
    triggerInstallPrompt: () => {
      if (deferredPrompt) {
        deferredPrompt.prompt();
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
