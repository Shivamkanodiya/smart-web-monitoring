'use strict';
const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const { list, create, update, remove, getOne, sendTest } = require('../controllers/notification-channels.controller');
const router = Router();
router.use(requireAuth);
router.get ('/',          list);
router.post('/',          create);
router.get ('/:id',       getOne);
router.put ('/:id',       update);
router.delete('/:id',     remove);
router.post('/:id/test',  sendTest);
module.exports = router;

