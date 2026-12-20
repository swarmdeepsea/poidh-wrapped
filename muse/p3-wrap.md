You are writing production code for "poidh Wrapped 2026" in this repo (Node 22, ESM .mjs, no TypeScript, no build step). The shell is NOT available to you: write files only, and be careful the code is correct without running it. I will run and test it.

Read first: lib/config.mjs, lib/indexer.mjs (data shape it writes), lib/poidh.mjs, muse/RESEARCH-endpoints.md (account /data JSON fields; sections 1b, 2, 3, 4) and muse/RESEARCH-contracts.md section 3 (fee).

## Task: write lib/wrap.mjs exporting two pure functions (no network, no fs):

### 1. `buildWrap({ address, ens = null, account = null, states })`
- `address`: lowercase 0x address. `ens`: string or null.
- `account`: parsed JSON of https://poidh.xyz/account/<address>/data, or null if unavailable.
- `states`: `{ base, arbitrum, mainnet }` — each is the object lib/indexer.mjs writes (`chain`, `chainId`, `offsets:{bounty, claim}`, `bounties:{[onchainId]: {on, issuer, title, desc, amount (wei string, initial funding), open, createdAt (unix s), joins:[[addr, weiStr, ts]], withdrawals:[[addr, weiStr, ts]], cancelled: ts|null, accepted: {claim (onchain claim id), claimIssuer, bountyAmount, payout, fee (wei strings), ts, tx} | null, voting, pre }}`, `claims:{[onchainClaimId]: {on, bounty (onchain bounty id), issuer, title, img (proof URI or null), createdAt, tx}}`). Any state may be missing/null — handle it.
- poidh.xyz URL ids: bounty web id = onchain id + `offsets.bounty` (fall back to the per-chain constants base 986, arbitrum 180, mainnet 0 if null). Claim web id = onchain claim id + `offsets.claim` if non-null; when null, use account data's claimId where we can match by (chainId, onChainId); otherwise link to the bounty page only.
- Year window: 2026 UTC = [1767225600, 1798761600). Only chains mainnet(1), arbitrum(42161), base(8453); ignore degen / currency != eth.

Data sourcing rule (document it in a top-of-file comment):
- The onchain index is the ledger: amounts in wei via BigInt, timestamps, payouts (net of the 2.5% fee, `accepted.payout`), contributions (`joins` minus `withdrawals`, by this address).
- The poidh account JSON is the official per-wallet view: use it for profile (name, farcasterHandle, twitterHandle, pfpUrl), claim/bounty statuses and labels, proof image URIs (`claims[].proofUri`), and as a second source: any 2026 bounty or claim present in the account JSON but missing from the index must still be counted (use its fields; amounts from `bounty.amount`/`relationship.contributionAmount` wei strings). Dedupe by (chainId, web id). Add `crossCheck: { source: 'onchain+poidh' | 'onchain' | 'poidh', mismatches: [strings] }` noting count differences between the two sources for 2026 created bounties and submitted claims.

Definitions (2026 only):
- created: bounties where issuer == address and createdAt in 2026. eth for created = the issuer's own funding = `amount` (initial) plus the issuer's own later joins minus withdrawals. Exclude cancelled bounties from ETH totals but still list them with status 'cancelled'.
- funded: bounties NOT issued by the address where the address has a BountyJoined in 2026; contribution = sum joins − sum withdrawals by the address (clamp ≥0; if a bounty was cancelled, count 0 ETH but keep it listed as 'refunded').
- eth.contributed = created eth + funded eth (Number ETH, from wei / 1e18).
- claims.submitted: claims by address with createdAt in 2026. claims.won: those whose bounty `accepted.claim` == that claim's onchain id (or account claimStatus 'won'). claims.pending / notSelected counts.
- eth.earned = sum of `accepted.payout` (net) for won claims accepted in 2026; also `eth.earnedGross` = sum of bountyAmount. Note in a comment that poidh.xyz profile totals show gross.
- Each list item must have a `url` to poidh.xyz: `https://poidh.xyz/<chainSlug>/bounty/<webId>` (claims: bounty url + `?claim=<claimWebId>` is NOT a real route — just use the bounty URL and also return `claimId`).
- Item shapes: bounty item `{ chain, id (web), on, title, amountEth (pot: amount + all joins − withdrawals, or accepted.bountyAmount if accepted), myEth, createdAt, status: 'open'|'won'|'cancelled'|'voting', winner (address|null), claims (count of claims on it), url }`; claim item `{ chain, claimId (web or null), on, bountyId (web), bountyTitle, title, img, createdAt, status: 'won'|'pending'|'not_selected'|'bounty_cancelled', payoutEth, acceptedAt, url }`.

Fun stats object `fun` (each may be null when not applicable):
- `biggestBounty`: the largest pot among bounties they created or funded (item + role).
- `biggestWin`: largest payout claim.
- `busiestMonth`: `{ month: 0-11, name: 'March', count }` over all their 2026 actions (create, join, claim, win). Also return `months`: array of 12 counts.
- `fastestAccept`: smallest (accepted.ts − claim.createdAt) for claims they won → `{ seconds, human: '3h 12m', item }`; and `fastestPayout` as a creator: smallest time from claim creation to their acceptance on a bounty they issued.
- `favouriteChain`: chain with most actions `{ chain, name, count, share }`.
- `streak`: longest run of consecutive ISO weeks with ≥1 action `{ weeks, from, to }`.
- `winStreak`: longest run of consecutive wins among their resolved claims ordered by createdAt (resolved = won or not_selected).
- `favouriteKind`: categorise bounty titles they touched (created, funded, claimed) with a keyword map into ~10 kinds: 'IRL photo', 'Art & design', 'Build & code', 'Food & drink', 'Pets & nature', 'Fitness & outdoors', 'Music & video', 'Memes & social', 'Onchain & crypto', 'Writing & ideas', fallback 'Wildcard'. Return `{ kind, emoji, count, breakdown: [{kind, count}] }`.
- `bestProof`: the proof image to feature: their winning claim with the biggest payout that has an http(s) or ipfs image URI; else their most recent claim with an image. Normalise `ipfs://CID` to `https://ipfs.io/ipfs/CID`. `{ img, title, bountyTitle, url }`.
- `personality`: pick ONE archetype with `{ key, name, blurb }` using clear, documented thresholds, e.g. The Patron (funded others more than created), The Ringleader (created ≥3), The Sharpshooter (win rate ≥50% with ≥2 wins), The Grinder (≥8 claims), The Whale (contributed ≥0.1 ETH), The Chain Hopper (≥2 chains active), The All-Rounder (created and won), The First Timer (1–2 actions), Quiet Year (no actions). Witty one-line blurbs in poidh's playful "pics or it didn't happen" voice, no emoji spam.

Top-level return:
```
{ address, ens, year: 2026, generatedAt, profile:{name, farcaster, twitter, pfp}, quiet:boolean (no 2026 actions at all),
  created:{count, eth, items}, funded:{count, eth, items}, claims:{submitted, won, pending, notSelected, items},
  eth:{contributed, earned, earnedGross}, chains:{base:{actions}, arbitrum:{...}, mainnet:{...}}, months, fun, crossCheck }
```
Sort items newest first. Keep numbers as JS numbers in ETH (computed from BigInt wei then divided), rounded to 6 decimals.

### 2. `buildAll(states)` — the all-poidh 2026 wrap:
`{ year, generatedAt, totals:{bounties, claims, accepted, cancelled, ethPosted (sum of pots incl. joins), ethPaid (sum payouts net), fees, wallets (unique addresses that created, joined or claimed), creators, claimers}, perChain:{[slug]:{bounties, claims, accepted, ethPosted, ethPaid}}, months:[12 bounty-created counts], topCreators:[{address, count, eth}] (top 10 by count then eth), topClaimers:[{address, wins, claims, earned}] (top 10 by wins then earned), topFunders:[{address, eth, bounties}] (top 10 by ETH put into bounties incl. own creations), biggestBounty:{item}, fastestAccept:{seconds, human, item}, busiestDay:{date:'YYYY-MM-DD', count}, kinds (favouriteKind breakdown over all titles) }`.
Bounty items in buildAll use the same bounty item shape with urls.

Also export small helpers used by the UI/OG: `fmtEth(n)`, `humanDuration(seconds)`, `KINDS` (kind → emoji), and `categorise(title)`.

Code quality: small focused functions, JSDoc on exports, no dependencies other than lib/config.mjs. Defensive against missing fields. When done, write a short muse/NOTES-wrap.md describing any assumptions.
