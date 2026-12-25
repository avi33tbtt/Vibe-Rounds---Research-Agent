import { useState } from 'react';
import { api } from '../api.js';
import { View, useLoad } from '../ui.jsx';

// Picks one dataset and renders children(id) for it.
export default function DatasetPick({ children, value, onChange }) {
  const load = useLoad(() => api('/datasets'), []);
  const [own, setOwn] = useState('');
  return (
    <View load={load} empty="No data yet. Load a dataset first.">
      {(list) => {
        const id = String(value || own || list[0].id);
        return (
          <>
            <label>Dataset
              <select value={id} onChange={(e) => (onChange || setOwn)(e.target.value)}>
                {list.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.patients} patients)</option>)}
              </select>
            </label>
            {children?.(id)}
          </>
        );
      }}
    </View>
  );
}
