import { useState } from 'react';
import { api } from '../api.js';
import { View, useLoad, useAction, ErrorState } from '../ui.jsx';
import DatasetPick from './DatasetPick.jsx';

// The latest logged status of each planned step.
export const stepStatus = (run, id) => run.log.filter((s) => s.name === id).at(-1)?.status || 'waiting';

export function Run({ run, canWrite, onAction, busy }) {
  const resources = run.plan.filter((s) => s.capability);
  const button = (action, label) => <button className="plain" disabled={busy} onClick={() => onAction(run.id, action)}>{label}</button>;
  return (
    <section className="card">
      <h2>Run {run.id} <span className={`tag${run.status === 'failed' ? ' bad' : ''}`}>{run.status}</span></h2>
      <p className="notice">Version {run.version} on {run.dataset} · started by {run.startedBy} · no model used</p>
      <h3>Resources and analytics</h3>
      {resources.length
        ? <ul>{resources.map((s) => <li key={s.id}>{s.capability}@{s.version} <span className="notice">build {s.checksum.slice(0, 12)}</span></li>)}</ul>
        : <p className="notice">No Marketplace analytics in this protocol; built-in counts only.</p>}
      <h3>Tasks</h3>
      <div className="scroll"><table><tbody>{run.plan.map((s) => (
        <tr key={s.id}><td>{s.id}</td><td>{s.kind}</td><td>{stepStatus(run, s.id)}</td></tr>
      ))}</tbody></table></div>
      {run.deviations.length > 0 && (
        <>
          <h3>Deviations from protocol</h3>
          <ul>{run.deviations.map((d) => <li key={d.id}>Version {d.version}: {d.reason} ({d.approved ? 'approved' : 'not approved'})</li>)}</ul>
        </>
      )}
      <details>
        <summary>Log</summary>
        <ul>{run.log.map((s, n) => <li key={n}>{new Date(s.at).toISOString()} {s.name}: {s.status}{s.detail?.reason && ` (${s.detail.reason})`}</li>)}</ul>
      </details>
      {canWrite && (
        <div className="row">
          {['failed', 'started'].includes(run.status) && button('resume', 'Resume')}
          {run.status === 'paused' && button('continue', 'Carry on with the new version')}
          {!['succeeded', 'cancelled'].includes(run.status) && button('cancel', 'Cancel')}
          {run.status === 'succeeded' && button('replay', 'Replay and compare')}
        </div>
      )}
    </section>
  );
}

export default function Execution({ study, user, reload }) {
  const load = useLoad(() => api(`/studies/${study.id}/runs`), [study.id]);
  const action = useAction();
  const [replay, setReplay] = useState(null);
  const canWrite = user.role !== 'reviewer';
  const after = () => { load.reload(); reload(); };
  const onAction = (id, name) => action.run(async () => {
    setReplay(null);
    const out = await api(`/runs/${id}/${name}`, {});
    if (name === 'replay') setReplay(`Run ${id}: the replay ${out.match ? 'matches' : 'does not match'}.`);
    after();
  });
  return (
    <>
      {canWrite && ['approved', 'running'].includes(study.state) && (
        <section className="card">
          <h2>Start a run</h2>
          <DatasetPick>
            {(datasetId) => <button disabled={action.busy} onClick={() => action.run(async () => {
              try { await api(`/studies/${study.id}/runs`, { datasetId: Number(datasetId) }); } finally { after(); }
            })}>Run the approved protocol</button>}
          </DatasetPick>
        </section>
      )}
      {action.error && <ErrorState error={action.error} />}
      {replay && <p className="card" role="status">{replay}</p>}
      <View load={load} empty="No runs yet. A run needs an approved protocol version.">
        {(runs) => runs.map((run) => <Run key={run.id} run={run} canWrite={canWrite} busy={action.busy} onAction={onAction} />)}
      </View>
    </>
  );
}
