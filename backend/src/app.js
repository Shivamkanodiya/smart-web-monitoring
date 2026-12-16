'use strict';
const express    = require('express');
const helmet     = require('helmet');
const cors       = require('cors');
const cookieParser = require('cookie-parser');
const rateLimit  = require('express-rate-limit');
const env        = require('./config/env');
const { errorHandler } = require('./middleware/errorHandler');

// Routes
const healthRouter               = require('./routes/health');
const authRouter                 = require('./routes/auth');
const meRouter                   = require('./routes/me');
const websitesRouter             = require('./routes/websites');
const dashboardRouter            = require('./routes/dashboard');
const internalRouter             = require('./routes/internal');
const incidentsRouter            = require('./routes/incidents');
const notificationsRouter        = require('./routes/notifications');
const notificationChannelsRouter = require('./routes/notification-channels');
const publicRouter               = require('./routes/public');
const exportRouter               = require('./routes/export');
const heartbeatRouter            = require('./routes/heartbeat');
const apiKeysRouter              = require('./routes/api-keys');

const app = express();

// Trust the first reverse proxy (Render / nginx) so req.ip and rate limits see client IP
app.set('trust proxy', 1);

// ── Security headers ──────────────────────────────────────────────────────────
app.use(helmet({
  // Allow SVG badges to be embedded in external pages
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

// ── Global rate limit — 300 req/min per IP (all routes) ──────────────────────
const globalLimiter = rateLimit({
  windowMs: 60_000, max: 300,
  standardHeaders: true, legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many requests, please slow down' } },
  skip: (req) => req.path === '/health',   // health checks are exempt
});
app.use(globalLimiter);

// ── CORS ──────────────────────────────────────────────────────────────────────
const configuredOrigins = String(env.FRONTEND_URL || '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);
const allowedOrigins = new Set(configuredOrigins);
if (!env.isProd) {
  allowedOrigins.add('http://localhost:5173');
  allowedOrigins.add('http://localhost:3080');
}
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
      } else {
        callback(new Error(`CORS: origin ${origin} not allowed`));
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-api-key'],
  })
);

// ── Body parsing ──────────────────────────────────────────────────────────────
app.use(express.json({ limit: '16kb' }));
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/health',           healthRouter);
app.use('/api/auth',         authRouter);
app.use('/api/me',           meRouter);
app.use('/api/websites',               websitesRouter);
app.use('/api/dashboard',              dashboardRouter);
app.use('/api/internal',               internalRouter);
app.use('/api/incidents',              incidentsRouter);
app.use('/api/notifications',          notificationsRouter);
app.use('/api/notification-channels',  notificationChannelsRouter);
app.use('/api/public',                 publicRouter);
app.use('/api/export',                 exportRouter);
app.use('/api/heartbeat',              heartbeatRouter);
app.use('/api/api-keys',               apiKeysRouter);

// ── 404 ───────────────────────────────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
});

// ── Global error handler ──────────────────────────────────────────────────────
app.use(errorHandler);

module.exports = app;
