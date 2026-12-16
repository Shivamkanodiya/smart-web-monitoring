'use strict';
const { Router } = require('express');
const { authenticate, readOnly } = require('../middleware/auth');
const {
  list, create, getOne, update, pause, remove, results,
  listMW, createMW, deleteMW,
} = require('../controllers/websites.controller');

const router = Router();
router.use(authenticate, readOnly);

router.get   ('/',                     list);
router.post  ('/',                     create);
router.get   ('/:id',                  getOne);
router.put   ('/:id',                  update);
router.patch ('/:id/pause',            pause);
router.delete('/:id',                  remove);
router.get   ('/:id/results',          results);
router.get   ('/:id/maintenance',      listMW);
router.post  ('/:id/maintenance',      createMW);
router.delete('/:id/maintenance/:windowId', deleteMW);

module.exports = router;
