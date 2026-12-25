/**
 * Production-Ready Dual Auth Client Controller (Non Stop Music / AuraMusic)
 * Features:
 * - Floating dark glassmorphic modal overlay (#121316 background, #1c1d22 card)
 * - Sign In Tab (Email + Password + Forgot Password + Google Sign-In)
 * - Sign Up Tab (Full Name + Email + Password + Confirmation)
 * - 6-Digit OTP Verification Screen (Auto-advance digits, paste support, 60s countdown)
 * - Forgot Password Multi-step Flow (Email -> 6-Digit OTP -> New Password)
 * - Google Identity Services (GIS SDK) One-Tap Prompt & Rendered Button
 * - Session Sync: localStorage ('auramusic_token', 'auramusic_user', 'mochy_user')
 * - Event Bus: 'auramusic:auth-change'
 */

(function () {
  'use strict';

  // Inject Dark Glassmorphic Auth Modal Styles
  if (!document.getElementById('auramusic-dual-auth-styles')) {
    const s = document.createElement('style');
    s.id = 'auramusic-dual-auth-styles';
    s.textContent = `
      .auramusic-auth-overlay {
        position: fixed;
        inset: 0;
        z-index: 9999999;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
        animation: authFadeIn 0.22s cubic-bezier(0.16, 1, 0.3, 1);
        box-sizing: border-box;
      }
      @keyframes authFadeIn {
        from { opacity: 0; transform: scale(0.97); }
        to { opacity: 1; transform: scale(1); }
      }
      .auth-backdrop {
        position: absolute;
        inset: 0;
        background: rgba(10, 10, 14, 0.82);
        backdrop-filter: blur(18px);
        -webkit-backdrop-filter: blur(18px);
      }
      .auth-card-modal {
        position: relative;
        width: 100%;
        max-width: 440px;
        background: #1c1d22;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 22px;
        padding: 30px 26px 26px;
        box-shadow: 0 24px 64px rgba(0, 0, 0, 0.88), inset 0 1px 0 rgba(255, 255, 255, 0.15);
        z-index: 2;
        box-sizing: border-box;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        color: #f1f5f9;
      }
      .auth-close-btn {
        position: absolute;
        top: 16px;
        right: 18px;
        background: rgba(255, 255, 255, 0.06);
        border: 1px solid rgba(255, 255, 255, 0.1);
        color: #94a3b8;
        font-size: 20px;
        width: 32px;
        height: 32px;
        border-radius: 50%;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.15s ease;
      }
      .auth-close-btn:hover {
        background: rgba(255, 255, 255, 0.12);
        color: #ffffff;
      }
      .auth-card-brand {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        margin-bottom: 20px;
      }
      .auth-brand-logo-circle {
        width: 36px;
        height: 36px;
        border-radius: 50%;
        overflow: hidden;
        border: 1.5px solid rgba(255, 255, 255, 0.2);
        box-shadow: 0 4px 12px rgba(254, 69, 89, 0.35);
      }
      .auth-brand-logo-circle img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
      .auth-brand-title {
        font-size: 19px;
        font-weight: 800;
        letter-spacing: -0.4px;
      }
      .auth-card-tabs {
        display: flex;
        background: #141518;
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 12px;
        padding: 4px;
        margin-bottom: 20px;
      }
      .auth-tab-btn {
        flex: 1;
        background: transparent;
        border: none;
        color: #94a3b8;
        font-size: 13.5px;
        font-weight: 700;
        padding: 9px 0;
        border-radius: 9px;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .auth-tab-btn.active {
        background: #24252a;
        color: #ffffff;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4);
      }
      .google-auth-fallback-btn {
        width: 100%;
        height: 44px;
        background: #ffffff;
        color: #1f2937;
        font-size: 14px;
        font-weight: 700;
        border: none;
        border-radius: 99px;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        cursor: pointer;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
        transition: transform 0.15s ease, background 0.15s ease;
      }
      .google-auth-fallback-btn:hover {
        background: #f8fafc;
        transform: scale(1.01);
      }
      .auth-divider {
        display: flex;
        align-items: center;
        text-align: center;
        margin: 18px 0;
        color: #64748b;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.8px;
      }
      .auth-divider::before, .auth-divider::after {
        content: '';
        flex: 1;
        border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      }
      .auth-divider span {
        padding: 0 10px;
      }
      .auth-field {
        margin-bottom: 16px;
      }
      .auth-field label {
        display: block;
        font-size: 12.5px;
        font-weight: 600;
        color: #cbd5e1;
        margin-bottom: 6px;
      }
      .auth-field input {
        width: 100%;
        height: 42px;
        background: #141518;
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 10px;
        padding: 0 14px;
        font-size: 14px;
        color: #ffffff;
        outline: none;
        box-sizing: border-box;
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
      }
      .auth-field input:focus {
        border-color: #fe4559;
        box-shadow: 0 0 0 2px rgba(254, 69, 89, 0.25);
      }
      .auth-submit-btn {
        width: 100%;
        height: 44px;
        background: #fe4559;
        color: #ffffff;
        font-size: 14px;
        font-weight: 800;
        border: none;
        border-radius: 99px;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        margin-top: 8px;
        box-shadow: 0 4px 14px rgba(254, 69, 89, 0.35);
        transition: transform 0.12s ease, background 0.15s ease;
      }
      .auth-submit-btn:hover {
        background: #e6384c;
        transform: scale(1.01);
      }
      .auth-submit-btn:disabled {
        opacity: 0.6;
        cursor: not-allowed;
      }
      .auth-link-subtle {
        font-size: 12px;
        color: #94a3b8;
        text-decoration: none;
        cursor: pointer;
        transition: color 0.15s ease;
      }
      .auth-link-subtle:hover {
        color: #fe4559;
        text-decoration: underline;
      }
      .auth-alert-error {
        background: rgba(239, 68, 68, 0.14);
        border: 1px solid rgba(239, 68, 68, 0.4);
        color: #fca5a5;
        font-size: 13px;
        font-weight: 600;
        padding: 10px 14px;
        border-radius: 10px;
        margin-bottom: 16px;
        line-height: 1.45;
      }
      .auth-alert-success {
        background: rgba(16, 185, 129, 0.14);
        border: 1px solid rgba(16, 185, 129, 0.4);
        color: #6ee7b7;
        font-size: 13px;
        font-weight: 600;
        padding: 10px 14px;
        border-radius: 10px;
        margin-bottom: 16px;
        line-height: 1.45;
      }
      .otp-boxes-row {
        display: flex;
        gap: 8px;
        justify-content: center;
        margin: 20px 0 24px;
      }
      .otp-digit-input {
        width: 44px;
        height: 50px;
        background: #141518;
        border: 1.5px solid rgba(255, 255, 255, 0.15);
        border-radius: 10px;
        font-size: 22px;
        font-weight: 800;
        text-align: center;
        color: #fe4559;
        outline: none;
        transition: all 0.15s ease;
      }
      .otp-digit-input:focus {
        border-color: #fe4559;
        box-shadow: 0 0 0 3px rgba(254, 69, 89, 0.28);
        background: #1c1d22;
      }
      .auth-resend-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-top: 16px;
        font-size: 12.5px;
        color: #94a3b8;
      }
      .auth-link-btn {
        background: none;
        border: none;
        color: #fe4559;
        font-weight: 700;
        font-size: 12.5px;
        cursor: pointer;
        padding: 0;
      }
      .auth-link-btn:disabled {
        color: #64748b;
        cursor: not-allowed;
      }
      .auth-spinner {
        width: 16px;
        height: 16px;
        border: 2px solid rgba(255, 255, 255, 0.3);
        border-top-color: #ffffff;
        border-radius: 50%;
        animation: authSpin 0.6s linear infinite;
        display: inline-block;
      }
      @keyframes authSpin {
        to { transform: rotate(360deg); }
      }
    `;
    document.head.appendChild(s);
  }

  const GOOGLE_CLIENT_ID = '254466692985-6f6a09ehv1dvg2g4cr14m0ktqu2553vh.apps.googleusercontent.com';

  // State
  let activeTab = 'signin'; // 'signin' | 'signup' | 'otp' | 'forgot_email' | 'forgot_otp' | 'forgot_newpass'
  let pendingEmail = '';
  let pendingName = '';
  let pendingPassword = '';
  let pendingOtpMode = 'register'; // 'register' | 'forgot'
  let resendCountdown = 60;
  let countdownTimer = null;
  let isSubmitting = false;

  // --------------------------------------------------------------------------
  // Storage & Session Helpers
  // --------------------------------------------------------------------------
  function getToken() {
    return localStorage.getItem('auramusic_token') || localStorage.getItem('aura_auth_token') || '';
  }

  function getStoredUser() {
    try {
      const raw = localStorage.getItem('auramusic_user') || localStorage.getItem('aura_auth_user') || localStorage.getItem('mochy_user');
      if (!raw) return null;
      const u = JSON.parse(raw);
      if (u && (u.isSignedIn || u.email || u.id)) return u;
      return null;
    } catch (e) {
      return null;
    }
  }

  function saveSession(token, user) {
    if (!token || !user) return;
    const syncedUser = {
      ...user,
      isSignedIn: true,
      isGuest: false
    };
    localStorage.setItem('auramusic_token', token);
    localStorage.setItem('aura_auth_token', token);
    localStorage.setItem('auramusic_user', JSON.stringify(syncedUser));
    localStorage.setItem('aura_auth_user', JSON.stringify(syncedUser));
    localStorage.setItem('mochy_user', JSON.stringify(syncedUser));

    // Update avatar elements across the app
    updateUIForUser(syncedUser);

    // Emit event bus
    window.dispatchEvent(new CustomEvent('auramusic:auth-change', { detail: { user: syncedUser, token } }));
  }

  function clearSession() {
    const token = getToken();
    localStorage.removeItem('auramusic_token');
    localStorage.removeItem('aura_auth_token');
    localStorage.removeItem('auramusic_user');
    localStorage.removeItem('aura_auth_user');
    localStorage.removeItem('auramusic_current_user');
    localStorage.removeItem('mochy_user');
    localStorage.removeItem('freefy_user');
    try { window.google?.accounts?.id?.disableAutoSelect?.(); } catch (e) {}

    // Notify backend to delete session from NeonDB
    if (token) {
      fetch('/api/v1/auth/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }
      }).catch(() => {});
    }

    // Reset avatars to guest
    updateUIForUser(null);
    window.dispatchEvent(new CustomEvent('auramusic:auth-change', { detail: { user: null, token: null } }));
  }

  function updateUIForUser(user) {
    const topGuest = document.getElementById('top-profile-guest-icon');
    const topImg = document.getElementById('top-profile-img');
    const searchGuest = document.getElementById('search-profile-guest-icon');
    const searchImg = document.getElementById('search-profile-img');

    if (user && user.isSignedIn && (user.avatar || user.picture)) {
      const pic = user.avatar || user.picture || '/avatars/p1.jpg';
      if (topGuest) topGuest.style.display = 'none';
      if (topImg) { topImg.src = pic; topImg.style.display = 'block'; }
      if (searchGuest) searchGuest.style.display = 'none';
      if (searchImg) { searchImg.src = pic; searchImg.style.display = 'block'; }
    } else {
      if (topGuest) topGuest.style.display = 'block';
      if (topImg) { topImg.src = ''; topImg.style.display = 'none'; }
      if (searchGuest) searchGuest.style.display = 'block';
      if (searchImg) { searchImg.src = ''; searchImg.style.display = 'none'; }
    }
  }

  // Check session validity with backend on boot
  async function validateSessionOnBoot() {
    const token = getToken();
    if (!token) return;
    try {
      const res = await fetch('/api/v1/auth/me', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const d = await res.json();
        if (d.user) saveSession(token, d.user);
      } else if (res.status === 401) {
        clearSession();
      }
    } catch (e) {}
  }

  // --------------------------------------------------------------------------
  // Google Identity Services (GIS) Integration
  // --------------------------------------------------------------------------
  function initGoogleGIS() {
    if (!document.getElementById('google-gsi-client')) {
      const script = document.createElement('script');
      script.id = 'google-gsi-client';
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = () => setupGoogleOneTap();
      document.head.appendChild(script);
    } else {
      setupGoogleOneTap();
    }
  }

  function setupGoogleOneTap() {
    if (!window.google || !window.google.accounts || !window.google.accounts.id) return;

    window.google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: handleGoogleCredentialResponse,
      auto_select: false,
      cancel_on_tap_outside: true
    });

    // Auto-prompt One-Tap only if user is not already logged in
    if (!getStoredUser()) {
      window.google.accounts.id.prompt((notification) => {
        if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
          console.log('[GIS] Google One-Tap bypassed or skipped');
        }
      });
    }

    renderGoogleButton();
  }

  function renderGoogleButton() {
    const container = document.getElementById('google-signin-btn-container');
    if (!container || !window.google || !window.google.accounts || !window.google.accounts.id) return;
    container.innerHTML = '';
    window.google.accounts.id.renderButton(container, {
      type: 'standard',
      theme: 'filled_black',
      size: 'large',
      text: 'continue_with',
      shape: 'pill',
      logo_alignment: 'left',
      width: '100%'
    });
  }

  async function handleGoogleCredentialResponse(response) {
    if (!response || !response.credential) return;
    try {
      showLoading(true);
      const res = await fetch('/api/v1/auth/google-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential: response.credential })
      });
      const data = await res.json();
      if (res.ok && data.status === 'success') {
        saveSession(data.token, data.user);
        closeAuthModal();
        if (window.showToast) window.showToast(`Welcome back, ${data.user.name}!`);
      } else {
        showAlert(data.message || 'Google sign-in failed', 'error');
      }
    } catch (err) {
      showAlert('Network error connecting to authentication server.', 'error');
    } finally {
      showLoading(false);
    }
  }

  // --------------------------------------------------------------------------
  // Modal DOM & Views
  // --------------------------------------------------------------------------
  function openAuthModal(view = 'signin') {
    activeTab = view;
    let overlay = document.getElementById('auramusic-auth-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'auramusic-auth-overlay';
      overlay.className = 'auramusic-auth-overlay';
      document.body.appendChild(overlay);
    }
    renderModalView();
  }

  function closeAuthModal() {
    const overlay = document.getElementById('auramusic-auth-overlay');
    if (overlay) overlay.remove();
    clearInterval(countdownTimer);
  }

  function renderModalView() {
    const overlay = document.getElementById('auramusic-auth-overlay');
    if (!overlay) return;

    let contentHtml = '';

    if (activeTab === 'signin') {
      contentHtml = `
        <div class="auth-card-tabs">
          <button class="auth-tab-btn active" onclick="window.AuraAuth.setTab('signin')">Sign In</button>
          <button class="auth-tab-btn" onclick="window.AuraAuth.setTab('signup')">Sign Up</button>
        </div>

        <div id="auth-alert-box" style="display:none;"></div>

        <!-- Google One-Tap / GIS Button -->
        <div id="google-signin-btn-container" style="margin-bottom: 20px; display:flex; justify-content:center; min-height:44px;">
          <button class="google-auth-fallback-btn" id="btn-fallback-google" onclick="window.AuraAuth.triggerGooglePopup()">
            <svg viewBox="0 0 24 24" width="18" height="18"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/></svg>
            <span>Continue with Google</span>
          </button>
        </div>

        <div class="auth-divider"><span>OR SIGN IN WITH EMAIL</span></div>

        <form id="auth-signin-form" onsubmit="window.AuraAuth.handleLogin(event)">
          <div class="auth-field">
            <label>Email Address</label>
            <input type="email" id="signin-email" required placeholder="name@example.com" autocomplete="email" />
          </div>

          <div class="auth-field">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <label>Password</label>
              <a href="javascript:void(0)" class="auth-link-subtle" onclick="window.AuraAuth.setTab('forgot_email')">Forgot password?</a>
            </div>
            <input type="password" id="signin-password" required placeholder="••••••••" autocomplete="current-password" />
          </div>

          <div style="display:flex; align-items:center; gap:8px; margin-bottom:18px;">
            <input type="checkbox" id="signin-remember" checked style="accent-color:#fe4559; cursor:pointer;" />
            <label for="signin-remember" style="font-size:13px; color:#cbd5e1; cursor:pointer;">Remember me for 30 days</label>
          </div>

          <button type="submit" class="auth-submit-btn" id="btn-submit-signin">
            <span>Sign In</span>
          </button>
        </form>
      `;
    } else if (activeTab === 'signup') {
      contentHtml = `
        <div class="auth-card-tabs">
          <button class="auth-tab-btn" onclick="window.AuraAuth.setTab('signin')">Sign In</button>
          <button class="auth-tab-btn active" onclick="window.AuraAuth.setTab('signup')">Sign Up</button>
        </div>

        <div id="auth-alert-box" style="display:none;"></div>

        <div id="google-signin-btn-container" style="margin-bottom: 20px; display:flex; justify-content:center; min-height:44px;">
          <button class="google-auth-fallback-btn" id="btn-fallback-google" onclick="window.AuraAuth.triggerGooglePopup()">
            <svg viewBox="0 0 24 24" width="18" height="18"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/></svg>
            <span>Continue with Google</span>
          </button>
        </div>

        <div class="auth-divider"><span>OR REGISTER WITH EMAIL</span></div>

        <form id="auth-signup-form" onsubmit="window.AuraAuth.handleRegisterSendOtp(event)">
          <div class="auth-field">
            <label>Full Name</label>
            <input type="text" id="signup-name" required placeholder="John Doe" autocomplete="name" />
          </div>

          <div class="auth-field">
            <label>Email Address</label>
            <input type="email" id="signup-email" required placeholder="name@example.com" autocomplete="email" />
          </div>

          <div class="auth-field">
            <label>Password (Letter + Number + Symbol, e.g. Music@123)</label>
            <input type="password" id="signup-password" minlength="6" required placeholder="e.g. Music@123" autocomplete="new-password" />
          </div>

          <div class="auth-field">
            <label>Confirm Password</label>
            <input type="password" id="signup-password-confirm" minlength="6" required placeholder="••••••••" autocomplete="new-password" />
          </div>

          <button type="submit" class="auth-submit-btn" id="btn-submit-signup">
            <span>Create Account &amp; Send OTP</span>
          </button>
        </form>
      `;
    } else if (activeTab === 'otp') {
      contentHtml = `
        <div style="text-align:center; margin-bottom: 20px;">
          <h3 style="font-size:22px; font-weight:800; color:#ffffff; margin:0 0 6px 0;">Verify Your Email</h3>
          <p style="font-size:14px; color:#94a3b8; margin:0; line-height:1.5;">
            We sent a 6-digit verification code to<br/>
            <strong style="color:#ffffff;">${pendingEmail}</strong>
          </p>
        </div>

        <div id="auth-alert-box" style="display:none;"></div>

        <!-- 6 OTP Boxes with Auto Focus (Numeric Keypad Locked) -->
        <div class="otp-boxes-row" id="otp-inputs-row">
          <input type="tel" inputmode="numeric" pattern="[0-9]*" autocomplete="one-time-code" maxlength="1" class="otp-digit-input" data-index="0" autofocus />
          <input type="tel" inputmode="numeric" pattern="[0-9]*" autocomplete="off" maxlength="1" class="otp-digit-input" data-index="1" />
          <input type="tel" inputmode="numeric" pattern="[0-9]*" autocomplete="off" maxlength="1" class="otp-digit-input" data-index="2" />
          <input type="tel" inputmode="numeric" pattern="[0-9]*" autocomplete="off" maxlength="1" class="otp-digit-input" data-index="3" />
          <input type="tel" inputmode="numeric" pattern="[0-9]*" autocomplete="off" maxlength="1" class="otp-digit-input" data-index="4" />
          <input type="tel" inputmode="numeric" pattern="[0-9]*" autocomplete="off" maxlength="1" class="otp-digit-input" data-index="5" />
        </div>

        <button type="button" class="auth-submit-btn" id="btn-submit-otp" onclick="window.AuraAuth.handleVerifyOtp()">
          <span>Verify &amp; Complete</span>
        </button>

        <div class="auth-resend-row">
          <span>Didn't receive the email?</span>
          <button type="button" id="btn-resend-otp" class="auth-link-btn" onclick="window.AuraAuth.handleResendOtp()" disabled>
            Resend in <span id="resend-countdown">60</span>s
          </button>
        </div>

        <div style="text-align:center; margin-top:16px;">
          <a href="javascript:void(0)" class="auth-link-subtle" onclick="window.AuraAuth.setTab('${pendingOtpMode === 'register' ? 'signup' : 'signin'}')">
            &larr; Back to ${pendingOtpMode === 'register' ? 'Registration' : 'Sign In'}
          </a>
        </div>
      `;
    } else if (activeTab === 'forgot_email') {
      contentHtml = `
        <div style="text-align:center; margin-bottom: 20px;">
          <h3 style="font-size:22px; font-weight:800; color:#ffffff; margin:0 0 6px 0;">Reset Password</h3>
          <p style="font-size:14px; color:#94a3b8; margin:0; line-height:1.5;">
            Enter your account email and we'll send a 6-digit OTP code to reset your password.
          </p>
        </div>

        <div id="auth-alert-box" style="display:none;"></div>

        <form id="auth-forgot-email-form" onsubmit="window.AuraAuth.handleForgotSendOtp(event)">
          <div class="auth-field">
            <label>Registered Email Address</label>
            <input type="email" id="forgot-email" required placeholder="name@example.com" />
          </div>

          <button type="submit" class="auth-submit-btn">
            <span>Send Reset Code</span>
          </button>
        </form>

        <div style="text-align:center; margin-top:16px;">
          <a href="javascript:void(0)" class="auth-link-subtle" onclick="window.AuraAuth.setTab('signin')">
            &larr; Back to Sign In
          </a>
        </div>
      `;
    } else if (activeTab === 'forgot_newpass') {
      contentHtml = `
        <div style="text-align:center; margin-bottom: 20px;">
          <h3 style="font-size:22px; font-weight:800; color:#ffffff; margin:0 0 6px 0;">Set New Password</h3>
          <p style="font-size:14px; color:#94a3b8; margin:0; line-height:1.5;">
            Create a secure new password for <strong>${pendingEmail}</strong>
          </p>
        </div>

        <div id="auth-alert-box" style="display:none;"></div>

        <form id="auth-forgot-reset-form" onsubmit="window.AuraAuth.handleForgotResetPass(event)">
          <div class="auth-field">
            <label>New Password (Letter + Number + Symbol, e.g. Music@123)</label>
            <input type="password" id="forgot-new-pass" minlength="6" required placeholder="e.g. Music@123" autocomplete="new-password" />
          </div>

          <div class="auth-field">
            <label>Confirm New Password</label>
            <input type="password" id="forgot-new-pass-confirm" minlength="6" required placeholder="••••••••" autocomplete="new-password" />
          </div>

          <button type="submit" class="auth-submit-btn">
            <span>Update Password</span>
          </button>
        </form>
      `;
    }

    overlay.innerHTML = `
      <div class="auth-backdrop" onclick="window.AuraAuth.closeModal()"></div>
      <div class="auth-card-modal">
        <button class="auth-close-btn" onclick="window.AuraAuth.closeModal()">&times;</button>
        
        <div class="auth-card-brand">
          <div class="auth-brand-logo-circle">
            <img src="/spiderman-logo.png" class="app-brand-logo-img" alt="Logo" />
          </div>
          <div class="auth-brand-title">
            <span style="color:#fe4559;">Non Stop</span> <span style="color:#ffffff;">Music</span>
          </div>
        </div>

        ${contentHtml}
      </div>
    `;

    // Initialize inputs and GIS if needed
    if (activeTab === 'signin' || activeTab === 'signup') {
      setTimeout(() => renderGoogleButton(), 50);
    }

    if (activeTab === 'otp') {
      setupOtpInputHandlers();
      startResendCountdown();
    }

    if (activeTab === 'forgot_email' && pendingEmail) {
      const fe = document.getElementById('forgot-email');
      if (fe && !fe.value) fe.value = pendingEmail;
    }
  }

  function clearFieldErrors() {
    document.querySelectorAll('.auth-field-invalid').forEach(el => {
      el.classList.remove('auth-field-invalid');
      el.removeAttribute('aria-invalid');
      el.style.borderColor = '';
    });
  }

  function showAlert(msg, type = 'error', targetInputId = null) {
    const alertBox = document.getElementById('auth-alert-box');
    if (!alertBox) return;
    clearFieldErrors();
    alertBox.className = type === 'error' ? 'auth-alert-error' : 'auth-alert-success';
    alertBox.setAttribute('role', 'alert');
    alertBox.textContent = msg;
    alertBox.style.display = 'block';
    if (type === 'error' && targetInputId) {
      const inp = document.getElementById(targetInputId);
      if (inp) {
        inp.classList.add('auth-field-invalid');
        inp.setAttribute('aria-invalid', 'true');
        inp.style.borderColor = '#ff5b5b';
        inp.focus();
        inp.addEventListener('input', function onFix() {
          inp.classList.remove('auth-field-invalid');
          inp.removeAttribute('aria-invalid');
          inp.style.borderColor = '';
          inp.removeEventListener('input', onFix);
        });
      }
    }
  }

  function showLoading(loading) {
    isSubmitting = loading;
    const btns = document.querySelectorAll('.auth-submit-btn');
    btns.forEach(b => {
      b.disabled = loading;
      if (loading) {
        b.dataset.origText = b.dataset.origText || b.innerHTML;
        b.innerHTML = `<span class="auth-spinner"></span> Processing...`;
      } else if (b.dataset.origText) {
        b.innerHTML = b.dataset.origText;
      }
    });
  }

  // --------------------------------------------------------------------------
  // OTP Inputs Auto-Focus & Paste Handling
  // --------------------------------------------------------------------------
  function setupOtpInputHandlers() {
    const inputs = Array.from(document.querySelectorAll('.otp-digit-input'));
    if (!inputs.length) return;

    inputs.forEach((input, idx) => {
      input.addEventListener('input', (e) => {
        const val = input.value.replace(/[^0-9]/g, '');
        input.value = val ? val[val.length - 1] : '';
        if (input.value && idx < inputs.length - 1) {
          inputs[idx + 1].focus();
        }
      });

      input.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace' && !input.value && idx > 0) {
          inputs[idx - 1].focus();
        } else if (e.key === 'ArrowLeft' && idx > 0) {
          inputs[idx - 1].focus();
        } else if (e.key === 'ArrowRight' && idx < inputs.length - 1) {
          inputs[idx + 1].focus();
        }
      });

      input.addEventListener('paste', (e) => {
        e.preventDefault();
        const pasteData = (e.clipboardData || window.clipboardData).getData('text').replace(/[^0-9]/g, '');
        if (!pasteData) return;
        for (let i = 0; i < inputs.length; i++) {
          if (pasteData[i]) {
            inputs[i].value = pasteData[i];
          }
        }
        const lastIdx = Math.min(pasteData.length, inputs.length) - 1;
        if (lastIdx >= 0) inputs[lastIdx].focus();
      });
    });

    if (inputs[0]) inputs[0].focus();
  }

  function getOtpValue() {
    const inputs = Array.from(document.querySelectorAll('.otp-digit-input'));
    return inputs.map(i => i.value.trim()).join('');
  }

  function startResendCountdown() {
    clearInterval(countdownTimer);
    resendCountdown = 60;
    const resendBtn = document.getElementById('btn-resend-otp');
    const countdownSpan = document.getElementById('resend-countdown');
    if (!resendBtn) return;

    resendBtn.disabled = true;
    if (countdownSpan) countdownSpan.textContent = resendCountdown;

    countdownTimer = setInterval(() => {
      resendCountdown--;
      if (countdownSpan) countdownSpan.textContent = resendCountdown;
      if (resendCountdown <= 0) {
        clearInterval(countdownTimer);
        resendBtn.disabled = false;
        resendBtn.innerHTML = `Resend Code`;
      }
    }, 1000);
  }

  // --------------------------------------------------------------------------
  // Action Handlers
  // --------------------------------------------------------------------------

  // Login
  async function handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('signin-email').value.trim();
    const password = document.getElementById('signin-password').value;
    const rememberMe = document.getElementById('signin-remember').checked;

    try {
      showLoading(true);
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, rememberMe })
      });
      const data = await res.json();
      if (res.ok && data.status === 'success') {
        saveSession(data.token, data.user);
        closeAuthModal();
        if (window.showToast) window.showToast(`Signed in as ${data.user.name}`);
      } else {
        showAlert(data.message || 'Invalid email or password.', 'error');
      }
    } catch (err) {
      showAlert('Network error connecting to login server.', 'error');
    } finally {
      showLoading(false);
    }
  }

  // Register - Send OTP
  async function handleRegisterSendOtp(e) {
    e.preventDefault();
    const name = document.getElementById('signup-name').value.trim();
    const email = document.getElementById('signup-email').value.trim();
    const password = document.getElementById('signup-password').value;
    const confirm = document.getElementById('signup-password-confirm').value;

    if (!/^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9]).{6,}$/.test(password)) {
      return showAlert('Password must mix letters, a number & at least 1 symbol (e.g., Music@123).', 'error', 'signup-password');
    }
    if (password !== confirm) {
      return showAlert('Passwords do not match.', 'error', 'signup-password-confirm');
    }

    try {
      showLoading(true);
      const res = await fetch('/api/v1/auth/register/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password, password_confirmation: confirm })
      });
      const data = await res.json();
      if (res.ok && data.status === 'success') {
        pendingEmail = email;
        pendingName = name;
        pendingPassword = password;
        pendingOtpMode = 'register';
        openAuthModal('otp');
      } else if (res.status === 422 || res.status === 409 || /already exists|sign in or reset/i.test(data.message || '')) {
        pendingEmail = email;
        openAuthModal('signin');
        const se = document.getElementById('signin-email');
        const sp = document.getElementById('signin-password');
        if (se) se.value = email;
        if (sp) sp.focus();
        showAlert('Account already registered! Enter your password to sign in, or use Forgot password.', 'error');
      } else {
        showAlert(data.message || 'Could not send verification code.', 'error');
      }
    } catch (err) {
      showAlert('Network error sending verification code.', 'error');
    } finally {
      showLoading(false);
    }
  }

  // Verify OTP (Register or Forgot Password)
  async function handleVerifyOtp() {
    const code = getOtpValue();
    if (code.length !== 6) {
      return showAlert('Please enter all 6 digits of the verification code.', 'error');
    }

    try {
      showLoading(true);
      if (pendingOtpMode === 'register') {
        const res = await fetch('/api/v1/auth/register/verify-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: pendingEmail, code })
        });
        const data = await res.json();
        if (res.ok && data.status === 'success') {
          saveSession(data.token, data.user);
          closeAuthModal();
          if (window.showToast) window.showToast(`Account created! Welcome, ${data.user.name}`);
        } else {
          showAlert(data.message || 'Verification failed. Please check the code.', 'error');
        }
      } else if (pendingOtpMode === 'forgot') {
        const res = await fetch('/api/v1/auth/forgot-password/verify-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: pendingEmail, code })
        });
        const data = await res.json();
        if (res.ok && data.status === 'success') {
          window._verifiedResetCode = code;
          openAuthModal('forgot_newpass');
        } else {
          showAlert(data.message || 'Invalid or expired reset code.', 'error');
        }
      }
    } catch (err) {
      showAlert('Network error verifying code.', 'error');
    } finally {
      showLoading(false);
    }
  }

  // Resend OTP
  async function handleResendOtp() {
    try {
      showLoading(true);
      const endpoint = pendingOtpMode === 'register' ? '/api/v1/auth/register/send-otp' : '/api/v1/auth/forgot-password/send-otp';
      const body = pendingOtpMode === 'register' 
        ? { name: pendingName, email: pendingEmail, password: pendingPassword || 'Pass1234!' }
        : { email: pendingEmail };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (res.ok && data.status === 'success') {
        showAlert('New 6-digit code sent to your email!', 'success');
        startResendCountdown();
      } else {
        showAlert(data.message || 'Could not resend code. Please wait.', 'error');
      }
    } catch (err) {
      showAlert('Network error requesting resend.', 'error');
    } finally {
      showLoading(false);
    }
  }

  // Forgot Password - Send OTP
  async function handleForgotSendOtp(e) {
    e.preventDefault();
    const email = document.getElementById('forgot-email').value.trim();

    try {
      showLoading(true);
      const res = await fetch('/api/v1/auth/forgot-password/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      const data = await res.json();
      if (res.ok && data.status === 'success') {
        pendingEmail = email;
        pendingOtpMode = 'forgot';
        openAuthModal('otp');
      } else {
        showAlert(data.message || 'No account found with this email.', 'error');
      }
    } catch (err) {
      showAlert('Network error sending password reset code.', 'error');
    } finally {
      showLoading(false);
    }
  }

  // Forgot Password - Reset with New Password
  async function handleForgotResetPass(e) {
    e.preventDefault();
    const newPass = document.getElementById('forgot-new-pass').value;
    const confirm = document.getElementById('forgot-new-pass-confirm').value;

    if (!/^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9]).{6,}$/.test(newPass)) {
      return showAlert('Password must mix letters, a number & at least 1 symbol (e.g., Music@123).', 'error');
    }
    if (newPass !== confirm) {
      return showAlert('Passwords do not match.', 'error');
    }

    try {
      showLoading(true);
      const res = await fetch('/api/v1/auth/forgot-password/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: pendingEmail,
          code: window._verifiedResetCode || '',
          password: newPass
        })
      });
      const data = await res.json();
      if (res.ok && data.status === 'success') {
        openAuthModal('signin');
        showAlert('Password reset successful! Please sign in with your new password.', 'success');
      } else {
        showAlert(data.message || 'Could not update password.', 'error');
      }
    } catch (err) {
      showAlert('Network error resetting password.', 'error');
    } finally {
      showLoading(false);
    }
  }

  function triggerGooglePopup() {
    if (window.google && window.google.accounts && window.google.accounts.id) {
      window.google.accounts.id.prompt();
    } else {
      showAlert('Google Identity Services is initializing. Please tap again in a moment.', 'error');
    }
  }

  // --------------------------------------------------------------------------
  // Global API Exposure
  // --------------------------------------------------------------------------
  window.AuraAuth = {
    openModal: openAuthModal,
    closeModal: closeAuthModal,
    setTab: (tab) => {
      const typedEmail = (document.getElementById('signin-email')?.value || document.getElementById('signup-email')?.value || '').trim();
      if (typedEmail) pendingEmail = typedEmail;
      openAuthModal(tab);
      if (tab === 'forgot_email' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(pendingEmail)) {
        const fe = document.getElementById('forgot-email');
        if (fe) fe.value = pendingEmail;
        handleForgotSendOtp({ preventDefault: () => {} });
      }
    },
    handleLogin,
    handleRegisterSendOtp,
    handleVerifyOtp,
    handleResendOtp,
    handleForgotSendOtp,
    handleForgotResetPass,
    triggerGooglePopup,
    getStoredUser,
    getToken,
    logout: clearSession
  };

  window.openAuthModal = openAuthModal;
  window.openAuraAuthModal = openAuthModal;
  window.closeAuthModal = closeAuthModal;

  // On page load
  document.addEventListener('DOMContentLoaded', () => {
    initGoogleGIS();
    validateSessionOnBoot();
    const u = getStoredUser();
    if (u) updateUIForUser(u);
  });
})();
