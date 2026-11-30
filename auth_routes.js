const express = require('express');
const crypto = require('crypto');
const DB = require('./db.js');
const { sendBrevoOtpEmail } = require('./brevo_mailer.js');
const { verifyGoogleToken } = require('./google_verify.js');

const router = express.Router();

// Helper: Salted Password Hashing
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.createHash('sha256').update(password + salt).digest('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored) return false;
  if (stored.includes(':')) {
    const [salt, hash] = stored.split(':');
    const testHash = crypto.createHash('sha256').update(password + salt).digest('hex');
    return testHash === hash;
  }
  const legacyHash = crypto.createHash('sha256').update(password).digest('hex');
  return stored === legacyHash || stored === password;
}

function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, ...safe } = user;
  return safe;
}

// --------------------------------------------------------------------------
// 1. REGISTRATION FLOW
// --------------------------------------------------------------------------

// POST /api/v1/auth/register/send-otp
router.post('/register/send-otp', async (req, res) => {
  try {
    const { name, email, password, password_confirmation } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ status: 'error', message: 'Full name is required.' });
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ status: 'error', message: 'A valid email address is required.' });
    }

    if (!password || password.length < 6) {
      return res.status(400).json({ status: 'error', message: 'Password must be at least 6 characters long.' });
    }

    if (password_confirmation && password !== password_confirmation) {
      return res.status(400).json({ status: 'error', message: 'Passwords do not match.' });
    }

    const cleanEmail = email.trim().toLowerCase();

    // Check if account already exists
    const existing = DB.findUserByEmail(cleanEmail);
    if (existing) {
      return res.status(422).json({ status: 'error', message: 'Account already exists. Please sign in instead.' });
    }

    // Rate limiting on resend
    const pending = DB.getPendingRegistration(cleanEmail);
    if (pending && Date.now() - pending.createdAt < 30000) {
      const waitSec = Math.ceil((30000 - (Date.now() - pending.createdAt)) / 1000);
      return res.status(429).json({ status: 'error', message: `Please wait ${waitSec}s before requesting a new code.` });
    }

    const rawCode = String(crypto.randomInt(100000, 999999));
    const pHash = hashPassword(password);

    DB.savePendingRegistration({
      email: cleanEmail,
      name: name.trim(),
      passwordHash: pHash,
      code: rawCode
    });

    console.log(`[AUTH] Registration OTP for ${cleanEmail}: >>> ${rawCode} <<< (Expires in 10m)`);

    // Dispatch email via Brevo SMTP
    sendBrevoOtpEmail({
      to: cleanEmail,
      otpCode: rawCode,
      isPasswordReset: false
    }).catch(err => {
      console.warn(`[BREVO NOTICE] Could not deliver email to ${cleanEmail}:`, err.message);
    });

    res.json({
      status: 'success',
      message: 'Verification code sent to your email.',
      email: cleanEmail,
      expiresIn: 600,
      debugOtp: process.env.NODE_ENV !== 'production' ? rawCode : undefined
    });
  } catch (err) {
    console.error('[Register Send OTP Error]:', err);
    res.status(500).json({ status: 'error', message: 'Internal server error while sending OTP.' });
  }
});

// POST /api/v1/auth/register/verify-otp
router.post('/register/verify-otp', async (req, res) => {
  try {
    const { email, code } = req.body;
    if (!email || !code) {
      return res.status(400).json({ status: 'error', message: 'Email and 6-digit code are required.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = String(code).trim();

    const pending = DB.getPendingRegistration(cleanEmail);
    if (!pending) {
      return res.status(400).json({ status: 'error', message: 'No pending registration found or code expired. Please register again.' });
    }

    if (Date.now() > pending.expiresAt) {
      DB.removePendingRegistration(cleanEmail);
      return res.status(400).json({ status: 'error', message: 'Verification code has expired. Please request a new code.' });
    }

    if (pending.attempts >= 5) {
      DB.removePendingRegistration(cleanEmail);
      return res.status(429).json({ status: 'error', message: 'Too many incorrect attempts. Please start registration again.' });
    }

    if (pending.code !== cleanCode) {
      const attempts = DB.incrementPendingAttempts(cleanEmail);
      const remaining = 5 - attempts;
      return res.status(400).json({
        status: 'error',
        message: `Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
        remainingAttempts: remaining
      });
    }

    // OTP verified! Create persistent user
    const newUser = DB.createUser({
      name: pending.name,
      email: cleanEmail,
      passwordHash: pending.passwordHash,
      avatar: '/avatars/p1.jpg',
      authProvider: 'email'
    });

    DB.removePendingRegistration(cleanEmail);

    // Issue Bearer session token
    const session = DB.createSession(newUser, true);

    res.json({
      status: 'success',
      message: 'Registration successful! Welcome to Non Stop Music.',
      token: session.token,
      user: sanitizeUser(newUser)
    });
  } catch (err) {
    console.error('[Register Verify OTP Error]:', err);
    res.status(500).json({ status: 'error', message: 'Internal server error verifying registration.' });
  }
});

// --------------------------------------------------------------------------
// 2. LOGIN & SESSION FLOW
// --------------------------------------------------------------------------

// POST /api/v1/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password, rememberMe = true } = req.body;

    if (!email || !password) {
      return res.status(400).json({ status: 'error', message: 'Email and password are required.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const user = DB.findUserByEmail(cleanEmail);

    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ status: 'error', message: 'Invalid email or password.' });
    }

    const session = DB.createSession(user, rememberMe);

    res.json({
      status: 'success',
      message: 'Signed in successfully!',
      token: session.token,
      user: sanitizeUser(user)
    });
  } catch (err) {
    console.error('[Login Error]:', err);
    res.status(500).json({ status: 'error', message: 'Internal server error during login.' });
  }
});

// GET /api/v1/auth/me
router.get('/me', async (req, res) => {
  try {
    const authHeader = req.headers['authorization'] || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();

    if (!token) {
      return res.status(401).json({ status: 'error', message: 'Authentication required. No Bearer token provided.' });
    }

    const session = DB.getSession(token);
    if (!session) {
      return res.status(401).json({ status: 'error', message: 'Session is invalid or expired. Please sign in again.' });
    }

    const user = DB.findUserById(session.userId);
    if (!user) {
      return res.status(404).json({ status: 'error', message: 'User account not found.' });
    }

    res.json({
      status: 'success',
      user: sanitizeUser(user)
    });
  } catch (err) {
    console.error('[Auth Me Error]:', err);
    res.status(500).json({ status: 'error', message: 'Error retrieving user session.' });
  }
});

// POST /api/v1/auth/logout
router.post('/logout', async (req, res) => {
  try {
    const authHeader = req.headers['authorization'] || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim() || req.body?.token;

    if (token) {
      DB.removeSession(token);
    }

    res.json({
      status: 'success',
      message: 'Logged out successfully.'
    });
  } catch (err) {
    console.error('[Logout Error]:', err);
    res.status(500).json({ status: 'error', message: 'Error during logout.' });
  }
});

// --------------------------------------------------------------------------
// 3. GOOGLE OAUTH & ONE-TAP INTEGRATION
// --------------------------------------------------------------------------

// POST /api/v1/auth/google-login
router.post('/google-login', async (req, res) => {
  try {
    const { credential, access_token } = req.body;

    if (!credential && !access_token) {
      return res.status(400).json({ status: 'error', message: 'Google credential (ID Token) or access_token is required.' });
    }

    let googleProfile;
    try {
      googleProfile = await verifyGoogleToken(credential, access_token);
    } catch (verErr) {
      console.warn('[Google Verification Failed]:', verErr.message);
      return res.status(401).json({ status: 'error', message: verErr.message || 'Google token verification failed.' });
    }

    const cleanEmail = googleProfile.email.toLowerCase();
    let user = DB.findUserByEmail(cleanEmail);

    if (!user) {
      user = DB.createUser({
        name: googleProfile.name,
        email: cleanEmail,
        avatar: googleProfile.picture || '/avatars/p1.jpg',
        authProvider: 'google_oauth_consent'
      });
    } else {
      user = DB.updateUser(user.id, {
        name: googleProfile.name || user.name,
        avatar: googleProfile.picture || user.avatar
      });
    }

    const session = DB.createSession(user, true);

    res.json({
      status: 'success',
      message: 'Google authentication successful!',
      token: session.token,
      user: sanitizeUser(user)
    });
  } catch (err) {
    console.error('[Google Login Error]:', err);
    res.status(500).json({ status: 'error', message: 'Error processing Google sign in.' });
  }
});

// --------------------------------------------------------------------------
// 4. FORGOT / RESET PASSWORD FLOW
// --------------------------------------------------------------------------

// POST /api/v1/auth/forgot-password/send-otp
router.post('/forgot-password/send-otp', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ status: 'error', message: 'Valid email address is required.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const user = DB.findUserByEmail(cleanEmail);

    if (!user) {
      return res.status(404).json({ status: 'error', message: 'No account found with this email address.' });
    }

    // Rate limiting check
    const existingReset = DB.getPasswordReset(cleanEmail);
    if (existingReset && Date.now() - existingReset.createdAt < 30000) {
      const waitSec = Math.ceil((30000 - (Date.now() - existingReset.createdAt)) / 1000);
      return res.status(429).json({ status: 'error', message: `Please wait ${waitSec}s before requesting a new reset code.` });
    }

    const rawCode = String(crypto.randomInt(100000, 999999));
    DB.savePasswordReset({
      email: cleanEmail,
      code: rawCode
    });

    console.log(`[AUTH] Password Reset OTP for ${cleanEmail}: >>> ${rawCode} <<< (Expires in 10m)`);

    sendBrevoOtpEmail({
      to: cleanEmail,
      otpCode: rawCode,
      isPasswordReset: true
    }).catch(err => {
      console.warn(`[BREVO NOTICE] Could not deliver password reset email:`, err.message);
    });

    res.json({
      status: 'success',
      message: 'Password reset code sent to your email.',
      email: cleanEmail,
      expiresIn: 600,
      debugOtp: process.env.NODE_ENV !== 'production' ? rawCode : undefined
    });
  } catch (err) {
    console.error('[Forgot Password Send OTP Error]:', err);
    res.status(500).json({ status: 'error', message: 'Error sending password reset code.' });
  }
});

// POST /api/v1/auth/forgot-password/reset
router.post('/forgot-password/reset', async (req, res) => {
  try {
    const { email, code, password } = req.body;

    if (!email || !code || !password) {
      return res.status(400).json({ status: 'error', message: 'Email, verification code, and new password are required.' });
    }

    if (password.length < 6) {
      return res.status(400).json({ status: 'error', message: 'New password must be at least 6 characters long.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = String(code).trim();

    const resetRecord = DB.getPasswordReset(cleanEmail);
    if (!resetRecord) {
      return res.status(400).json({ status: 'error', message: 'No active password reset request found or code expired.' });
    }

    if (Date.now() > resetRecord.expiresAt) {
      DB.removePasswordReset(cleanEmail);
      return res.status(400).json({ status: 'error', message: 'Password reset code has expired. Please request a new one.' });
    }

    if (resetRecord.attempts >= 5) {
      DB.removePasswordReset(cleanEmail);
      return res.status(429).json({ status: 'error', message: 'Too many incorrect attempts. Request a new code.' });
    }

    if (resetRecord.code !== cleanCode) {
      const attempts = DB.incrementResetAttempts(cleanEmail);
      const remaining = 5 - attempts;
      return res.status(400).json({
        status: 'error',
        message: `Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
        remainingAttempts: remaining
      });
    }

    // OTP verified! Update password and invalidate old sessions
    const user = DB.findUserByEmail(cleanEmail);
    if (!user) {
      return res.status(404).json({ status: 'error', message: 'User account not found.' });
    }

    const newHash = hashPassword(password);
    DB.updateUser(user.id, { passwordHash: newHash });
    DB.invalidateUserSessions(user.id);
    DB.removePasswordReset(cleanEmail);

    res.json({
      status: 'success',
      message: 'Password updated successfully! You can now sign in with your new password.'
    });
  } catch (err) {
    console.error('[Password Reset Error]:', err);
    res.status(500).json({ status: 'error', message: 'Error resetting password.' });
  }
});

module.exports = router;
