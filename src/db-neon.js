import { neon } from '@neondatabase/serverless';

// In-memory fallback when DATABASE_URL is not configured yet
const memUsers = new Map();
const memOtps = new Map();
const memSessions = new Map();
let schemaInitialized = false;

async function getSql(env) {
  if (!env || !env.DATABASE_URL) return null;
  const sql = neon(env.DATABASE_URL);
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
  }
};
