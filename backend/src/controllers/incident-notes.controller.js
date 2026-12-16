'use strict';
const { listNotes, addNote, deleteNote } = require('../services/incident-notes.service');
const { parseId } = require('../middleware/validate');

async function list(req, res, next) {
  try {
    const notes = await listNotes(parseId(req.params.id, 'id'), req.userId);
    return res.json({ notes });
  } catch (err) { next(err); }
}

async function create(req, res, next) {
  try {
    const note = await addNote(parseId(req.params.id, 'id'), req.userId, req.body?.body);
    return res.status(201).json({ note });
  } catch (err) { next(err); }
}

async function remove(req, res, next) {
  try {
    await deleteNote(
      parseId(req.params.id, 'id'), req.userId,
      parseId(req.params.noteId, 'noteId')
    );
    return res.status(204).send();
  } catch (err) { next(err); }
}

module.exports = { list, create, remove };
