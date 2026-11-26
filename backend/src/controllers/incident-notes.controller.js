'use strict';
const { listNotes, addNote, deleteNote } = require('../services/incident-notes.service');

async function list(req, res, next) {
  try {
    const notes = await listNotes(parseInt(req.params.id, 10), req.userId);
    return res.json({ notes });
  } catch (err) { next(err); }
}

async function create(req, res, next) {
  try {
    const note = await addNote(parseInt(req.params.id, 10), req.userId, req.body?.body);
    return res.status(201).json({ note });
  } catch (err) { next(err); }
}

async function remove(req, res, next) {
  try {
    await deleteNote(
      parseInt(req.params.id, 10), req.userId,
      parseInt(req.params.noteId, 10)
    );
    return res.status(204).send();
  } catch (err) { next(err); }
}

module.exports = { list, create, remove };
