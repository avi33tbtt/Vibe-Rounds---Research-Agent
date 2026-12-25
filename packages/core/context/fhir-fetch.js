// Fetches synthetic FHIR from a server the user names. The engine must not be usable to reach private addresses:
// every connection checks the address it is about to use, redirects are refused and paging stays on one origin.
const dns = require('node:dns');
const net = require('node:net');

const blocked4 = new net.BlockList();
for (const [a, p] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]]) {
  blocked4.addSubnet(a, p, 'ipv4');
}
// IPv6 is allowed only inside global unicast, less the ranges that carry an IPv4 address or are documentation.
const global6 = new net.BlockList();
global6.addSubnet('2000::', 3, 'ipv6');
const blocked6 = new net.BlockList();
for (const [a, p] of [['2001::', 32], ['2001:db8::', 32], ['2002::', 16]]) blocked6.addSubnet(a, p, 'ipv6');

function isPublic(address) {
  const family = net.isIP(address);
  if (family === 4) return !blocked4.check(address, 'ipv4');
  return family === 6 && global6.check(address, 'ipv6') && !blocked6.check(address, 'ipv6');
}

const TYPES = ['Patient', 'Condition', 'Observation', 'MedicationRequest', 'Procedure', 'Encounter'];
const LIMITS = { resources: 50000, pages: 500, bytes: 10 * 1024 * 1024 };

const lookup = (hostname, options, done) => dns.lookup(hostname, { all: true }, (err, found) => {
  if (err) return done(err);
  if (!found.length || !found.every((f) => isPublic(f.address))) return done(new Error('private address'));
  if (options.all) return done(null, found);
  return done(null, found[0].address, found[0].family);
});

function getJson(url, { allowPrivate }) {
  const local = url.hostname.replace(/^\[|\]$/g, '');
  if (!allowPrivate) {
    if (url.protocol !== 'https:') return Promise.reject(new Error('the server address must start with https://'));
    // A literal address is never looked up, so it is checked here.
    if (net.isIP(local) && !isPublic(local)) return Promise.reject(new Error('that address is private'));
  }
  const transport = require(url.protocol === 'https:' ? 'node:https' : 'node:http');
  return new Promise((resolve, reject) => {
    const req = transport.get(url, { headers: { accept: 'application/fhir+json' }, signal: AbortSignal.timeout(30000),
      ...(!allowPrivate && { lookup }) }, (res) => {
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`the server answered with HTTP ${res.statusCode}`)); }
      const chunks = [];
      let size = 0;
      res.on('data', (c) => {
        size += c.length;
        if (size > LIMITS.bytes) req.destroy(new Error('a page from the server is too large'));
        else chunks.push(c);
      });
      res.on('error', reject);
      res.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks))); } catch { reject(new Error('the server did not send JSON')); }
      });
    });
    req.on('error', (err) => reject(new Error(err.message === 'private address'
      ? 'that address is private' : `could not read from the server: ${err.message}`)));
  });
}

// Returns a Bundle of the supported types, keeping only records of patients the server also returned.
async function fetchBundle(base, { onProgress = () => {}, allowPrivate = false } = {}) {
  let root;
  try { root = new URL(base.endsWith('/') ? base : `${base}/`); } catch { throw new Error('that is not a web address'); }
  if (!['http:', 'https:'].includes(root.protocol) || root.username || root.password) throw new Error('that is not a plain web address');
  const found = new Map();
  let pages = 0;
  for (const type of TYPES) {
    let url = new URL(`${type}?_count=200`, root);
    while (url) {
      if (++pages > LIMITS.pages) throw new Error(`more than ${LIMITS.pages} pages; narrow the server's data`);
      const page = await getJson(url, { allowPrivate });
      if (page?.resourceType !== 'Bundle') throw new Error(`the server sent no Bundle for ${type}`);
      for (const { resource } of page.entry || []) {
        if (resource?.resourceType !== type) continue;
        // Some servers give full addresses in references; the importer expects Patient/<id>.
        const ref = resource.subject?.reference;
        if (ref?.startsWith(root.href)) resource.subject.reference = ref.slice(root.href.length);
        found.set(`${type}/${resource.id}`, resource);
      }
      if (found.size > LIMITS.resources) throw new Error(`more than ${LIMITS.resources} resources`);
      onProgress({ type, resources: found.size });
      const next = page.link?.find((l) => l.relation === 'next')?.url;
      url = next ? new URL(next, url) : null;
      if (url && url.origin !== root.origin) throw new Error('the server pointed to another address for the next page');
    }
  }
  const entry = [...found.values()]
    .filter((r) => r.resourceType === 'Patient' || found.has(r.subject?.reference))
    .map((resource) => ({ resource }));
  if (!entry.length) throw new Error('the server returned no patients');
  return { resourceType: 'Bundle', type: 'collection', entry };
}

module.exports = { fetchBundle, isPublic };
