import { neon } from '@neondatabase/serverless';

// In-memory fallback when DATABASE_URL is not configured yet
const memUsers = new Map();
const memOtps = new Map();
const memSessions = new Map();
const memGuests = new Map();
let memSiteConfig = {
  maintenanceMode: false,
  maintenanceMessage: '',
  announcement: '',
  signupsEnabled: true,
  appVersion: 'v2.6.0 • Lossless Edition',
  aboutDescription: 'Non Stop Music provides 100% free, unlimited, ad-free music streaming with lossless 320kbps audio quality, lockscreen controls, and offline listening.',
  creatorName: 'Made by Pankaj',
  instagramHandle: '@pankaj_hr03',
  whatsappNumber: '+91 91368 77471',
  supportEmail: 'pankaj200721@gmail.com',
  googleAnalyticsId: ''
};
let schemaInitialized = false;

function getPooledNeonUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return rawUrl;
  // Automatically route Neon Postgres hosts through Neon's PgBouncer connection pooler
  if (rawUrl.includes('.neon.tech') && !rawUrl.includes('-pooler.')) {
    return rawUrl.replace(/(@[^./]+)(\.[^/?]+\.neon\.tech)/i, '$1-pooler$2');
  }
  return rawUrl;
}

async function getSql(env) {
  if (!env || !env.DATABASE_URL) return null;
  const sql = neon(getPooledNeonUrl(env.DATABASE_URL));
  if (!schemaInitialized) {
    try {
      await sql`
        CREATE TABLE IF NOT EXISTS nsm_users (
          id TEXT PRIMARY KEY,
          email TEXT UNIQUE NOT NULL,
          name TEXT NOT NULL,
          password_hash TEXT,
          avatar TEXT DEFAULT '/avatars/p1.jpg',
          auth_provider TEXT DEFAULT 'email',
          created_at TIMESTAMPTZ DEFAULT NOW(),
          updated_at TIMESTAMPTZ DEFAULT NOW()
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS nsm_otps (
          identifier TEXT PRIMARY KEY,
          name TEXT,
          password_hash TEXT,
          code_hash TEXT NOT NULL,
          salt TEXT NOT NULL,
          mode TEXT DEFAULT 'login',
          attempts INT DEFAULT 0,
          resend_allowed_at BIGINT NOT NULL,
          expires_at BIGINT NOT NULL,
          created_at BIGINT NOT NULL
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS nsm_sessions (
          token TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          user_json JSONB NOT NULL,
          expires_at BIGINT NOT NULL,
          created_at BIGINT NOT NULL
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS nsm_guests (
          ip TEXT PRIMARY KEY,
          user_agent TEXT,
          country TEXT,
          visit_count INT DEFAULT 1,
          first_seen_at TIMESTAMPTZ DEFAULT NOW(),
          last_seen_at TIMESTAMPTZ DEFAULT NOW()
        )
      `;
      await sql`
        ALTER TABLE nsm_users ADD COLUMN IF NOT EXISTS is_banned BOOLEAN DEFAULT FALSE
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS nsm_site_config (
          key TEXT PRIMARY KEY,
          value_json JSONB NOT NULL,
          updated_at TIMESTAMPTZ DEFAULT NOW()
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS nsm_admin_logs (
          id TEXT PRIMARY KEY,
          admin_email TEXT NOT NULL,
          action TEXT NOT NULL,
          target TEXT,
          ip TEXT,
          details TEXT,
          created_at TIMESTAMPTZ DEFAULT NOW()
        )
      `;
      // Enable Row-Level Security (RLS) across all tables
      await sql`ALTER TABLE nsm_users ENABLE ROW LEVEL SECURITY`;
      await sql`ALTER TABLE nsm_otps ENABLE ROW LEVEL SECURITY`;
      await sql`ALTER TABLE nsm_sessions ENABLE ROW LEVEL SECURITY`;
      await sql`ALTER TABLE nsm_guests ENABLE ROW LEVEL SECURITY`;
      await sql`ALTER TABLE nsm_site_config ENABLE ROW LEVEL SECURITY`;
      await sql`ALTER TABLE nsm_admin_logs ENABLE ROW LEVEL SECURITY`;
      // Performance indexes for auth, sessions, OTP cleanup, guests & admin logs
      await sql`CREATE INDEX IF NOT EXISTS idx_nsm_users_created_at ON nsm_users (created_at DESC)`;
      await sql`CREATE INDEX IF NOT EXISTS idx_nsm_sessions_user_id ON nsm_sessions (user_id)`;
      await sql`CREATE INDEX IF NOT EXISTS idx_nsm_sessions_expires_at ON nsm_sessions (expires_at)`;
      await sql`CREATE INDEX IF NOT EXISTS idx_nsm_otps_expires_at ON nsm_otps (expires_at)`;
      await sql`CREATE INDEX IF NOT EXISTS idx_nsm_guests_last_seen ON nsm_guests (last_seen_at DESC)`;
      await sql`CREATE INDEX IF NOT EXISTS idx_nsm_admin_logs_created_at ON nsm_admin_logs (created_at DESC)`;
      schemaInitialized = true;
    } catch (e) {
      console.warn('[NeonDB] Schema init warning:', e.message);
    }
  }
  return sql;
}

export const AuthStore = {
  async ping(env) {
    if (!env || !env.DATABASE_URL) return { connected: false, reason: 'DATABASE_URL not set' };
    try {
      const sql = await getSql(env);
      await sql`SELECT 1`;
      return { connected: true };
    } catch (e) {
      return { connected: false, reason: e.message };
    }
  },

  async findUserByEmail(env, email) {
    const clean = (email || '').trim().toLowerCase();
    if (!clean) return null;
    const sql = await getSql(env);
    if (sql) {
      const rows = await sql`SELECT * FROM nsm_users WHERE email = ${clean} LIMIT 1`;
      if (!rows[0]) return null;
      const r = rows[0];
      return {
        id: r.id,
        email: r.email,
        identifier: r.email,
        name: r.name,
        passwordHash: r.password_hash,
        avatar: r.avatar,
        authProvider: r.auth_provider,
        isBanned: Boolean(r.is_banned),
        createdAt: r.created_at,
        updatedAt: r.updated_at
      };
    }
    return memUsers.get(clean) || null;
  },

  async upsertUser(env, { id, email, name, passwordHash = null, avatar = '/avatars/p1.jpg', authProvider = 'email' }) {
    const clean = (email || '').trim().toLowerCase();
    const sql = await getSql(env);
    if (sql) {
      const existing = await this.findUserByEmail(env, clean);
      if (existing) {
        await sql`
          UPDATE nsm_users
          SET name = ${name || existing.name},
              avatar = ${avatar || existing.avatar},
              password_hash = COALESCE(${passwordHash}, password_hash),
              updated_at = NOW()
          WHERE email = ${clean}
        `;
        return await this.findUserByEmail(env, clean);
      }
      await sql`
        INSERT INTO nsm_users (id, email, name, password_hash, avatar, auth_provider)
        VALUES (${id}, ${clean}, ${name}, ${passwordHash}, ${avatar}, ${authProvider})
      `;
      return await this.findUserByEmail(env, clean);
    }

    const existing = memUsers.get(clean);
    const user = existing
      ? { ...existing, name: name || existing.name, avatar: avatar || existing.avatar, passwordHash: passwordHash || existing.passwordHash, updatedAt: new Date().toISOString() }
      : { id, email: clean, identifier: clean, name, passwordHash, avatar, authProvider, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    memUsers.set(clean, user);
    return user;
  },

  async updatePassword(env, email, passwordHash) {
    const clean = (email || '').trim().toLowerCase();
    const sql = await getSql(env);
    if (sql) {
      await sql`UPDATE nsm_users SET password_hash = ${passwordHash}, updated_at = NOW() WHERE email = ${clean}`;
      return;
    }
    const u = memUsers.get(clean);
    if (u) {
      u.passwordHash = passwordHash;
      u.updatedAt = new Date().toISOString();
    }
  },

  async saveOtp(env, record) {
    const clean = (record.identifier || '').trim().toLowerCase();
    const sql = await getSql(env);
    if (sql) {
      await sql`
        INSERT INTO nsm_otps (identifier, name, password_hash, code_hash, salt, mode, attempts, resend_allowed_at, expires_at, created_at)
        VALUES (${clean}, ${record.name || null}, ${record.passwordHash || null}, ${record.hash}, ${record.salt}, ${record.mode || 'login'}, ${record.attempts || 0}, ${record.resendAllowedAt}, ${record.expiresAt}, ${record.createdAt})
        ON CONFLICT (identifier) DO UPDATE SET
          name = EXCLUDED.name,
          password_hash = EXCLUDED.password_hash,
          code_hash = EXCLUDED.code_hash,
          salt = EXCLUDED.salt,
          mode = EXCLUDED.mode,
          attempts = EXCLUDED.attempts,
          resend_allowed_at = EXCLUDED.resend_allowed_at,
          expires_at = EXCLUDED.expires_at,
          created_at = EXCLUDED.created_at
      `;
      return;
    }
    memOtps.set(clean, { ...record, identifier: clean });
  },

  async getOtp(env, identifier) {
    const clean = (identifier || '').trim().toLowerCase();
    const sql = await getSql(env);
    if (sql) {
      const rows = await sql`SELECT * FROM nsm_otps WHERE identifier = ${clean} LIMIT 1`;
      if (!rows[0]) return null;
      const r = rows[0];
      return {
        identifier: r.identifier,
        name: r.name,
        passwordHash: r.password_hash,
        hash: r.code_hash,
        salt: r.salt,
        mode: r.mode,
        attempts: Number(r.attempts) || 0,
        resendAllowedAt: Number(r.resend_allowed_at),
        expiresAt: Number(r.expires_at),
        createdAt: Number(r.created_at)
      };
    }
    return memOtps.get(clean) || null;
  },

  async incrementOtpAttempts(env, identifier) {
    const clean = (identifier || '').trim().toLowerCase();
    const sql = await getSql(env);
    if (sql) {
      await sql`UPDATE nsm_otps SET attempts = attempts + 1 WHERE identifier = ${clean}`;
      return;
    }
    const r = memOtps.get(clean);
    if (r) r.attempts = (r.attempts || 0) + 1;
  },

  async deleteOtp(env, identifier) {
    const clean = (identifier || '').trim().toLowerCase();
    const sql = await getSql(env);
    if (sql) {
      await sql`DELETE FROM nsm_otps WHERE identifier = ${clean}`;
      return;
    }
    memOtps.delete(clean);
  },

  async saveSession(env, token, user, expiresAt) {
    const createdAt = Date.now();
    const sql = await getSql(env);
    if (sql) {
      await sql`
        INSERT INTO nsm_sessions (token, user_id, user_json, expires_at, created_at)
        VALUES (${token}, ${user.id}, ${JSON.stringify(user)}::jsonb, ${expiresAt}, ${createdAt})
        ON CONFLICT (token) DO UPDATE SET user_json = EXCLUDED.user_json, expires_at = EXCLUDED.expires_at
      `;
      return;
    }
    memSessions.set(token, { token, user, expiresAt, createdAt });
  },

  async getSession(env, token) {
    if (!token) return null;
    const sql = await getSql(env);
    if (sql) {
      const rows = await sql`SELECT * FROM nsm_sessions WHERE token = ${token} LIMIT 1`;
      if (!rows[0]) return null;
      const r = rows[0];
      if (Date.now() > Number(r.expires_at)) {
        await sql`DELETE FROM nsm_sessions WHERE token = ${token}`;
        return null;
      }
      return {
        token: r.token,
        user: typeof r.user_json === 'string' ? JSON.parse(r.user_json) : r.user_json,
        expiresAt: Number(r.expires_at)
      };
    }
    const s = memSessions.get(token);
    if (!s) return null;
    if (Date.now() > s.expiresAt) {
      memSessions.delete(token);
      return null;
    }
    return s;
  },

  async deleteSession(env, token) {
    if (!token) return;
    const sql = await getSql(env);
    if (sql) {
      await sql`DELETE FROM nsm_sessions WHERE token = ${token}`;
      return;
    }
    memSessions.delete(token);
  },

  async trackGuest(env, { ip, userAgent = '', country = '' }) {
    const cleanIp = (ip || '').trim();
    if (!cleanIp || cleanIp === 'unknown') return null;
    const ua = String(userAgent || '').slice(0, 300);
    const ctry = String(country || '').slice(0, 16);
    const sql = await getSql(env);
    if (sql) {
      await sql`
        INSERT INTO nsm_guests (ip, user_agent, country, visit_count, first_seen_at, last_seen_at)
        VALUES (${cleanIp}, ${ua}, ${ctry}, 1, NOW(), NOW())
        ON CONFLICT (ip) DO UPDATE SET
          visit_count = nsm_guests.visit_count + 1,
          last_seen_at = NOW(),
          user_agent = COALESCE(NULLIF(${ua}, ''), nsm_guests.user_agent),
          country = COALESCE(NULLIF(${ctry}, ''), nsm_guests.country)
      `;
      return { ok: true };
    }
    const existing = memGuests.get(cleanIp);
    memGuests.set(cleanIp, {
      ip: cleanIp,
      userAgent: ua || existing?.userAgent || '',
      country: ctry || existing?.country || '',
      visitCount: (existing?.visitCount || 0) + 1,
      lastSeenAt: new Date().toISOString()
    });
    return { ok: true };
  },

  async getStats(env) {
    const sql = await getSql(env);
    if (sql) {
      const [uRows, gRows] = await Promise.all([
        sql`SELECT COUNT(*)::int AS total FROM nsm_users`,
        sql`SELECT COUNT(*)::int AS total FROM nsm_guests`
      ]);
      const users = uRows[0]?.total || 0;
      const guests = gRows[0]?.total || 0;
      return { users, guests, totalUniqueVisitors: users + guests };
    }
    return { users: memUsers.size, guests: memGuests.size, totalUniqueVisitors: memUsers.size + memGuests.size };
  },

  async getAdminDashboard(env) {
    const sql = await getSql(env);
    if (sql) {
      const [usersRows, guestsRows, sessRows, siteConfig, logRows] = await Promise.all([
        sql`SELECT id, email, name, avatar, auth_provider, password_hash, COALESCE(is_banned, FALSE) AS is_banned, created_at, updated_at FROM nsm_users ORDER BY created_at DESC LIMIT 200`,
        sql`SELECT ip, country, user_agent, visit_count, first_seen_at, last_seen_at FROM nsm_guests ORDER BY last_seen_at DESC LIMIT 200`,
        sql`SELECT COUNT(*)::int AS total FROM nsm_sessions WHERE expires_at > ${Date.now()}`,
        this.getSiteConfig(env),
        sql`SELECT id, admin_email, action, target, ip, details, created_at FROM nsm_admin_logs ORDER BY created_at DESC LIMIT 50`
      ]);
      return {
        dbConnected: true,
        siteConfig,
        adminLogs: logRows.map(l => ({
          id: l.id,
          adminEmail: l.admin_email,
          action: l.action,
          target: l.target || '-',
          ip: l.ip || '-',
          details: l.details || '',
          createdAt: l.created_at
        })),
        counts: {
          users: usersRows.length,
          guests: guestsRows.length,
          totalUniqueVisitors: usersRows.length + guestsRows.length,
          activeSessions: sessRows[0]?.total || 0
        },
        users: usersRows.map(r => ({
          id: r.id,
          email: r.email,
          name: r.name,
          avatar: r.avatar || '/avatars/p1.jpg',
          authProvider: r.auth_provider || 'email',
          isBanned: Boolean(r.is_banned),
          passwordHash: r.password_hash ? `${String(r.password_hash).slice(0, 28)}...` : '(Google OAuth)',
          hasPassword: Boolean(r.password_hash),
          createdAt: r.created_at,
          updatedAt: r.updated_at
        })),
        guests: guestsRows.map(g => ({
          ip: g.ip,
          country: g.country || '-',
          userAgent: g.user_agent || '',
          visitCount: g.visit_count || 1,
          firstSeenAt: g.first_seen_at,
          lastSeenAt: g.last_seen_at
        }))
      };
    }
    const users = Array.from(memUsers.values());
    const guests = Array.from(memGuests.values());
    return {
      dbConnected: false,
      siteConfig: memSiteConfig,
      counts: { users: users.length, guests: guests.length, totalUniqueVisitors: users.length + guests.length, activeSessions: memSessions.size },
      users: users.map(u => ({ id: u.id, email: u.email, name: u.name, avatar: u.avatar, authProvider: u.authProvider, isBanned: Boolean(u.isBanned), passwordHash: u.passwordHash ? `${u.passwordHash.slice(0, 28)}...` : '(Google OAuth)', hasPassword: Boolean(u.passwordHash), createdAt: u.createdAt })),
      guests
    };
  },

  async getSiteConfig(env) {
    const defaults = {
      maintenanceMode: false,
      maintenanceMessage: '',
      announcement: '',
      signupsEnabled: true,
      appVersion: 'v2.6.0 • Lossless Edition',
      aboutDescription: 'Non Stop Music provides 100% free, unlimited, ad-free music streaming with lossless 320kbps audio quality, lockscreen controls, and offline listening.',
      creatorName: 'Made by Pankaj',
      instagramHandle: '@pankaj_hr03',
      whatsappNumber: '+91 91368 77471',
      supportEmail: 'pankaj200721@gmail.com',
      googleAnalyticsId: ''
    };
    const sql = await getSql(env);
    if (sql) {
      try {
        const rows = await sql`SELECT value_json FROM nsm_site_config WHERE key = 'global' LIMIT 1`;
        if (rows[0]?.value_json) {
          const val = typeof rows[0].value_json === 'string' ? JSON.parse(rows[0].value_json) : rows[0].value_json;
          return { ...defaults, ...val };
        }
      } catch (e) {}
      return defaults;
    }
    return { ...defaults, ...memSiteConfig };
  },

  async saveSiteConfig(env, patch) {
    const current = await this.getSiteConfig(env);
    const next = {
      maintenanceMode: Boolean(patch.maintenanceMode ?? current.maintenanceMode),
      maintenanceMessage: String(patch.maintenanceMessage ?? current.maintenanceMessage ?? '').slice(0, 300),
      announcement: String(patch.announcement ?? current.announcement ?? '').slice(0, 300),
      signupsEnabled: patch.signupsEnabled !== undefined ? Boolean(patch.signupsEnabled) : current.signupsEnabled,
      appVersion: String(patch.appVersion ?? current.appVersion ?? '').slice(0, 80),
      aboutDescription: String(patch.aboutDescription ?? current.aboutDescription ?? '').slice(0, 500),
      creatorName: String(patch.creatorName ?? current.creatorName ?? '').slice(0, 80),
      instagramHandle: String(patch.instagramHandle ?? current.instagramHandle ?? '').slice(0, 80),
      whatsappNumber: String(patch.whatsappNumber ?? current.whatsappNumber ?? '').slice(0, 40),
      supportEmail: String(patch.supportEmail ?? current.supportEmail ?? '').slice(0, 120),
      googleAnalyticsId: String(patch.googleAnalyticsId ?? current.googleAnalyticsId ?? '').trim().slice(0, 40)
    };
    const sql = await getSql(env);
    if (sql) {
      await sql`
        INSERT INTO nsm_site_config (key, value_json, updated_at)
        VALUES ('global', ${JSON.stringify(next)}::jsonb, NOW())
        ON CONFLICT (key) DO UPDATE SET value_json = EXCLUDED.value_json, updated_at = NOW()
      `;
      return next;
    }
    memSiteConfig = next;
    return next;
  },

  async setUserBanned(env, email, banned) {
    const clean = (email || '').trim().toLowerCase();
    if (!clean) return false;
    const sql = await getSql(env);
    if (sql) {
      await sql`UPDATE nsm_users SET is_banned = ${Boolean(banned)}, updated_at = NOW() WHERE email = ${clean}`;
      if (banned) {
        const rows = await sql`SELECT id FROM nsm_users WHERE email = ${clean} LIMIT 1`;
        if (rows[0]?.id) {
          await sql`DELETE FROM nsm_sessions WHERE user_id = ${rows[0].id}`;
        }
      }
      return true;
    }
    const u = memUsers.get(clean);
    if (u) u.isBanned = Boolean(banned);
    return Boolean(u);
  },

  async deleteUser(env, email) {
    const clean = (email || '').trim().toLowerCase();
    if (!clean) return false;
    const sql = await getSql(env);
    if (sql) {
      const rows = await sql`SELECT id FROM nsm_users WHERE email = ${clean} LIMIT 1`;
      if (rows[0]?.id) {
        await sql`DELETE FROM nsm_sessions WHERE user_id = ${rows[0].id}`;
      }
      await sql`DELETE FROM nsm_users WHERE email = ${clean}`;
      return true;
    }
    return memUsers.delete(clean);
  },

  async revokeAllSessions(env) {
    const sql = await getSql(env);
    if (sql) {
      await sql`DELETE FROM nsm_sessions WHERE token NOT LIKE 'adm_%'`;
      return true;
    }
    for (const k of memSessions.keys()) {
      if (!k.startsWith('adm_')) memSessions.delete(k);
    }
    return true;
  },

  async clearGuests(env) {
    const sql = await getSql(env);
    if (sql) {
      await sql`DELETE FROM nsm_guests`;
      return true;
    }
    memGuests.clear();
    return true;
  },

  async logAdminAction(env, { adminEmail, action, target = '', ip = '', details = '' }) {
    const sql = await getSql(env);
    const id = 'log_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
    if (sql) {
      try {
        await sql`
          INSERT INTO nsm_admin_logs (id, admin_email, action, target, ip, details, created_at)
          VALUES (${id}, ${String(adminEmail || '').slice(0, 120)}, ${String(action || '').slice(0, 60)}, ${String(target || '').slice(0, 160)}, ${String(ip || '').slice(0, 64)}, ${String(details || '').slice(0, 300)}, NOW())
        `;
      } catch (e) {}
    }
  }
};
