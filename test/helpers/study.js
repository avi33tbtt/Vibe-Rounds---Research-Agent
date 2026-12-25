const { createUser } = require('../../apps/api/auth');
const { createProject, createStudy, transition } = require('../../packages/core/study/study');
const { freshDb } = require('./db');

async function studyFixture(t) {
  const pool = await freshDb(t);
  const user = (username, role) => createUser(pool, { username, role, password: 'correct-horse-1' });
  const researcher = await user('res', 'researcher');
  const reviewer = await user('rev', 'reviewer');
  const project = await createProject(pool, { name: 'demo', userId: researcher.id });
  const study = await createStudy(pool, { projectId: project.id, title: 'demo study', userId: researcher.id });
  const advance = async (...states) => {
    for (const to of states) await transition(pool, { studyId: study.id, to, userId: researcher.id });
  };
  const state = async () => (await pool.query('SELECT state FROM study WHERE id=$1', [study.id])).rows[0].state;
  return { pool, researcher, reviewer, study, advance, state };
}

module.exports = { studyFixture };

// Invented placeholder text, for tests only.
const demoProtocol = () => ({
  question: 'demo question', rationale: 'demo rationale', design: 'demo design', population: 'demo population',
  exposures: ['demo exposure'], outcomes: ['demo outcome'], followUp: 'demo follow-up',
  eligibility: { include: ['demo include'], exclude: [] }, analysisPlan: 'demo analysis',
  limitations: ['synthetic data'], requiredData: ['demo data'],
});

module.exports.demoProtocol = demoProtocol;
