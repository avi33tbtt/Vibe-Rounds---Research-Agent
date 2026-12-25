// Compiles an approved protocol version into a step graph (PLAN §3). The same protocol, data and capabilities
// give the same plan. Nothing runs here.
const { assertRunnable } = require('../study/approval');
const { assertExecutable } = require('../capability/permission');
const { snapshot } = require('../context/adapter');
const { loadElements } = require('../feasibility/cohort');
const { sha256 } = require('../canonical');
const { feedFor } = require('./feeds');

async function compile(db, { versionId, datasetId }) {
  const version = await assertRunnable(db, versionId);
  const { cohort, analyses = [], sensitivity = [] } = version.content;
  if (!cohort) throw new Error('the protocol states no cohort definition');
  await loadElements(db, cohort); // every pinned element exists
  const hash = await snapshot(db, datasetId);
  const steps = [
    { id: 'data', kind: 'data', needs: [], snapshot: hash },
    { id: 'cohort', kind: 'cohort', needs: ['data'] },
    { id: 'describe', kind: 'describe', needs: ['cohort'] },
  ];
  for (const [i, a] of analyses.entries()) {
    const cap = await assertExecutable(db, a.capability, a.version);
    if (cap.sha256 !== a.checksum) throw new Error(`${a.capability}@${a.version} is not the build the protocol names`);
    const feed = feedFor(cap.manifest);
    if (!feed) throw new Error(`${a.capability} cannot be fed from a cohort`);
    steps.push({ id: `analysis_${i + 1}`, kind: 'capability', needs: ['cohort'], feed,
      capability: a.capability, version: a.version, checksum: a.checksum });
  }
  const kinds = ['descriptive', 'comparative', 'longitudinal', 'missingness', ...(sensitivity.length ? ['sensitivity'] : [])];
  steps.push(...kinds.map((kind) => ({ id: kind, kind: 'result', needs: ['cohort'], result: kind })));
  const planHash = sha256({ protocol: version.hash, steps });
  const values = [versionId, datasetId, hash, JSON.stringify(steps), planHash];
  await db.query(
    `INSERT INTO investigation_plan (version_id, dataset_id, snapshot_hash, steps, hash) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (version_id, dataset_id, hash) DO NOTHING`, values);
  return (await db.query('SELECT * FROM investigation_plan WHERE version_id=$1 AND dataset_id=$2 AND hash=$3',
    [versionId, datasetId, planHash])).rows[0];
}

module.exports = { compile };
