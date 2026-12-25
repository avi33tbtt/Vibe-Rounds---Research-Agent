// Literature from Europe PMC, and the reference store (PLAN §14). A reference is stored only as the source
// returns it: an id that does not resolve cannot be saved. Queries carry no patient data.
const { guard } = require('../agents/guard');

const SEARCH = 'https://www.ebi.ac.uk/europepmc/webservices/rest/search';
const PMID = /^\d{1,9}$/;
const DOI = /^10\.\d{4,9}\/[^\s"\\]{1,200}$/;

const plain = (v, max) => String(v || '').replace(/<\/?[a-z][^<>]*>/gi, ' ').replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
  .replace(/\s+/g, ' ').trim().slice(0, max);

async function ask(query, size, fetchImpl) {
  const url = `${SEARCH}?${new URLSearchParams({ query, format: 'json', resultType: 'core', pageSize: String(size) })}`;
  let reply;
  try {
    reply = await fetchImpl(url, { redirect: 'error', signal: AbortSignal.timeout(30_000) });
  } catch {
    throw new Error('could not reach Europe PMC');
  }
  if (!reply.ok) throw new Error(`Europe PMC answered with HTTP ${reply.status}`);
  const data = await reply.json().catch(() => null);
  if (!Array.isArray(data?.resultList?.result)) throw new Error('Europe PMC sent a reply that could not be read');
  return data.resultList.result.map((r) => ({
    pmid: PMID.test(r.pmid) ? r.pmid : null,
    doi: DOI.test(r.doi) ? r.doi : null,
    title: plain(r.title, 500), abstract: plain(r.abstractText, 4000), year: plain(r.pubYear, 4),
  })).filter((r) => (r.pmid || r.doi) && r.title);
}

async function searchLiterature(db, query, { fetchImpl = globalThis.fetch } = {}) {
  const clean = await guard(db, { text: 300 }, query);
  if (!clean.trim()) throw new Error('a search needs words');
  return ask(clean, 10, fetchImpl);
}

// The record with exactly this id, or an error.
async function resolveReference({ pmid, doi }, { fetchImpl = globalThis.fetch } = {}) {
  if (pmid ? !PMID.test(pmid) : !DOI.test(doi || '')) throw new Error('give a PMID or a DOI');
  const found = (await ask(pmid ? `EXT_ID:${pmid} AND SRC:MED` : `DOI:"${doi}"`, 5, fetchImpl))
    .find((r) => (pmid ? r.pmid === pmid : r.doi?.toLowerCase() === doi.toLowerCase()));
  if (!found) throw new Error(`${pmid ? `PMID ${pmid}` : `DOI ${doi}`} does not resolve`);
  return found;
}

async function saveReference(db, { studyId, pmid, doi, query }, options) {
  const found = await resolveReference({ pmid, doi }, options);
  const old = await db.query('SELECT * FROM reference WHERE study_id = $1 AND (pmid = $2 OR lower(doi) = lower($3)) ORDER BY id LIMIT 1',
    [studyId, found.pmid, found.doi]);
  if (old.rows[0]) return old.rows[0];
  const r = await db.query(
    `INSERT INTO reference (study_id, pmid, doi, title, query, retrieved_on, abstract, source)
     VALUES ($1,$2,$3,$4,$5,current_date,$6,'europepmc') RETURNING *`,
    [studyId, found.pmid, found.doi, found.title, query, found.abstract]);
  return r.rows[0];
}

module.exports = { searchLiterature, resolveReference, saveReference };
