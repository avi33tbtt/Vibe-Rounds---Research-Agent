import { useState } from 'react';
import { api } from '../api.js';
import { View, useLoad, useAction, ErrorState } from '../ui.jsx';

const BUDGETS = [['maxCalls', 'Model calls per study', 1, 1000], ['maxTokens', 'Reply tokens per call', 100, 8000],
  ['maxMinutes', 'Minutes per agent turn', 1, 30], ['maxRuns', 'Runs per study before agents stop', 1, 500]];

export function SettingsForm({ saved, onSaved }) {
  const [form, setForm] = useState({ enabled: saved.enabled, provider: saved.provider, model: saved.model, apiKey: '',
    ...Object.fromEntries(BUDGETS.map(([k]) => [k, String(saved[k])])) });
  const [tested, setTested] = useState('');
  const { busy, error, run } = useAction();
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const hint = saved.providers.find((p) => p.id === form.provider)?.hint;
  const save = (e) => {
    e.preventDefault();
    run(async () => {
      setTested('');
      await api('/ai/settings', { ...form, ...Object.fromEntries(BUDGETS.map(([k]) => [k, Number(form[k])])) });
      setForm({ ...form, apiKey: '' });
      onSaved();
    });
  };
  return (
    <form className="card" onSubmit={save}>
      <h2>AI provider</h2>
      <label className="row"><input type="checkbox" style={{ width: 'auto' }} checked={form.enabled}
        onChange={(e) => setForm({ ...form, enabled: e.target.checked })} />AI is on</label>
      <label>Provider<select value={form.provider} onChange={set('provider')}>
        {saved.providers.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
      <label>Model<input value={form.model} onChange={set('model')} placeholder={hint} /></label>
      <label>API key<input type="password" value={form.apiKey} onChange={set('apiKey')} autoComplete="off"
        placeholder={saved.hasKey ? `saved${saved.keyLast4 ? `, ends ${saved.keyLast4}` : ''}; leave empty to keep` : 'not set'} /></label>
      <h3>Budgets</h3>
      <div className="row">{BUDGETS.map(([k, label, min, max]) => (
        <label key={k}>{label}<input type="number" min={min} max={max} step="1" value={form[k]} onChange={set(k)} required /></label>
      ))}</div>
      <p className="notice">A model is sent counts and codes only, never patient records.</p>
      {error && <ErrorState error={error} />}
      {tested && <p role="status">{tested}</p>}
      <div className="row">
        <button disabled={busy}>Save</button>
        <button type="button" className="plain" disabled={busy || !saved.enabled || !saved.hasKey}
          onClick={() => run(async () => { setTested(''); const r = await api('/ai/test', {}); setTested(`${r.model} answered.`); })}>Test saved settings</button>
      </div>
    </form>
  );
}

export default function Settings() {
  const load = useLoad(() => api('/ai/settings'), []);
  return (
    <>
      <h1>Settings</h1>
      <View load={load}>{(saved) => <SettingsForm saved={saved} onSaved={load.reload} />}</View>
    </>
  );
}
