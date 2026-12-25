const { Pool } = require('pg');
const { createClient } = require('redis');
const bcrypt = require('bcrypt');
const fs = require('fs');
const path = require('path');

const pool = new Pool({
  user: process.env.POSTGRES_USER || 'stackr_user',
  host: process.env.POSTGRES_HOST || 'localhost',
  database: process.env.POSTGRES_DB || 'stackr_db',
  password: process.env.POSTGRES_PASSWORD || 'stackr_password',
  port: process.env.POSTGRES_PORT || 5432,
});

const redisClient = createClient({
  url: process.env.REDIS_URL || 'redis://localhost:6379'
});

let redisAvailable = false;

// Redis is OPTIONAL — server starts fine without it
redisClient.on('error', () => { redisAvailable = false; });
redisClient.on('connect', () => {
  redisAvailable = true;
  console.log('[Redis] Connected');
});

const connectRedis = async () => {
  try {
    await redisClient.connect();
  } catch (err) {
    console.warn('[Redis] Not available — running without cache (Docker may be offline)');
    redisAvailable = false;
  }
};

const initDb = async () => {
  try {
    const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql')).toString();
    await pool.query(schemaSql);
    console.log('[DB] PostgreSQL initialized successfully');
  } catch (error) {
    console.warn('[DB] PostgreSQL not available — some features may be limited:', error.message);
  }
};

// The login page advertises this demo account, so make sure it exists
const seedDemoUser = async () => {
  const hash = await bcrypt.hash('password', 10);
  await pool.query(
    `INSERT INTO users (name, email, password_hash, monthly_income, credit_score)
     VALUES ('Test User', 'test@stackr.com', $1, 75000, 750)
     ON CONFLICT (email) DO NOTHING`,
    [hash]
  );
};

module.exports = {
  query: (text, params) => pool.query(text, params),
  redisClient,
  redisAvailable: () => redisAvailable,
  connectRedis,
  initDb,
  seedDemoUser,
  pool
};
