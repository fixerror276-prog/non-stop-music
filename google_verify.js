const https = require('https');

const DEFAULT_WEB_CLIENT_ID = '254466692985-6f6a09ehv1dvg2g4cr14m0ktqu2553vh.apps.googleusercontent.com';
const TOKENINFO_URL = 'https://oauth2.googleapis.com/tokeninfo';
const USERINFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo';

function getJson(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(parsed);
          } else {
            reject(new Error(parsed.error_description || parsed.error || `HTTP ${res.statusCode}`));
          }
        } catch (e) {
          reject(e);
        }
      });
    }).on('error', reject);
  });
}

async function verifyGoogleToken(idToken, accessToken) {
  if (idToken) {
    const info = await getJson(`${TOKENINFO_URL}?id_token=${encodeURIComponent(idToken)}`);
    if (!info.email) throw new Error('No email found in Google token.');
    return {
      email: info.email.toLowerCase(),
      name: info.name || info.email.split('@')[0],
      picture: info.picture || '/avatars/p1.jpg',
      sub: info.sub
    };
  } else if (accessToken) {
    const info = await getJson(`${USERINFO_URL}?access_token=${encodeURIComponent(accessToken)}`);
    if (!info.email) throw new Error('No email found in Google profile.');
    return {
      email: info.email.toLowerCase(),
      name: info.name || info.email.split('@')[0],
      picture: info.picture || '/avatars/p1.jpg',
      sub: info.sub
    };
  }
  throw new Error('Either idToken or accessToken is required.');
}

module.exports = {
  verifyGoogleToken,
  DEFAULT_WEB_CLIENT_ID
};
