import { api } from '../api.js';
import { View, useLoad, Empty } from '../ui.jsx';
import { download } from '../download.js';

const SECTIONS = [['describe', 'Cohort characteristics'], ['descriptive', 'Descriptive statistics'],
  ['comparative', 'Comparative statistics'], ['longitudinal', 'Longitudinal findings'], ['analysis', 'Analyses'],
  ['sensitivity', 'Sensitivity analyses'], ['missingness', 'Missing data']];

const openProvenance = (id) => {
  const box = document.getElementById(id);
  box.open = true;
  box.scrollIntoView({ block: 'nearest' });
};

// Any stored result. Every number is a button to its provenance; a masked value is never filled in.
export function Value({ value, source }) {
  if (value === null || value === undefined) return <span className="notice">not shown</span>;
  if (typeof value === 'number') {
    return <button className="num" title="Show where this number comes from" onClick={() => openProvenance(source)}>{value}</button>;
  }
  if (typeof value !== 'object') return String(value);
  const entries = Array.isArray(value) ? value.map((v, i) => [i + 1, v]) : Object.entries(value);
  return (
    <div className="scroll"><table><tbody>{entries.map(([k, v]) => (
      <tr key={k}><th>{k}</th><td><Value value={v} source={source} /></td></tr>
    ))}</tbody></table></div>
  );
}

export function findings(run) {
  return run.plan.map((step) => {
    const done = run.log.filter((s) => s.name === step.id && s.status === 'succeeded').at(-1);
    if (!done || step.kind === 'data' || step.kind === 'cohort') return null;
    const section = step.kind === 'capability' ? 'analysis' : step.result || step.kind;
    const data = step.kind === 'capability' ? done.detail.outputs : step.kind === 'result' ? done.detail.data : done.detail;
    const provenance = { run: run.id, protocolVersion: run.version, step: step.id, computedAt: done.at,
      planHash: run.planHash, dataSnapshot: run.snapshot,
      ...(step.capability && { capability: `${step.capability}@${step.version}`, ...done.detail.provenance }) };
    return { id: `p-${run.id}-${step.id}`, section, data, provenance };
  }).filter(Boolean);
}

// What is downloaded is what is on screen: masked results with their labels and provenance.
export const resultsFile = (run, content) => ({ format: 'vrr-results/1',
  notice: 'Synthetic data only. Observational: not causal proof. Not for clinical use.',
  run: run.id, protocolVersion: run.version, limitations: content?.limitations || [],
  findings: findings(run).map(({ section, data, provenance }) => ({ section, label: 'dataset finding', data, provenance })) });

export function Report({ run, content }) {
  const all = findings(run);
  return (
    <>
      <p className="notice">Run {run.id}, protocol version {run.version}. Observational data: none of this is causal proof.</p>
      <p><button className="plain" onClick={() => download(`results-run-${run.id}.json`, resultsFile(run, content))}>Download results</button></p>
      {SECTIONS.flatMap(([section, title]) => all.filter((f) => f.section === section).map((f) => (
        <section className="card" key={f.id}>
          <h2>{title} <span className="tag">dataset finding</span></h2>
          <Value value={f.data} source={f.id} />
          <details id={f.id}><summary>Provenance</summary><pre>{JSON.stringify(f.provenance, null, 2)}</pre></details>
        </section>
      )))}
      <section className="card">
        <h2>Limitations</h2>
        <p className="notice">Stated in the protocol before the run.</p>
        <ul>{(content?.limitations || []).map((l) => <li key={l}>{l}</li>)}</ul>
      </section>
      <p className="notice">Hypothesis evaluation, evidence strength and further questions are not produced yet: they need the agents.</p>
    </>
  );
}

export default function Results({ study }) {
  const load = useLoad(() => api(`/studies/${study.id}/runs`), [study.id]);
  return (
    <View load={load} isEmpty={(runs) => !runs.some((r) => r.status === 'succeeded')} empty="No finished run yet.">
      {(runs) => {
        const run = runs.find((r) => r.status === 'succeeded');
        const version = study.versions.find((v) => v.version === run.version);
        return run ? <Report run={run} content={version?.content} /> : <Empty>No finished run yet.</Empty>;
      }}
    </View>
  );
}
