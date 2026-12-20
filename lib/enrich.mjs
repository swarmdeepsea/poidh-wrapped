// Enrichment from poidh.xyz /<chain>/bounty/<id>/data: which claims poidh.xyz actually shows (banned/spam
// claims are hidden there), the bounty status label, and the proof URI per visible claim.
// Stored on the chain state as st.poidh[onchainBountyId] = { at, status, visible: [claimWebId...], uris: {claimWebId: uri} }.
// Terminal bounties (completed/cancelled) are fetched once; open ones are refreshed when older than maxAgeSec.
import { bountyData } from './poidh.mjs';
import { CHAINS } from './config.mjs';

const TERMINAL = new Set(['completed', 'canceled', 'cancelled']);

export async function enrichChain(st, { maxAgeSec = 3 * 3600, log = console.log, budget = Infinity } = {}) {
  st.poidh ??= {};
  const off = st.offsets?.bounty ?? st.defaultBountyOffset ?? CHAINS[st.chain]?.bountyOffset ?? 0;
  const now = Math.floor(Date.now() / 1000);
  const todo = Object.values(st.bounties)
    .filter((b) => !b.pre || b.createdAt)
    .filter((b) => {
      const e = st.poidh[b.on];
      if (!e) return true;
      if (TERMINAL.has(e.status)) return false;
      return now - e.at > maxAgeSec;
    })
    .sort((a, b) => (st.poidh[a.on] ? 1 : 0) - (st.poidh[b.on] ? 1 : 0) || b.on - a.on)
    .slice(0, budget);
  let n = 0;
  for (const b of todo) {
    const d = await bountyData(st.chain, b.on + off).catch(() => undefined);
    if (d === undefined) continue; // transient failure, retry next run
    if (d === null) { st.poidh[b.on] = { at: now, status: 'missing', visible: [], uris: {} }; continue; }
    const uris = {};
    for (const c of d.claims || []) if (c.uri && /^(https?|ipfs):\/\//.test(c.uri) && c.uri.length < 300) uris[c.claimId] = c.uri;
    st.poidh[b.on] = { at: now, status: d.status, visible: (d.claims || []).map((c) => Number(c.claimId)).filter(Number.isFinite), uris };
    if (++n % 50 === 0) log(`  ${st.chain}: enriched ${n}/${todo.length}`);
  }
  if (todo.length) log(`  ${st.chain}: enriched ${n} bounties from poidh.xyz /data`);
  return n;
}

// true when poidh.xyz hides this claim (we have the bounty's visible list and the claim is not in it)
export function isHidden(st, claim) {
  const e = st?.poidh?.[claim.bounty];
  const claimOff = st?.offsets?.claim ?? st?.defaultClaimOffset ?? CHAINS[st?.chain]?.claimOffset;
  if (!e || e.status === 'missing' || claimOff == null) return false;
  const web = claim.on + claimOff;
  return !e.visible.includes(web);
}
