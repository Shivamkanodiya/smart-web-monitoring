'use strict';
const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const { list, create, getOne, update, remove, results } = require('../controllers/websites.controller');

const router = Router();

router.use(requireAuth); // all website routes require auth

router.get  ('/',           list);
router.post ('/',           create);
router.get  ('/:id',        getOne);
router.put  ('/:id',        update);
router.delete('/:id',       remove);
router.get  ('/:id/results', results);

module.exports = router;

