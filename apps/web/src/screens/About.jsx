import { api } from '../api.js';
import { useAction, ErrorState } from '../ui.jsx';

export const SAMPLE = { name: 'Sample data', patients: 600, years: 3, seed: 20261225 };

const STEPS = [
  ['#/data', 'Data', 'Load the sample data below, generate your own batch, or upload synthetic FHIR files.'],
  ['#/readiness', 'Readiness', 'Check which codes the batch records and where its quality is weak.'],
  ['#/studies', 'Studies', 'Make a project and a study, write the plan, then check feasibility on a batch.'],
  ['#/studies', 'Approval', 'A reviewer or admin approves the latest version. Nothing runs before that.'],
  ['#/studies', 'Run and results', 'Run the approved protocol. Every number opens its provenance.'],
];

const LIMITS = [
  'Synthetic data only. Not for clinical use.',
  'Results describe the data set in front of you. They do not show cause.',
  'Prospective or interventional designs are never executed.',
  'Counts under 5 are masked.',
  'A FHIR server that needs a sign-in cannot be fetched from.',
];

export default function About({ user }) {
  const { busy, error, run } = useAction();
  return (
    <>
      <h1>About</h1>
      <section className="card">
        <h2>Getting started</h2>
        <ol>{STEPS.map(([href, label, text]) => <li key={label}><a href={href}>{label}</a>: {text}</li>)}</ol>
      </section>
      <section className="card">
        <h2>Sample data</h2>
        <p className="notice">{SAMPLE.patients} invented patients over {SAMPLE.years} years, always the same, with a planted association for testing. Not a clinical claim.</p>
        {error && <ErrorState error={error} />}
        {user.role === 'reviewer'
          ? <p className="notice">A researcher or admin can load it.</p>
          : <button disabled={busy} onClick={() => run(async () => { await api('/datasets/synthetic', SAMPLE); window.location.hash = '#/data'; })}>
            {busy ? 'Loading…' : 'Load sample data'}</button>}
      </section>
      <section className="card">
        <h2>Limits</h2>
        <ul>{LIMITS.map((l) => <li key={l}>{l}</li>)}</ul>
      </section>
    </>
  );
}
