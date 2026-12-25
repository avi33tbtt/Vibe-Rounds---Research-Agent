import { useEffect, useState } from 'react';
import { api } from './api.js';
import { parseRoute } from './route.js';
import { ThemeToggle, Loading, Empty } from './ui.jsx';
import SignIn from './screens/SignIn.jsx';
import Studies from './screens/Studies.jsx';
import Study from './screens/Study.jsx';
import Context from './screens/Context.jsx';
import Capabilities from './screens/Capabilities.jsx';
import Data from './screens/Data.jsx';
import Readiness from './screens/Readiness.jsx';
import Terminology from './screens/Terminology.jsx';
import Users from './screens/Users.jsx';
import Audit from './screens/Audit.jsx';
import Patient from './screens/Patient.jsx';
import About from './screens/About.jsx';
import Settings from './screens/Settings.jsx';

// page -> screen, its menu label (none: reached from another screen), and who sees it.
export const PAGES = {
  studies: { label: 'Studies', Screen: Studies },
  study: { Screen: Study },
  context: { label: 'Context', Screen: Context },
  patient: { Screen: Patient },
  data: { label: 'Data', Screen: Data },
  readiness: { label: 'Readiness', Screen: Readiness },
  terminology: { label: 'Terminology', Screen: Terminology },
  capabilities: { label: 'Capabilities', Screen: Capabilities },
  users: { label: 'Users and database', Screen: Users, roles: ['admin'] },
  audit: { label: 'Audit log', Screen: Audit, roles: ['admin'] },
  settings: { label: 'Settings', Screen: Settings, roles: ['admin'] },
  about: { label: 'About', Screen: About },
};

export function Shell({ user, route, onSignOut }) {
  const page = PAGES[route.page];
  return (
    <>
      <header>
        <strong>VibeRounds Research</strong>
        <nav>
          {Object.entries(PAGES).filter(([, p]) => p.label && (!p.roles || p.roles.includes(user.role))).map(([id, p]) => (
            <a key={id} href={`#/${id}`} aria-current={route.page === id ? 'page' : undefined}>{p.label}</a>
          ))}
        </nav>
        <span className="notice">{user.username} ({user.role})</span>
        <ThemeToggle />
        <button className="plain" onClick={onSignOut}>Sign out</button>
      </header>
      <main>
        <p className="notice">Prototype. Synthetic data only. Not for clinical use.</p>
        {page && (!page.roles || page.roles.includes(user.role)) ? <page.Screen user={user} args={route.args} /> : <Empty>No such page.</Empty>}
      </main>
    </>
  );
}

export default function App() {
  const [user, setUser] = useState(undefined);
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onHash = () => setRoute(parseRoute(window.location.hash));
    const onOut = () => setUser(null);
    window.addEventListener('hashchange', onHash);
    window.addEventListener('signed-out', onOut);
    api('/me').then(setUser, () => setUser(null));
    return () => { window.removeEventListener('hashchange', onHash); window.removeEventListener('signed-out', onOut); };
  }, []);
  if (user === undefined) return <Loading />;
  if (!user) return <main><ThemeToggle /><SignIn onUser={setUser} /></main>;
  return <Shell user={user} route={route} onSignOut={() => api('/logout', {}).finally(() => setUser(null))} />;
}
