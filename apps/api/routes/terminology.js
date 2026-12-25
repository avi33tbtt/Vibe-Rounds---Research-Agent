// Loading terminology files and reviewing text that has no code. Mappings are append-only and name their source.
const express = require('express');
const { act, read, write, idOf, found, Refused } = require('./http');
const { registerElement, getElement, searchElements } = require('../../../packages/core/context/terminology');
const { resources } = require('../../../packages/core/context/adapter');
const { textKey, TEXT_SYSTEM } = require('../../../packages/core/context/quality');

const TYPES = ['Condition', 'Observation', 'MedicationRequest', 'Procedure', 'Encounter'];
const isText = (v) => typeof v === 'string' && v.trim() !== '' && v.length <= 500;
const isCode = (c) => Boolean(c) && isText(c.system) && isText(c.code);

// Checked whole before anything is stored.
function problems(file) {
  if (!file || !isText(file.source)) return 'the file must name its source';
  const { elements = [], mappings = [] } = file;
  if (!Array.isArray(elements) || !Array.isArray(mappings) || !(elements.length + mappings.length)) {
    return 'the file needs a list of elements or mappings';
  }
  const bad = elements.findIndex((e) => !(e && /^[a-z][a-z0-9_]{1,63}$/.test(e.elementId) && isText(e.name)
    && TYPES.includes(e.resourceType) && Array.isArray(e.codes) && e.codes.length && e.codes.every(isCode)));
  if (bad >= 0) return `element ${bad + 1} needs elementId, name, resourceType and codes`;
  const wrong = mappings.findIndex((m) => !(isCode(m?.from) && isCode(m?.to)));
  return wrong >= 0 ? `mapping ${wrong + 1} needs from and to, each with system and code` : null;
}

// What makes two versions of an element the same.
const shape = (e) => JSON.stringify([e.name, e.resourceType, e.unit || null, e.codes.map((c) => `${c.system}|${c.code}`).sort()]);

module.exports = ({ pool }) => {
  const r = express.Router();
  const map = async (from, to, source) => (await pool.query(
    `INSERT INTO code_mapping (from_system, from_code, to_system, to_code, source) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT DO NOTHING`, [from.system, from.code, to.system, to.code, source])).rowCount;

  r.get('/elements', read, act(async (req) => searchElements(pool, String(req.query.q || ''))));

  r.post('/terminology', write, act(async (req) => {
    const file = req.body?.file;
    const problem = problems(file);
    if (problem) throw new Refused(400, problem);
    const added = { elements: 0, mappings: 0 };
    for (const e of file.elements || []) {
      const current = await getElement(pool, e.elementId).catch(() => null);
      if (current && shape(current) === shape(e)) continue;
      await registerElement(pool, { ...e, source: file.source });
      added.elements += 1;
    }
    for (const m of file.mappings || []) added.mappings += await map(m.from, m.to, file.source);
    return added;
  }));

  // Text on records that carry no code and is not yet mapped.
  r.get('/datasets/:id/uncoded', read, act(async (req) => {
    const id = idOf(req.params.id);
    found((await pool.query('SELECT 1 FROM dataset WHERE id = $1', [id])).rows[0], 'dataset');
    const mapped = new Set((await pool.query('SELECT from_code FROM code_mapping WHERE from_system = $1', [TEXT_SYSTEM]))
      .rows.map((m) => m.from_code));
    const out = new Map();
    for (const res of await resources(pool, id)) {
      const concept = res.code || res.medicationCodeableConcept;
      if (!isText(concept?.text) || concept.coding?.some((c) => c.system && c.code)) continue;
      const text = textKey(concept.text);
      if (mapped.has(text)) continue;
      const key = `${res.resourceType}|${text}`;
      const row = out.get(key) || out.set(key, { resourceType: res.resourceType, text, records: 0 }).get(key);
      row.records += 1;
    }
    return [...out.values()].sort((a, b) => b.records - a.records).slice(0, 200);
  }));

  r.post('/terminology/review', write, act(async (req) => {
    const { text, elementId } = req.body || {};
    if (!isText(text) || !isText(elementId)) throw new Refused(400, 'give the text and the element it means');
    const element = await getElement(pool, elementId);
    await map({ system: TEXT_SYSTEM, code: textKey(text) }, element.codes[0], `reviewed by ${req.user.username}`);
    return { ok: true };
  }));
  return r;
};
