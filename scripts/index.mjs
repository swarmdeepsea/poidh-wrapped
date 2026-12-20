#!/usr/bin/env node
// npm run index  -> (re)builds data/<chain>.json from onchain logs for calendar year 2026.
// Incremental: resumes from the last indexed block. Pass --fresh to rebuild from scratch.
import { rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHAIN_LIST } from '../lib/config.mjs';
import { indexChain, save } from '../lib/indexer.mjs';
import { enrichChain } from '../lib/enrich.mjs';

const dataDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const fresh = process.argv.includes('--fresh');

for (const chain of CHAIN_LIST) {
  if (only.length && !only.includes(chain.slug)) continue;
  if (fresh && existsSync(join(dataDir, `${chain.slug}.json`))) rmSync(join(dataDir, `${chain.slug}.json`));
  console.log(`indexing ${chain.slug} (${chain.contract})`);
  try {
    const st = await indexChain(chain, dataDir);
    if (!process.argv.includes('--no-enrich')) { await enrichChain(st); save(dataDir, st); }
    const b = Object.values(st.bounties);
    console.log(`  ${chain.slug}: ${b.filter((x) => !x.pre).length} bounties created, ${Object.keys(st.claims).length} claims, ${b.filter((x) => x.accepted).length} accepted, through block ${st.toBlock}`);
  } catch (e) {
    console.error(`  ${chain.slug}: FAILED ${e.message}`);
    process.exitCode = 1;
  }
}
