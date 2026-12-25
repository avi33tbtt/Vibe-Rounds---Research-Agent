import { useState } from 'react';
import { api } from '../api.js';
import { useAction, ErrorState } from '../ui.jsx';

const FIELDS = [['patients', 'Patients', 1, 5000], ['years', 'Years of follow-up', 1, 10], ['seed', 'Seed', 0, 2147483647]];

export default function Generate({ onDone }) {
  const [form, setForm] = useState({ name: '', patients: '600', years: '3', seed: '20261225' });
  const { busy, error, run } = useAction();
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const submit = (e) => {
    e.preventDefault();
    run(async () => {
      await api('/datasets/synthetic', { name: form.name, ...Object.fromEntries(FIELDS.map(([k]) => [k, Number(form[k])])) });
      setForm({ ...form, name: '' });
      onDone();
    });
  };
  return (
    <form className="card" onSubmit={submit}>
      <h2>Generate synthetic data</h2>
      <p className="notice">Invented type 2 diabetes and kidney disease records with a planted association, for testing the engine. Not a clinical claim. The same settings give the same data.</p>
      <label>Batch name<input value={form.name} onChange={set('name')} maxLength={100} required /></label>
      <div className="row">{FIELDS.map(([k, label, min, max]) => (
        <label key={k}>{label}<input type="number" min={min} max={max} step="1" value={form[k]} onChange={set(k)} required /></label>
      ))}</div>
      {error && <ErrorState error={error} />}
      <button disabled={busy}>{busy ? 'Generating…' : 'Generate'}</button>
    </form>
  );
}
