# How poidh Wrapped 2026 counts

Everything here is reproducible: `npm run index` rebuilds `data/<chain>.json` from public RPCs, and `npm run check` compares a sample against poidh.xyz.

## Sources

There are two sources, and the app uses both.

1. **Onchain events (the ledger).** PoidhV3 is the only poidh contract that was live in 2026. v2 was retired after the December 2025 exploit, so v2 had no 2026 activity.

   | Chain | PoidhV3 core | First block indexed | poidh.xyz id offset |
   |---|---|---|---|
   | Base (8453) | `0x5555fa783936c260f77385b4e153b9725fef1719` | 41026079 (deploy, 2026-01-19) | bounty +986, claim +5316 |
   | Arbitrum (42161) | `0x5555fa783936c260f77385b4e153b9725fef1719` | first block of 2026 (416593974) | bounty +180, claim +434 |
   | Ethereum (1) | `0xE731dFadBFf20542E10D09D26Fc71445C70d4232` | 25088349 (deploy, 2026-05-13) | bounty +0, claim +0 |

   Addresses come from poidh-app `src/utils/config.ts`. The bounty offsets are poidh-app's `*_LAST_PRE_V3_BOUNTY` constants: poidh.xyz kept numbering bounties after v2, but the v3 contract started again from 0. The claim offsets are learned by the indexer from poidh's own account JSON, which lists both ids: it takes the majority sample, warns on conflicting samples, and falls back to the verified per-chain constants in `lib/config.mjs` when no sample is available. The wrap builders use the same fallback.

   The indexer reads these events with chunked `eth_getLogs`. It uses the **deployed** ABI, which differs from the `PoidhV3.sol` snapshot in poidh-v3 (most events have an extra `round`, `BountyCreated` has `isOpenBounty` and `ClaimCreated` has `imageUri`):
   `BountyCreated`, `ClaimCreated`, `ClaimAccepted` (with `bountyAmount`, `payout`, `fee`), `BountyJoined`, `WithdrawFromOpenBounty`, `BountyCancelled`, `VotingStarted`, `VotingResolved`, `RefundClaimed`.
   It fetches block timestamps for events that don't carry one (joins, withdrawals, acceptances, cancellations).

   RPCs: Base uses `base.gateway.tenderly.co` (10k-block ranges), Arbitrum uses `arb1.arbitrum.io/rpc` (100k), Ethereum uses `rpc.mevblocker.io` (10k). Each run saves a checkpoint after every window and picks up from the last indexed block. The server repeats the run on startup and every hour.

2. **poidh.xyz public JSON (the official view).**
   - `https://poidh.xyz/account/<address>/data` is fetched server-side for each wrap and cached for 10 minutes. It provides the profile (Farcaster/X handle, pfp), claim statuses and proof image URIs. It is also a second source: a 2026 bounty or claim that appears there but not in the index still gets counted. Each wrap reports `crossCheck` (source and any count differences).
   - `https://poidh.xyz/<chain>/bounty/<id>/data` is fetched once per 2026 bounty, and refreshed for open bounties. It records which claims poidh.xyz actually shows. poidh hides banned and spam claims, and we hide the same ones, so claim counts match the site. A winning claim is never hidden.
   - Requests are serialised with at least 700 ms between them and back off on 429.

## Definitions (calendar year 2026 UTC: `1767225600 <= t < 1798761600`)

| Stat | How it is derived |
|---|---|
| Bounties created | `BountyCreated` where `issuer` = wallet and `createdAt` is in 2026. |
| ETH put up (created) | Initial `amount`, plus the issuer's own later `BountyJoined`, minus their `WithdrawFromOpenBounty`. Cancelled bounties are listed but count 0 ETH (refunded). |
| Bounties funded | Open bounties issued by someone else where the wallet has a 2026 `BountyJoined`. Contribution = joins − withdrawals, clamped at 0. Cancelled bounties are listed as refunded. |
| ETH contributed | ETH put up on created bounties + ETH contributed to others' bounties. |
| Claims submitted | `ClaimCreated` by the wallet in 2026, minus claims poidh.xyz hides. Claims on bounties that were later cancelled stay in this count and are also reported separately as `bountyCancelled`, so won + pending + not selected + bounty-cancelled = submitted. |
| Claims won | Among the claims submitted in 2026, those whose bounty's `ClaimAccepted.claimId` is that claim (also covers wins by vote, and account-only wins poidh.xyz marks won). ETH earned below is bucketed by acceptance year instead, so a cross-year win can appear in one and not the other; the all-poidh top claimers also count wins by acceptance year. |
| ETH earned | Sum of `ClaimAccepted.payout` to the wallet for acceptances in 2026. This is **net** of poidh's 2.5% fee (`fee = amount * 250 / 10000`). poidh.xyz profile totals show the gross pot, which is also returned as `eth.earnedGross`. |
| Biggest bounty | Largest pot among bounties the wallet created or funded, excluding cancelled/refunded ones. The pot is the accepted `bountyAmount`, or else initial + joins − withdrawals. |
| Busiest month / streak | Every action counts: create, join, claim, win. Months are bucketed in UTC. The streak is the longest run of consecutive ISO weeks with at least one action. |
| Fastest acceptance | Smallest `ClaimAccepted` block time − claim `createdAt` among the wallet's wins. |
| Longest win streak | Consecutive wins among the wallet's resolved claims (won or not selected), ordered by submission time. |
| Favourite chain | The chain with the most actions. |
| Favourite kind | Bounty titles the wallet touched, sorted into ~10 kinds with a keyword map (`categorise()` in `lib/wrap.mjs`). |
| Best proof | The proof image of the wallet's biggest win, or else its most recent claim image. Taken from `ClaimCreated.imageUri` or poidh's `proofUri`. |
| poidh personality | One archetype picked by documented thresholds in `pickPersonality()` (`lib/wrap.mjs`). |
| All-poidh totals | The same rules over every wallet. ETH posted = sum of 2026 bounty pots, excluding cancelled bounties (they were refunded; on Ethereum three cancelled 3 ETH bounties would otherwise inflate the total). ETH paid = sum of net payouts. Wallets = unique creators, joiners and claimers. The all-poidh months chart counts bounties created per month, and top funders count only bounties with a net 2026 stake still in (cancelled bounties excluded), so a top funder's bounty count can be lower than created + funded in that wallet's own wrap while the ETH agrees. |

## Shared definitions (one meaning everywhere)

- **Bounties backed**: bounties the wallet still has ETH in, whether created or funded, with cancelled and refunded ones excluded. The same number appears on the share card, the wrap and the /all top-funders list.
- **Headline stat / role**: each wrap has one dominant role, which decides the stat that the cover slide, share card and share text all lead with.
  - **claimer**: wins and ETH earned (net)
  - **creator**: bounties posted and ETH put up
  - **funder**: ETH backed and bounties backed
- **Percentile**: "Top X% of N wallets" ranks the wallet's 2026 activity against every wallet in the index. N is currently 1,657. Activity is creates + joins + claims + wins, the same action set as the wrap.
- **Claim counts**: claims visible on poidh.xyz. Wraps and /all both use the onchain index with poidh's hidden-claim filter. A wrap also merges the wallet's live poidh account JSON, so it can briefly be ahead of /all by claims made since the last hourly refresh.
- **Version seam**: poidh's account JSON labels the first v3 bounties (Base #986, Arbitrum #180, onchain id 0) as "v2". We go by the id seam, not the label: v2 means web id < 986 on Base or < 180 on Arbitrum. No real v2 activity happened in 2026.

## Verification

`npm run check` takes 4 bounties per chain (biggest pot, a multi-contributor open bounty, a recently accepted bounty, and the newest) and compares the index with poidh.xyz `/data`. It checks onChainId, issuer, createdAt, pot, visible claim count and winning claim id. See PROGRESS.md for the latest run.

## Known caveats

- poidh.xyz's own totals (profile `totals.eth`) are gross, all-time and come from poidh's offchain indexer. Ours are net payouts for 2026 only, so they will differ by design.
- Hidden-claim filtering depends on the `/data` snapshot. A claim banned after the last refresh still counts until the next hourly pass.
- Withdrawals from open bounties and cancellations are handled. ETH sitting in a winner's `pendingWithdrawals` counts as earned when the claim is accepted, not when it is withdrawn.
- Degen Chain (retired) is out of scope.
- ENS is resolved server-side against Ethereum mainnet (forward lookup for names, reverse lookup to show a name for an address).
