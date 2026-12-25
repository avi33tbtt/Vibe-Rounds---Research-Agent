// A stand-in for Europe PMC holding two invented records. No network, no real publications.
const RECORDS = [
  { pmid: '11111', doi: '10.1000/demo.1', title: 'Invented study of albuminuria', pubYear: '2020',
    abstractText: '<h4>Results</h4>In this invented cohort, albuminuria preceded faster decline. Contact a@b.org.' },
  { pmid: '22222', title: 'Invented trial of follow-up', pubYear: '2021', abstractText: 'Follow-up of 3 years was invented.' },
];
function pmc() {
  const urls = [];
  const fetchImpl = async (url) => {
    urls.push(url);
    const q = new URL(url).searchParams.get('query');
    const id = /^EXT_ID:(\d+)/.exec(q)?.[1];
    const doi = /^DOI:"(.*)"/.exec(q)?.[1];
    const result = id ? RECORDS.filter((r) => r.pmid === id) : doi ? RECORDS.filter((r) => r.doi === doi) : RECORDS;
    return { ok: true, json: async () => ({ resultList: { result } }) };
  };
  return { fetchImpl, urls };
}
module.exports = { pmc };
