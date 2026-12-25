import { api } from '../api.js';
import { useAction, ErrorState } from '../ui.jsx';
import DatasetPick from './DatasetPick.jsx';

export function FeasibilityResult({ result }) {
  return (
    <>
      <p>Verdict: <span className={`tag${result.verdict === 'fail' ? ' bad' : ''}`}>{result.verdict}</span></p>
      {Object.entries(result.dimensions).map(([name, d]) => (
        <details key={name}>
          <summary>{name}: {d.status}</summary>
          <pre>{JSON.stringify({ threshold: d.threshold, ...d.numbers, note: d.note }, null, 2)}</pre>
        </details>
      ))}
    </>
  );
}

export default function Feasibility({ version, canWrite, onDone }) {
  const { busy, error, run } = useAction();
  const found = version.feasibility;
  return (
    <section className="card">
      <h2>Feasibility of version {version.version}</h2>
      {found ? <><FeasibilityResult result={found.result} /><p className="notice">Data snapshot {found.snapshot.slice(0, 12)}</p></>
        : <p className="notice">Not assessed yet.</p>}
      {canWrite && (
        <DatasetPick>
          {(datasetId) => <button disabled={busy} onClick={() => run(async () => {
            await api(`/versions/${version.id}/feasibility`, { datasetId: Number(datasetId) });
            onDone();
          })}>Assess</button>}
        </DatasetPick>
      )}
      {error && <ErrorState error={error} />}
    </section>
  );
}
