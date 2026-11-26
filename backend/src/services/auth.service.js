'use strict';
const bcrypt = require('bcrypt');
const { query } = require('../config/db');
const { generateSlug } = require('../utils/phase6-helpers');

const SALT_ROUNDS = 12;

/**
 * Creates a new user. Throws with code DUPLICATE_EMAIL if the email is taken.
 * Returns the user row (without password_hash).
 */
async function createUser({ name, email, password }) {
  const hash = await bcrypt.hash(password, SALT_ROUNDS);
  const slug = generateSlug(20);

  try {
    const result = await query(
      `INSERT INTO users (name, email, password_hash, status_slug)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, status_slug, created_at`,
      [name.trim(), email.toLowerCase().trim(), hash, slug]
    );
    return result.rows[0];
  } catch (err) {
    if (err.code === '23505') {
      // Unique constraint violation – email already registered
      const e = new Error('Email already registered');
      e.code = 'DUPLICATE_EMAIL';
      e.status = 409;
      throw e;
    }
    throw err;
  }
}

/**
 * Looks up a user by email and verifies the password.
 * Returns the user row (without password_hash), or throws with code INVALID_CREDENTIALS.
 */
async function verifyCredentials({ email, password }) {
  const result = await query(
    `SELECT id, name, email, password_hash, created_at
     FROM users
     WHERE email = $1`,
    [email.toLowerCase().trim()]
  );

  const user = result.rows[0];

  // Use a constant-time comparison even when the user is not found
  // by comparing against a dummy hash, to avoid timing attacks.
  const dummyHash = '$2b$12$invalidhashfortimingprotection000000000000000000000000';
  const hashToCompare = user ? user.password_hash : dummyHash;
  const match = await bcrypt.compare(password, hashToCompare);

  if (!user || !match) {
    const e = new Error('Invalid email or password');
    e.code = 'INVALID_CREDENTIALS';
    e.status = 401;
    throw e;
  }

  // Never return the hash to callers
  const { password_hash, ...safeUser } = user;
  return safeUser;
}

/**
 * Fetches a user by id (safe fields only).
 */
async function getUserById(id) {
  const result = await query(
    `SELECT id, name, email, status_slug, created_at FROM users WHERE id = $1`,
    [id]
  );
  return result.rows[0] || null;
}

/**
 * Updates a user's display name.
 */
async function updateUserName(id, name) {
  const result = await query(
    `UPDATE users SET name = $1 WHERE id = $2
     RETURNING id, name, email, created_at`,
    [name.trim(), id]
  );
  return result.rows[0] || null;
}

/**
 * Verifies currentPassword, then sets a new bcrypt hash.
 * Never returns or logs the password.
 */
async function changeUserPassword(id, currentPassword, newPassword) {
  const result = await query(
    `SELECT password_hash FROM users WHERE id = $1`,
    [id]
  );
  const user = result.rows[0];
  if (!user) {
    const e = new Error('User not found');
    e.status = 404; e.code = 'NOT_FOUND';
    throw e;
  }

  const match = await bcrypt.compare(currentPassword, user.password_hash);
  if (!match) {
    const e = new Error('Current password is incorrect');
    e.status = 400; e.code = 'INVALID_CREDENTIALS';
    throw e;
  }

  const hash = await bcrypt.hash(newPassword, SALT_ROUNDS);
  await query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [hash, id]);
}

module.exports = { createUser, verifyCredentials, getUserById, updateUserName, changeUserPassword };

