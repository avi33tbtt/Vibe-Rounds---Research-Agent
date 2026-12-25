import { api } from '../api.js';
import { View, useLoad, Empty } from '../ui.jsx';
import Plan from './Plan.jsx';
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
          <p className="notice">Mode: human-operated</p>
          <nav className="row">{Object.entries(TABS).map(([key, t]) => (
            <a key={key} href={`#/study/${study.id}/${key}`} aria-current={key === tab ? 'page' : undefined}>{t.label}</a>
          ))}</nav>
          {Tab ? <Tab study={study} user={user} reload={load.reload} /> : <Empty>No such view.</Empty>}
        </>
      )}
    </View>
  );
}
