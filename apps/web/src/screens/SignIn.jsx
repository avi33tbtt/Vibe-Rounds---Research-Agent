import { useState } from 'react';
import { api } from '../api.js';
import { ErrorState, useAction } from '../ui.jsx';

export default function SignIn({ onUser }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const { busy, error, run } = useAction();
  const submit = (e) => {
    e.preventDefault();
    run(async () => onUser(await api('/login', { username, password })));
  };
  return (
    <form className="card" onSubmit={submit}>
      <h1>Sign in</h1>
      <label>Username<input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required /></label>
      <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required /></label>
      {error && <ErrorState error={error} />}
      <button disabled={busy}>Sign in</button>
    </form>
  );
}
