import { api } from '../api.js';
import { View, useLoad } from '../ui.jsx';
import DatasetPick from './DatasetPick.jsx';

const words = (key) => key.replace(/[A-Z]/g, (c) => ` ${c.toLowerCase()}`);
const small = (n) => (n > 0 && n < 5 ? '<5' : n);

export function Report({ report }) {
  const issues = Object.entries(report.issues).filter(([, n]) => n);
  return (
    <>
      <p className="notice">{report.patients} patients, dates judged as of {report.asOf}.</p>
      <section className="card">
        <h2>Quality checks</h2>
        {issues.length ? <ul>{issues.map(([k, n]) => <li key={k}>{words(k)}: {small(n)}</li>)}</ul> : <p>No problems found by these checks.</p>}
      </section>
      <section className="card scroll">
        <h2>Coverage</h2>
        <table>
          <thead><tr><th>Entry</th><th>Type</th><th>Patients</th><th>Share</th><th>Median span, days</th></tr></thead>
          <tbody>{report.coverage.map((c) => (
            <tr key={`${c.resourceType}|${c.system}|${c.code}`}>
              <td>{c.display || c.code}</td><td>{c.resourceType}</td><td>{small(c.patients)}</td>
              <td>{c.patients < 5 ? 'not shown' : `${Math.round(c.share * 100)}%`}</td>
              <td>{c.patientsWithRepeats < 5 ? 'not shown' : c.medianSpanDays}</td>
            </tr>
          ))}</tbody>
        </table>
      </section>
    </>
  );
}

function Load({ datasetId }) {
  const load = useLoad(() => api(`/datasets/${datasetId}/quality`), [datasetId]);
  return <View load={load}>{(report) => <Report report={report} />}</View>;
}

export default function Readiness() {
  return (
    <>
      <h1>Data readiness</h1>
      <DatasetPick>{(id) => <Load datasetId={id} />}</DatasetPick>
    </>
  );
}
