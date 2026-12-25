// A stub model: answers from a list, keeps what it was sent. No network.
const { createModel } = require('../../packages/core/agents/model');
const { saveSettings } = require('../../packages/core/agents/settings');

const SECRET = 'test-secret-not-for-real-use';
const stubAsk = (replies) => {
  const sent = [];
  const ask = async (_settings, message) => {
    sent.push(message);
    const next = replies.shift();
    if (next === undefined) throw new Error('the stub has no more replies');
    return typeof next === 'string' ? next : JSON.stringify(next);
  };
  return { ask, sent, replies };
};

async function stubModel(pool, replies = [], budgets = {}) {
  await saveSettings(pool, { enabled: true, apiKey: 'stub-key-123456', model: 'stub/model', ...budgets }, SECRET);
  const stub = stubAsk(replies);
  return { ...stub, model: createModel({ pool, secret: SECRET, ask: stub.ask }) };
}

module.exports = { stubModel, stubAsk, SECRET };
