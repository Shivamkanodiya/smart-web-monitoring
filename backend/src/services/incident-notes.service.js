'use strict';
const { query } = require('../config/db');

function notFound(id) {
  const e = new Error(`Incident ${id} not found`);
  e.status = 404; e.code = 'NOT_FOUND';
  return e;
}

/** Verifies the incident belongs to the user */
async function assertOwnership(incidentId, userId) {
  const r = await query(
    `SELECT i.id FROM incidents i
     JOIN websites w ON i.website_id = w.id
     WHERE i.id = $1 AND w.user_id = $2`,
    [incidentId, userId]
  );
  if (!r.rows[0]) throw notFound(incidentId);
}

async function listNotes(incidentId, userId) {
  await assertOwnership(incidentId, userId);
  const r = await query(
    `SELECT id, incident_id, user_id, body, created_at
     FROM incident_notes
     WHERE incident_id = $1
     ORDER BY created_at DESC`,
    [incidentId]
  );
  return r.rows;
}

async function addNote(incidentId, userId, body) {
  await assertOwnership(incidentId, userId);
  if (!body || !body.trim()) {
    const e = new Error('Note body is required');
    e.status = 400; e.code = 'VALIDATION_ERROR';
    throw e;
  }
  const r = await query(
    `INSERT INTO incident_notes (incident_id, user_id, body)
     VALUES ($1, $2, $3) RETURNING *`,
    [incidentId, userId, body.trim()]
  );
  return r.rows[0];
}

async function deleteNote(incidentId, userId, noteId) {
  await assertOwnership(incidentId, userId);
  const r = await query(
    `DELETE FROM incident_notes WHERE id = $1 AND incident_id = $2 AND user_id = $3 RETURNING id`,
    [noteId, incidentId, userId]
  );
  if (!r.rows[0]) {
    const e = new Error('Note not found');
    e.status = 404; e.code = 'NOT_FOUND';
    throw e;
  }
}

module.exports = { listNotes, addNote, deleteNote };
