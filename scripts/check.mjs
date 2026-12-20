#!/usr/bin/env node
// npm run check -> compares the onchain index against poidh.xyz's public /data JSON for a sample of bounties per chain.
// Checks: issuer, pot (initial + joins − withdrawals, or accepted bountyAmount), claim count, winning claim, created timestamp.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHAIN_LIST } from '../lib/config.mjs';
import { loadState } from '../lib/indexer.mjs';
import { bountyData } from '../lib/poidh.mjs';
import { isHidden } from '../lib/enrich.mjs';

const dataDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
const perChain = Number(process.argv[2] || 4);
const wei = (x) => BigInt(x || 0);
const eth = (w) => Number(w) / 1e18;

function pot(b) {
  if (b.accepted) return wei(b.accepted.bountyAmount);
  let p = wei(b.amount);
  for (const [, a] of b.joins) p += wei(a);
  for (const [, a] of b.withdrawals) p -= wei(a);
  return p;
}

let fails = 0, checks = 0;
for (const chain of CHAIN_LIST) {
  const st = loadState(dataDir, chain);
  const off = st.offsets?.bounty ?? chain.bountyOffset;
  const all = Object.values(st.bounties).filter((b) => !b.pre);
  if (!all.length) { console.log(`${chain.slug}: no indexed bounties`); continue; }
  // sample: biggest pot, one with joins, one accepted, most recent
  const pick = new Map();
  const add = (b) => b && pick.size < perChain && pick.set(b.on, b);
  add([...all].sort((a, b) => (pot(b) > pot(a) ? 1 : -1))[0]);
  add(all.find((b) => b.joins.length > 1 && !b.cancelled));
  add([...all].reverse().find((b) => b.accepted));
  add(all[all.length - 1]);
  for (const b of all) add(b);
  for (const b of pick.values()) {
    const id = b.on + off;
    const d = await bountyData(chain.slug, id).catch((e) => ({ error: e.message }));
    const onBounty = Object.values(st.claims).filter((c) => c.bounty === b.on);
    const claimsIdx = onBounty.filter((c) => !isHidden(st, c) || b.accepted?.claim === c.on).length;
    const hidden = onBounty.length - claimsIdx;
    const rows = [];
    const cmp = (label, mine, theirs) => { checks++; const ok = String(mine) === String(theirs); if (!ok) fails++; rows.push(`${ok ? 'ok ' : 'XX '} ${label}: index=${mine} poidh=${theirs}`); };
    if (!d || d.error) { console.log(`${chain.slug} #${id}: poidh /data unavailable (${d?.error || 404})`); fails++; continue; }
    cmp('onChainId', b.on, d.onChainId);
    cmp('issuer', b.issuer, String(d.issuer).toLowerCase());
    cmp('createdAt', b.createdAt, d.createdAt);
    cmp('pot ETH', eth(pot(b)), eth(wei(d.amount)));
    cmp(`visible claims (${onBounty.length} onchain, ${hidden} hidden by poidh)`, claimsIdx, d.claims?.length ?? 0);
    const winIdx = b.accepted ? b.accepted.claim + (st.offsets?.claim ?? 0) : null;
    cmp('winning claim id', winIdx, d.winningClaim?.claimId ?? null);
    console.log(`${chain.slug} bounty #${id} "${(b.title || '').slice(0, 40)}" https://poidh.xyz/${chain.slug}/bounty/${id}\n  ${rows.join('\n  ')}`);
  }
}
console.log(`\n${checks - fails}/${checks} field checks match`);
