import express from 'express';
import crypto from 'crypto';
import DB from './db.mjs';
import { sendBrevoOtpEmail } from './brevo_mailer.mjs';
import { verifyGoogleToken } from './google_verify.mjs';

const router = express.Router();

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

// 1. Registration Flow
router.post('/register/send-otp', async (req, res) => {
  try {
    const { name, email, password, password_confirmation } = req.body;
    if (!name || !name.trim()) return res.status(400).json({ status: 'error', message: 'Full name is required.' });
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return res.status(400).json({ status: 'error', message: 'A valid email is required.' });
    if (!password || password.length < 6) return res.status(400).json({ status: 'error', message: 'Password must be at least 6 characters long.' });
    if (password_confirmation && password !== password_confirmation) return res.status(400).json({ status: 'error', message: 'Passwords do not match.' });

    const cleanEmail = email.trim().toLowerCase();
    const existing = DB.findUserByEmail(cleanEmail);
    if (existing) return res.status(422).json({ status: 'error', message: 'Account already exists. Please sign in instead.' });

    const rawCode = String(crypto.randomInt(100000, 999999));
    const pHash = hashPassword(password);

    DB.savePendingRegistration({ email: cleanEmail, name: name.trim(), passwordHash: pHash, code: rawCode });

    sendBrevoOtpEmail({ to: cleanEmail, otpCode: rawCode, isPasswordReset: false }).catch(err => {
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
    res.status(500).json({ status: 'error', message: 'Internal server error while sending OTP.' });
  }
});

router.post('/register/verify-otp', async (req, res) => {
  try {
    const { email, code } = req.body;
    if (!email || !code) return res.status(400).json({ status: 'error', message: 'Email and 6-digit code are required.' });

    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = String(code).trim();
    const pending = DB.getPendingRegistration(cleanEmail);

    if (!pending) return res.status(400).json({ status: 'error', message: 'No pending registration found or code expired.' });
    if (Date.now() > pending.expiresAt) {
      DB.removePendingRegistration(cleanEmail);
      return res.status(400).json({ status: 'error', message: 'Verification code has expired.' });
    }

    if (pending.attempts >= 5) {
      DB.removePendingRegistration(cleanEmail);
      return res.status(429).json({ status: 'error', message: 'Too many incorrect attempts.' });
    }

    if (pending.code !== cleanCode) {
      const attempts = DB.incrementPendingAttempts(cleanEmail);
      return res.status(400).json({ status: 'error', message: `Incorrect code. ${5 - attempts} attempts remaining.` });
    }

    const newUser = DB.createUser({ name: pending.name, email: cleanEmail, passwordHash: pending.passwordHash, avatar: '/avatars/p1.jpg', authProvider: 'email' });
    DB.removePendingRegistration(cleanEmail);
    const session = DB.createSession(newUser, true);

    res.json({ status: 'success', message: 'Registration successful!', token: session.token, user: sanitizeUser(newUser) });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Internal server error verifying registration.' });
  }
});

// 2. Login & Session Flow
router.post('/login', async (req, res) => {
  try {
    const { email, password, rememberMe = true } = req.body;
    if (!email || !password) return res.status(400).json({ status: 'error', message: 'Email and password are required.' });

    const cleanEmail = email.trim().toLowerCase();
    const user = DB.findUserByEmail(cleanEmail);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ status: 'error', message: 'Invalid email or password.' });
    }

    const session = DB.createSession(user, rememberMe);
    res.json({ status: 'success', message: 'Signed in successfully!', token: session.token, user: sanitizeUser(user) });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Internal server error during login.' });
  }
});

router.get('/me', async (req, res) => {
  try {
    const authHeader = req.headers['authorization'] || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) return res.status(401).json({ status: 'error', message: 'No Bearer token provided.' });

    const session = DB.getSession(token);
    if (!session) return res.status(401).json({ status: 'error', message: 'Session is invalid or expired.' });

    const user = DB.findUserById(session.userId);
    if (!user) return res.status(404).json({ status: 'error', message: 'User account not found.' });

    res.json({ status: 'success', user: sanitizeUser(user) });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Error retrieving user session.' });
  }
});

router.post('/logout', async (req, res) => {
  try {
    const authHeader = req.headers['authorization'] || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim() || req.body?.token;
    if (token) DB.removeSession(token);
    res.json({ status: 'success', message: 'Logged out successfully.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Error during logout.' });
  }
});

// 3. Google OAuth & One-Tap Integration
router.post('/google-login', async (req, res) => {
  try {
    const { credential, access_token } = req.body;
    if (!credential && !access_token) {
      return res.status(400).json({ status: 'error', message: 'Google credential or access_token is required.' });
    }

    const googleProfile = await verifyGoogleToken(credential, access_token);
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
    res.json({ status: 'success', message: 'Google authentication successful!', token: session.token, user: sanitizeUser(user) });
  } catch (err) {
    res.status(401).json({ status: 'error', message: err.message || 'Google token verification failed.' });
  }
});

// 4. Forgot / Reset Password Flow
router.post('/forgot-password/send-otp', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ status: 'error', message: 'Valid email is required.' });

    const cleanEmail = email.trim().toLowerCase();
    const user = DB.findUserByEmail(cleanEmail);
    if (!user) return res.status(404).json({ status: 'error', message: 'No account found with this email address.' });

    const rawCode = String(crypto.randomInt(100000, 999999));
    DB.savePasswordReset({ email: cleanEmail, code: rawCode });

    sendBrevoOtpEmail({ to: cleanEmail, otpCode: rawCode, isPasswordReset: true }).catch(err => {
      console.warn(`[BREVO NOTICE] Could not deliver email to ${cleanEmail}:`, err.message);
    });

    res.json({ status: 'success', message: 'Password reset code sent to your email.', email: cleanEmail, expiresIn: 600 });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Error sending reset code.' });
  }
});

router.post('/forgot-password/reset', async (req, res) => {
  try {
    const { email, code, password } = req.body;
    if (!email || !code || !password) return res.status(400).json({ status: 'error', message: 'Email, code, and password are required.' });
    if (password.length < 6) return res.status(400).json({ status: 'error', message: 'Password must be at least 6 characters.' });

    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = String(code).trim();
    const resetRecord = DB.getPasswordReset(cleanEmail);

    if (!resetRecord) return res.status(400).json({ status: 'error', message: 'No active reset request found or code expired.' });
    if (Date.now() > resetRecord.expiresAt) {
      DB.removePasswordReset(cleanEmail);
      return res.status(400).json({ status: 'error', message: 'Code has expired.' });
    }

    if (resetRecord.code !== cleanCode) {
      const attempts = DB.incrementResetAttempts(cleanEmail);
      return res.status(400).json({ status: 'error', message: `Incorrect code. ${5 - attempts} attempts remaining.` });
    }

    const user = DB.findUserByEmail(cleanEmail);
    if (!user) return res.status(404).json({ status: 'error', message: 'User not found.' });

    const newHash = hashPassword(password);
    DB.updateUser(user.id, { passwordHash: newHash });
    DB.invalidateUserSessions(user.id);
    DB.removePasswordReset(cleanEmail);

    res.json({ status: 'success', message: 'Password updated successfully! Please sign in.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Error resetting password.' });
  }
});

export default router;
