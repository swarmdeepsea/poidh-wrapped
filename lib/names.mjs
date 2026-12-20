// Display names for leaderboard addresses: ENS, else '@farcaster' from poidh's account JSON.
// Resolved in the background (poidh 'bg' lane, polite) and persisted to <dataDir>/names.json; never blocks a request.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { poidhJson } from './poidh.mjs';

const names = new Map(); // address -> { name, at }
let file = null;

export function loadNames(...dirs) {
  for (const d of dirs) {
    const f = join(d, 'names.json');
    if (!existsSync(f)) continue;
    try { for (const [a, v] of Object.entries(JSON.parse(readFileSync(f, 'utf8')))) if (!names.has(a)) names.set(a, v); } catch { /* ignore */ }
  }
  file = join(dirs[0], 'names.json');
}

// Display-side safety: user-chosen handles with slurs fall back to the short address.
const BLOCK = /nigg|fag+ot|retard|kike|tranny/i;
export const nameOf = (addr) => {
  const n = names.get(String(addr).toLowerCase())?.name ?? null;
  return n && BLOCK.test(n) ? null : n;
};

export async function resolveNames(addresses, { ensName, maxAgeSec = 7 * 86400 } = {}) {
  const now = Math.floor(Date.now() / 1000);
  let changed = false;
  for (const raw of addresses) {
    const a = String(raw).toLowerCase();
    const hit = names.get(a);
    if (hit && now - hit.at < maxAgeSec) continue;
    let name = null;
    if (ensName) name = await ensName(a).catch(() => null);
    if (!name) {
      const acc = await poidhJson(`/account/${a}/data`, { lane: 'bg', ttlMs: 3600_000 }).catch(() => null);
      const p = acc?.profile;
      name = p?.farcasterHandle ? `@${p.farcasterHandle}` : p?.name || (p?.twitterHandle ? `@${p.twitterHandle}` : null);
    }
    names.set(a, { name, at: now });
    changed = true;
  }
  if (changed && file) try { writeFileSync(file, JSON.stringify(Object.fromEntries(names))); } catch { /* read-only fs */ }
}

// Attach `name` to every leaderboard row (returns a shallow copy).
export function withNames(all) {
  const tag = (rows) => (rows || []).map((r) => ({ ...r, name: nameOf(r.address) }));
  return { ...all, topCreators: tag(all.topCreators), topClaimers: tag(all.topClaimers), topFunders: tag(all.topFunders) };
}
