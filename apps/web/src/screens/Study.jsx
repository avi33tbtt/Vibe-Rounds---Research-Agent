import { api } from '../api.js';
import { View, useLoad, Empty } from '../ui.jsx';
import Plan from './Plan.jsx';
import { download, downloadText } from '../download.js';
import Auto from './Auto.jsx';
import Versions from './Versions.jsx';
import Execution from './Execution.jsx';
import Results from './Results.jsx';

export const TABS = { plan: { label: 'Study plan', Tab: Plan }, versions: { label: 'Versions and approval', Tab: Versions },
  execution: { label: 'Execution', Tab: Execution },
  results: { label: 'Results', Tab: Results } };

export default function Study({ user, args: [id, tab = 'plan'] }) {
  const load = useLoad(() => api(`/studies/${id}`), [id]);
  const Tab = TABS[tab]?.Tab;
  return (
    <View load={load}>
      {(study) => (
        <>
          <p><a href="#/studies">Back to studies</a></p>
          <h1>{study.title} <span className="tag">{study.state}</span></h1>
          <label>Mode
            <select value={study.mode} disabled={user.role === 'reviewer'} onChange={async (e) => { await api(`/studies/${study.id}/mode`, { mode: e.target.value }); load.reload(); }}>
              <option value="human">Human-operated</option>
              <option value="auto">Auto</option>
            </select>
          </label>
          {study.mode === 'auto' && <Auto study={study} user={user} reload={load.reload} />}
          {study.state === 'complete' && <p><button className="plain" onClick={async () => {
            const { filename, text } = await api(`/studies/${study.id}/dossier?format=markdown`);
            downloadText(filename, text);
          }}>Download dossier</button></p>}
          <p><button className="plain" onClick={async () => download(`study-${study.id}.json`, await api(`/studies/${study.id}/file`))}>Save study file</button></p>
          <nav className="row">{Object.entries(TABS).map(([key, t]) => (
            <a key={key} href={`#/study/${study.id}/${key}`} aria-current={key === tab ? 'page' : undefined}>{t.label}</a>
          ))}</nav>
          {Tab ? <Tab study={study} user={user} reload={load.reload} /> : <Empty>No such view.</Empty>}
        </>
      )}
    </View>
  );
}
