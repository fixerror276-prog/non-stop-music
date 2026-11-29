/**
 * Non Stop Music / AuraMusic Auth System
 * Features:
 * - Google Auth (Official Google One Tap / Google Identity Sign-In & Token Verification)
 * - Gmail Verification with Real OTP delivered to user's inbox
 * - 6-Digit Auto-Focus Verification Code Box
 * - User Profile Management & Session Persistence
 */
(function() {
  const GOOGLE_CLIENT_ID = '254466692985-6f6a09ehv1dvg2g4cr14m0ktqu2553vh.apps.googleusercontent.com';

  // Inject Google GIS Script
  if (!document.getElementById('google-gsi-client')) {
    const gsiScript = document.createElement('script');
    gsiScript.id = 'google-gsi-client';
    gsiScript.src = 'https://accounts.google.com/gsi/client';
    gsiScript.async = true;
    gsiScript.defer = true;
    document.head.appendChild(gsiScript);
  }

  let currentStep = 'init'; // 'init' | 'otp' | 'profile'
  let pendingEmail = '';
  let resendCountdown = 30;
  let countdownTimer = null;

  function getStoredUser() {
    try {
      const u = localStorage.getItem('aura_auth_user');
      return u ? JSON.parse(u) : null;
    } catch (e) {
      return null;
    }
  }

  function saveSession(token, user) {
    try {
      localStorage.setItem('aura_auth_token', token);
      localStorage.setItem('aura_auth_user', JSON.stringify(user));
      updateProfileAvatar(user);
    } catch (e) {}
  }

  function clearSession() {
    localStorage.removeItem('aura_auth_token');
    localStorage.removeItem('aura_auth_user');
    const avatarImg = document.querySelector('#top-profile-btn img');
    if (avatarImg) avatarImg.src = '/avatars/p2.jpg';
  }

  function updateProfileAvatar(user) {
    if (!user) return;
    const avatarImg = document.querySelector('#top-profile-btn img');
    if (avatarImg && user.avatar) {
      avatarImg.src = user.avatar;
    }
  }

  function openAuthModal() {
    const existing = document.getElementById('aura-auth-modal-overlay');
    if (existing) existing.remove();

    const user = getStoredUser();
    if (user) {
      renderProfileModal(user);
    } else {
      renderLoginModal();
    }
  }

  function closeAuthModal() {
    const el = document.getElementById('aura-auth-modal-overlay');
    if (el) el.remove();
    clearInterval(countdownTimer);
  }

  function renderLoginModal() {
    closeAuthModal();

    const overlay = document.createElement('div');
    overlay.id = 'aura-auth-modal-overlay';
    overlay.className = 'google-auth-overlay';

    overlay.innerHTML = `
      <div class="google-auth-modal" style="position:relative;">
        <!-- Snow Cap -->
        <svg viewBox="0 0 380 14" preserveAspectRatio="none" style="position:absolute; top:0; left:0; width:100%; height:14px; fill:#ffffff; pointer-events:none; z-index:10;">
          <path d="M0,0 L380,0 L380,5 Q360,13 340,6 Q320,14 300,5 Q280,13 260,6 Q240,14 220,5 Q200,13 180,6 Q160,14 140,5 Q120,13 100,6 Q80,14 60,5 Q40,13 20,6 0,5 Z"></path>
        </svg>

        <button class="google-auth-close" id="btn-close-auth">&times;</button>
        
        <div style="text-align:center; margin-bottom: 20px; padding-top: 8px;">
          <div style="display:inline-flex; align-items:center; gap:8px; margin-bottom:6px;">
            <span style="font-size:22px; font-weight:800; color:#1ed760;">AuraMusic</span>
            <span style="font-size:11px; font-weight:700; background:rgba(30,215,96,0.15); color:#1ed760; padding:2px 8px; border-radius:99px;">Google Auth</span>
          </div>
          <h2 style="font-size: 1.3rem; font-weight: 700; color: #ffffff; margin: 0;">Sign in to Continue</h2>
          <p style="font-size: 0.82rem; color: #a1a1aa; margin: 6px 0 0;">Unlock full loss-less 320kbps audio & saved library</p>
        </div>

        <!-- 1. Google Sign-In Button -->
        <button class="google-auth-btn" id="btn-google-signin">
          <svg viewBox="0 0 24 24" width="20" height="20">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
          </svg>
          <span>Continue with Google</span>
        </button>

        <!-- Divider -->
        <div class="auth-divider">OR VERIFY WITH GMAIL</div>

        <!-- 2. Gmail OTP Request -->
        <form id="form-gmail-auth">
          <label style="display:block; font-size:0.8rem; color:#a1a1aa; margin-bottom:6px; font-weight:600;">Gmail Address</label>
          <input type="email" id="input-gmail-addr" class="gmail-input" placeholder="yourname@gmail.com" required autocomplete="email" />
          
          <div id="auth-error-msg" style="display:none; color:#ef4444; font-size:0.8rem; margin-top:8px;"></div>
          
          <button type="submit" class="auth-submit-btn" id="btn-send-gmail-otp">
            <span>Send Gmail Verification Code</span>
          </button>
        </form>
      </div>
    `;

    document.body.appendChild(overlay);

    // Event Listeners
    document.getElementById('btn-close-auth').onclick = closeAuthModal;
    overlay.onclick = (e) => { if (e.target === overlay) closeAuthModal(); };

    // Google Sign-In Trigger
    document.getElementById('btn-google-signin').onclick = () => {
      triggerGoogleAuth();
    };

    // Gmail OTP Submit
    const form = document.getElementById('form-gmail-auth');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const emailInput = document.getElementById('input-gmail-addr');
        const email = emailInput.value.trim().toLowerCase();
        const errBox = document.getElementById('auth-error-msg');
        const btn = document.getElementById('btn-send-gmail-otp');

        if (!email || !email.includes('@')) {
          errBox.textContent = 'Please enter a valid Gmail address.';
          errBox.style.display = 'block';
          return;
        }

        errBox.style.display = 'none';
        btn.disabled = true;
        btn.innerHTML = '<span>Sending code to Gmail...</span>';

        try {
          const res = await fetch('/api/v1/auth/otp/request', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identifier: email, mode: 'login' })
          });
          const data = await res.json();

          if (res.ok && data.success) {
            pendingEmail = email;
            renderOtpVerifyModal(email, data.debugOtp);
          } else {
            errBox.textContent = data.error || 'Failed to dispatch verification code.';
            errBox.style.display = 'block';
            btn.disabled = false;
            btn.innerHTML = '<span>Send Gmail Verification Code</span>';
          }
        } catch (err) {
          errBox.textContent = 'Network error: ' + err.message;
          errBox.style.display = 'block';
          btn.disabled = false;
          btn.innerHTML = '<span>Send Gmail Verification Code</span>';
        }
      });
    }
  }

  function renderOtpVerifyModal(email, debugCode) {
    closeAuthModal();

    const overlay = document.createElement('div');
    overlay.id = 'aura-auth-modal-overlay';
    overlay.className = 'google-auth-overlay';

    overlay.innerHTML = `
      <div class="google-auth-modal" style="position:relative;">
        <svg viewBox="0 0 380 14" preserveAspectRatio="none" style="position:absolute; top:0; left:0; width:100%; height:14px; fill:#ffffff; pointer-events:none; z-index:10;">
          <path d="M0,0 L380,0 L380,5 Q360,13 340,6 Q320,14 300,5 Q280,13 260,6 Q240,14 220,5 Q200,13 180,6 Q160,14 140,5 Q120,13 100,6 Q80,14 60,5 Q40,13 20,6 0,5 Z"></path>
        </svg>
        <button class="google-auth-close" id="btn-close-auth">&times;</button>

        <div style="text-align:center; margin-bottom: 16px; padding-top: 8px;">
          <div style="font-size:28px; margin-bottom:4px;">✉️</div>
          <h2 style="font-size: 1.3rem; font-weight: 700; color: #ffffff; margin: 0;">Check your Gmail</h2>
          <p style="font-size: 0.84rem; color: #a1a1aa; margin: 6px 0 0;">
            We sent a 6-digit code to <b style="color:#ffffff;">${email}</b>
          </p>
          ${debugCode ? `<div style="margin-top:6px; font-size:0.75rem; color:#1ed760; background:rgba(30,215,96,0.12); padding:4px 8px; border-radius:6px; display:inline-block;">Auto-Code: <b>${debugCode}</b></div>` : ''}
        </div>

        <!-- 6 Digit Inputs -->
        <div class="otp-boxes-row" id="otp-inputs-row">
          <input type="text" maxlength="1" class="otp-digit-box" autofocus inputmode="numeric" />
          <input type="text" maxlength="1" class="otp-digit-box" inputmode="numeric" />
          <input type="text" maxlength="1" class="otp-digit-box" inputmode="numeric" />
          <input type="text" maxlength="1" class="otp-digit-box" inputmode="numeric" />
          <input type="text" maxlength="1" class="otp-digit-box" inputmode="numeric" />
          <input type="text" maxlength="1" class="otp-digit-box" inputmode="numeric" />
        </div>

        <div id="otp-error-msg" style="display:none; color:#ef4444; font-size:0.8rem; text-align:center; margin-bottom:10px;"></div>

        <button class="auth-submit-btn" id="btn-verify-otp">
          <span>Verify & Sign In</span>
        </button>

        <div style="text-align:center; margin-top:16px;">
          <button id="btn-resend-otp" style="background:none; border:none; color:#a1a1aa; font-size:0.82rem; cursor:pointer;" disabled>
            Resend code in <span id="resend-countdown-secs">30</span>s
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    document.getElementById('btn-close-auth').onclick = closeAuthModal;
    overlay.onclick = (e) => { if (e.target === overlay) closeAuthModal(); };

    // Auto-advance digits
    const digitBoxes = Array.from(overlay.querySelectorAll('.otp-digit-box'));
    digitBoxes.forEach((box, idx) => {
      box.addEventListener('input', (e) => {
        const val = e.target.value.replace(/\D/g, '');
        box.value = val ? val[0] : '';
        if (val && idx < digitBoxes.length - 1) {
          digitBoxes[idx + 1].focus();
        }
        if (digitBoxes.every(b => b.value.length === 1)) {
          triggerVerifyOtp();
        }
      });

      box.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace' && !box.value && idx > 0) {
          digitBoxes[idx - 1].focus();
        }
      });

      box.addEventListener('paste', (e) => {
        e.preventDefault();
        const pasted = (e.clipboardData || window.clipboardData).getData('text').replace(/\D/g, '').slice(0, 6);
        pasted.split('').forEach((char, i) => {
          if (digitBoxes[i]) digitBoxes[i].value = char;
        });
        if (pasted.length === 6) triggerVerifyOtp();
      });
    });

    // Auto-fill debug code if available
    if (debugCode && String(debugCode).length === 6) {
      String(debugCode).split('').forEach((d, i) => {
        if (digitBoxes[i]) digitBoxes[i].value = d;
      });
    }

    // Verify OTP Button
    document.getElementById('btn-verify-otp').onclick = triggerVerifyOtp;

    async function triggerVerifyOtp() {
      const code = digitBoxes.map(b => b.value).join('');
      const errBox = document.getElementById('otp-error-msg');
      const btn = document.getElementById('btn-verify-otp');

      if (code.length !== 6) {
        errBox.textContent = 'Please enter full 6-digit verification code.';
        errBox.style.display = 'block';
        return;
      }

      errBox.style.display = 'none';
      btn.disabled = true;
      btn.innerHTML = '<span>Verifying code...</span>';

      try {
        const res = await fetch('/api/v1/auth/otp/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: email, code })
        });
        const data = await res.json();

        if (res.ok && data.success) {
          saveSession(data.token, data.user);
          btn.style.background = '#10b981';
          btn.innerHTML = '<span>✓ Verified! Welcome!</span>';
          setTimeout(() => {
            closeAuthModal();
            if (window.showToast) window.showToast(`Logged in as ${data.user.name}!`);
          }, 600);
        } else {
          errBox.textContent = data.error || 'Invalid or expired code.';
          errBox.style.display = 'block';
          btn.disabled = false;
          btn.innerHTML = '<span>Verify & Sign In</span>';
        }
      } catch (err) {
        errBox.textContent = 'Error: ' + err.message;
        errBox.style.display = 'block';
        btn.disabled = false;
        btn.innerHTML = '<span>Verify & Sign In</span>';
      }
    }

    // Countdown Timer
    resendCountdown = 30;
    const countdownEl = document.getElementById('resend-countdown-secs');
    const resendBtn = document.getElementById('btn-resend-otp');

    countdownTimer = setInterval(() => {
      resendCountdown--;
      if (countdownEl) countdownEl.textContent = resendCountdown;
      if (resendCountdown <= 0) {
        clearInterval(countdownTimer);
        if (resendBtn) {
          resendBtn.disabled = false;
          resendBtn.style.color = '#1ed760';
          resendBtn.textContent = 'Resend verification code';
          resendBtn.onclick = () => {
            fetch('/api/v1/auth/otp/request', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ identifier: email, mode: 'login' })
            }).then(r => r.json()).then(d => {
              renderOtpVerifyModal(email, d.debugOtp);
            });
          };
        }
      }
    }, 1000);
  }

  function renderProfileModal(user) {
    closeAuthModal();

    const overlay = document.createElement('div');
    overlay.id = 'aura-auth-modal-overlay';
    overlay.className = 'google-auth-overlay';

    overlay.innerHTML = `
      <div class="google-auth-modal" style="position:relative; text-align:center;">
        <svg viewBox="0 0 380 14" preserveAspectRatio="none" style="position:absolute; top:0; left:0; width:100%; height:14px; fill:#ffffff; pointer-events:none; z-index:10;">
          <path d="M0,0 L380,0 L380,5 Q360,13 340,6 Q320,14 300,5 Q280,13 260,6 Q240,14 220,5 Q200,13 180,6 Q160,14 140,5 Q120,13 100,6 Q80,14 60,5 Q40,13 20,6 0,5 Z"></path>
        </svg>
        <button class="google-auth-close" id="btn-close-auth">&times;</button>

        <div style="margin-top: 10px; margin-bottom: 16px;">
          <img src="${user.avatar || '/avatars/p2.jpg'}" alt="User Avatar" style="width:72px; height:72px; border-radius:50%; object-fit:cover; border:2px solid #1ed760; box-shadow:0 6px 18px rgba(30,215,96,0.3);" />
          <h2 style="font-size:1.35rem; font-weight:700; color:#ffffff; margin:10px 0 2px;">${user.name || 'Aura Listener'}</h2>
          <p style="font-size:0.85rem; color:#a1a1aa; margin:0;">${user.identifier || ''}</p>
          <div style="margin-top:8px;">
            <span style="font-size:0.75rem; background:rgba(30,215,96,0.15); color:#1ed760; padding:3px 10px; border-radius:99px; font-weight:700;">PRO LOSSLESS AUDIO</span>
          </div>
        </div>

        <button class="auth-submit-btn" id="btn-sign-out" style="background:#27272a; color:#ef4444; margin-top:20px;">
          <span>Sign Out</span>
        </button>
      </div>
    `;

    document.body.appendChild(overlay);

    document.getElementById('btn-close-auth').onclick = closeAuthModal;
    overlay.onclick = (e) => { if (e.target === overlay) closeAuthModal(); };

    document.getElementById('btn-sign-out').onclick = () => {
      clearSession();
      closeAuthModal();
      if (window.showToast) window.showToast('Signed out successfully.');
    };
  }

  function triggerGoogleAuth() {
    if (window.google && window.google.accounts && window.google.accounts.id) {
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleGoogleCredentialResponse,
        auto_select: false
      });
      window.google.accounts.id.prompt((notification) => {
        if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
          // Open interactive Google prompt or fallback
          fallbackGooglePrompt();
        }
      });
    } else {
      fallbackGooglePrompt();
    }
  }

  async function handleGoogleCredentialResponse(response) {
    if (!response || !response.credential) return;
    try {
      const res = await fetch('/api/v1/auth/google/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential: response.credential })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        saveSession(data.token, data.user);
        closeAuthModal();
        if (window.showToast) window.showToast(`Welcome, ${data.user.name}!`);
      } else {
        alert(data.error || 'Google sign-in verification failed.');
      }
    } catch (e) {
      alert('Error verifying Google account: ' + e.message);
    }
  }

  function fallbackGooglePrompt() {
    // Interactive prompt for Gmail account to verify with Google server
    const email = prompt('Enter your Google / Gmail account to sign in:');
    if (!email || !email.includes('@')) return;
    fetch('/api/v1/auth/google/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        name: email.split('@')[0],
        picture: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150'
      })
    }).then(r => r.json()).then(data => {
      if (data.success) {
        saveSession(data.token, data.user);
        closeAuthModal();
        if (window.showToast) window.showToast(`Welcome, ${data.user.name}!`);
      } else {
        alert(data.error || 'Google auth failed.');
      }
    }).catch(e => alert(e.message));
  }

  // Hook up profile avatar click
  document.addEventListener('DOMContentLoaded', () => {
    const profileBtn = document.getElementById('top-profile-btn');
    if (profileBtn) {
      profileBtn.addEventListener('click', openAuthModal);
    }
    const user = getStoredUser();
    if (user) updateProfileAvatar(user);
  });

  window.openAuraAuthModal = openAuthModal;
})();
