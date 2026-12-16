'use strict';
const { validate, parseId } = require('../middleware/validate');
const {
  listChannels,
  getChannel,
  getRawChannel,
  createChannel,
  updateChannel,
  deleteChannel,
} = require('../services/notification-channels.service');
const { sendTestAlert } = require('../services/alerts.service');

/** GET /api/notification-channels */
async function list(req, res, next) {
  try {
    const channels = await listChannels(req.userId);
    return res.json({ channels });
  } catch (err) { next(err); }
}

/** POST /api/notification-channels */
async function create(req, res, next) {
  try {
    const fields = validate(req.body, {
      type:   { type: 'string', minLength: 1, maxLength: 20 },
      target: { type: 'string', minLength: 1, maxLength: 1024 },
    });
    const channel = await createChannel(req.userId, fields);
    return res.status(201).json({ channel });
  } catch (err) { next(err); }
}

/** PUT /api/notification-channels/:id */
async function update(req, res, next) {
  try {
    const id = parseId(req.params.id, 'id');
    const fields = validate(req.body, {
      target:     { type: 'string', minLength: 1, maxLength: 1024, optional: true },
      is_enabled: { type: 'string', optional: true },   // accept "true"/"false" strings too
    });
    // Coerce is_enabled to boolean if present
    if (fields.is_enabled !== undefined) {
      fields.is_enabled = fields.is_enabled === 'true' || fields.is_enabled === true;
    }
    const channel = await updateChannel(id, req.userId, fields);
    return res.json({ channel });
  } catch (err) { next(err); }
}

/** DELETE /api/notification-channels/:id */
async function remove(req, res, next) {
  try {
    await deleteChannel(parseId(req.params.id, 'id'), req.userId);
    return res.status(204).send();
  } catch (err) { next(err); }
}

/** GET /api/notification-channels/:id */
async function getOne(req, res, next) {
  try {
    const channel = await getChannel(parseId(req.params.id, 'id'), req.userId);
    return res.json({ channel });
  } catch (err) { next(err); }
}

/** POST /api/notification-channels/:id/test */
async function sendTest(req, res, next) {
  try {
    // Get the raw (unmasked) channel for delivery — never expose raw to response
    const rawChannel = await getRawChannel(parseId(req.params.id, 'id'), req.userId);
    // sendTestAlert logs the notification internally (delivery_status = sent|pending)
    await sendTestAlert(rawChannel, req.userId);
    return res.json({ message: `Test alert sent via ${rawChannel.type}` });
  } catch (err) { next(err); }
}

module.exports = { list, create, update, remove, getOne, sendTest };

