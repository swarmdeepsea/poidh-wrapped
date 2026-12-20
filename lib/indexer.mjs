// Onchain indexer for PoidhV3 (Base + Arbitrum, same address) and mainnet.
// Reads eth_getLogs in chunks from the first block of 2026, decodes events, writes data/<chain>.json.
// Incremental: re-running resumes from the last indexed block.
import { decodeEventLog, parseAbi, toEventSelector } from 'viem';
import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { makeRpc, hex, blockNumber, blockTs, blockAtOrAfter } from './rpc.mjs';
import { YEAR_START, YEAR_END } from './config.mjs';
import { poidhJson } from './poidh.mjs';

export const V3_ABI = parseAbi([
  // Deployed PoidhV3 event set (upstream picsoritdidnthappen/poidh-v3 main + poidh-app constant/abi/abi.ts)
  'event BountyCreated(uint256 indexed id, address indexed issuer, string title, string description, uint256 amount, uint256 createdAt, bool isOpenBounty, uint256 round)',
  'event ClaimCreated(uint256 indexed id, address indexed issuer, uint256 indexed bountyId, address bountyIssuer, string title, string description, uint256 createdAt, string imageUri, uint256 round)',
  'event ClaimAccepted(uint256 indexed bountyId, uint256 indexed claimId, address indexed claimIssuer, address bountyIssuer, uint256 bountyAmount, uint256 payout, uint256 fee, uint256 round)',
  'event BountyJoined(uint256 indexed bountyId, address indexed participant, uint256 amount, uint256 latestBountyBalance, uint256 round)',
  'event BountyCancelled(uint256 indexed bountyId, address indexed issuer, uint256 issuerRefund, uint256 round)',
  'event WithdrawFromOpenBounty(uint256 indexed bountyId, address indexed participant, uint256 amount, uint256 latestBountyAmount, uint256 round)',
  'event VotingStarted(uint256 indexed bountyId, uint256 indexed claimId, uint256 deadline, uint256 issuerYesWeight, uint256 round)',
  'event VotingResolved(uint256 indexed bountyId, uint256 indexed claimId, bool passed, uint256 yes, uint256 no, uint256 round)',
  'event RefundClaimed(uint256 indexed bountyId, address indexed participant, uint256 amount, uint256 round)',
]);
const TOPICS = V3_ABI.map((e) => toEventSelector(e));

const lc = (a) => (a ? String(a).toLowerCase() : a);
const clip = (s, n) => (s && s.length > n ? s.slice(0, n - 1) + '…' : s || '');

function emptyState(chain) {
  return {
    chain: chain.slug,
    chainId: chain.chainId,
    contract: chain.contract,
    protocol: 'v3',
    fromBlock: null,
    toBlock: null,
    updatedAt: null,
    offsets: null, // { bounty, claim } : poidh.xyz web id = onchain id + offset
    blockTs: {},
    bounties: {}, // onchain id -> bounty
    claims: {}, // onchain claim id -> claim
  };
}

export function loadState(dataDir, chain) {
  const f = join(dataDir, `${chain.slug}.json`);
  if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'));
  return emptyState(chain);
}

export function save(dataDir, st) {
  mkdirSync(dataDir, { recursive: true });
  const f = join(dataDir, `${st.chain}.json`);
  writeFileSync(f + '.tmp', JSON.stringify(st));
  renameSync(f + '.tmp', f);
}

// Fetch logs for [from, to] as one request, splitting the range on "range too large" style errors.
async function getLogsRange(rpc, chain, from, to, log) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await rpc.call('eth_getLogs', [{ address: chain.contract, fromBlock: hex(from), toBlock: hex(to), topics: [TOPICS] }]);
    } catch (e) {
      const rateLimited = /rate|limit reached|too many requests|HTTP 429/i.test(e.message);
      if (rateLimited && attempt < 10) { await new Promise((r) => setTimeout(r, 1500 * (attempt + 1))); continue; }
      if (to - from < 50) throw e;
      const mid = Math.floor((from + to) / 2);
      log?.(`  ${chain.slug}: splitting ${from}..${to} (${e.message.slice(0, 50)})`);
      const left = await getLogsRange(rpc, chain, from, mid, log);
      const right = await getLogsRange(rpc, chain, mid + 1, to, log);
      return left.concat(right);
    }
  }
}

// Concurrent chunked scan of [from, to].
async function getLogsChunked(rpc, chain, from, to, log, concurrency = chain.concurrency || 4) {
  const chunks = [];
  for (let s = from; s <= to; s += chain.maxRange) chunks.push([s, Math.min(s + chain.maxRange - 1, to)]);
  const out = new Array(chunks.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, chunks.length) }, async () => {
    while (next < chunks.length) {
      const i = next++;
      out[i] = await getLogsRange(rpc, chain, chunks[i][0], chunks[i][1], log);
    }
  }));
  return out.flat();
}

function ensureBounty(st, id) {
  return (st.bounties[id] ??= { on: Number(id), issuer: null, title: null, amount: '0', createdAt: null, joins: [], withdrawals: [], cancelled: null, accepted: null, voting: null, pre: true });
}

export async function indexChain(chain, dataDir, log = console.log) {
  const rpc = makeRpc(chain.rpcs);
  const st = loadState(dataDir, chain);
  st.defaultBountyOffset = chain.bountyOffset;
  st.defaultClaimOffset = chain.claimOffset;
  const head = await blockNumber(rpc);
  if (!st.fromBlock) {
    // v3 is the only poidh contract live in 2026 (v2 was retired after the Dec 2025 exploit).
    st.fromBlock = chain.deployBlock || (await blockAtOrAfter(rpc, YEAR_START));
    log(`  ${chain.slug}: first 2026 block = ${st.fromBlock}`);
  }
  const WINDOW = chain.maxRange * (chain.concurrency || 4) * 25;
  while ((st.toBlock ? st.toBlock + 1 : st.fromBlock) <= head) {
    const from = st.toBlock ? st.toBlock + 1 : st.fromBlock;
    const to = Math.min(head, from + WINDOW - 1);
    const t0 = Date.now();
    const logs = await getLogsChunked(rpc, chain, from, to, log);
    await applyLogs(st, rpc, logs);
    st.toBlock = to;
    st.updatedAt = Math.floor(Date.now() / 1000);
    save(dataDir, st);
    log(`  ${chain.slug}: ${logs.length} logs in ${from}..${to} (${((Date.now() - t0) / 1000).toFixed(1)}s), head ${head}`);
  }
  if (!st.offsets || st.offsets.claim == null) st.offsets = await calibrateOffsets(st, log).catch((e) => { log(`  ${chain.slug}: offset calibration failed: ${e.message}`); return st.offsets; });
  save(dataDir, st);
  return st;
}

async function applyLogs(st, rpc, logs) {

  // block timestamps for events that don't carry one
  const needTs = new Set();
  const decoded = [];
  for (const l of logs) {
    let ev;
    try { ev = decodeEventLog({ abi: V3_ABI, data: l.data, topics: l.topics }); } catch { continue; }
    const bn = Number(BigInt(l.blockNumber));
    decoded.push({ ev, bn, tx: l.transactionHash, li: Number(BigInt(l.logIndex)) });
    if (!['BountyCreated', 'ClaimCreated'].includes(ev.eventName)) needTs.add(bn);
  }
  const todo = [...needTs].filter((b) => !st.blockTs[b]);
  for (let i = 0; i < todo.length; i += 6) {
    await Promise.all(todo.slice(i, i + 6).map(async (b) => { st.blockTs[b] = await blockTs(rpc, b); }));
  }
  decoded.sort((a, b) => a.bn - b.bn || a.li - b.li);

  for (const { ev, bn, tx } of decoded) {
    const a = ev.args;
    const ts = st.blockTs[bn];
    switch (ev.eventName) {
      case 'BountyCreated': {
        const b = ensureBounty(st, String(a.id));
        Object.assign(b, { issuer: lc(a.issuer), title: clip(a.title, 140), desc: clip(a.description, 220), amount: a.amount.toString(), open: a.isOpenBounty, createdAt: Number(a.createdAt), block: bn, tx, pre: false });
        break;
      }
      case 'ClaimCreated': {
        st.claims[String(a.id)] = { on: Number(a.id), bounty: Number(a.bountyId), issuer: lc(a.issuer), title: clip(a.title, 120), img: a.imageUri && a.imageUri.length < 300 ? a.imageUri : null, createdAt: Number(a.createdAt), tx };
        ensureBounty(st, String(a.bountyId));
        break;
      }
      case 'BountyJoined': {
        const b = ensureBounty(st, String(a.bountyId));
        b.joins.push([lc(a.participant), a.amount.toString(), ts]);
        break;
      }
      case 'WithdrawFromOpenBounty': {
        const b = ensureBounty(st, String(a.bountyId));
        b.withdrawals.push([lc(a.participant), a.amount.toString(), ts]);
        break;
      }
      case 'BountyCancelled': {
        const b = ensureBounty(st, String(a.bountyId));
        b.cancelled = ts;
        break;
      }
      case 'ClaimAccepted': {
        const b = ensureBounty(st, String(a.bountyId));
        b.accepted = { claim: Number(a.claimId), claimIssuer: lc(a.claimIssuer), bountyAmount: a.bountyAmount.toString(), payout: a.payout.toString(), fee: a.fee.toString(), ts, tx };
        break;
      }
      case 'VotingStarted': {
        const b = ensureBounty(st, String(a.bountyId));
        b.voting = { claim: Number(a.claimId), startedAt: ts };
        break;
      }
      case 'VotingResolved': {
        const b = ensureBounty(st, String(a.bountyId));
        b.voting = { ...(b.voting || {}), claim: Number(a.claimId), resolvedAt: ts, passed: a.passed };
        break;
      }
      default:
        break;
    }
  }
}

// poidh.xyz numbers bounties/claims across contract versions, so the URL id differs from the onchain id.
// Learn the per-chain offset from poidh's own account JSON (which lists both ids) and check it is constant.
export async function calibrateOffsets(st, log = console.log) {
  const issuers = [...new Set(Object.values(st.bounties).filter((b) => b.issuer).sort((a, b) => b.createdAt - a.createdAt).map((b) => b.issuer))].slice(0, 3);
  const bo = new Map();
  const co = new Map();
  for (const addr of issuers) {
    const acc = await poidhJson(`/account/${addr}/data`);
    const bump = (m, diff) => { if (Number.isFinite(diff)) m.set(diff, (m.get(diff) || 0) + 1); };
    for (const b of acc?.bounties || []) if (b.chainId === st.chainId && b.protocolVersion === 'v3') bump(bo, b.bountyId - b.onChainId);
    for (const c of acc?.claims || []) if (c.chainId === st.chainId && c.bounty?.protocolVersion === 'v3') bump(co, c.claimId - c.onChainId);
    if (bo.size && co.size) break;
  }
  const top = (m) => [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const off = { bounty: top(bo) ?? st.defaultBountyOffset ?? null, claim: top(co) ?? st.defaultClaimOffset ?? null, samples: { bounty: Object.fromEntries(bo), claim: Object.fromEntries(co) } };
  if (bo.size > 1 || co.size > 1) log(`  ${st.chain}: WARNING conflicting offset samples, using majority`);
  log(`  ${st.chain}: offsets ${JSON.stringify(off)}`);
  return off;
}

export const inYear = (ts) => ts >= YEAR_START && ts < YEAR_END;
