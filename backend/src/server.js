require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { initDb, connectRedis, seedDemoUser } = require('./db');
const { startCronJobs } = require('./services/cron');
const userStore = require('./db/user-store');

const app = express();
const PORT = process.env.PORT || 4000;

const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:3000')
  .split(',').map(o => o.trim().replace(/\/$/, ''));

app.use(helmet());
app.use(cors({ origin: allowedOrigins }));
app.use(express.json({
  limit: '50kb',
  // Razorpay signs the exact bytes it sends, so keep them for the webhook check
  verify: (req, res, buf) => { req.rawBody = buf; }
}));

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/subscription', require('./routes/subscription'));
app.use('/api/cards', require('./routes/cards'));
app.use('/api/timing', require('./routes/timing'));

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date() });
});

// Bad JSON and other unexpected errors: reply without stack traces or internal details
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) console.error('[Server]', err);
  res.status(status).json({ error: status === 500 ? 'Server error' : 'Invalid request' });
});

const startServer = async () => {
  // Non-blocking — server starts even if they fail
  connectRedis().catch(() => {});
  await initDb().catch(() => {});

  // The demo password is public, so the demo account is for local use only
  const demoEnabled = process.env.NODE_ENV !== 'production';
  if (demoEnabled) {
    await seedDemoUser().catch(() => {}); // no-op when Postgres is offline
    await userStore.seedTestUser();       // JSON store, used when Postgres is offline
  }

  startCronJobs();

  app.listen(PORT, () => {
    console.log(`[STACKR] Server running at http://localhost:${PORT}`);
    if (demoEnabled) console.log(`[STACKR] Demo login → test@stackr.com / password`);
  });
};

startServer().catch(err => {
  console.error('Failed to start server:', err);
});
