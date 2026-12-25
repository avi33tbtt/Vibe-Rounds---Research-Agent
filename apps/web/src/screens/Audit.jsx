import { api } from '../api.js';
import { View, useLoad } from '../ui.jsx';

export function AuditTable({ entries }) {
  return (
    <div className="card scroll"><table>
      <thead><tr><th>Time</th><th>User</th><th>Request</th></tr></thead>
      <tbody>{entries.map((e) => (
        <tr key={e.id}><td>{new Date(e.at).toISOString()}</td><td>{e.username || 'not signed in'}</td><td>{e.method} {e.path}</td></tr>
      ))}</tbody>
    </table></div>
  );
}

export default function Audit() {
  const load = useLoad(() => api('/audit'), []);
  return (
    <>
      <h1>Audit log</h1>
      <p className="notice">The latest 200 requests.</p>
      <View load={load} empty="Nothing recorded yet.">{(entries) => <AuditTable entries={entries} />}</View>
    </>
  );
}
