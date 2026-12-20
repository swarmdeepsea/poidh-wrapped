#!/usr/bin/env node
// Pre-render the site and all-poidh share cards at build time so a cold, CPU-throttled machine serves them as files.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHAIN_LIST } from '../lib/config.mjs';
import { loadState } from '../lib/indexer.mjs';
import { buildAll } from '../lib/wrap.mjs';
import { siteCard, allCard, renderPng } from '../lib/og.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public', 'og-static');
mkdirSync(out, { recursive: true });
const states = Object.fromEntries(CHAIN_LIST.map((c) => [c.slug, loadState(join(root, 'data'), c)]));
const all = buildAll(states);
for (const [suffix, W, H] of [['', 1200, 630], ['-3x2', 1200, 800]]) {
  writeFileSync(join(out, `site${suffix}.png`), await renderPng(siteCard({ W, H }), W, H));
  writeFileSync(join(out, `all${suffix}.png`), await renderPng(allCard(all, { W, H }), W, H));
}
console.log('prerendered site + all cards into public/og-static');
