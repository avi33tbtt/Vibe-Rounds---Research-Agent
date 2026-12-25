import { useState } from 'react';
import { api } from '../api.js';
import { View, useLoad, useAction, ErrorState } from '../ui.jsx';

export function UserTable({ users, me, onSet }) {
  return (
    <div className="scroll"><table>
      <thead><tr><th>User</th><th>Role</th><th>State</th><th /></tr></thead>
      <tbody>{users.map((u) => (
        <tr key={u.id}><td>{u.username}</td><td>{u.role}</td><td>{u.disabled ? 'disabled' : 'active'}</td>
          <td>{u.id !== me && <button className="plain" onClick={() => onSet(u.id, !u.disabled)}>{u.disabled ? 'Enable' : 'Disable'}</button>}</td></tr>
      ))}</tbody>
    </table></div>
  );
}

function AddUser({ onDone }) {
  const empty = { username: '', password: '', role: 'researcher' };
  const [form, setForm] = useState(empty);
  const { busy, error, run } = useAction();
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  return (
    <form onSubmit={(e) => { e.preventDefault(); run(async () => { await api('/users', form); setForm(empty); onDone(); }); }}>
      <h3>Add a user</h3>
      <label>Username<input value={form.username} onChange={set('username')} autoComplete="off" required /></label>
      <label>Password (at least 10 characters)<input type="password" value={form.password} onChange={set('password')} autoComplete="new-password" minLength={10} required /></label>
      <label>Role<select value={form.role} onChange={set('role')}><option>researcher</option><option>reviewer</option><option>admin</option></select></label>
      {error && <ErrorState error={error} />}
      <button disabled={busy}>Add user</button>
    </form>
  );
}

export default function Users({ user }) {
  const users = useLoad(() => api('/users'), []);
  const database = useLoad(() => api('/database'), []);
  const { busy, error, run } = useAction();
  return (
    <>
      <h1>Users and database</h1>
      <section className="card">
        <h2>Database</h2>
        <View load={database}>{(d) => (
          <>
            <p>Connected. {d.applied} updates applied, {d.pending.length} waiting.</p>
            <button className="plain" disabled={busy} onClick={() => run(async () => {
              await api('/database/initialise', {}); database.reload();
            })}>Initialise or update</button>
          </>
        )}</View>
      </section>
      <section className="card">
        <h2>Users</h2>
        {error && <ErrorState error={error} />}
        <View load={users} empty="No users.">{(list) => (
          <UserTable users={list} me={user.id} onSet={(id, disabled) => run(async () => { await api(`/users/${id}`, { disabled }); users.reload(); })} />
        )}</View>
        <AddUser onDone={users.reload} />
      </section>
    </>
  );
}
