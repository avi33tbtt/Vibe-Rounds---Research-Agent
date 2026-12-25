import { useState } from 'react';
import { api } from '../api.js';
import { View, useLoad, useAction, ErrorState } from '../ui.jsx';
import DatasetPick from './DatasetPick.jsx';

export function Review({ row, elements, canWrite, onMap }) {
  const [elementId, setElementId] = useState('');
  const [sure, setSure] = useState(false);
  const fit = elements.filter((e) => e.resourceType === row.resourceType);
  return (
    <tr>
      <td>{row.text}</td><td>{row.resourceType}</td><td>{row.records}</td>
      <td>{canWrite && (
        <div className="row">
          <select aria-label={`Element for ${row.text}`} value={elementId} onChange={(e) => { setElementId(e.target.value); setSure(false); }}>
            <option value="">Choose an element</option>
            {fit.map((e) => <option key={e.elementId} value={e.elementId}>{e.name}</option>)}
          </select>
          <button className="plain" disabled={!elementId} onClick={() => (sure ? onMap(row.text, elementId) : setSure(true))}>
            {sure ? 'Confirm: it cannot be undone' : 'Map'}
          </button>
        </div>
      )}</td>
    </tr>
  );
}

function Uncoded({ datasetId, canWrite }) {
  const load = useLoad(() => Promise.all([api(`/datasets/${datasetId}/uncoded`), api('/elements')]), [datasetId]);
  const { error, run } = useAction();
  const onMap = (text, elementId) => run(async () => { await api('/terminology/review', { text, elementId }); load.reload(); });
  return (
    <>
      {error && <ErrorState error={error} />}
      <View load={load} isEmpty={([rows]) => !rows.length} empty="No uncoded text waits for review.">
        {([rows, elements]) => (
          <div className="card scroll"><table><tbody>{rows.map((row) => (
            <Review key={`${row.resourceType}|${row.text}`} row={row} elements={elements} canWrite={canWrite} onMap={onMap} />
          ))}</tbody></table></div>
        )}
      </View>
    </>
  );
}

export default function Terminology({ user }) {
  const canWrite = user.role !== 'reviewer';
  const [done, setDone] = useState(null);
  const { busy, error, run } = useAction();
  const upload = (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setDone(null);
    run(async () => {
      let parsed;
      try { parsed = JSON.parse(await file.text()); } catch { throw new Error('the file is not valid JSON'); }
      setDone(await api('/terminology', { file: parsed }));
    });
  };
  return (
    <>
      <h1>Terminology</h1>
      {canWrite && (
        <section className="card">
          <h2>Load a terminology file</h2>
          <p className="notice">JSON with a source, then elements (elementId, name, resourceType, unit, codes) and/or mappings (from, to).</p>
          <label>File<input type="file" accept=".json" onChange={upload} disabled={busy} /></label>
          {done && <p role="status">Added {done.elements} element version(s) and {done.mappings} mapping(s).</p>}
          {error && <ErrorState error={error} />}
        </section>
      )}
      <h2>Text with no code</h2>
      <DatasetPick>{(id) => <Uncoded datasetId={id} canWrite={canWrite} />}</DatasetPick>
    </>
  );
}
