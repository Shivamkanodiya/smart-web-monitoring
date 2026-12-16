'use strict';
const { Router } = require('express');
const { authenticate, readOnly } = require('../middleware/auth');
const { list, getOne } = require('../controllers/incidents.controller');
const { list: listNotes, create: createNote, remove: deleteNote } = require('../controllers/incident-notes.controller');

const router = Router();
router.use(authenticate, readOnly);

router.get ('/',                      list);
router.get ('/:id',                   getOne);
router.get ('/:id/notes',             listNotes);
router.post('/:id/notes',             createNote);
router.delete('/:id/notes/:noteId',   deleteNote);

module.exports = router;
