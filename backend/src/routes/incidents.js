'use strict';
const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const { list, getOne } = require('../controllers/incidents.controller');
const router = Router();
router.use(requireAuth);
router.get('/',    list);
router.get('/:id', getOne);
module.exports = router;

