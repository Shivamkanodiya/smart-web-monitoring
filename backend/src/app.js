'use strict';
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const env = require('./config/env');
const { errorHandler } = require('./middleware/errorHandler');

// Routes
const healthRouter   = require('./routes/health');
const authRouter     = require('./routes/auth');
const meRouter       = require('./routes/me');
const websitesRouter              = require('./routes/websites');
const dashboardRouter             = require('./routes/dashboard');
const internalRouter              = require('./routes/internal');
const incidentsRouter             = require('./routes/incidents');
const notificationsRouter         = require('./routes/notifications');
const notificationChannelsRouter  = require('./routes/notification-channels');
const publicRouter                = require('./routes/public');
const exportRouter                = require('./routes/export');

const app = express();

// ── Security headers ──────────────────────────────────────────────────────────
app.use(helmet());

// ── CORS ──────────────────────────────────────────────────────────────────────
// In production: Vercel frontend origin only.
// In development: also allow localhost:5173.
const allowedOrigins = new Set([env.FRONTEND_URL]);
if (!env.isProd) {
  allowedOrigins.add('http://localhost:5173');
}

app.use(
  cors({
    origin(origin, callback) {
      // Allow requests with no origin (e.g. curl, Postman, server-to-server)
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
      } else {
        callback(new Error(`CORS: origin ${origin} not allowed`));
      }
    },
    credentials: true, // needed for the httpOnly refresh-token cookie
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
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

// ── 404 ───────────────────────────────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
});

// ── Global error handler ──────────────────────────────────────────────────────
app.use(errorHandler);

module.exports = app;

