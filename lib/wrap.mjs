// poidh Wrapped 2026 — pure wrap builders. No network, no fs, no deps beyond lib/config.mjs.
//
// DATA SOURCING RULE
// -------------------
// - The onchain index (lib/indexer.mjs output, `states`) is the ledger: it is the source
//   of truth for amounts in wei (BigInt math throughout), timestamps, payouts, and
//   contributions. `accepted.payout` is the winner's NET payout after poidh's 2.5%
//   protocol fee (fee = bountyAmount * 250 / 10_000, RESEARCH-contracts §3); a user's
//   contribution to a bounty is their `joins` minus their `withdrawals` (plus `amount`
//   for the issuer's initial funding). ETH figures labelled `earned` are net of fee;
//   poidh.xyz profile `totals` are GROSS (pre-fee), so we also expose `earnedGross`.
// - The poidh account JSON (https://poidh.xyz/account/<address>/data) is the official
//   per-wallet view: it is used for profile (name, farcasterHandle, twitterHandle,
//   pfpUrl), claim/bounty statuses and labels, and proof image URIs
//   (`claims[].proofUri`). It is also a second source for coverage: any 2026 bounty or
//   claim present in the account JSON but missing from the index is still counted, using
//   the account fields (amounts from `bounty.amount` / `relationship.contributionAmount`
//   wei strings). Records are deduped by (chainId, web id) — and by (chainId, onChainId)
//   for claims whose web id is unknown. Count differences between the two sources for
//   2026 created bounties / submitted claims are reported in `crossCheck.mismatches`.
// - Year window is 2026 UTC [YEAR_START, YEAR_END). Only mainnet (1), arbitrum (42161)
//   and base (8453) are considered; degen / `currency != "eth"` account rows are ignored.

import { isHidden } from './enrich.mjs';
import { YEAR, YEAR_START, YEAR_END, CHAINS, chainById, bountyUrl, POIDH } from './config.mjs';

const SLUGS = ['base', 'arbitrum', 'mainnet'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MICRO_ETH_WEI = 1_000_000_000_000n; // 1e12 wei = 0.000001 ETH (6-decimal rounding unit)

const lc = (a) => (typeof a === 'string' ? a.toLowerCase() : a == null ? null : String(a).toLowerCase());
const sameAddr = (a, b) => a != null && b != null && lc(a) === lc(b);
const inYear = (ts) => typeof ts === 'number' && Number.isFinite(ts) && ts >= YEAR_START && ts < YEAR_END;
const round6 = (n) => (Number.isFinite(n) ? Math.round(n * 1e6) / 1e6 : 0);

/** Parse a unix-seconds value that may arrive as a string, number, or null. */
function toTs(x) {
  if (x == null || x === '') return null;
  const n = Number(x);
  return Number.isFinite(n) ? Math.floor(n) : null;
}

/** Parse an id that may arrive as a string, number, or null. */
function toId(x) {
  if (x == null || x === '') return null;
  const n = Number(x);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

/** Parse a wei value (string, number, or bigint) into a BigInt; 0n on anything unusable. */
function toWei(x) {
  if (x == null || x === '') return 0n;
  if (typeof x === 'bigint') return x;
  try {
    if (typeof x === 'number') return Number.isFinite(x) ? BigInt(Math.trunc(x)) : 0n;
    const s = String(x).trim();
    if (/^-?\d+$/.test(s)) return BigInt(s);
    const n = Number(s);
    return Number.isFinite(n) ? BigInt(Math.trunc(n)) : 0n;
  } catch {
    return 0n;
  }
}

/** Convert wei (BigInt) to a JS number in ETH, rounded to 6 decimals (half-up, exact at 6dp). */
function weiToEth(wei) {
  const w = typeof wei === 'bigint' ? wei : toWei(wei);
  const neg = w < 0n;
  const abs = neg ? -w : w;
  const micro = (abs + MICRO_ETH_WEI / 2n) / MICRO_ETH_WEI;
  const eth = Number(micro) / 1e6;
  return neg ? -eth : eth;
}

/** Net payout from a gross pot: gross minus the 2.5% fee (per-bounty integer formula). */
function netFromGross(grossWei) {
  const fee = (grossWei * 250n) / 10_000n;
  return { payoutWei: grossWei - fee, feeWei: fee };
}

const dateStr = (ts) => new Date(ts * 1000).toISOString().slice(0, 10);

/**
 * Format an ETH amount for display: 6-decimal precision with trailing zeros trimmed.
 * @param {number|null|undefined} n amount in ETH
 * @returns {string} e.g. "0.00177", "1.5", "0"
 */
export function fmtEth(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v === 0) return '0';
  return round6(v).toFixed(6).replace(/\.?0+$/, '');
}

/**
 * Humanise a duration using its two largest units.
 * @param {number|null|undefined} seconds
 * @returns {string} e.g. "3h 12m", "2d 4h", "45s"
 */
export function humanDuration(seconds) {
  const s = Number(seconds);
  if (!Number.isFinite(s) || s <= 0) return '0s';
  const total = Math.round(s);
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

/** Bounty "kinds" for the favourite-kind stat, mapped to their emoji. */
export const KINDS = {
  'IRL photo': '📸',
  'Art & design': '🎨',
  'Build & code': '🛠️',
  'Food & drink': '🍔',
  'Pets & nature': '🐾',
  'Fitness & outdoors': '🏃',
  'Music & video': '🎵',
  'Memes & social': '🤣',
  'Onchain & crypto': '⛓️',
  'Writing & ideas': '✍️',
  Wildcard: '🃏',
};

// Keyword rules, most specific first. A trailing `*` means a token prefix match,
// phrases with a space match as substrings, anything else must equal a whole token.
// Specific themes run before generic ones so "photo of a dog" lands in Pets, not IRL photo.
const KIND_RULES = [
  ['Pets & nature', ['dog*', 'cat*', 'pet*', 'puppy', 'kitten', 'bird*', 'fish*', 'horse*', 'animal*', 'nature', 'tree*', 'flower*', 'garden', 'plant*', 'wildlife']],
  ['Food & drink', ['food', 'eat*', 'pizza', 'burger*', 'taco*', 'cook*', 'coffee', 'beer', 'drink*', 'cake', 'restaurant', 'breakfast', 'lunch', 'dinner', 'snack*', 'cheese', 'ramen', 'noodle*', 'bake', 'baking', 'recipe*']],
  ['Fitness & outdoors', ['run*', 'gym', 'workout', 'pushup*', 'push up', 'push-up', 'fitness', 'hike', 'hiking', 'swim*', 'bike', 'cycling', 'yoga', 'marathon', 'climb*', 'outdoor*', 'surf*', 'ski*', 'skate*', 'exercise', 'plank', 'squat*', 'trail*']],
  ['Music & video', ['song*', 'music', 'sing*', 'guitar', 'piano', 'rap', 'dance', 'dancing', 'video*', 'film', 'movie', 'dj', 'concert', 'album', 'beat*']],
  ['Art & design', ['art', 'draw*', 'paint*', 'design*', 'logo', 'sketch*', 'illustrat*', 'portrait', 'tattoo*', 'poster', 'mural', 'graffiti', 'sculpture', 'craft*']],
  ['Build & code', ['build*', 'code', 'coding', 'app', 'website', 'hack*', 'developer', 'program*', 'software', 'bot', 'script*', 'deploy*', 'tool*', 'bug', 'api', 'smart contract']],
  ['Onchain & crypto', ['onchain', 'crypto', 'ethereum', 'eth', 'nft*', 'token*', 'wallet*', 'defi', 'blockchain', 'web3', 'bitcoin', 'btc', 'mint*', 'airdrop*', 'solana', 'monad', 'arbitrum']],
  ['Writing & ideas', ['write', 'writing', 'poem*', 'poetry', 'story', 'essay', 'blog', 'letter', 'haiku', 'book', 'idea*', 'slogan', 'caption']],
  ['Memes & social', ['meme*', 'tweet*', 'twitter', 'farcaster', 'viral', 'funny', 'joke*', 'comedy', 'social', 'follow*']],
  ['IRL photo', ['photo*', 'pic*', 'picture*', 'selfie', 'irl', 'in real life', 'camera', 'snapshot', 'wearing', 'holding', 'standing', 'proof of', 'show yourself']],
];

function kindMatches(keywords, lower, tokens) {
  for (const kw of keywords) {
    if (kw.includes(' ') || kw.includes('-')) {
      if (lower.includes(kw)) return true;
    } else if (kw.endsWith('*')) {
      const stem = kw.slice(0, -1);
      if (tokens.some((t) => t.startsWith(stem))) return true;
    } else if (tokens.includes(kw)) {
      return true;
    }
  }
  return false;
}

/**
 * Categorise a bounty title into one of the `KINDS` keys.
 * @param {string|null|undefined} title
 * @returns {string} a key of `KINDS` ('Wildcard' when nothing matches)
 */
export function categorise(title) {
  const lower = String(title || '').toLowerCase();
  if (!lower.trim()) return 'Wildcard';
  const tokens = lower.split(/[^a-z0-9]+/).filter(Boolean);
  for (const [kind, keywords] of KIND_RULES) {
    if (kindMatches(keywords, lower, tokens)) return kind;
  }
  return 'Wildcard';
}

/** Normalise a proof URI: ipfs://CID -> https://ipfs.io/ipfs/CID. Null when not http(s)/ipfs. */
function normaliseImg(uri) {
  if (typeof uri !== 'string') return null;
  const u = uri.trim();
  if (!u) return null;
  if (u.startsWith('ipfs://')) {
    let rest = u.slice('ipfs://'.length);
    if (rest.startsWith('ipfs/')) rest = rest.slice('ipfs/'.length);
    return rest ? `https://ipfs.io/ipfs/${rest}` : null;
  }
  if (u.startsWith('http://') || u.startsWith('https://')) return u;
  return null;
}

// ---------------------------------------------------------------------------
// Collection: merge the onchain index and (for buildWrap) the account JSON
// into normalised bounty / claim records shared by both builders.
// ---------------------------------------------------------------------------

/** Per-chain context: state, ids, and web-id offsets with documented fallbacks. */
function chainContexts(states) {
  const src = states && typeof states === 'object' ? states : {};
  return SLUGS.map((slug) => {
    const cfg = CHAINS[slug];
    const state = src[slug] && typeof src[slug] === 'object' ? src[slug] : null;
    const offBounty = toId(state?.offsets?.bounty);
    const offClaim = toId(state?.offsets?.claim);
    return {
      slug,
      name: cfg.name,
      chainId: toId(state?.chainId) ?? cfg.chainId,
      state,
      // Fall back to the per-chain poidh-app constants (base 986, arbitrum 180, mainnet 0).
      bountyOffset: offBounty ?? toId(state?.defaultBountyOffset) ?? cfg.bountyOffset,
      // Same fallbacks as bountyOffset, using the verified claim constants (base 5316, arbitrum 434, mainnet 0).
      claimOffset: offClaim ?? toId(state?.defaultClaimOffset) ?? cfg.claimOffset,
    };
  });
}

const ctxByChainId = (ctxs, chainId) => ctxs.find((c) => c.chainId === Number(chainId)) || null;

function isEthAccountRow(row) {
  const cur = row?.currency ?? row?.bounty?.currency;
  return cur == null || String(cur).toLowerCase() === 'eth';
}

/** Account rows limited to the three live ETH chains. */
// v2 bounties have poidh web ids strictly below the per-chain v3 offset (base 986, arbitrum 180; mainnet never had v2).
const V3_SEAM = { 8453: 986, 42161: 180, 1: 0 };
function isLegacyV2(chainId, webId) {
  const seam = V3_SEAM[Number(chainId)];
  const id = Number(webId);
  if (seam == null || !Number.isFinite(id)) return true;
  return id < seam;
}
function accountRows(account, ctxs) {
  const pick = (arr) =>
    (Array.isArray(arr) ? arr : []).filter((row) => {
      if (!row || typeof row !== 'object' || !isEthAccountRow(row)) return false;
      // v2 bounties (all pre-2026; v2 was retired Dec 2025) reuse onchain ids that collide with v3 ids.
      // poidh labels the seam bounties (base #986, arbitrum #180 = v3 onchain id 0) as v2, so trust the id, not the label.
      if ((row.protocolVersion ?? row.bounty?.protocolVersion) === 'v2' && isLegacyV2(row.chainId ?? row.bounty?.chainId, row.bountyId ?? row.bounty?.bountyId)) return false;
      const cid = toId(row.chainId ?? row.bounty?.chainId);
      if (cid != null) return ctxByChainId(ctxs, cid) != null;
      return SLUGS.includes(row.chain || row.bounty?.chain);
    });
  return { bounties: pick(account?.bounties), claims: pick(account?.claims) };
}

function rowCtx(ctxs, row) {
  const cid = toId(row?.chainId ?? row?.bounty?.chainId);
  if (cid != null) {
    const hit = ctxByChainId(ctxs, cid) || (() => {
      const cfg = chainById(cid);
      return cfg ? ctxs.find((c) => c.slug === cfg.slug) : null;
    })();
    if (hit) return hit;
  }
  const slug = row?.chain || row?.bounty?.chain;
  return ctxs.find((c) => c.slug === slug) || null;
}

function newBountyRecord(ctx, on, webId) {
  return {
    slug: ctx.slug,
    chainName: ctx.name,
    chainId: ctx.chainId,
    on: on ?? null,
    webId: webId ?? null,
    issuer: null,
    onchainIssuer: null,
    title: null,
    amountWei: 0n, // initial funding (onchain BountyCreated.amount)
    accountPotWei: null, // pot reported by the account JSON (bounties[].amount)
    accountContributionWei: null, // relationship.contributionAmount for the profile wallet
    createdAt: null,
    joins: [], // { addr, wei, ts }
    withdrawals: [], // { addr, wei, ts }
    cancelledAt: null,
    cancelledFlag: false,
    accepted: null, // { claimOn, claimWeb, claimIssuer, bountyAmountWei, payoutWei, feeWei, ts, estimated }
    winningIssuer: null, // account winningClaim.winner.address when no onchain accepted
    voting: null,
    accountVoting: false,
    claimsCount: 0,
    urlOverride: null,
    acctCreated: false,
    acctFunded: false,
    hasOnchain: false,
    hasAccount: false,
  };
}

const webKey = (rec) => (rec.webId != null ? `${rec.chainId}:${rec.webId}` : null);
const onKey = (slug, on) => (on != null ? `${slug}:${on}` : null);

function indexBounty(maps, rec) {
  const wk = webKey(rec);
  if (wk) maps.byWeb.set(wk, rec);
  const ok = onKey(rec.slug, rec.on);
  if (ok) maps.byOn.set(ok, rec);
}

function getOrCreateBounty(maps, ctx, on, webId) {
  let rec = null;
  if (webId != null) rec = maps.byWeb.get(`${ctx.chainId}:${webId}`) || null;
  if (!rec && on != null) rec = maps.byOn.get(onKey(ctx.slug, on)) || null;
  if (!rec) {
    rec = newBountyRecord(ctx, on, webId);
    maps.list.push(rec);
  } else {
    if (rec.on == null && on != null) rec.on = on;
    if (rec.webId == null && webId != null) rec.webId = webId;
  }
  indexBounty(maps, rec);
  return rec;
}

function parseFlows(entries) {
  const out = [];
  for (const e of Array.isArray(entries) ? entries : []) {
    if (!Array.isArray(e)) continue;
    out.push({ addr: lc(e[0]), wei: toWei(e[1]), ts: toTs(e[2]) });
  }
  return out;
}

function mergeOnchain(maps, ctx) {
  const st = ctx.state;
  if (!st) return;
  for (const raw of Object.values(st.bounties || {})) {
    if (!raw || typeof raw !== 'object') continue;
    const on = toId(raw.on);
    if (on == null) continue;
    const rec = getOrCreateBounty(maps, ctx, on, on + ctx.bountyOffset);
    rec.hasOnchain = true;
    rec.onchainIssuer = lc(raw.issuer);
    if (rec.issuer == null) rec.issuer = lc(raw.issuer);
    if (rec.title == null && raw.title != null) rec.title = String(raw.title);
    rec.amountWei = toWei(raw.amount);
    if (rec.createdAt == null) rec.createdAt = toTs(raw.createdAt);
    rec.joins = parseFlows(raw.joins);
    rec.withdrawals = parseFlows(raw.withdrawals);
    if (raw.cancelled != null) {
      rec.cancelledFlag = true;
      rec.cancelledAt = toTs(raw.cancelled);
    }
    if (raw.voting && typeof raw.voting === 'object') rec.voting = raw.voting;
    if (raw.accepted && typeof raw.accepted === 'object') {
      const claimOn = toId(raw.accepted.claim);
      rec.accepted = {
        claimOn,
        claimWeb: claimOn != null && ctx.claimOffset != null ? claimOn + ctx.claimOffset : null,
        claimIssuer: lc(raw.accepted.claimIssuer),
        bountyAmountWei: toWei(raw.accepted.bountyAmount),
        payoutWei: toWei(raw.accepted.payout),
        feeWei: toWei(raw.accepted.fee),
        ts: toTs(raw.accepted.ts),
        estimated: false,
      };
    }
  }
}

const isCancelledStatus = (row) =>
  row?.isCanceled === true || row?.isCancelled === true ||
  ['canceled', 'cancelled'].includes(String(row?.status || '').toLowerCase());

function mergeAccountBounty(maps, ctx, row, address) {
  const webId = toId(row.bountyId ?? row.id);
  const on = toId(row.onChainId);
  if (webId == null && on == null) return null;
  const rec = getOrCreateBounty(maps, ctx, on, webId ?? (on != null ? on + ctx.bountyOffset : null));
  rec.hasAccount = true;
  if (rec.title == null && row.title != null) rec.title = String(row.title);
  if (rec.createdAt == null) rec.createdAt = toTs(row.createdAt);
  const creator = lc(row.creator?.address || row.issuer);
  if (creator && rec.issuer == null) rec.issuer = creator;
  const rel = row.relationship && typeof row.relationship === 'object' ? row.relationship : {};
  if (rel.createdByProfile === true) {
    rec.acctCreated = true;
    if (address && rec.issuer == null) rec.issuer = lc(address);
  }
  if (rel.fundedByProfile === true && rel.createdByProfile !== true) rec.acctFunded = true;
  if (rel.contributionAmount != null) rec.accountContributionWei = toWei(rel.contributionAmount);
  if (row.amount != null) rec.accountPotWei = toWei(row.amount);
  if (isCancelledStatus(row)) rec.cancelledFlag = true;
  if (row.votingInProgress === true) rec.accountVoting = true;
  if (typeof row.url === 'string' && row.url) rec.urlOverride = row.url;
  const wc = row.winningClaim;
  if (wc && typeof wc === 'object') {
    const winner = lc(wc.winner?.address);
    if (winner) rec.winningIssuer = winner;
    if (!rec.accepted) {
      rec.accepted = {
        claimOn: toId(wc.onChainId),
        claimWeb: toId(wc.claimId),
        claimIssuer: winner,
        bountyAmountWei: null,
        payoutWei: null,
        feeWei: null,
        ts: null,
        estimated: true,
      };
    }
  }
  return rec;
}

/** Resolve the bounty record for an account claim's compact nested `bounty` object. */
function bountyFromNested(maps, ctx, nested) {
  if (!nested || typeof nested !== 'object' || (nested.protocolVersion === 'v2' && isLegacyV2(nested.chainId, nested.bountyId ?? nested.id))) return null;
  let webId = toId(nested.bountyId ?? nested.id);
  const on = toId(nested.onChainId);
  if (webId == null && typeof nested.url === 'string') {
    const m = nested.url.match(/\/bounty\/(\d+)/);
    if (m) webId = Number(m[1]);
  }
  if (webId == null && on == null) return null;
  const rec = getOrCreateBounty(maps, ctx, on, webId ?? on + ctx.bountyOffset);
  if (rec.title == null && nested.title != null) rec.title = String(nested.title);
  if (rec.createdAt == null) rec.createdAt = toTs(nested.createdAt);
  const creator = lc(nested.creator?.address || nested.issuer);
  if (creator && rec.issuer == null) rec.issuer = creator;
  if (isCancelledStatus(nested)) rec.cancelledFlag = true;
  if (nested.votingInProgress === true) rec.accountVoting = true;
  if (typeof nested.url === 'string' && nested.url) rec.urlOverride = nested.url;
  const wc = nested.winningClaim;
  if (wc && typeof wc === 'object' && !rec.accepted) {
    const winner = lc(wc.winner?.address);
    if (winner) rec.winningIssuer = winner;
    rec.accepted = {
      claimOn: toId(wc.onChainId),
      claimWeb: toId(wc.claimId),
      claimIssuer: winner,
      bountyAmountWei: null,
      payoutWei: null,
      feeWei: null,
      ts: null,
      estimated: true,
    };
  }
  return rec;
}

function normaliseClaimStatus(row) {
  const s = String(row?.claimStatus || '').toLowerCase();
  if (s === 'won' || row?.isAccepted === true) return 'won';
  if (s === 'not_selected' || s === 'notselected') return 'not_selected';
  if (s === 'bounty_canceled' || s === 'bounty_cancelled') return 'bounty_cancelled';
  if (s === 'pending') return 'pending';
  return null;
}

/**
 * Merge onchain states and (optionally) one wallet's account JSON into records.
 * `address` is the account owner for buildWrap; null for buildAll.
 * Claim web ids come from `offsets.claim` (falling back to the verified per-chain
 * constants in lib/config.mjs, as the indexer calibration does), else from account
 * claims matched by (chainId, onChainId), else null (callers then link the bounty page only).
 */
function collect(states, account, address) {
  const ctxs = chainContexts(states);
  const maps = { list: [], byWeb: new Map(), byOn: new Map() };
  for (const ctx of ctxs) mergeOnchain(maps, ctx);

  const acct = account ? accountRows(account, ctxs) : { bounties: [], claims: [] };

  // (chainId, onChainId) -> web claimId, from account claims + account winning claims.
  const claimWebByOn = new Map();
  for (const row of acct.claims) {
    const ctx = rowCtx(ctxs, row);
    const on = toId(row.onChainId);
    const web = toId(row.claimId);
    if (ctx && on != null && web != null) claimWebByOn.set(`${ctx.chainId}:${on}`, web);
  }
  for (const row of acct.bounties) {
    const ctx = rowCtx(ctxs, row);
    const wc = row.winningClaim;
    const on = toId(wc?.onChainId);
    const web = toId(wc?.claimId);
    if (ctx && on != null && web != null && !claimWebByOn.has(`${ctx.chainId}:${on}`)) {
      claimWebByOn.set(`${ctx.chainId}:${on}`, web);
    }
  }

  for (const row of acct.bounties) {
    const ctx = rowCtx(ctxs, row);
    if (ctx) mergeAccountBounty(maps, ctx, row, address);
  }

  const claimWebIdFor = (ctx, on) => {
    if (on == null) return null;
    if (ctx.claimOffset != null) return on + ctx.claimOffset;
    return claimWebByOn.get(`${ctx.chainId}:${on}`) ?? null;
  };

  // Onchain claims (all claimers — needed for per-bounty claim counts and lookups).
  const claims = [];
  const claimByOn = new Map();
  const claimByWeb = new Map();
  const hiddenClaimKeys = new Set();
  for (const ctx of ctxs) {
    for (const raw of Object.values(ctx.state?.claims || {})) {
      if (!raw || typeof raw !== 'object') continue;
      const on = toId(raw.on);
      if (on == null) continue;
      // poidh.xyz hides banned/spam claims; mirror that so counts match what people see (winners are never hidden).
      if (isHidden(ctx.state, raw) && ctx.state?.bounties?.[raw.bounty]?.accepted?.claim !== on) {
        hiddenClaimKeys.add(onKey(ctx.slug, on));
        const hiddenWeb = claimWebIdFor(ctx, on);
        if (hiddenWeb != null) hiddenClaimKeys.add(`${ctx.slug}:web:${hiddenWeb}`);
        continue;
      }
      const rec = {
        slug: ctx.slug,
        chainId: ctx.chainId,
        on,
        webId: claimWebIdFor(ctx, on),
        bountyOn: toId(raw.bounty),
        bountyRec: null,
        issuer: lc(raw.issuer),
        title: raw.title != null ? String(raw.title) : null,
        img: normaliseImg(raw.img),
        rawImg: typeof raw.img === 'string' ? raw.img : null,
        createdAt: toTs(raw.createdAt),
        accountStatus: null,
        bountyTitleAlt: null,
        bountyWebAlt: null,
        bountyUrlAlt: null,
        hasOnchain: true,
      };
      rec.bountyRec = rec.bountyOn != null
        ? getOrCreateBounty(maps, ctx, rec.bountyOn, rec.bountyOn + ctx.bountyOffset)
        : null;
      claims.push(rec);
      claimByOn.set(onKey(ctx.slug, on), rec);
      if (rec.webId != null) claimByWeb.set(`${ctx.slug}:${rec.webId}`, rec);
    }
  }

  // Account claims: enrich the matching onchain claim, or add an account-only record.
  for (const row of acct.claims) {
    const ctx = rowCtx(ctxs, row);
    if (!ctx) continue;
    const on = toId(row.onChainId);
    const status = normaliseClaimStatus(row);
    const proof = normaliseImg(row.proofUri || row.uri);
    const nested = row.bounty && typeof row.bounty === 'object' ? row.bounty : null;
    const web = toId(row.claimId);
    const existing = (on != null ? claimByOn.get(onKey(ctx.slug, on)) : null)
      || (web != null ? claimByWeb.get(`${ctx.slug}:${web}`) : null);
    if (!existing && ((on != null && hiddenClaimKeys.has(onKey(ctx.slug, on)))
      || (web != null && hiddenClaimKeys.has(`${ctx.slug}:web:${web}`)))) continue;
    const bountyRec = bountyFromNested(maps, ctx, nested);
    if (existing) {
      if (existing.webId == null) existing.webId = web;
      if (existing.webId != null) claimByWeb.set(`${ctx.slug}:${existing.webId}`, existing);
      if (status) existing.accountStatus = status;
      if (!existing.img && proof) existing.img = proof;
      if (proof) existing.rawImg = row.proofUri || existing.rawImg;
      if (existing.title == null && row.title != null) existing.title = String(row.title);
      if (existing.createdAt == null) existing.createdAt = toTs(row.createdAt);
      if (!existing.bountyRec && bountyRec) existing.bountyRec = bountyRec;
      if (existing.bountyOn == null && bountyRec?.on != null) existing.bountyOn = bountyRec.on;
      continue;
    }
    const rec = {
      slug: ctx.slug,
      chainId: ctx.chainId,
      on,
      webId: web ?? claimWebIdFor(ctx, on),
      bountyOn: bountyRec?.on ?? toId(nested?.onChainId),
      bountyRec: bountyRec || null,
      issuer: lc(address),
      title: row.title != null ? String(row.title) : null,
      img: proof,
      rawImg: typeof row.proofUri === 'string' ? row.proofUri : null,
      createdAt: toTs(row.createdAt),
      accountStatus: status,
      bountyTitleAlt: nested?.title != null ? String(nested.title) : null,
      bountyWebAlt: bountyRec?.webId ?? toId(nested?.bountyId ?? nested?.id),
      bountyUrlAlt: typeof nested?.url === 'string' ? nested.url : null,
      hasOnchain: false,
    };
    if (!rec.bountyRec && rec.bountyOn != null) {
      rec.bountyRec = getOrCreateBounty(maps, ctx, rec.bountyOn, rec.bountyOn + ctx.bountyOffset);
    }
    claims.push(rec);
    if (on != null) claimByOn.set(onKey(ctx.slug, on), rec);
    if (rec.webId != null) claimByWeb.set(`${ctx.slug}:${rec.webId}`, rec);
  }

  for (const c of claims) if (c.bountyRec) c.bountyRec.claimsCount += 1;

  // Backfill accepted.claimWeb from account matches where offsets.claim was null.
  for (const rec of maps.list) {
    if (rec.accepted && rec.accepted.claimWeb == null && rec.accepted.claimOn != null) {
      rec.accepted.claimWeb = claimWebByOn.get(`${rec.chainId}:${rec.accepted.claimOn}`) ?? null;
    }
  }

  return { ctxs, bounties: maps.list, byWeb: maps.byWeb, byOn: maps.byOn, claims, claimByOn, acct };
}

// ---------------------------------------------------------------------------
// Money / status derivation and item builders.
// ---------------------------------------------------------------------------

const sumFlows = (flows, addr) =>
  flows.reduce((acc, f) => (addr == null || sameAddr(f.addr, addr) ? acc + f.wei : acc), 0n);
const clampWei = (w) => (w > 0n ? w : 0n);

/** Total pot: the acceptance gross when accepted, else funding + joins - withdrawals. */
function potWei(rec) {
  if (rec.accepted && rec.accepted.bountyAmountWei != null) return clampWei(rec.accepted.bountyAmountWei);
  if (rec.hasOnchain) {
    const pot = clampWei(rec.amountWei + sumFlows(rec.joins) - sumFlows(rec.withdrawals));
    // A pre-2026/stub onchain record carries no funding; prefer the account pot then.
    return pot > 0n || rec.accountPotWei == null ? pot : clampWei(rec.accountPotWei);
  }
  return clampWei(rec.accountPotWei ?? 0n);
}

/** Issuer's own funding: initial amount + own joins - own withdrawals. */
function issuerFundingWei(rec, address) {
  if (rec.hasOnchain) {
    const own = clampWei(rec.amountWei + sumFlows(rec.joins, address) - sumFlows(rec.withdrawals, address));
    return own > 0n || rec.accountContributionWei == null ? own : clampWei(rec.accountContributionWei);
  }
  if (rec.accountContributionWei != null) return clampWei(rec.accountContributionWei);
  return clampWei(rec.accountPotWei ?? 0n);
}

/** Non-issuer contribution: joins - withdrawals by this address, clamped at 0. */
function funderWei(rec, address) {
  const joined = rec.joins.some((f) => sameAddr(f.addr, address));
  if (rec.hasOnchain && (joined || rec.withdrawals.some((f) => sameAddr(f.addr, address)))) {
    return clampWei(sumFlows(rec.joins, address) - sumFlows(rec.withdrawals, address));
  }
  if (rec.accountContributionWei != null) return clampWei(rec.accountContributionWei);
  return 0n;
}

function bountyStatus(rec) {
  if (rec.cancelledFlag) return 'cancelled';
  if (rec.accepted) return 'won';
  const votingOpen =
    rec.accountVoting ||
    (rec.voting && typeof rec.voting === 'object' && rec.voting.resolvedAt == null && rec.voting.passed == null);
  return votingOpen ? 'voting' : 'open';
}

function bountyItem(rec, myWei, statusOverride) {
  const url = rec.webId != null ? bountyUrl(rec.slug, rec.webId) : rec.urlOverride || POIDH;
  return {
    chain: rec.slug,
    id: rec.webId,
    on: rec.on,
    title: rec.title || '',
    amountEth: weiToEth(potWei(rec)),
    myEth: weiToEth(myWei ?? 0n),
    createdAt: rec.createdAt,
    status: statusOverride || bountyStatus(rec),
    winner: rec.accepted?.claimIssuer || rec.winningIssuer || null,
    claims: rec.claimsCount,
    url,
  };
}

const isWinningClaim = (claim, rec) =>
  !!rec?.accepted &&
  ((claim.on != null && rec.accepted.claimOn != null && claim.on === rec.accepted.claimOn) ||
    (claim.webId != null && rec.accepted.claimWeb != null && claim.webId === rec.accepted.claimWeb));

function claimStatus(claim, rec) {
  if (isWinningClaim(claim, rec)) return 'won';
  if (rec?.accepted && !rec.accepted.estimated) return 'not_selected';
  if (claim.accountStatus === 'won') return 'won';
  if (rec?.cancelledFlag || claim.accountStatus === 'bounty_cancelled') return 'bounty_cancelled';
  if (claim.accountStatus === 'not_selected') return 'not_selected';
  if (rec?.accepted) return 'not_selected';
  return 'pending';
}

/** Payout for a claim: onchain net when known, else an estimate from the pot for account-only wins. */
function claimPayout(claim, rec) {
  if (!rec) return { payoutWei: 0n, grossWei: 0n, estimated: false };
  const acc = rec.accepted;
  if (acc && acc.payoutWei != null) {
    return { payoutWei: acc.payoutWei, grossWei: acc.bountyAmountWei ?? acc.payoutWei + (acc.feeWei ?? 0n), estimated: false };
  }
  if (isWinningClaim(claim, rec) || claim.accountStatus === 'won') {
    const gross = potWei(rec);
    if (gross > 0n) return { payoutWei: netFromGross(gross).payoutWei, grossWei: gross, estimated: true };
  }
  return { payoutWei: 0n, grossWei: 0n, estimated: false };
}

function claimItem(claim) {
  const rec = claim.bountyRec;
  const status = claimStatus(claim, rec);
  const won = status === 'won';
  const payoutWei = won ? claimPayout(claim, rec).payoutWei : 0n;
  const bountyId = rec?.webId ?? claim.bountyWebAlt ?? null;
  const url = rec && rec.webId != null
    ? bountyUrl(rec.slug, rec.webId)
    : bountyId != null
      ? bountyUrl(claim.slug, bountyId)
      : rec?.urlOverride || claim.bountyUrlAlt || POIDH;
  return {
    chain: claim.slug,
    claimId: claim.webId,
    on: claim.on,
    bountyId,
    bountyTitle: rec?.title || claim.bountyTitleAlt || '',
    title: claim.title || '',
    img: normaliseImg(claim.rawImg) || claim.img || null,
    createdAt: claim.createdAt,
    status,
    payoutEth: weiToEth(payoutWei),
    acceptedAt: won ? rec?.accepted?.ts ?? null : null,
    url,
  };
}

const byNewestBounty = (a, b) =>
  (b.sortTs ?? -1) - (a.sortTs ?? -1) || (b.item.id ?? -1) - (a.item.id ?? -1);
const byNewestClaim = (a, b) =>
  (b.item.createdAt ?? -1) - (a.item.createdAt ?? -1) || (b.claim.on ?? -1) - (a.claim.on ?? -1);

// ---------------------------------------------------------------------------
// Fun-stat helpers.
// ---------------------------------------------------------------------------

/** Monday (unix s, UTC) of the ISO week containing `ts`. */
function isoWeekMonday(ts) {
  const d = new Date(ts * 1000);
  const dow = (d.getUTCDay() + 6) % 7; // Monday = 0
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow) / 1000;
}

/** Longest run of consecutive ISO weeks each containing at least one action. */
function weekStreak(actions) {
  const mondays = [...new Set(actions.map((a) => isoWeekMonday(a.ts)))].sort((a, b) => a - b);
  if (!mondays.length) return null;
  let best = { weeks: 1, from: dateStr(mondays[0]), to: dateStr(mondays[0] + 6 * 86400) };
  let runStart = mondays[0];
  let runLen = 1;
  for (let i = 1; i < mondays.length; i++) {
    if (mondays[i] - mondays[i - 1] === 7 * 86400) {
      runLen += 1;
    } else {
      runStart = mondays[i];
      runLen = 1;
    }
    if (runLen > best.weeks) {
      best = { weeks: runLen, from: dateStr(runStart), to: dateStr(mondays[i] + 6 * 86400) };
    }
  }
  return best;
}

/** Kind breakdown over a set of bounty titles (non-empty titles only), sorted by count. */
function kindBreakdown(titles) {
  const counts = new Map();
  for (const t of titles) {
    if (typeof t !== 'string' || !t.trim()) continue;
    const kind = categorise(t);
    counts.set(kind, (counts.get(kind) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([kind, count]) => ({ kind, count }))
    .sort((a, b) => b.count - a.count || a.kind.localeCompare(b.kind));
}

function favouriteKindFrom(titles) {
  const breakdown = kindBreakdown(titles);
  if (!breakdown.length) return null;
  const top = breakdown[0];
  return { kind: top.kind, emoji: KINDS[top.kind] || KINDS.Wildcard, count: top.count, breakdown };
}

// Personality archetypes. Evaluated in the order below — first match wins:
//   Quiet Year      no 2026 actions at all
//   The Whale       contributed >= 0.1 ETH (created + funded, net of withdrawals)
//   The First Timer 1-2 actions
//   The Sharpshooter >= 2 wins and win rate >= 50% of resolved claims (won / (won + not-selected))
//   The Grinder     >= 8 claims submitted
//   The Ringleader  created >= 3 bounties
//   The Patron      funded other people's bounties (funded ETH) more than they funded their own
//   The All-Rounder created >= 1 bounty and won >= 1 claim
//   The Chain Hopper active on >= 2 chains
//   The Contender   any remaining active year (showed up, still hunting the big one)
function pickPersonality(m) {
  const P = (key, name, blurb) => ({ key, name, blurb });
  if (m.actions === 0) return P('quiet-year', 'Quiet Year', 'No pics, and apparently it did not happen — a silent year onchain.');
  if (m.contributed >= 0.1) return P('whale', 'The Whale', 'Splashing serious ETH around — when they post, the timeline reaches for cameras.');
  if (m.actions <= 2) return P('first-timer', 'The First Timer', 'Dipped a toe in and brought receipts — everyone starts with one pic.');
  if (m.wins >= 2 && m.resolved > 0 && m.wins / m.resolved >= 0.5) return P('sharpshooter', 'The Sharpshooter', 'Rarely misses: proof posted, bounty bagged, next target please.');
  if (m.claimsSubmitted >= 8) return P('grinder', 'The Grinder', 'Claim after claim after claim — the grind comes with photographic evidence.');
  if (m.created >= 3) return P('ringleader', 'The Ringleader', 'Posts the bounties, gathers the crowd, pays the people with the pics.');
  if (m.fundedCount >= 1 && m.fundedEth > m.createdEth) return P('patron', 'The Patron', 'Backing other people’s wild ideas with real ETH — a patron of the photographed arts.');
  if (m.created >= 1 && m.wins >= 1) return P('all-rounder', 'The All-Rounder', 'Posts bounties and wins them too — equally at home asking for the pic or being it.');
  if (m.chainsActive >= 2) return P('chain-hopper', 'The Chain Hopper', 'Base this week, Arbitrum the next — the pics must happen on every chain.');
  return P('contender', 'The Contender', 'Showed up with proof in hand and eyes on the prize — the big win is loading.');
}

/**
 * Build one wallet's poidh Wrapped 2026.
 *
 * @param {object} args
 * @param {string} args.address lowercase 0x address
 * @param {string|null} [args.ens] ENS name, if known
 * @param {object|null} [args.account] parsed https://poidh.xyz/account/<address>/data, or null
 * @param {object} args.states `{ base, arbitrum, mainnet }` indexer states (any may be missing/null)
 * @returns {object} the wrap object described in the task (see file header for sourcing)
 */
export function buildWrap({ address, ens = null, account = null, states } = {}) {
  const addr = lc(address);
  const data = collect(states, account, addr);
  const { bounties, claims, claimByOn, acct, ctxs } = data;

  // --- created: issued by this wallet, created in 2026 ---------------------
  // Created ETH is the issuer's own funding. Cancelled bounties are listed with
  // status 'cancelled' but contribute 0 to ETH totals (and show myEth 0 — refunded).
  const createdEntries = [];
  let createdWei = 0n;
  for (const rec of bounties) {
    if (!sameAddr(rec.issuer, addr) || !inYear(rec.createdAt)) continue;
    const raw = issuerFundingWei(rec, addr);
    const myWei = rec.cancelledFlag ? 0n : raw;
    createdWei += myWei;
    createdEntries.push({ rec, item: bountyItem(rec, myWei), myWei, pot: potWei(rec), sortTs: rec.createdAt });
  }
  createdEntries.sort(byNewestBounty);

  // --- funded: joined someone else's bounty in 2026 ------------------------
  // Cancelled bounties stay listed as 'refunded' and count 0 ETH.
  const fundedEntries = [];
  let fundedWei = 0n;
  for (const rec of bounties) {
    if (sameAddr(rec.issuer, addr)) continue;
    const myJoins = rec.joins.filter((f) => sameAddr(f.addr, addr));
    const joinedInYear = myJoins.some((f) => inYear(f.ts));
    const accountFunded = rec.acctFunded && inYear(rec.createdAt);
    if (!joinedInYear && !accountFunded) continue;
    const raw = funderWei(rec, addr);
    const myWei = rec.cancelledFlag ? 0n : raw;
    fundedWei += myWei;
    const lastJoinTs = myJoins.reduce((mx, f) => Math.max(mx, f.ts ?? -1), -1);
    fundedEntries.push({
      rec,
      item: bountyItem(rec, myWei, rec.cancelledFlag ? 'refunded' : undefined),
      myWei,
      pot: potWei(rec),
      sortTs: rec.createdAt ?? (lastJoinTs >= 0 ? lastJoinTs : null),
      hasOnchainJoin: myJoins.length > 0,
    });
  }
  fundedEntries.sort(byNewestBounty);

  // --- claims submitted in 2026 ---------------------------------------------
  const claimEntries = [];
  for (const claim of claims) {
    if (!sameAddr(claim.issuer, addr) || !inYear(claim.createdAt)) continue;
    claimEntries.push({ claim, item: claimItem(claim) });
  }
  claimEntries.sort(byNewestClaim);
  const claimCounts = { won: 0, pending: 0, notSelected: 0, bountyCancelled: 0 };
  for (const e of claimEntries) {
    if (e.item.status === 'won') claimCounts.won += 1;
    else if (e.item.status === 'pending') claimCounts.pending += 1;
    else if (e.item.status === 'not_selected') claimCounts.notSelected += 1;
    else if (e.item.status === 'bounty_cancelled') claimCounts.bountyCancelled += 1;
  }

  // --- earned: net payouts for wins ACCEPTED in 2026 -------------------------
  // Note: poidh.xyz profile `totals.eth.earned` shows the GROSS pot (pre-2.5%-fee);
  // `earned` here is the winner's net payout and `earnedGross` the gross equivalent.
  let earnedWei = 0n;
  let earnedGrossWei = 0n;
  for (const rec of bounties) {
    const acc = rec.accepted;
    if (!acc || acc.estimated || !acc.payoutWei || !sameAddr(acc.claimIssuer, addr) || !inYear(acc.ts)) continue;
    earnedWei += acc.payoutWei;
    earnedGrossWei += acc.bountyAmountWei ?? acc.payoutWei + (acc.feeWei ?? 0n);
  }
  // Account-only wins (no onchain acceptance record): estimate net from the known pot.
  for (const e of claimEntries) {
    if (e.item.status !== 'won') continue;
    const { payoutWei, grossWei, estimated } = claimPayout(e.claim, e.claim.bountyRec);
    if (!estimated) continue;
    earnedWei += payoutWei;
    earnedGrossWei += grossWei;
  }

  // --- actions: create, join, claim, win (2026) -------------------------------
  const actions = []; // { ts, slug, type }
  for (const e of createdEntries) actions.push({ ts: e.rec.createdAt, slug: e.rec.slug, type: 'create' });
  for (const rec of bounties) {
    for (const f of rec.joins) {
      if (sameAddr(f.addr, addr) && inYear(f.ts)) actions.push({ ts: f.ts, slug: rec.slug, type: 'join' });
    }
  }
  // Account-only funded entries have no join event; approximate with the bounty creation time.
  for (const e of fundedEntries) {
    if (!e.hasOnchainJoin && inYear(e.rec.createdAt)) actions.push({ ts: e.rec.createdAt, slug: e.rec.slug, type: 'join' });
  }
  for (const e of claimEntries) actions.push({ ts: e.claim.createdAt, slug: e.claim.slug, type: 'claim' });
  for (const rec of bounties) {
    const acc = rec.accepted;
    if (acc && sameAddr(acc.claimIssuer, addr) && inYear(acc.ts)) {
      actions.push({ ts: acc.ts, slug: rec.slug, type: 'win' });
    }
  }

  const months = new Array(12).fill(0);
  const chains = { base: { actions: 0 }, arbitrum: { actions: 0 }, mainnet: { actions: 0 } };
  for (const a of actions) {
    months[new Date(a.ts * 1000).getUTCMonth()] += 1;
    if (chains[a.slug]) chains[a.slug].actions += 1;
  }

  // --- fun stats -------------------------------------------------------------
  const both = [
    ...createdEntries.map((e) => ({ ...e, role: 'created' })),
    ...fundedEntries.map((e) => ({ ...e, role: 'funded' })),
  ];
  let biggestBounty = null;
  const live = both.filter((e) => e.item?.status !== 'cancelled' && e.item?.status !== 'refunded');
  if (live.length) {
    const top = live.reduce((a, b) => (b.pot > a.pot ? b : a));
    biggestBounty = { item: top.item, role: top.role };
  }

  const wonEntries = claimEntries.filter((e) => e.item.status === 'won');
  let biggestWin = null;
  if (wonEntries.length) {
    biggestWin = wonEntries.reduce((a, b) => (b.item.payoutEth > a.item.payoutEth ? b : a)).item;
  }

  const busiestIdx = months.reduce((bi, v, i) => (v > months[bi] ? i : bi), 0);
  const busiestMonth = actions.length
    ? { month: busiestIdx, name: MONTH_NAMES[busiestIdx], count: months[busiestIdx] }
    : null;

  // Fastest turnaround on their own winning claims (claimer side).
  let fastestAccept = null;
  for (const e of wonEntries) {
    const acc = e.claim.bountyRec?.accepted;
    if (!acc || acc.ts == null || e.claim.createdAt == null) continue;
    const seconds = acc.ts - e.claim.createdAt;
    if (seconds < 0) continue;
    if (!fastestAccept || seconds < fastestAccept.seconds) {
      fastestAccept = { seconds, human: humanDuration(seconds), item: e.item };
    }
  }
  // Fastest turnaround on claims they accepted as a bounty creator.
  let fastestPayout = null;
  for (const rec of bounties) {
    const acc = rec.accepted;
    if (!sameAddr(rec.issuer, addr) || !acc || acc.ts == null || !inYear(acc.ts) || acc.claimOn == null) continue;
    const winClaim = claimByOn.get(`${rec.slug}:${acc.claimOn}`);
    if (!winClaim || winClaim.createdAt == null) continue;
    const seconds = acc.ts - winClaim.createdAt;
    if (seconds < 0) continue;
    if (!fastestPayout || seconds < fastestPayout.seconds) {
      const own = rec.cancelledFlag ? 0n : issuerFundingWei(rec, addr);
      fastestPayout = { seconds, human: humanDuration(seconds), item: bountyItem(rec, own) };
    }
  }

  let favouriteChain = null;
  if (actions.length) {
    const slug = SLUGS.reduce((a, b) => (chains[b].actions > chains[a].actions ? b : a), SLUGS[0]);
    favouriteChain = {
      chain: slug,
      name: CHAINS[slug].name,
      count: chains[slug].actions,
      share: Math.round((chains[slug].actions / actions.length) * 10000) / 10000,
    };
  }

  // Longest run of consecutive wins among resolved claims, oldest first.
  let winStreak = null;
  {
    const resolved = [...claimEntries]
      .filter((e) => e.item.status === 'won' || e.item.status === 'not_selected')
      .sort((a, b) => (a.item.createdAt ?? 0) - (b.item.createdAt ?? 0));
    if (resolved.length) {
      let bestRun = 0;
      let run = 0;
      for (const e of resolved) {
        run = e.item.status === 'won' ? run + 1 : 0;
        if (run > bestRun) bestRun = run;
      }
      winStreak = bestRun;
    }
  }

  // Titles of every unique bounty touched (created, funded, or claimed).
  const touchedTitles = [];
  {
    const seen = new Set();
    const addRec = (rec, fallbackTitle) => {
      if (!rec && !fallbackTitle) return;
      const key = rec ? `${rec.chainId}:${rec.webId ?? `on:${rec.on}`}` : `title:${fallbackTitle}`;
      if (seen.has(key)) return;
      seen.add(key);
      const t = rec?.title || fallbackTitle;
      if (t) touchedTitles.push(t);
    };
    for (const e of both) addRec(e.rec, null);
    for (const e of claimEntries) addRec(e.claim.bountyRec, e.claim.bountyTitleAlt);
  }

  // Featured proof image: biggest-payout win with an image, else latest claim with one.
  let bestProof = null;
  {
    const withImg = claimEntries.filter((e) => e.item.img);
    const winsWithImg = withImg.filter((e) => e.item.status === 'won');
    const pick = winsWithImg.length
      ? winsWithImg.reduce((a, b) => (b.item.payoutEth > a.item.payoutEth ? b : a))
      : withImg[0] || null; // claimEntries is newest-first
    if (pick) {
      bestProof = { img: pick.item.img, title: pick.item.title, bountyTitle: pick.item.bountyTitle, url: pick.item.url };
    }
  }

  const profile = {
    name: account?.profile?.name ?? ens ?? null,
    farcaster: account?.profile?.farcasterHandle ?? null,
    twitter: account?.profile?.twitterHandle ?? null,
    pfp: account?.profile?.pfpUrl ?? null,
  };

  const personality = pickPersonality({
    actions: actions.length,
    created: createdEntries.length,
    createdEth: weiToEth(createdWei),
    fundedCount: fundedEntries.length,
    fundedEth: weiToEth(fundedWei),
    contributed: weiToEth(createdWei + fundedWei),
    claimsSubmitted: claimEntries.length,
    wins: claimCounts.won,
    resolved: claimCounts.won + claimCounts.notSelected,
    chainsActive: SLUGS.filter((s) => chains[s].actions > 0).length,
  });

  // --- cross-check between the ledger and the account JSON --------------------
  const hasState = ctxs.some((c) => c.state);
  const crossCheck = {
    source: account ? (hasState ? 'onchain+poidh' : 'poidh') : 'onchain',
    mismatches: [],
  };
  if (account) {
    const onchainCreated = bounties.filter(
      (r) => r.hasOnchain && sameAddr(r.onchainIssuer, addr) && inYear(r.createdAt),
    ).length;
    const accountCreated = acct.bounties.filter(
      (r) => (r.relationship?.createdByProfile === true || sameAddr(r.creator?.address || r.issuer, addr)) &&
        inYear(toTs(r.createdAt)),
    ).length;
    if (onchainCreated !== accountCreated) {
      crossCheck.mismatches.push(`created bounties 2026: onchain ${onchainCreated}, poidh ${accountCreated}`);
    }
    const onchainClaims = claims.filter(
      (c) => c.hasOnchain && sameAddr(c.issuer, addr) && inYear(c.createdAt),
    ).length;
    const accountClaims = acct.claims.filter((r) => inYear(toTs(r.createdAt))).length;
    if (onchainClaims !== accountClaims) {
      crossCheck.mismatches.push(`submitted claims 2026: onchain ${onchainClaims}, poidh ${accountClaims}`);
    }
  }

  // One headline stat + dominant role, shared by the cover slide, share card and share text.
  const nCreated = createdEntries.length;
  const nFunded = fundedEntries.length;
  const nWon = claimCounts.won;
  const contributedEth = weiToEth(createdWei + fundedWei);
  const earnedEth = weiToEth(earnedWei);
  // "backed" = bounties the wallet still has ETH in (created or funded), cancelled/refunded excluded.
  const backed = [...createdEntries, ...fundedEntries].filter((e) => Number(e.item?.myEth) > 0).length;
  let role = 'quiet';
  if (actions.length) {
    if (nWon > 0 && earnedEth >= contributedEth) role = 'claimer';
    else if (nCreated > 0 && nCreated >= nFunded) role = 'creator';
    else if (nFunded > 0) role = 'funder';
    else role = 'claimer';
  }
  const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const shortEth = (n) => (n >= 1 ? n.toFixed(2) : n >= 0.01 ? n.toFixed(4) : n.toPrecision(3)).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
  let headline;
  if (role === 'quiet') headline = { kind: 'quiet', big: '0', unit: '', label: 'frames exposed' };
  else if (role === 'claimer' && earnedEth > 0) headline = { kind: 'earned', big: shortEth(earnedEth), unit: 'ETH', label: `ETH earned · ${plural(nWon, 'win', 'wins')}` };
  else if (role === 'claimer') headline = { kind: 'claims', big: String(claimEntries.length), unit: '', label: plural(claimEntries.length, 'claim submitted', 'claims submitted').replace(/^\d+ /, '') };
  else if (role === 'creator') headline = { kind: 'contributed', big: shortEth(contributedEth), unit: 'ETH', label: `ETH put up · ${plural(nCreated, 'bounty posted', 'bounties posted')}` };
  else headline = { kind: 'contributed', big: shortEth(contributedEth), unit: 'ETH', label: `ETH backed · ${plural(backed, 'bounty', 'bounties')}` };

  return {
    address: addr,
    ens: ens ?? null,
    year: YEAR,
    role,
    headline,
    backed,
    actions: actions.length,
    generatedAt: Math.floor(Date.now() / 1000),
    profile,
    quiet: actions.length === 0,
    created: { count: createdEntries.length, eth: weiToEth(createdWei), items: createdEntries.map((e) => e.item) },
    funded: { count: fundedEntries.length, eth: weiToEth(fundedWei), items: fundedEntries.map((e) => e.item) },
    claims: {
      submitted: claimEntries.length,
      won: claimCounts.won,
      pending: claimCounts.pending,
      notSelected: claimCounts.notSelected,
      bountyCancelled: claimCounts.bountyCancelled,
      items: claimEntries.map((e) => e.item),
    },
    eth: {
      contributed: weiToEth(createdWei + fundedWei),
      earned: weiToEth(earnedWei),
      earnedGross: weiToEth(earnedGrossWei),
    },
    chains,
    months,
    fun: {
      biggestBounty,
      biggestWin,
      busiestMonth,
      fastestAccept,
      fastestPayout,
      favouriteChain,
      streak: weekStreak(actions),
      winStreak,
      favouriteKind: favouriteKindFrom(touchedTitles),
      bestProof,
      personality,
    },
    crossCheck,
  };
}

/**
 * Build the all-poidh Wrapped 2026 from the onchain index alone.
 *
 * Year buckets: bounties/claims by creation time, accepted/cancelled by their event
 * time. `ethPosted` sums the pots (funding + joins - withdrawals; acceptance gross
 * once accepted) of bounties created in 2026, cancelled included as posted-then-
 * refunded. `ethPaid`/`fees` sum net payouts and protocol fees of acceptances in 2026.
 *
 * @param {object} states `{ base, arbitrum, mainnet }` indexer states (any may be missing/null)
 * @returns {object} the global wrap object described in the task
 */
export function buildAll(states) {
  const { bounties, claims, claimByOn } = collect(states, null, null);

  const created2026 = bounties.filter((r) => r.hasOnchain && r.issuer && inYear(r.createdAt));
  const claims2026 = claims.filter((c) => c.hasOnchain && inYear(c.createdAt));
  const accepted2026 = bounties.filter(
    (r) => r.accepted && !r.accepted.estimated && inYear(r.accepted.ts),
  );
  const cancelled2026 = bounties.filter((r) => r.cancelledFlag && inYear(r.cancelledAt));

  let ethPostedWei = 0n;
  // cancelled bounties were refunded, so they don't count as ETH posted (mainnet had three cancelled 3 ETH bounties)
  for (const rec of created2026) if (bountyStatus(rec) !== 'cancelled') ethPostedWei += potWei(rec);
  let ethPaidWei = 0n;
  let feesWei = 0n;
  for (const rec of accepted2026) {
    ethPaidWei += rec.accepted.payoutWei ?? 0n;
    feesWei += rec.accepted.feeWei ?? 0n;
  }

  const wallets = new Set();
  const creators = new Set();
  const claimers = new Set();
  for (const rec of created2026) {
    creators.add(lc(rec.issuer));
    wallets.add(lc(rec.issuer));
  }
  for (const rec of bounties) {
    for (const f of rec.joins) if (f.addr && inYear(f.ts)) wallets.add(lc(f.addr));
  }
  for (const c of claims2026) {
    if (c.issuer) {
      claimers.add(lc(c.issuer));
      wallets.add(lc(c.issuer));
    }
  }

  // Activity per wallet (creates + 2026 joins + 2026 claims + 2026 wins), same action set as buildWrap,
  // used for the "Top X% of N wallets" percentile.
  const activity = new Map();
  const act = (a) => { if (a) activity.set(lc(a), (activity.get(lc(a)) || 0) + 1); };
  for (const rec of created2026) act(rec.issuer);
  for (const rec of bounties) for (const f of rec.joins) if (f.addr && inYear(f.ts)) act(f.addr);
  for (const c of claims2026) act(c.issuer);
  for (const rec of accepted2026) act(rec.accepted.claimIssuer);
  const activityScores = [...activity.values()].sort((a, b) => b - a);

  const perChain = {};
  for (const slug of SLUGS) {
    const created = created2026.filter((r) => r.slug === slug);
    const accepted = accepted2026.filter((r) => r.slug === slug);
    let posted = 0n;
    for (const rec of created) if (bountyStatus(rec) !== 'cancelled') posted += potWei(rec);
    let paid = 0n;
    for (const rec of accepted) paid += rec.accepted.payoutWei ?? 0n;
    perChain[slug] = {
      bounties: created.length,
      claims: claims2026.filter((c) => c.slug === slug).length,
      accepted: accepted.length,
      ethPosted: weiToEth(posted),
      ethPaid: weiToEth(paid),
    };
  }

  const months = new Array(12).fill(0);
  for (const rec of created2026) months[new Date(rec.createdAt * 1000).getUTCMonth()] += 1;

  // --- leaderboards -----------------------------------------------------------
  const creatorAgg = new Map(); // addr -> { count, wei }
  for (const rec of created2026) {
    const key = lc(rec.issuer);
    const agg = creatorAgg.get(key) || { count: 0, wei: 0n };
    agg.count += 1;
    if (!rec.cancelledFlag) agg.wei += issuerFundingWei(rec, key);
    creatorAgg.set(key, agg);
  }
  const topCreators = [...creatorAgg.entries()]
    .map(([address, a]) => ({ address, count: a.count, eth: weiToEth(a.wei) }))
    .sort((a, b) => b.count - a.count || b.eth - a.eth || a.address.localeCompare(b.address))
    .slice(0, 10);

  const claimerAgg = new Map(); // addr -> { wins, claims, wei }
  const claimerRow = (key) => claimerAgg.get(key) || { wins: 0, claims: 0, wei: 0n };
  for (const c of claims2026) {
    if (!c.issuer) continue;
    const key = lc(c.issuer);
    const agg = claimerRow(key);
    agg.claims += 1;
    claimerAgg.set(key, agg);
  }
  for (const rec of accepted2026) {
    const key = lc(rec.accepted.claimIssuer);
    if (!key) continue;
    const agg = claimerRow(key);
    agg.wins += 1;
    agg.wei += rec.accepted.payoutWei ?? 0n;
    claimerAgg.set(key, agg);
  }
  const topClaimers = [...claimerAgg.entries()]
    .map(([address, a]) => ({ address, wins: a.wins, claims: a.claims, earned: weiToEth(a.wei) }))
    .sort((a, b) => b.wins - a.wins || b.earned - a.earned || a.address.localeCompare(b.address))
    .slice(0, 10);

  // Net stake per (bounty, address): issuers stake their initial funding on 2026
  // bounties; joiners stake their 2026 joins (any bounty) minus 2026 withdrawals.
  const funderAgg = new Map(); // addr -> { wei, keys:Set }
  const addStake = (addr, rec, wei) => {
    if (!addr || wei <= 0n) return;
    const agg = funderAgg.get(addr) || { wei: 0n, keys: new Set() };
    agg.wei += wei;
    agg.keys.add(`${rec.chainId}:${rec.webId ?? `on:${rec.on}`}`);
    funderAgg.set(addr, agg);
  };
  for (const rec of bounties) {
    if (rec.cancelledFlag) continue;
    const perAddr = new Map();
    const bump = (addr, wei) => { if (addr) perAddr.set(addr, (perAddr.get(addr) || 0n) + wei); };
    if (rec.hasOnchain && rec.issuer && inYear(rec.createdAt)) bump(lc(rec.issuer), rec.amountWei);
    for (const f of rec.joins) if (inYear(f.ts)) bump(lc(f.addr), f.wei);
    for (const f of rec.withdrawals) if (inYear(f.ts)) bump(lc(f.addr), -f.wei);
    for (const [addr, wei] of perAddr) addStake(addr, rec, wei);
  }
  const topFunders = [...funderAgg.entries()]
    .map(([address, a]) => ({ address, eth: weiToEth(a.wei), bounties: a.keys.size })) // bounties = backed (ETH still in, cancelled excluded)
    .sort((a, b) => b.eth - a.eth || a.address.localeCompare(b.address))
    .slice(0, 10);

  // --- highlights ---------------------------------------------------------------
  let biggestBounty = null;
  const liveCreated = created2026.filter((r) => bountyStatus(r) !== 'cancelled');
  if (liveCreated.length) {
    const top = liveCreated.reduce((a, b) => (potWei(b) > potWei(a) ? b : a));
    biggestBounty = { item: bountyItem(top, 0n) };
  }

  let fastestAccept = null;
  for (const rec of accepted2026) {
    const acc = rec.accepted;
    if (acc.claimOn == null || acc.ts == null) continue;
    const winClaim = claimByOn.get(`${rec.slug}:${acc.claimOn}`);
    if (!winClaim || winClaim.createdAt == null) continue;
    const seconds = acc.ts - winClaim.createdAt;
    if (seconds < 0) continue;
    if (!fastestAccept || seconds < fastestAccept.seconds) {
      fastestAccept = { seconds, human: humanDuration(seconds), item: claimItem(winClaim) };
    }
  }

  // Busiest day over all indexed 2026 events: creates, joins, claims, acceptances.
  const dayCounts = new Map();
  const bumpDay = (ts) => {
    if (!inYear(ts)) return;
    const d = dateStr(ts);
    dayCounts.set(d, (dayCounts.get(d) || 0) + 1);
  };
  for (const rec of created2026) bumpDay(rec.createdAt);
  for (const rec of bounties) {
    for (const f of rec.joins) bumpDay(f.ts);
    if (rec.accepted && !rec.accepted.estimated) bumpDay(rec.accepted.ts);
  }
  for (const c of claims2026) bumpDay(c.createdAt);
  let busiestDay = null;
  for (const [date, count] of dayCounts) {
    if (!busiestDay || count > busiestDay.count || (count === busiestDay.count && date < busiestDay.date)) {
      busiestDay = { date, count };
    }
  }

  const result = {
    year: YEAR,
    generatedAt: Math.floor(Date.now() / 1000),
    totals: {
      bounties: created2026.length,
      claims: claims2026.length,
      accepted: accepted2026.length,
      cancelled: cancelled2026.length,
      ethPosted: weiToEth(ethPostedWei),
      ethPaid: weiToEth(ethPaidWei),
      fees: weiToEth(feesWei),
      wallets: wallets.size,
      creators: creators.size,
      claimers: claimers.size,
    },
    perChain,
    months,
    topCreators,
    topClaimers,
    topFunders,
    biggestBounty,
    fastestAccept,
    busiestDay,
    kinds: kindBreakdown(created2026.map((r) => r.title)),
  };
  Object.defineProperty(result, 'activityScores', { value: activityScores, enumerable: false });
  return result;
}




