import { useState } from 'react';
import { api } from '../api.js';
import { View, useLoad } from '../ui.jsx';
import DatasetPick from './DatasetPick.jsx';

export function ContextList({ items }) {
  return items.map((i) => (
    <section className="card" key={`${i.list}/${i.sha256}`}>
      <div className="row">
        <strong>{i.itemId}</strong> <span className="notice">{i.role} · {i.version}</span>
        <span className={`tag${i.status === 'blocked' ? ' bad' : ''}`}>{i.status}</span>
        {i.draft && <span className="tag">draft</span>}
      </div>
      {i.gaps.length > 0 && (
        <details>
          <summary>{i.gaps.length} gap(s)</summary>
          <ul>{i.gaps.map((g, n) => <li key={n}>{[g.field, g.analytic, g.module, g.code].filter(Boolean).join(' ')}: {g.reason}</li>)}</ul>
        </details>
      )}
    </section>
  ));
}

function Items({ datasetId }) {
  const load = useLoad(() => api(`/datasets/${datasetId}/context`), [datasetId]);
  return <View load={load} empty="No Marketplace items are indexed.">{(items) => <ContextList items={items} />}</View>;
}

function Patients({ datasetId }) {
  const [q, setQ] = useState('');
  const load = useLoad(() => api(`/datasets/${datasetId}/patients?q=${encodeURIComponent(q)}`), [datasetId, q]);
  return (
    <section className="card">
      <label>Find a patient by id<input value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <View load={load} empty="No patient matches.">
        {(ids) => <div className="row">{ids.map((id) => <a key={id} href={`#/patient/${datasetId}/${id}`}>{id}</a>)}</div>}
      </View>
    </section>
  );
}

export default function Context() {
  return (
    <>
      <h1>Context</h1>
      <DatasetPick>
        {(id) => <><h2>Patients</h2><Patients datasetId={id} /><h2>Marketplace items on this data</h2><Items datasetId={id} /></>}
      </DatasetPick>
    </>
  );
}
