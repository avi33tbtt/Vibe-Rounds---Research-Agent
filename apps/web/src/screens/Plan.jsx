import { useState } from 'react';
import { api } from '../api.js';
import { useAction, ErrorState, Empty } from '../ui.jsx';
import { TEXTS, LISTS, JSONS, toForm, fromForm } from '../protocol.js';
import Feasibility from './Feasibility.jsx';
import Suggest from './Suggest.jsx';

const NEXT = { draft: 'knowledge', knowledge: 'designed', designed: 'feasibility', feasibility: 'protocol-ready' };
const CLOSED = ['complete', 'rejected', 'cancelled', 'failed'];

export function ProtocolView({ content }) {
  const form = toForm(content);
  return (
    <dl>{[...TEXTS, ...LISTS, ...JSONS].filter(([k]) => form[k]).map(([k, label]) => (
      <div key={k}><dt><strong>{label}</strong></dt><dd><pre style={{ whiteSpace: 'pre-wrap' }}>{form[k]}</pre></dd></div>
    ))}</dl>
  );
}

function Editor({ study, latest, onSaved }) {
  const [form, setForm] = useState(() => toForm(latest?.content));
  const [reason, setReason] = useState('');
  const { busy, error, run } = useAction();
  const field = (k, label, hint) => (
    <label key={k}>{label}{hint && <span className="notice"> ({hint})</span>}
      <textarea value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
    </label>
  );
  const save = (e) => {
    e.preventDefault();
    run(async () => {
      await api(`/studies/${study.id}/versions`, { content: fromForm(form), reason, base: latest?.version || 0 });
      onSaved();
    });
  };
  return (
    <form className="card" onSubmit={save}>
      {TEXTS.map(([k, label]) => field(k, label))}
      {LISTS.map(([k, label]) => field(k, label, 'one per line'))}
      {JSONS.map(([k, label]) => field(k, label, 'JSON, may be empty'))}
      {latest && <label>Reason for the change<input value={reason} onChange={(e) => setReason(e.target.value)} required /></label>}
      {error && <ErrorState error={error} />}
      <button disabled={busy}>Save as version {(latest?.version || 0) + 1}</button>
    </form>
  );
}

export default function Plan({ study, user, reload }) {
  const [editing, setEditing] = useState(false);
  const { busy, error, run } = useAction();
  const latest = study.versions[0];
  const canWrite = user.role !== 'reviewer' && !CLOSED.includes(study.state);
  const next = NEXT[study.state];
  return (
    <>
      {canWrite && (
        <div className="row">
          <button className="plain" onClick={() => setEditing(!editing)}>{editing ? 'Close editor' : latest ? 'Edit protocol' : 'Write protocol'}</button>
          {next && <button disabled={busy} onClick={() => run(async () => {
            await api(`/studies/${study.id}/state`, { to: next });
            reload();
          })}>Move to {next}</button>}
        </div>
      )}
      {error && <ErrorState error={error} />}
      {editing && <Editor key={latest?.id || 0} study={study} latest={latest} onSaved={() => { setEditing(false); reload(); }} />}
      {canWrite && <Suggest study={study} reload={reload} />}
      {latest ? (
        <>
          <section className="card"><h2>Protocol, version {latest.version}</h2><ProtocolView content={latest.content} /></section>
          <Feasibility version={latest} canWrite={canWrite} onDone={reload} />
        </>
      ) : <Empty>No protocol yet.</Empty>}
    </>
  );
}
