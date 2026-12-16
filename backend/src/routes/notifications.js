'use strict';
const { Router } = require('express');
const { authenticate, readOnly } = require('../middleware/auth');
const { list } = require('../controllers/notifications.controller');
const router = Router();
router.use(authenticate, readOnly);
router.get('/', list);
module.exports = router;

