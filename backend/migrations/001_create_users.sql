-- Migration 001: users table
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(100)        NOT NULL,
  email         VARCHAR(254)        NOT NULL UNIQUE,
  password_hash TEXT                NOT NULL,
  created_at    TIMESTAMPTZ         NOT NULL DEFAULT NOW()
);

