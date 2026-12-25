import { useState } from 'react';
import { api } from '../api.js';
import { View, useLoad, useAction, ErrorState } from '../ui.jsx';

export function Capability({ cap, isAdmin, onDone }) {
  const [reason, setReason] = useState('');
  const { busy, error, run } = useAction();
  const { permissions, name, source } = cap.manifest;
  const scope = { data: permissions.data, network: permissions.network };
  const post = (action, body) => run(async () => { await api(`/capabilities/${cap.id}/${action}`, body); onDone(); });
  return (
    <section className="card">
      <h2>{name} <span className={`tag${['revoked', 'rejected'].includes(cap.status) ? ' bad' : ''}`}>{cap.status}</span></h2>
      <p className="notice">{cap.capabilityId}@{cap.version} · from {source.app} · build {cap.sha256.slice(0, 12)}</p>
      <p>Asks for data: {scope.data}; network: {scope.network.join(', ') || 'none'}</p>
      <ul>{cap.gates.map((g) => <li key={g.gate}>{g.gate}: {g.passed ? 'passed' : `failed (${g.detail})`}</li>)}</ul>
      <details><summary>Manifest</summary><pre>{JSON.stringify(cap.manifest, null, 2)}</pre></details>
      {isAdmin && cap.status === 'checked' && <button disabled={busy} onClick={() => post('approve', { scope })}>Approve this scope</button>}
      {isAdmin && ['approved', 'executable'].includes(cap.status) && (
        <div className="row">
          <label>Reason to revoke<input value={reason} onChange={(e) => setReason(e.target.value)} /></label>
          <button className="plain" disabled={busy || !reason.trim()} onClick={() => post('revoke', { reason })}>Revoke</button>
        </div>
      )}
      {error && <ErrorState error={error} />}
    </section>
  );
}

export default function Capabilities({ user }) {
  const load = useLoad(() => api('/capabilities'), []);
  const { busy, error, run } = useAction();
  const isAdmin = user.role === 'admin';
  return (
    <>
      <h1>Capabilities</h1>
      {isAdmin && <button disabled={busy} onClick={() => run(async () => { await api('/capabilities/check', {}); load.reload(); })}>
        {busy ? 'Checking…' : 'Register and check this repository’s packages'}</button>}
      {error && <ErrorState error={error} />}
      <View load={load} empty="Nothing is registered yet.">
        {(list) => list.map((cap) => <Capability key={cap.id} cap={cap} isAdmin={isAdmin} onDone={load.reload} />)}
      </View>
    </>
  );
}
