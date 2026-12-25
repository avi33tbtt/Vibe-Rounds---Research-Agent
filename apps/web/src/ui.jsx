import { useCallback, useEffect, useState } from 'react';
import { KEY, initialTheme } from './theme.js';

export const Loading = () => <div className="state" role="status">Loading…</div>;
export const Empty = ({ children }) => <div className="state">{children}</div>;
export const ErrorState = ({ error, retry }) => (
  <div className="state error" role="alert">
    <p>{error}</p>
    {retry && <button className="plain" onClick={retry}>Try again</button>}
  </div>
);

// Every screen's three states in one place. children gets the data.
export function View({ load, empty, isEmpty = (d) => Array.isArray(d) && !d.length, children }) {
  if (load.error) return <ErrorState error={load.error} retry={load.reload} />;
  if (load.data === undefined) return <Loading />;
  if (isEmpty(load.data)) return <Empty>{empty}</Empty>;
  return children(load.data);
}

export function useLoad(fn, deps) {
  const [state, setState] = useState({});
  const [turn, setTurn] = useState(0);
  const reload = useCallback(() => setTurn((n) => n + 1), []);
  useEffect(() => {
    let live = true;
    setState((s) => (s.key === JSON.stringify(deps) ? s : {}));
    fn().then((data) => live && setState({ data, key: JSON.stringify(deps) }),
      (err) => live && setState({ error: err.message }));
    return () => { live = false; };
  }, [turn, ...deps]);
  return { data: state.data, error: state.error, reload };
}

// An action button's busy flag and its error.
export function useAction() {
  const [state, setState] = useState({ busy: false, error: null });
  const run = async (fn) => {
    setState({ busy: true, error: null });
    try { await fn(); setState({ busy: false, error: null }); } catch (err) { setState({ busy: false, error: err.message }); }
  };
  return { ...state, run };
}

export function ThemeToggle() {
  const [theme, setTheme] = useState(() => {
    if (typeof window === 'undefined') return 'light';
    let stored = null;
    try { stored = localStorage.getItem(KEY); } catch { /* storage blocked: use the system setting */ }
    return initialTheme(stored, window.matchMedia('(prefers-color-scheme: dark)').matches);
  });
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  const flip = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    try { localStorage.setItem(KEY, next); } catch { /* not remembered */ }
  };
  return <button className="plain" onClick={flip}>{theme === 'dark' ? 'Light' : 'Dark'}</button>;
}
