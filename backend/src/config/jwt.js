const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// This value was published in the repo, so it must never be accepted as a real secret.
const PUBLIC_VALUES = ['stackr_super_secret'];
const SECRET_FILE = path.join(__dirname, '../../.jwt-secret');

// Uses JWT_SECRET when it is set. Otherwise creates a random secret once and keeps it in
// backend/.jwt-secret (git-ignored), so logins survive a restart.
const loadSecret = () => {
  const fromEnv = (process.env.JWT_SECRET || '').trim();
  if (fromEnv && !PUBLIC_VALUES.includes(fromEnv)) return fromEnv;

  try {
    const saved = fs.readFileSync(SECRET_FILE, 'utf8').trim();
    if (saved.length >= 64) return saved;
  } catch { /* not created yet */ }

  const secret = crypto.randomBytes(48).toString('hex');
  try {
    fs.writeFileSync(SECRET_FILE, secret, { mode: 0o600 });
    console.warn('[Auth] JWT_SECRET is not set: created a random one in backend/.jwt-secret');
  } catch {
    console.warn('[Auth] JWT_SECRET is not set and could not be saved: logins will end when the server restarts');
  }
  return secret;
};

module.exports = { JWT_SECRET: loadSecret() };
