// Server-rendered share images (satori -> SVG -> resvg -> PNG). No JSX: plain element objects.
import satori from 'satori';
import { initWasm, Resvg } from '@resvg/resvg-wasm';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const font = (f) => readFileSync(join(root, 'public/fonts', f));
const FONTS = [
  { name: 'Anton', data: font('Anton-Regular.ttf'), weight: 400, style: 'normal' },
  { name: 'Mono', data: font('SpaceMono-Regular.ttf'), weight: 400, style: 'normal' },
  { name: 'Mono', data: font('SpaceMono-Bold.ttf'), weight: 700, style: 'normal' },
  { name: 'Marker', data: font('PermanentMarker-Regular.ttf'), weight: 400, style: 'normal' },
];

export const C = {
  paper: '#F3ECDD',
  paper2: '#E9DFCB',
  ink: '#1B1712',
  red: '#E0412A',
  yellow: '#FFD43B',
  blue: '#2F55E4',
  faded: '#6E6455',
  white: '#FFFDF8',
};

// tiny hyperscript: h('div', {style}, ...children)
export function h(type, props, ...children) {
  const kids = children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false);
  const p = { ...(props || {}) };
  if (kids.length === 1) p.children = kids[0];
  else if (kids.length) p.children = kids;
  return { type, props: p };
}
const row = (style, ...c) => h('div', { style: { display: 'flex', ...style } }, ...c);
const col = (style, ...c) => h('div', { style: { display: 'flex', flexDirection: 'column', ...style } }, ...c);
const text = (style, s) => h('div', { style: { display: 'flex', ...style } }, String(s));

export const fmtEth = (n) => {
  if (!n) return '0';
  if (n >= 100) return n.toFixed(0);
  if (n >= 1) return n.toFixed(2).replace(/\.?0+$/, '');
  if (n >= 0.01) return n.toFixed(4).replace(/\.?0+$/, '');
  return n.toPrecision(3).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
};
export const short = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : '');

function sprockets(n, color) {
  return row({ gap: 18, justifyContent: 'center' }, ...Array.from({ length: n }, () => h('div', { style: { width: 22, height: 12, borderRadius: 3, background: color } })));
}

function stamp(label, color = C.red, rotate = -8) {
  return row(
    { border: `5px solid ${color}`, color, padding: '4px 14px', borderRadius: 10, fontFamily: 'Anton', fontSize: 34, letterSpacing: 2, transform: `rotate(${rotate}deg)`, opacity: 0.92 },
    label,
  );
}

function statTile(value, label, bg, fg = C.ink, rot = 0) {
  return col(
    { background: bg, color: fg, padding: '16px 20px', width: 250, height: 150, justifyContent: 'space-between', transform: `rotate(${rot}deg)`, boxShadow: '0 6px 0 rgba(27,23,18,0.9)', border: `3px solid ${C.ink}` },
    text({ fontFamily: 'Anton', fontSize: 64, lineHeight: 1 }, value),
    text({ fontFamily: 'Mono', fontSize: 18, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1 }, label),
  );
}

// The instant print: white frame, "photo" area with the headline, marker caption.
function print({ w, h: ht, kicker, big, sub, caption, rot = -3, photoBg = C.ink }) {
  return col(
    { width: w, height: ht, background: C.white, padding: 22, paddingBottom: 0, transform: `rotate(${rot}deg)`, boxShadow: '0 18px 0 rgba(27,23,18,0.18)', border: `3px solid ${C.ink}` },
    col(
      { flexGrow: 1, background: photoBg, color: C.paper, padding: 26, justifyContent: 'space-between' },
      text({ fontFamily: 'Mono', fontSize: 20, fontWeight: 700, letterSpacing: 2, color: C.yellow }, kicker),
      col({}, text({ fontFamily: 'Anton', fontSize: big.length > 6 ? 120 : 150, lineHeight: 1 }, big), text({ fontFamily: 'Mono', fontSize: 24, color: C.paper2 }, sub)),
    ),
    row({ height: 96, alignItems: 'center', justifyContent: 'center', fontFamily: 'Marker', fontSize: 32, color: C.ink }, caption),
  );
}

export function wrapCard(w, { W = 1200, H = 630 } = {}) {
  const square = W === H;
  const tall = !square && H > 700;
  const name = w.ens || w.profile?.name || (w.profile?.farcaster ? `@${w.profile.farcaster}` : short(w.address));
  const head = pickHeadline(w);
  // Four tiles that never repeat the hero stat; the percentile leads when known.
  const kind = w.headline?.kind;
  const role = w.role;
  const cands = [];
  if (w.rank) cands.push([`TOP ${w.rank.pct}%`, `of ${w.rank.of.toLocaleString('en-US')} wallets`]);
  if (role !== 'creator') cands.push([String(w.created.count), w.created.count === 1 ? 'bounty made' : 'bounties made']);
  cands.push([String(w.claims.won), `${w.claims.won === 1 ? 'win' : 'wins'} / ${w.claims.submitted} ${w.claims.submitted === 1 ? 'claim' : 'claims'}`]);
  if (kind !== 'contributed') cands.push([fmtEth(w.eth.contributed), 'eth put in']);
  if (kind !== 'earned') cands.push([fmtEth(w.eth.earned), 'eth earned']);
  cands.push([String(w.funded.count), w.funded.count === 1 ? 'bounty funded' : 'bounties funded']);
  const colors = [[C.yellow, C.ink], [C.white, C.ink], [C.white, C.ink], [C.red, C.white]];
  // rank first, then non-zero stats, zeros only as filler
  const isZero = (v) => /^0(\.0*)?$/.test(String(v));
  const ordered = [...cands.filter((t) => !isZero(t[0])), ...cands.filter((t) => isZero(t[0]))];
  const tiles = ordered.slice(0, 4).map((t, i) => [t[0], t[1], colors[i][0], colors[i][1]]);
  const persona = w.fun?.personality;
  const left = print({ w: square ? 540 : 460, h: square ? 400 : tall ? 600 : 470, kicker: head.kicker, big: head.big, sub: head.sub, caption: `${name}'s 2026`, rot: -3 });
  const grid = col(
    { gap: 22 },
    row({ gap: 22 }, statTile(tiles[0][0], tiles[0][1], tiles[0][2], tiles[0][3], 1), statTile(tiles[1][0], tiles[1][1], tiles[1][2], tiles[1][3], -1)),
    row({ gap: 22 }, statTile(tiles[2][0], tiles[2][1], tiles[2][2], tiles[2][3], 1), statTile(tiles[3][0], tiles[3][1], tiles[3][2], tiles[3][3], -1)),
  );
  const right = col(
    { gap: 26, alignItems: 'flex-start' },
    persona ? col({ gap: 2 }, text({ fontFamily: 'Mono', fontSize: 18, fontWeight: 700, color: C.faded, letterSpacing: 2 }, 'POIDH PERSONALITY'), text({ fontFamily: 'Anton', fontSize: 50, color: C.ink, lineHeight: 1.05 }, persona.name)) : null,
    grid,
  );
  return col(
    { width: W, height: H, background: C.paper, fontFamily: 'Mono', color: C.ink, position: 'relative', overflow: 'hidden' },
    row({ position: 'absolute', top: 0, left: 0, right: 0, height: 34, background: C.ink, alignItems: 'center', justifyContent: 'center' }, sprockets(square ? 22 : 24, C.paper)),
    row({ position: 'absolute', bottom: 0, left: 0, right: 0, height: 52, background: C.ink, color: C.paper, alignItems: 'center', justifyContent: 'space-between', paddingLeft: 36, paddingRight: 36, fontSize: 20 },
      text({ fontFamily: 'Anton', fontSize: 28, letterSpacing: 1 }, 'POIDH WRAPPED 2026'),
      text({ fontWeight: 700, color: C.yellow }, 'pics or it didn’t happen'),
    ),
    square
      ? col({ position: 'absolute', top: 52, left: 0, right: 0, alignItems: 'center', gap: 18 }, left, right)
      : row({ position: 'absolute', top: 66, left: 56, right: 56, bottom: 70, alignItems: 'center', justifyContent: 'space-between' }, left, right),
    w.quiet ? row({ position: 'absolute', top: square ? 90 : 84, right: 60 }, stamp('QUIET YEAR', C.blue, 8)) : w.claims.won > 0 ? row({ position: 'absolute', top: square ? 60 : 56, left: square ? 700 : 380 }, stamp('PROOF ✓', C.red, -12)) : null,
  );
}

export function pickHeadline(w) {
  if (w.quiet) return { kicker: 'FRAMES EXPOSED', big: '0', sub: 'a quiet year. 2027 is unexposed film.' };
  const h = w.headline;
  if (h) {
    const kicker = h.kind === 'earned' ? 'PAID FOR PROOF' : h.kind === 'claims' ? 'CLAIMS SUBMITTED' : w.role === 'funder' ? 'BACKED WITH ETH' : 'PUT UP FOR PROOF';
    return { kicker, big: h.big, sub: h.kind === 'claims' ? 'pics, as promised' : h.label };
  }
  if (w.eth.earned > 0 && w.eth.earned >= w.eth.contributed) return { kicker: 'PAID FOR PROOF', big: fmtEth(w.eth.earned), sub: `ETH earned \u00b7 ${w.claims.won} winning claim${w.claims.won === 1 ? '' : 's'}` };
  if (w.eth.contributed > 0) return { kicker: 'PUT ON THE LINE', big: fmtEth(w.eth.contributed), sub: `ETH \u00b7 ${w.backed ?? w.created.count + w.funded.count} bounties backed` };
  return { kicker: 'CLAIMS SUBMITTED', big: String(w.claims.submitted), sub: 'pics, as promised' };
}

export function allCard(a, { W = 1200, H = 630 } = {}) {
  const t = a.totals;
  return col(
    { width: W, height: H, background: C.ink, color: C.paper, fontFamily: 'Mono', position: 'relative', overflow: 'hidden' },
    row({ position: 'absolute', top: 0, left: 0, right: 0, height: 34, background: C.paper, alignItems: 'center', justifyContent: 'center' }, sprockets(24, C.ink)),
    col({ position: 'absolute', top: H > 700 ? 140 : 70, left: 60, right: 60, gap: 18 },
      text({ fontSize: 22, fontWeight: 700, color: C.yellow, letterSpacing: 3 }, 'ALL OF POIDH · 2026 · ETHEREUM + ARBITRUM + BASE'),
      row({ alignItems: 'flex-end', gap: 28 },
        text({ fontFamily: 'Anton', fontSize: 190, lineHeight: 0.95, color: C.paper }, String(t.bounties)),
        col({ paddingBottom: 18 }, text({ fontFamily: 'Anton', fontSize: 56, lineHeight: 1 }, 'bounties posted.'), text({ fontFamily: 'Marker', fontSize: 34, color: C.yellow }, `${t.claims} pics submitted as proof`)),
      ),
      row({ gap: 22, marginTop: 14 },
        statTile(fmtEth(t.ethPosted), 'eth put up', C.yellow, C.ink, -1),
        statTile(fmtEth(t.ethPaid), 'eth paid to winners', C.red, C.white, 1),
        statTile(String(t.wallets), 'wallets showed up', C.paper, C.ink, -1),
        statTile(String(t.accepted), 'claims accepted', C.white, C.ink, 1),
      ),
    ),
    row({ position: 'absolute', bottom: 0, left: 0, right: 0, height: 52, background: C.paper, color: C.ink, alignItems: 'center', justifyContent: 'space-between', paddingLeft: 36, paddingRight: 36, fontSize: 20 },
      text({ fontFamily: 'Anton', fontSize: 28 }, 'POIDH WRAPPED 2026'),
      text({ fontWeight: 700 }, 'built for poidh bounty #1592'),
    ),
  );
}

export function siteCard({ W = 1200, H = 630 } = {}) {
  return col(
    { width: W, height: H, background: C.paper, color: C.ink, fontFamily: 'Mono', position: 'relative', overflow: 'hidden' },
    row({ position: 'absolute', top: 0, left: 0, right: 0, height: 34, background: C.ink, alignItems: 'center', justifyContent: 'center' }, sprockets(24, C.paper)),
    col({ position: 'absolute', top: H > 700 ? 150 : 90, left: 70, gap: 6 },
      text({ fontSize: 24, fontWeight: 700, color: C.red, letterSpacing: 3 }, 'YOUR YEAR ON POIDH, DEVELOPED'),
      text({ fontFamily: 'Anton', fontSize: 168, lineHeight: 0.95 }, 'poidh'),
      text({ fontFamily: 'Anton', fontSize: 168, lineHeight: 0.95, color: C.red }, 'wrapped 2026'),
      text({ fontFamily: 'Marker', fontSize: 34, marginTop: 14 }, 'paste a wallet or ENS. no wallet connect. no signatures.'),
    ),
    row({ position: 'absolute', right: 70, top: 120 }, stamp('BOUNTY #1592', C.blue, 9)),
    row({ position: 'absolute', bottom: 0, left: 0, right: 0, height: 52, background: C.ink, color: C.paper, alignItems: 'center', justifyContent: 'space-between', paddingLeft: 36, paddingRight: 36, fontSize: 20 },
      text({ fontWeight: 700, color: C.yellow }, 'Ethereum · Arbitrum · Base'),
      text({ fontWeight: 700 }, 'poidh.xyz/base/bounty/1592'),
    ),
  );
}

export function compareCard(a, b) {
  const nameOf = (w) => w.ens || (w.profile?.farcaster ? `@${w.profile.farcaster}` : short(w.address));
  const rows = [
    ['bounties made', a.created.count, b.created.count, String],
    ['claims', a.claims.submitted, b.claims.submitted, String],
    ['wins', a.claims.won, b.claims.won, String],
    ['eth put in', a.eth.contributed, b.eth.contributed, fmtEth],
    ['eth earned', a.eth.earned, b.eth.earned, fmtEth],
  ];
  const score = rows.reduce((s, r) => s + Math.sign(r[1] - r[2]), 0);
  const cell = (v, win, align) => text({ width: 300, justifyContent: align, fontFamily: 'Anton', fontSize: 46, color: C.ink, background: win ? C.yellow : 'transparent', paddingLeft: 12, paddingRight: 12 }, v);
  return col(
    { width: 1200, height: 630, background: C.paper, color: C.ink, fontFamily: 'Mono', position: 'relative', overflow: 'hidden' },
    row({ position: 'absolute', top: 0, left: 0, right: 0, height: 34, background: C.ink, alignItems: 'center', justifyContent: 'center' }, sprockets(24, C.paper)),
    row({ position: 'absolute', top: 58, left: 60, right: 60, justifyContent: 'space-between', alignItems: 'center' },
      text({ fontFamily: 'Anton', fontSize: 54, width: 420 }, nameOf(a)),
      text({ fontFamily: 'Marker', fontSize: 40, color: C.red }, 'vs'),
      text({ fontFamily: 'Anton', fontSize: 54, width: 420, justifyContent: 'flex-end' }, nameOf(b)),
    ),
    col({ position: 'absolute', top: 150, left: 60, right: 60, gap: 8 },
      ...rows.map(([label, x, y, f]) => row({ alignItems: 'center', justifyContent: 'space-between', borderBottom: `2px dashed ${C.faded}`, paddingBottom: 4 },
        cell(f(x), x > y, 'flex-start'), text({ fontSize: 20, fontWeight: 700, letterSpacing: 2 }, label.toUpperCase()), cell(f(y), y > x, 'flex-end'))),
    ),
    row({ position: 'absolute', bottom: 0, left: 0, right: 0, height: 52, background: C.ink, color: C.paper, alignItems: 'center', justifyContent: 'space-between', paddingLeft: 36, paddingRight: 36, fontSize: 20 },
      text({ fontFamily: 'Anton', fontSize: 28 }, 'POIDH WRAPPED 2026'),
      text({ fontWeight: 700, color: C.yellow }, score === 0 ? 'dead heat' : `${nameOf(score > 0 ? a : b)} brought more proof`),
    ),
  );
}

// resvg's WASM build: the native addon reserved ~200MB RSS per process, too much for a 256MB machine.
let wasmReady = null;
function ensureWasm() {
  const wasmPath = createRequire(import.meta.url).resolve('@resvg/resvg-wasm/index_bg.wasm');
  return (wasmReady ??= initWasm(readFileSync(wasmPath)));
}

export async function renderPng(tree, width = 1200, height = 630) {
  await ensureWasm();
  const svg = await satori(tree, { width, height, fonts: FONTS });
  const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: width } });
  const rendered = resvg.render();
  const png = Buffer.from(rendered.asPng());
  rendered.free();
  resvg.free();
  return png;
}
