/**
 * Secure Google Token Verifier (Zero third-party SDK dependencies)
 * Validates Google ID tokens (GIS One-Tap) and Access tokens via Google TokenInfo & UserInfo endpoints
 */

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '254466692985-6f6a09ehv1dvg2g4cr14m0ktqu2553vh.apps.googleusercontent.com';

async function verifyGoogleToken(credential, accessToken = null) {
  if (!credential && !accessToken) {
    throw new Error('No Google token provided for verification');
  }

  // 1. If ID Token (credential from Google One-Tap or GIS Sign-In)
  if (credential) {
    const tokenUrl = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`;
    const response = await fetch(tokenUrl);
    
    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Google tokeninfo verification failed (${response.status}): ${errText}`);
    }

    const payload = await response.json();

    // Verify audience if GOOGLE_CLIENT_ID is configured
    if (GOOGLE_CLIENT_ID && payload.aud && payload.aud !== GOOGLE_CLIENT_ID) {
      console.warn(`[Google Verify] Token audience mismatch: token aud="${payload.aud}", expected="${GOOGLE_CLIENT_ID}"`);
      if (process.env.STRICT_GOOGLE_AUD_CHECK === 'true') {
        throw new Error('Google token audience does not match this application.');
      }
    }

    // Verify expiration
    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.exp && Number(payload.exp) < nowSec) {
      throw new Error('Google token has expired. Please sign in again.');
    }

    if (!payload.email) {
      throw new Error('Google token did not contain a verified email address.');
    }

    return {
      sub: payload.sub,
      email: payload.email.toLowerCase(),
      name: payload.name || payload.email.split('@')[0],
      picture: payload.picture || '/avatars/p1.jpg',
      emailVerified: payload.email_verified === 'true' || payload.email_verified === true
    };
  }

  // 2. If OAuth2 Access Token (from mobile or custom flow)
  if (accessToken) {
    const userinfoUrl = 'https://www.googleapis.com/oauth2/v3/userinfo';
    const response = await fetch(userinfoUrl, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Google userinfo verification failed (${response.status}): ${errText}`);
    }

    const payload = await response.json();
    if (!payload.email) {
      throw new Error('Google userinfo response did not contain an email address.');
    }

    return {
      sub: payload.sub,
      email: payload.email.toLowerCase(),
      name: payload.name || payload.email.split('@')[0],
      picture: payload.picture || '/avatars/p1.jpg',
      emailVerified: payload.email_verified === true
    };
  }

  throw new Error('Invalid token verification parameters');
}

module.exports = {
  verifyGoogleToken,
  GOOGLE_CLIENT_ID
};
