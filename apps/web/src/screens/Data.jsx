import { useState } from 'react';
import { api } from '../api.js';
import { View, useLoad, useAction, ErrorState } from '../ui.jsx';
import Generate from './Generate.jsx';
import Fetch from './Fetch.jsx';

export function Batches({ list, canWrite, onDelete }) {
  const [asking, setAsking] = useState(null);
  return (
    <div className="card scroll"><table>
      <thead><tr><th>Batch</th><th>Patients</th><th>Imported</th><th>Snapshot</th><th /></tr></thead>
      <tbody>{list.map((d) => (
        <tr key={d.id}>
          <td>{d.name}</td><td>{d.patients}</td><td>{String(d.importedAt).slice(0, 10)}</td><td>{d.snapshot.slice(0, 12)}</td>
          <td>{canWrite && (asking === d.id
            ? <div className="row"><button onClick={() => { setAsking(null); onDelete(d.id); }}>Delete {d.name}</button>
              <button className="plain" onClick={() => setAsking(null)}>Keep</button></div>
            : <button className="plain" onClick={() => setAsking(d.id)}>Delete…</button>)}</td>
        </tr>
      ))}</tbody>
    </table></div>
  );
}

function Upload({ onDone }) {
  const [name, setName] = useState('');
  const [file, setFile] = useState(null);
  const [synthetic, setSynthetic] = useState(false);
  const { busy, error, run } = useAction();
  const submit = (e) => {
    e.preventDefault();
    const form = e.target;
    run(async () => {
      await api('/datasets', { name, synthetic, text: await file.text() });
      setName(''); setFile(null); form.reset(); onDone();
    });
  };
  return (
    <form className="card" onSubmit={submit}>
      <h2>Upload FHIR data</h2>
      <label>Batch name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required /></label>
      <label>Bundle, NDJSON or resources (up to 25 MB)
        <input type="file" accept=".json,.ndjson,application/json" onChange={(e) => setFile(e.target.files[0])} required />
      </label>
      <label className="row"><input type="checkbox" style={{ width: 'auto' }} checked={synthetic} onChange={(e) => setSynthetic(e.target.checked)} />
        This file holds synthetic data only, no real patients.</label>
      {error && <ErrorState error={error} />}
      <button disabled={busy || !file || !synthetic}>{busy ? 'Uploading…' : 'Upload'}</button>
    </form>
  );
}

export default function Data({ user }) {
  const load = useLoad(() => api('/datasets'), []);
  const { error, run } = useAction();
  const canWrite = user.role !== 'reviewer';
  const remove = (id) => run(async () => { await api(`/datasets/${id}`, undefined, 'DELETE'); load.reload(); });
  return (
    <>
      <h1>Data</h1>
      {canWrite && <><Generate onDone={load.reload} /><Upload onDone={load.reload} /><Fetch onDone={load.reload} /></>}
      {error && <ErrorState error={error} />}
      <View load={load} empty="No batches yet.">{(list) => <Batches list={list} canWrite={canWrite} onDelete={remove} />}</View>
    </>
  );
}
