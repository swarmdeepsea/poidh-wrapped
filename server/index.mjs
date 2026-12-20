// poidh Wrapped 2026 server: SPA + JSON API + server-rendered share images. Read-only: no keys, no signing.
import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { readFileSync, existsSync } from 'node:fs';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPublicClient, http, isAddress, getAddress } from 'viem';
import { mainnet } from 'viem/chains';
import { normalize } from 'viem/ens';
import { CHAIN_LIST, BOUNTY_URL } from '../lib/config.mjs';
import { indexChain, loadState, save } from '../lib/indexer.mjs';
import { enrichChain } from '../lib/enrich.mjs';
import { loadNames, resolveNames, withNames } from '../lib/names.mjs';
import { accountData } from '../lib/poidh.mjs';
import { buildWrap, buildAll } from '../lib/wrap.mjs';
import { wrapCard, allCard, siteCard, compareCard, renderPng, short, fmtEth } from '../lib/og.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = process.env.DATA_DIR || join(root, 'data');
const PUBLIC = join(root, 'public');
const ORIGIN = (process.env.PUBLIC_ORIGIN || 'http://localhost:8080').replace(/\/$/, '');
const PORT = Number(process.env.PORT || 8080);

// ---------- index state (onchain ledger), refreshed on boot + hourly ----------
const SEED = join(root, 'data'); // committed snapshot shipped in the image
const states = {};
for (const c of CHAIN_LIST) {
  const live = loadState(DATA, c);
  states[c.slug] = live.toBlock ? live : loadState(SEED, c);
}
let stateVersion = 1;
let refreshing = false;
async function refresh() {
  if (refreshing) return;
  refreshing = true;
  try {
    for (const c of CHAIN_LIST) {
      try {
        // indexChain resumes from the last indexed block; seed the live dir from the snapshot on first run
        const st = await indexChainFrom(c);
        states[c.slug] = st;
      } catch (e) {
        console.error(`refresh ${c.slug} failed: ${e.message}`);
      }
    }
    stateVersion++;
    wrapCache.clear();
    allCache = null;
    refreshNames();
  } finally {
    refreshing = false;
  }
}
async function indexChainFrom(c) {
  if (DATA !== SEED && !existsSync(join(DATA, `${c.slug}.json`)) && existsSync(join(SEED, `${c.slug}.json`))) {
    const { mkdirSync, copyFileSync } = await import('node:fs');
    mkdirSync(DATA, { recursive: true });
    copyFileSync(join(SEED, `${c.slug}.json`), join(DATA, `${c.slug}.json`));
  }
  const st = await indexChain(c, DATA, (m) => console.log(m));
  // keep poidh.xyz visibility/status fresh for new and open bounties (polite: capped per refresh)
  await enrichChain(st, { budget: 40, maxAgeSec: 6 * 3600, log: (m) => console.log(m) }).catch((e) => console.error(`enrich ${c.slug}: ${e.message}`));
  save(DATA, st);
  return st;
}
if (process.env.NO_REFRESH !== '1') {
  setTimeout(refresh, 15_000); // after warm-up renders, so the first visitors aren't competing with it
  setInterval(refresh, 60 * 60_000);
}

// ---------- ENS (server-side, public mainnet RPC) ----------
const ens = createPublicClient({ chain: mainnet, transport: http(process.env.ENS_RPC || 'https://ethereum-rpc.publicnode.com', { timeout: 10_000 }) });
const ensCache = new Map();
function setEns(key, value) {
  if (ensCache.has(key)) ensCache.delete(key);
  ensCache.set(key, value);
  while (ensCache.size > 500) ensCache.delete(ensCache.keys().next().value);
}
async function resolveInput(q) {
  try { q = decodeURIComponent(String(q || '')); } catch { return { error: 'Enter a 0x address or an ENS name like vitalik.eth.' }; }
  q = q.trim();
  if (isAddress(q, { strict: false })) {
    const address = q.toLowerCase();
    let name = ensCache.get('r:' + address);
    if (name === undefined) {
      name = await Promise.race([ens.getEnsName({ address: getAddress(address) }).catch(() => null), new Promise((r) => setTimeout(() => r(undefined), 2500))]);
      if (name === undefined) { name = null; ens.getEnsName({ address: getAddress(address) }).then((n) => ensCache.set('r:' + address, n)).catch(() => {}); }
      setEns('r:' + address, name);
    }
    return { address, ens: name };
  }
  if (/^[^\s/]+\.[a-z0-9-]+$/i.test(q)) {
    const key = 'f:' + q.toLowerCase();
    let address = ensCache.get(key);
    if (address === undefined) {
      let name;
      try { name = normalize(q); } catch { return { error: 'Enter a 0x address or an ENS name like vitalik.eth.' }; }
      address = await ens.getEnsAddress({ name }).catch(() => null);
      setEns(key, address);
    }
    if (!address) return { error: `Couldn't resolve ${q} on ENS.` };
    return { address: address.toLowerCase(), ens: q.toLowerCase() };
  }
  return { error: 'Enter a 0x address or an ENS name like vitalik.eth.' };
}

// ---------- wraps (cached) ----------
const wrapCache = new Map(); // address -> { at, wrap }
const WRAP_TTL = 10 * 60_000;
const inflight = new Map();
function getWrap(address, ensName) {
  const hit = wrapCache.get(address);
  if (hit && Date.now() - hit.at < (hit.partial ? 60_000 : WRAP_TTL)) return Promise.resolve(hit.wrap);
  if (!inflight.has(address)) inflight.set(address, buildWrapFresh(address, ensName).finally(() => inflight.delete(address)));
  return inflight.get(address);
}
async function buildWrapFresh(address, ensName) {
  // Official per-wallet JSON from poidh.xyz; fall back to the onchain index alone if it is slow or down.
  const account = await Promise.race([accountData(address).catch(() => null), new Promise((r) => setTimeout(() => r(null), 8_000))]);
  const wrap = buildWrap({ address, ens: ensName, account, states });
  // "Top X% of N wallets" by 2026 activity (creates + joins + claims + wins), against the index-wide distribution
  const scores = getAll().activityScores || [];
  if (wrap.actions > 0 && scores.length) {
    let above = 0;
    while (above < scores.length && scores[above] > wrap.actions) above++;
    wrap.rank = { pct: Math.max(1, Math.ceil(((above + 1) / scores.length) * 100)), of: scores.length, by: 'activity' };
  } else wrap.rank = null;
  if (wrapCache.has(address)) wrapCache.delete(address);
  wrapCache.set(address, { at: Date.now(), wrap, partial: !account }); // index-only fallback: retry poidh soon
  while (wrapCache.size > 500) wrapCache.delete(wrapCache.keys().next().value);
  return wrap;
}
let allCache = null;
loadNames(DATA, SEED);
const reverseEns = (a) => Promise.race([ens.getEnsName({ address: getAddress(a) }).catch(() => null), new Promise((r) => setTimeout(() => r(null), 4000))]);
async function refreshNames() {
  const a = getAll();
  const addrs = [...new Set([...(a.topCreators || []), ...(a.topClaimers || []), ...(a.topFunders || [])].map((r) => r.address))];
  await resolveNames(addrs, { ensName: reverseEns }).catch((e) => console.error(`names: ${e.message}`));
}
const getAll = () => (allCache ??= buildAll(states));

// ---------- PNG cache ----------
const pngCache = new Map();
const pngInflight = new Map();
async function png(key, make) {
  const hit = pngCache.get(key);
  if (hit && hit.v === stateVersion && Date.now() - hit.at < WRAP_TTL) return hit.buf;
  if (!pngInflight.has(key)) {
    pngInflight.set(key, (async () => {
      const buf = await make();
      if (pngCache.has(key)) pngCache.delete(key);
      pngCache.set(key, { buf, v: stateVersion, at: Date.now() });
      while (pngCache.size > 100) pngCache.delete(pngCache.keys().next().value);
      return buf;
    })().finally(() => pngInflight.delete(key)));
  }
  return pngInflight.get(key);
}
const pngRes = (c, buf) => c.body(buf, 200, { 'content-type': 'image/png', 'cache-control': 'public, max-age=600, s-maxage=3600' });

// ---------- HTML shell with per-page meta ----------
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const shell = () => readFileSync(join(PUBLIC, 'index.html'), 'utf8');
function metaTags({ title, description, image, image3x2, url }) {
  const embed = (type) => JSON.stringify({
    version: '1',
    imageUrl: image3x2,
    button: { title: 'Open my poidh Wrapped', action: { type, name: 'poidh Wrapped 2026', url, splashImageUrl: `${ORIGIN}/icon.png`, splashBackgroundColor: '#F3ECDD' } },
  });
  return [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}">`,
    `<link rel="canonical" href="${esc(url)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="poidh Wrapped 2026">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(description)}">`,
    `<meta property="og:url" content="${esc(url)}">`,
    `<meta property="og:image" content="${esc(image)}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${esc(title)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(title)}">`,
    `<meta name="twitter:description" content="${esc(description)}">`,
    `<meta name="twitter:image" content="${esc(image)}">`,
    `<meta name="fc:miniapp" content="${esc(embed('launch_miniapp'))}">`,
    `<meta name="fc:frame" content="${esc(embed('launch_frame'))}">`,
  ].join('\n    ');
}
function page(c, meta, boot = null) {
  const html = shell()
    .replace('<!--META-->', () => metaTags(meta))
    .replace('<!--BOOT-->', () => (boot ? `<script>window.__BOOT__=${JSON.stringify(boot).replace(/</g, '\\u003c')}</script>` : ''));
  return c.html(html, 200, { 'cache-control': 'public, max-age=60' });
}
const siteMeta = () => ({
  title: 'poidh Wrapped 2026 — your year of pics or it didn\u2019t happen',
  description: 'Paste any wallet or ENS and get your 2026 poidh year in review across Ethereum, Arbitrum and Base. Read-only: no wallet connect, no signatures. Built for poidh bounty #1592.',
  image: `${ORIGIN}/og/site.png`,
  image3x2: `${ORIGIN}/og/site-3x2.png`,
  url: `${ORIGIN}/`,
});

// ---------- app ----------
const app = new Hono();
app.use('*', async (c, next) => {
  await next();
  c.header('x-content-type-options', 'nosniff');
  c.header('referrer-policy', 'strict-origin-when-cross-origin');
});

app.get('/healthz', (c) => c.json({ ok: true, rssMB: Math.round(process.memoryUsage().rss / 1e6), chains: Object.fromEntries(CHAIN_LIST.map((x) => [x.slug, { toBlock: states[x.slug]?.toBlock, updatedAt: states[x.slug]?.updatedAt }])) }));

app.get('/api/resolve/:q', async (c) => {
  const r = await resolveInput(c.req.param('q'));
  return c.json(r, r.error ? 400 : 200);
});
app.get('/api/wrap/:q', async (c) => {
  const r = await resolveInput(c.req.param('q'));
  if (r.error) return c.json(r, 400);
  const wrap = await getWrap(r.address, r.ens);
  return c.json(wrap, 200, { 'cache-control': 'public, max-age=120' });
});
app.get('/api/all', (c) => c.json(withNames(getAll()), 200, { 'cache-control': 'public, max-age=300' }));
app.get('/api/meta', (c) => c.json({ bounty: BOUNTY_URL, chains: Object.fromEntries(CHAIN_LIST.map((x) => [x.slug, { contract: x.contract, fromBlock: states[x.slug]?.fromBlock, toBlock: states[x.slug]?.toBlock, updatedAt: states[x.slug]?.updatedAt }])) }));

// images
const SIZES = { '': [1200, 630], '-sq': [1080, 1080], '-3x2': [1200, 800] };
function parseImg(name) {
  const m = /^(.+?)(-sq|-3x2)?\.png$/.exec(name || '');
  return m ? { id: m[1], suffix: m[2] || '' } : null;
}
app.get('/og/:name', async (c) => {
  const p = parseImg(c.req.param('name'));
  if (!p) return c.notFound();
  const [W, H] = SIZES[p.suffix];
  // site and all-poidh cards are pre-rendered at build time (scripts/prerender.mjs); all is re-rendered only after a data refresh
  if (p.id === 'site' || (p.id === 'all' && stateVersion === 1)) {
    const f = join(PUBLIC, 'og-static', `${p.id}${p.suffix}.png`);
    if (existsSync(f)) return pngRes(c, readFileSync(f));
  }
  if (p.id === 'site') return pngRes(c, await png(`site${p.suffix}`, () => renderPng(siteCard({ W, H }), W, H)));
  if (p.id === 'all') return pngRes(c, await png(`all${p.suffix}`, () => renderPng(allCard(getAll(), { W, H }), W, H)));
  const r = await resolveInput(p.id);
  if (r.error) return c.text(r.error, 400);
  const w = await getWrap(r.address, r.ens);
  return pngRes(c, await png(`${r.address}${p.suffix}`, () => renderPng(wrapCard(w, { W, H }), W, H)));
});
app.get('/og/compare/:a/:b', async (c) => {
  const b = c.req.param('b').replace(/\.png$/, '');
  const [ra, rb] = await Promise.all([resolveInput(c.req.param('a')), resolveInput(b)]);
  if (ra.error || rb.error) return c.text(ra.error || rb.error, 400);
  const [wa, wb] = await Promise.all([getWrap(ra.address, ra.ens), getWrap(rb.address, rb.ens)]);
  return pngRes(c, await png(`cmp:${ra.address}:${rb.address}`, () => renderPng(compareCard(wa, wb), 1200, 630)));
});

// Proof-image proxy: some IPFS gateways send Cross-Origin-Resource-Policy: same-origin, which blocks
// <img> on our domain. Public http(s) hosts only, images only, size-capped, small in-memory cache.
const imgCache = new Map();
const IMG_MAX = 6 * 1024 * 1024;
function publicHost(u) {
  const h = u.hostname.toLowerCase().replace(/\.$/, '');
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) return false;
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.flycast')) return false;
  if (/^[\d.]+$/.test(h) || h.includes(':') || h.startsWith('[')) return false; // no IP literals
  return true;
}
function isPrivateIp(ip) {
  const v = isIP(ip);
  if (v === 4) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224
      || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 0 || b === 168))
      || (a === 198 && (b === 18 || b === 19 || b === 51)) || (a === 203 && b === 0);
  }
  if (v === 6) {
    const h = ip.toLowerCase();
    if (h.startsWith('::ffff:')) return isPrivateIp(h.slice(7));
    return h === '::' || h === '::1' || h.startsWith('fe8') || h.startsWith('fe9') || h.startsWith('fea') || h.startsWith('feb')
      || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('ff') || h.startsWith('2001:db8');
  }
  return true;
}
async function assertPublicUrl(u) {
  if (!publicHost(u)) throw new Error('host blocked');
  const addrs = await lookup(u.hostname.replace(/\.$/, ''), { all: true, verbatim: true });
  if (!addrs.length || addrs.some(({ address }) => isPrivateIp(address))) throw new Error('host resolves to a private address');
}
async function readCapped(r, max) {
  if (!r.body?.getReader) {
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > max) throw new Error('too large');
    return buf;
  }
  const reader = r.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) { await reader.cancel().catch(() => {}); throw new Error('too large'); }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks, total);
}
async function fetchImage(url, depth = 0) {
  let cur = new URL(url);
  let r;
  for (let hop = 0; ; hop++) {
    await assertPublicUrl(cur);
    r = await fetch(cur, { redirect: 'manual', signal: AbortSignal.timeout(15_000), headers: { accept: 'image/*,application/json', 'user-agent': 'poidh-wrapped/1.0' } });
    if (![301, 302, 303, 307, 308].includes(r.status)) break;
    const loc = r.headers.get('location');
    await r.body?.cancel().catch(() => {});
    if (!loc || hop >= 4) throw new Error('bad redirect');
    cur = new URL(loc, cur);
  }
  const type = r.headers.get('content-type') || '';
  // poidh claim URIs are often NFT metadata JSON: follow its `image` once
  if (r.ok && depth === 0 && /json/i.test(type)) {
    const meta = JSON.parse((await readCapped(r, 100_000)).toString('utf8'));
    let img = String(meta.image || meta.image_url || '');
    if (img.startsWith('ipfs://')) img = `${cur.origin}/ipfs/${img.slice(7).replace(/^ipfs\//, '')}`;
    const next = new URL(img, cur);
    return fetchImage(next.href, 1);
  }
  if (!r.ok || !type.toLowerCase().startsWith('image/') || /svg/i.test(type)) throw new Error(`bad image ${r.status} ${type}`);
  const len = Number(r.headers.get('content-length') || 0);
  if (len > IMG_MAX) throw new Error('too large');
  const buf = await readCapped(r, IMG_MAX);
  return { buf, type };
}
app.get('/img', async (c) => {
  let u;
  try { u = new URL(c.req.query('u') || ''); } catch { return c.text('bad url', 400); }
  if (u.protocol === 'ipfs:') u = new URL(`https://ipfs.io/ipfs/${u.href.slice(7)}`);
  if (!publicHost(u)) return c.text('blocked', 400);
  const key = u.href;
  let hit = imgCache.get(key);
  if (!hit) {
    const cands = [key];
    const m = /\/ipfs\/(.+)$/.exec(u.pathname);
    if (m) cands.push(`https://ipfs.io/ipfs/${m[1]}`, `https://dweb.link/ipfs/${m[1]}`);
    for (const cand of [...new Set(cands)]) {
      try { hit = await fetchImage(cand); break; } catch { /* try next */ }
    }
    if (!hit) return c.text('image unavailable', 502);
    if (hit.buf.length < 1_500_000) {
      imgCache.set(key, hit);
      if (imgCache.size > 25) imgCache.delete(imgCache.keys().next().value);
    }
  }
  return c.body(hit.buf, 200, { 'content-type': hit.type, 'cache-control': 'public, max-age=86400', 'content-security-policy': "default-src 'none'", 'x-content-type-options': 'nosniff' });
});

// pages
app.get('/', (c) => page(c, siteMeta()));
app.get('/all', (c) => page(c, { ...siteMeta(), title: 'All of poidh, wrapped — 2026', description: 'Every poidh bounty of 2026 across Ethereum, Arbitrum and Base: totals, top creators, top claimers.', image: `${ORIGIN}/og/all.png`, image3x2: `${ORIGIN}/og/all-3x2.png`, url: `${ORIGIN}/all` }));
app.get('/w/:q', async (c) => {
  const r = await resolveInput(c.req.param('q'));
  if (r.error) return page(c, siteMeta());
  // Share links: crawlers need full meta, so wait for the wrap; humans get the HTML fast and the
  // client fetches /api/wrap if the wrap isn't ready within ~1.2s (same in-flight request, no double work).
  const pending = getWrap(r.address, r.ens);
  const isBot = /bot|crawl|spider|facebookexternalhit|twitterbot|slack|discord|telegram|whatsapp|farcaster|warpcast|embed|preview/i.test(c.req.header('user-agent') || '');
  const w = isBot ? await pending : await Promise.race([pending, new Promise((res) => setTimeout(() => res(null), 1200))]);
  if (!w) {
    const slug0 = encodeURIComponent(r.ens || r.address);
    const who0 = r.ens || short(r.address);
    return page(c, { title: `${who0}'s poidh Wrapped 2026`, description: `${who0}'s 2026 on poidh: bounties, claims, wins and ETH, developed.`, image: `${ORIGIN}/og/${slug0}.png`, image3x2: `${ORIGIN}/og/${slug0}-3x2.png`, url: `${ORIGIN}/w/${slug0}` });
  }
  const who = r.ens || (w.profile?.farcaster ? `@${w.profile.farcaster}` : short(r.address));
  const desc = w.quiet
    ? `${who} had a quiet 2026 on poidh. See theirs, then make yours.`
    : `${who}: ${w.created.count} bounties made, ${w.claims.submitted} claims, ${w.claims.won} wins, ${fmtEth(w.eth.contributed)} ETH in, ${fmtEth(w.eth.earned)} ETH earned. ${w.fun?.personality?.name || ''}`.trim();
  const slug = encodeURIComponent(r.ens || r.address);
  return page(c, { title: `${who}'s poidh Wrapped 2026`, description: desc, image: `${ORIGIN}/og/${slug}.png`, image3x2: `${ORIGIN}/og/${slug}-3x2.png`, url: `${ORIGIN}/w/${slug}` }, { wrap: w });
});
app.get('/c/:a/:b', async (c) => {
  const a = c.req.param('a'), b = c.req.param('b');
  const ea = encodeURIComponent(a), eb = encodeURIComponent(b);
  return page(c, { ...siteMeta(), title: `${a} vs ${b} — poidh Wrapped 2026`, description: 'Two wallets, one year of poidh. Who brought more proof?', image: `${ORIGIN}/og/compare/${ea}/${eb}.png`, image3x2: `${ORIGIN}/og/site-3x2.png`, url: `${ORIGIN}/c/${ea}/${eb}` });
});

app.use('/*', serveStatic({ root: PUBLIC }));
app.notFound((c) => (c.req.path.startsWith('/api/') || c.req.path.startsWith('/og/') ? c.json({ error: 'not found' }, 404) : page(c, siteMeta())));


serve({ fetch: app.fetch, port: PORT, hostname: '0.0.0.0' }, (i) => console.log(`poidh-wrapped on :${i.port} (origin ${ORIGIN})`));
