import { useState } from 'react';
import { api } from '../api.js';
import { View, useLoad, Empty } from '../ui.jsx';

export function PatientView({ view }) {
  return (
    <>
      <p><span className="tag">patient-level</span> <span className="notice">Never sent to a model.</span></p>
      <h2>Trends</h2>
      {view.trends.length ? (
        <div className="scroll"><table>
          <thead><tr><th>Measure</th><th>Records</th><th>First</th><th>Last</th><th>Change</th></tr></thead>
          <tbody>{view.trends.map((t) => (
            <tr key={`${t.code}|${t.unit}`}><td>{t.display || t.code}</td><td>{t.points.length}</td>
              <td>{t.points[0].value} ({t.points[0].date})</td><td>{t.points.at(-1).value} ({t.points.at(-1).date})</td>
              <td>{t.change} {t.unit}</td></tr>
          ))}</tbody>
        </table></div>
      ) : <Empty>No measure has two or more records.</Empty>}
      {view.context && (
        <>
          <h2>Not recorded for {view.context.itemId}</h2>
          {view.context.noRecord.length
            ? <ul>{view.context.noRecord.map((f) => <li key={f.field}>{f.field}: {f.reason || f.status}</li>)}</ul>
            : <p>Every coded field has a record.</p>}
        </>
      )}
      <h2>Similar patients</h2>
      <p className="notice">Same recorded sex, born within {view.similar.rule.bornWithinYears} years, every condition this patient has: {view.similar.patients} patient(s).</p>
      <ul>{view.similar.measures.map((m) => <li key={`${m.code}|${m.unit}`}>{m.code}: {m.patients} patients, median latest {m.medianLatest ?? 'hidden'} {m.unit}</li>)}</ul>
      <h2>Timeline</h2>
      <div className="scroll"><table>
        <thead><tr><th>Date</th><th>Type</th><th>Entry</th><th>Value</th></tr></thead>
        <tbody>{view.timeline.map((e, n) => (
          <tr key={n}><td>{e.date?.slice(0, 10) || 'undated'}</td><td>{e.resourceType}</td><td>{e.display || e.code}</td>
            <td>{e.value !== undefined && `${e.value} ${e.unit || ''}`}</td></tr>
        ))}</tbody>
      </table></div>
    </>
  );
}

export default function Patient({ args: [datasetId, patientId] }) {
  const [item, setItem] = useState('');
  const items = useLoad(() => api(`/datasets/${datasetId}/context`), [datasetId]);
  const query = item ? `?${new URLSearchParams(JSON.parse(item))}` : '';
  const load = useLoad(() => api(`/datasets/${datasetId}/patients/${encodeURIComponent(patientId)}${query}`),
    [datasetId, patientId, item]);
  return (
    <>
      <p><a href="#/context">Back to context</a></p>
      <h1>{patientId}</h1>
      <label>List fields with no record for
        <select value={item} onChange={(e) => setItem(e.target.value)}>
          <option value="">No item</option>
          {(items.data || []).map((i) => (
            <option key={`${i.list}/${i.sha256}`} value={JSON.stringify({ role: i.role, itemId: i.itemId })}>{i.itemId} ({i.role})</option>
          ))}
        </select>
      </label>
      <View load={load}>{(view) => <PatientView view={view} />}</View>
    </>
  );
}
