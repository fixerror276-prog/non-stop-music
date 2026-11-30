import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_PATH = path.join(__dirname, 'database.json');

const defaultData = {
  users: [],
  pendingRegistrations: {},
  passwordResets: {},
  activeSessions: {}
};

let inMemoryDb = null;

export function loadDatabase() {
  if (inMemoryDb) return inMemoryDb;
  try {
    if (fs.existsSync(DB_PATH)) {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      inMemoryDb = JSON.parse(raw);
    } else {
      inMemoryDb = JSON.parse(JSON.stringify(defaultData));
      saveDatabase();
    }
  } catch (err) {
    console.error('[DB] Error loading database.json, initializing default:', err.message);
    inMemoryDb = JSON.parse(JSON.stringify(defaultData));
  }
  return inMemoryDb;
}

export function saveDatabase() {
  try {
    if (!inMemoryDb) inMemoryDb = defaultData;
    fs.writeFileSync(DB_PATH, JSON.stringify(inMemoryDb, null, 2), 'utf8');
  } catch (err) {
    console.error('[DB] Error saving to database.json:', err.message);
  }
}

// Ensure loaded
loadDatabase();

export const DB = {
  findUserByEmail(email) {
    const db = loadDatabase();
    if (!email) return null;
    const cleanEmail = email.trim().toLowerCase();
    return db.users.find(u => u.email && u.email.toLowerCase() === cleanEmail) || null;
  },

  findUserById(id) {
    const db = loadDatabase();
    if (!id) return null;
    return db.users.find(u => u.id === id) || null;
  },

  createUser({ name, email, passwordHash, avatar, authProvider = 'email' }) {
    const db = loadDatabase();
    const cleanEmail = email.trim().toLowerCase();
    const newUser = {
      id: 'usr_' + crypto.randomBytes(8).toString('hex'),
      name: name.trim(),
      email: cleanEmail,
      passwordHash: passwordHash || null,
      avatar: avatar || '/avatars/p1.jpg',
      authProvider,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    db.users.push(newUser);
    saveDatabase();
    return newUser;
  },

  updateUser(id, updates) {
    const db = loadDatabase();
    const idx = db.users.findIndex(u => u.id === id);
    if (idx === -1) return null;
    db.users[idx] = {
      ...db.users[idx],
      ...updates,
      updatedAt: new Date().toISOString()
    };
    saveDatabase();
    return db.users[idx];
  },

  savePendingRegistration({ email, name, passwordHash, code }) {
    const db = loadDatabase();
    const cleanEmail = email.trim().toLowerCase();
    db.pendingRegistrations[cleanEmail] = {
      email: cleanEmail,
      name: name.trim(),
      passwordHash,
      code: String(code).trim(),
      attempts: 0,
      createdAt: Date.now(),
      expiresAt: Date.now() + 10 * 60 * 1000 // 10 minutes TTL
    };
    saveDatabase();
    return db.pendingRegistrations[cleanEmail];
  },

  getPendingRegistration(email) {
    const db = loadDatabase();
    if (!email) return null;
    const cleanEmail = email.trim().toLowerCase();
    const record = db.pendingRegistrations[cleanEmail];
    if (!record) return null;
    if (Date.now() > record.expiresAt) {
      delete db.pendingRegistrations[cleanEmail];
      saveDatabase();
      return null;
    }
    return record;
  },

  incrementPendingAttempts(email) {
    const db = loadDatabase();
    const cleanEmail = email.trim().toLowerCase();
    if (db.pendingRegistrations[cleanEmail]) {
      db.pendingRegistrations[cleanEmail].attempts = (db.pendingRegistrations[cleanEmail].attempts || 0) + 1;
      saveDatabase();
      return db.pendingRegistrations[cleanEmail].attempts;
    }
    return 0;
  },

  removePendingRegistration(email) {
    const db = loadDatabase();
    const cleanEmail = email.trim().toLowerCase();
    delete db.pendingRegistrations[cleanEmail];
    saveDatabase();
  },

  savePasswordReset({ email, code }) {
    const db = loadDatabase();
    const cleanEmail = email.trim().toLowerCase();
    db.passwordResets[cleanEmail] = {
      email: cleanEmail,
      code: String(code).trim(),
      attempts: 0,
      createdAt: Date.now(),
      expiresAt: Date.now() + 10 * 60 * 1000 // 10 minutes TTL
    };
    saveDatabase();
    return db.passwordResets[cleanEmail];
  },

  getPasswordReset(email) {
    const db = loadDatabase();
    if (!email) return null;
    const cleanEmail = email.trim().toLowerCase();
    const record = db.passwordResets[cleanEmail];
    if (!record) return null;
    if (Date.now() > record.expiresAt) {
      delete db.passwordResets[cleanEmail];
      saveDatabase();
      return null;
    }
    return record;
  },

  incrementResetAttempts(email) {
    const db = loadDatabase();
    const cleanEmail = email.trim().toLowerCase();
    if (db.passwordResets[cleanEmail]) {
      db.passwordResets[cleanEmail].attempts = (db.passwordResets[cleanEmail].attempts || 0) + 1;
      saveDatabase();
      return db.passwordResets[cleanEmail].attempts;
    }
    return 0;
  },

  removePasswordReset(email) {
    const db = loadDatabase();
    const cleanEmail = email.trim().toLowerCase();
    delete db.passwordResets[cleanEmail];
    saveDatabase();
  },

  createSession(user, rememberMe = true) {
    const db = loadDatabase();
    const token = crypto.randomBytes(32).toString('hex');
    const durationMs = rememberMe ? (30 * 24 * 60 * 60 * 1000) : (24 * 60 * 60 * 1000);
    const session = {
      token,
      userId: user.id,
      email: user.email,
      createdAt: Date.now(),
      expiresAt: Date.now() + durationMs
    };
    if (!db.activeSessions) db.activeSessions = {};
    db.activeSessions[token] = session;
    saveDatabase();
    return session;
  },

  getSession(token) {
    const db = loadDatabase();
    if (!token || !db.activeSessions) return null;
    const cleanToken = token.trim();
    const session = db.activeSessions[cleanToken];
    if (!session) return null;
    if (Date.now() > session.expiresAt) {
      delete db.activeSessions[cleanToken];
      saveDatabase();
      return null;
    }
    return session;
  },

  removeSession(token) {
    const db = loadDatabase();
    if (!token || !db.activeSessions) return;
    delete db.activeSessions[token.trim()];
    saveDatabase();
  },

  invalidateUserSessions(userId) {
    const db = loadDatabase();
    if (!db.activeSessions) return;
    Object.keys(db.activeSessions).forEach(t => {
      if (db.activeSessions[t].userId === userId) {
        delete db.activeSessions[t];
      }
    });
    saveDatabase();
  }
};

export default DB;
