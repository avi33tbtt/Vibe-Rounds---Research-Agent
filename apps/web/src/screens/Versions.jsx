import { useState } from 'react';
import { api } from '../api.js';
import { View, useLoad, useAction, ErrorState, Empty } from '../ui.jsx';
import { ProtocolView } from './Plan.jsx';

const show = (v) => (v === null ? 'not set' : typeof v === 'string' ? v : JSON.stringify(v, null, 2));

export function Changes({ changes }) {
  return changes.map((c) => (
    <div className="card" key={c.field}>
      <strong>{c.field}</strong> {c.material && <span className="tag bad">needs attention</span>}
      <div className="scroll"><table><tbody>
        <tr><th>Before</th><td><pre>{show(c.before)}</pre></td></tr>
        <tr><th>After</th><td><pre>{show(c.after)}</pre></td></tr>
      </tbody></table></div>
    </div>
  ));
}

function Compare({ study }) {
  const numbers = study.versions.map((v) => v.version);
  const [from, setFrom] = useState(numbers[1]);
  const [to, setTo] = useState(numbers[0]);
  const load = useLoad(() => api(`/studies/${study.id}/compare?from=${from}&to=${to}`), [study.id, from, to]);
  const pick = (label, value, set) => (
    <label>{label}<select value={value} onChange={(e) => set(Number(e.target.value))}>
      {numbers.map((n) => <option key={n} value={n}>Version {n}</option>)}
    </select></label>
  );
  return (
    <section>
      <h2>Compare</h2>
      <div className="row">{pick('From', from, setFrom)}{pick('To', to, setTo)}</div>
      <View load={load} empty="These versions are the same.">{(changes) => <Changes changes={changes} />}</View>
    </section>
  );
}

export default function Versions({ study, user, reload }) {
  const { busy, error, run } = useAction();
  if (!study.versions.length) return <Empty>No protocol yet.</Empty>;
  const latest = study.versions[0];
  const canApprove = user.role !== 'researcher' && study.state === 'protocol-ready' && !latest.approvedBy;
  return (
    <>
      {error && <ErrorState error={error} />}
      {study.versions.map((v) => (
        <section className="card" key={v.id}>
          <h2>Version {v.version} {v.approvedBy && <span className="tag">approved by {v.approvedBy}</span>}</h2>
          <p className="notice">By {v.createdBy} · {v.reason || 'first version'} · hash {v.hash.slice(0, 12)}</p>
          <details><summary>Read the protocol</summary><ProtocolView content={v.content} /></details>
          {canApprove && v.id === latest.id && (
            <button disabled={busy} onClick={() => run(async () => {
              await api(`/versions/${v.id}/approve`, { hash: v.hash });
              reload();
            })}>Approve version {v.version}</button>
          )}
        </section>
      ))}
      {study.versions.length > 1 && <Compare key={latest.id} study={study} />}
    </>
  );
}
