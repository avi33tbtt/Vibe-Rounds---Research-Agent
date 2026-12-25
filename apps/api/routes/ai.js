// Model settings. They are the whole app's, so only an admin reads or changes them.
const express = require('express');
const { requireRole } = require('../auth');
const { act } = require('./http');
const { readSettings, saveSettings, publicSettings } = require('../../../packages/core/agents/settings');

module.exports = ({ pool, model, secret }) => {
  const r = express.Router();
  const admin = requireRole('admin');
  r.get('/ai/settings', admin, act(async () => publicSettings(await readSettings(pool))));
  r.post('/ai/settings', admin, act(async (req) => publicSettings(await saveSettings(pool, req.body, secret))));
  r.post('/ai/test', admin, act(() => model.test()));
  return r;
};
