// A finished run with all three reviews.
const { finishedRun } = require('./finished');
const { statisticsReply, evidenceReply, exploreReply } = require('./evidence');
const { reviewStatistics } = require('../../packages/core/agents/statistics');
const { reviewEvidence } = require('../../packages/core/agents/evidence');
const { reviewDiscovery } = require('../../packages/core/agents/explore');

async function reviewedRun(t) {
  const f = await finishedRun(t);
  f.replies.push(statisticsReply(), evidenceReply(), exploreReply());
  await reviewStatistics(f.base);
  await reviewEvidence(f.base);
  await reviewDiscovery(f.base);
  return f;
}
module.exports = { reviewedRun };
