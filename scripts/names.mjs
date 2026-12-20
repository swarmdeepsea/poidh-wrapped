#!/usr/bin/env node
// Resolve display names (ENS, else poidh @farcaster) for all leaderboard addresses into data/names.json.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPublicClient, http, getAddress } from 'viem';
import { mainnet } from 'viem/chains';
import { CHAIN_LIST } from '../lib/config.mjs';
import { loadState } from '../lib/indexer.mjs';
import { buildAll } from '../lib/wrap.mjs';
import { loadNames, resolveNames, nameOf } from '../lib/names.mjs';

const dataDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
const states = Object.fromEntries(CHAIN_LIST.map((c) => [c.slug, loadState(dataDir, c)]));
const a = buildAll(states);
const addrs = [...new Set([...a.topCreators, ...a.topClaimers, ...a.topFunders].map((r) => r.address))];
const ens = createPublicClient({ chain: mainnet, transport: http('https://ethereum-rpc.publicnode.com', { timeout: 8000 }) });
loadNames(dataDir);
await resolveNames(addrs, { ensName: (x) => ens.getEnsName({ address: getAddress(x) }).catch(() => null) });
for (const x of addrs) console.log(x, nameOf(x));
