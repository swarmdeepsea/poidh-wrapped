// Polite client for poidh.xyz public JSON (/account/<addr>/data, /<chain>/bounty/<id>/data).
// Serialised queue (one request in flight, min gap), retry with backoff on 429, in-memory TTL cache.
import { POIDH } from './config.mjs';

const MIN_GAP_MS = Number(process.env.POIDH_GAP_MS || 700);
const cache = new Map(); // path -> { at, data }
let chain = Promise.resolve();
let last = 0;

function setCache(path, data) {
  if (cache.has(path)) cache.delete(path);
  cache.set(path, { at: Date.now(), data });
  while (cache.size > 300) cache.delete(cache.keys().next().value);
}

function schedule(fn) {
  const p = chain.then(async () => {
    const wait = last + MIN_GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    try { return await fn(); } finally { last = Date.now(); }
  });
  chain = p.catch(() => {});
  return p;
}

export async function poidhJson(path, { ttlMs = 10 * 60_000, tries = 5 } = {}) {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < ttlMs) return hit.data;
  let lastErr;
  for (let t = 0; t < tries; t++) {
    const res = await schedule(async () => {
      const r = await fetch(POIDH + path, { headers: { accept: 'application/json', 'user-agent': 'poidh-wrapped/1.0 (read-only year in review)' }, signal: AbortSignal.timeout(20_000) });
      if (r.status === 404) return { notFound: true };
      if (r.status === 429 || r.status >= 500) return { retry: true, status: r.status, after: Number(r.headers.get('retry-after')) || 0 };
      if (!r.ok) throw new Error(`poidh ${path} -> ${r.status}`);
      return { data: await r.json() };
    }).catch((e) => ({ retry: true, err: e }));
    if (res.notFound) { setCache(path, null); return null; }
    if (res.data !== undefined) { setCache(path, res.data); return res.data; }
    lastErr = res.err || new Error(`poidh ${path} -> ${res.status}`);
    await new Promise((r) => setTimeout(r, Math.max(res.after * 1000 || 0, 1500 * 2 ** t)));
  }
  if (hit) return hit.data; // stale beats nothing
  throw lastErr;
}

export const accountData = (addr) => poidhJson(`/account/${addr.toLowerCase()}/data`);
export const bountyData = (chain, id) => poidhJson(`/${chain}/bounty/${id}/data`, { ttlMs: 60 * 60_000 });
