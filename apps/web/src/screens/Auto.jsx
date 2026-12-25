import { useEffect } from 'react';
import { api } from '../api.js';
import { View, useLoad, useAction, ErrorState } from '../ui.jsx';
import DatasetPick from './DatasetPick.jsx';

const STAGES = { execute: 'Running the approved plan', resume: 'Resuming the run', continue: 'Carrying on with the new version',
  statistics: 'Statistical review', evidence: 'Evidence review', discovery: 'Further questions', dossier: 'Writing the dossier' };
const SAID = { started: 'Started', pause: 'Pause asked', stop: 'Stop asked', takeover: 'Take over asked', paused: 'Paused',
  stopped: 'Stopped', handed_over: 'Handed back to you', failed: 'Failed', finished: 'Finished', waiting: 'Waiting' };

const words = (e) => (e.kind === 'stage' ? STAGES[e.detail.stage] || e.detail.stage
  : [SAID[e.kind] || e.kind, e.detail?.for && `for ${e.detail.for}`, e.detail?.reason].filter(Boolean).join(': '));

export function AutoView({ state, study, canWrite, busy, onAction }) {
  const button = (action, label) => <button className="plain" disabled={busy} onClick={() => onAction(action)}>{label}</button>;
  const last = state.events[0];
  return (
    <section className="card">
      <h2>Auto mode <span className="tag">{state.running ? 'running' : 'not running'}</span></h2>
      <p role="status">{last ? words(last) : 'Not started yet.'}</p>
      {last?.kind === 'waiting' && <p><a href={`#/study/${study.id}/versions`}>Read and approve the latest version</a>, then start again.</p>}
      {canWrite && (
        <div className="row">
          {state.running ? <>{button('pause', 'Pause')}{button('stop', 'Stop')}</> : null}
          {button('takeover', 'Take over')}
          {!state.running && <DatasetPick>{(datasetId) => (
            <button disabled={busy} onClick={() => onAction('start', Number(datasetId))}>{last ? 'Start or carry on' : 'Start'}</button>
          )}</DatasetPick>}
        </div>
      )}
      <details>
        <summary>Steps</summary>
        <ul>{state.events.map((e) => <li key={e.id}>{words(e)} <span className="notice">{e.username}</span></li>)}</ul>
        <ul>{state.agents.map((a) => <li key={a.id}>{a.role} agent: {a.kind}</li>)}</ul>
      </details>
    </section>
  );
}

export default function Auto({ study, user, reload }) {
  const load = useLoad(() => api(`/studies/${study.id}/auto`), [study.id]);
  const action = useAction();
  const running = load.data?.running;
  // Live while running; the study's own state is read again as each stage changes it.
  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(load.reload, 2000);
    return () => clearInterval(timer);
  }, [running, load.reload]);
  const stage = load.data?.events[0]?.id;
  useEffect(() => { if (stage) reload(); }, [stage, reload]);
  const onAction = (name, datasetId) => action.run(async () => {
    await api(`/studies/${study.id}/auto`, { action: name, ...(datasetId && { datasetId }) });
    if (name === 'takeover') reload();
    load.reload();
  });
  return (
    <>
      {action.error && <ErrorState error={action.error} />}
      <View load={load}>{(state) => <AutoView state={state} study={study} canWrite={user.role !== 'reviewer'} busy={action.busy} onAction={onAction} />}</View>
    </>
  );
}
