import { useState } from 'react';
import { api } from '../api.js';
import { View, useLoad, useAction, ErrorState } from '../ui.jsx';

export function NewItem({ label, onAdd }) {
  const [value, setValue] = useState('');
  const { busy, error, run } = useAction();
  const submit = (e) => {
    e.preventDefault();
    run(async () => { await onAdd(value); setValue(''); });
  };
  return (
    <form onSubmit={submit}>
      <label>{label}<input value={value} onChange={(e) => setValue(e.target.value)} maxLength={200} required /></label>
      {error && <ErrorState error={error} />}
      <button className="plain" disabled={busy}>Add</button>
    </form>
  );
}

function OpenFile({ projectId, onDone }) {
  const { error, run } = useAction();
  const open = (e) => {
    const picked = e.target.files[0];
    e.target.value = '';
    if (picked) run(async () => {
      let file;
      try { file = JSON.parse(await picked.text()); } catch { throw new Error('that is not a study file'); }
      await api(`/projects/${projectId}/open`, { file });
      onDone();
    });
  };
  return (
    <>
      <label>Open a saved study file (opens as a new draft)<input type="file" accept=".json" onChange={open} /></label>
      {error && <ErrorState error={error} />}
    </>
  );
}

export function ProjectList({ projects, canWrite, onStudy, onOpened }) {
  return projects.map((p) => (
    <section className="card" key={p.id}>
      <h2>{p.name}</h2>
      {p.studies.length ? (
        <ul>{p.studies.map((s) => <li key={s.id}><a href={`#/study/${s.id}`}>{s.title}</a> <span className="tag">{s.state}</span></li>)}</ul>
      ) : <p className="notice">No studies yet.</p>}
      {canWrite && <NewItem label="New study title" onAdd={(title) => onStudy(p.id, title)} />}
      {canWrite && <OpenFile projectId={p.id} onDone={onOpened} />}
    </section>
  ));
}

export default function Studies({ user }) {
  const load = useLoad(() => api('/projects'), []);
  const canWrite = user.role !== 'reviewer';
  const addProject = async (name) => { await api('/projects', { name }); load.reload(); };
  const addStudy = async (id, title) => { await api(`/projects/${id}/studies`, { title }); load.reload(); };
  return (
    <>
      <h1>Studies</h1>
      {canWrite && <div className="card"><NewItem label="New project name" onAdd={addProject} /></div>}
      <View load={load} empty="No projects yet.">
        {(projects) => <ProjectList projects={projects} canWrite={canWrite} onStudy={addStudy} onOpened={load.reload} />}
      </View>
    </>
  );
}
