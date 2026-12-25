import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useAction, ErrorState } from '../ui.jsx';

export function Progress({ job }) {
  if (job.status === 'failed') return <ErrorState error={job.error} />;
  return (
    <p role="status">{job.status === 'done' ? `Imported ${job.resources} resources.`
      : `Fetching ${job.type || ''}: ${job.resources} resources so far…`}</p>
  );
}

export default function Fetch({ onDone }) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [synthetic, setSynthetic] = useState(false);
  const [job, setJob] = useState(null);
  const { busy, error, run } = useAction();
  const running = job?.status === 'running';

  useEffect(() => {
    if (!running) return undefined;
    const timer = setTimeout(async () => {
      try {
        const next = await api(`/jobs/${job.id}`);
        setJob(next);
        if (next.status === 'done') onDone();
      } catch (err) { setJob({ status: 'failed', error: err.message }); }
    }, 1000);
    return () => clearTimeout(timer);
  }, [job]);

  const submit = (e) => {
    e.preventDefault();
    run(async () => {
      const { id } = await api('/datasets/fetch', { name, url, synthetic });
      setJob({ id, status: 'running', resources: 0 });
    });
  };
  return (
    <form className="card" onSubmit={submit}>
      <h2>Fetch from a FHIR server</h2>
      <label>Batch name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required /></label>
      <label>Server address (public, https)<input type="url" value={url} onChange={(e) => setUrl(e.target.value)} required /></label>
      <label className="row"><input type="checkbox" style={{ width: 'auto' }} checked={synthetic} onChange={(e) => setSynthetic(e.target.checked)} />
        This server holds synthetic data only, no real patients.</label>
      {error && <ErrorState error={error} />}
      {job && <Progress job={job} />}
      <button disabled={busy || running || !synthetic}>Fetch</button>
    </form>
  );
}
