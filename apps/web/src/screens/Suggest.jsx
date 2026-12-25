import { useState } from 'react';
import { api } from '../api.js';
import { View, useLoad, useAction, ErrorState } from '../ui.jsx';

export function Suggestion({ s, onAnswer, busy }) {
  const [values, setValues] = useState(() => Object.fromEntries(s.fields.map((f) => [f.part, f.value])));
  return (
    <div className="card">
      <p className="notice">Suggested by an agent for {s.requestedBy}. Check it before accepting.</p>
      {s.fields.map((f) => (
        <label key={f.part}>{f.part}
          <textarea value={values[f.part]} onChange={(e) => setValues({ ...values, [f.part]: e.target.value })} />
        </label>
      ))}
      <div className="row">
        <button disabled={busy} onClick={() => onAnswer({ accept: true, values })}>Accept as a new version</button>
        <button className="plain" disabled={busy} onClick={() => onAnswer({ accept: false })}>Reject</button>
      </div>
    </div>
  );
}

export default function Suggest({ study, reload }) {
  const load = useLoad(() => api(`/studies/${study.id}/suggestions`), [study.id]);
  const [request, setRequest] = useState('');
  const { busy, error, run } = useAction();
  const ask = (e) => {
    e.preventDefault();
    run(async () => { await api(`/studies/${study.id}/suggestions`, { request }); setRequest(''); load.reload(); });
  };
  return (
    <section>
      <form className="card" onSubmit={ask}>
        <h2>Ask an agent</h2>
        <label>What should it suggest?<input value={request} onChange={(e) => setRequest(e.target.value)} maxLength={1000} required /></label>
        {error && <ErrorState error={error} />}
        <button disabled={busy}>{busy ? 'Asking…' : 'Suggest'}</button>
      </form>
      <View load={load} isEmpty={() => false}>{(list) => list.filter((s) => !s.outcome).map((s) => (
        <Suggestion key={s.id} s={s} busy={busy}
          onAnswer={(body) => run(async () => { await api(`/suggestions/${s.id}`, body); load.reload(); reload(); })} />
      ))}</View>
    </section>
  );
}
