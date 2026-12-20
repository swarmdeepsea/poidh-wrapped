# NOTES — lib/wrap.mjs assumptions

Short list of judgement calls made where the spec or the live data left a gap.
The sourcing rule itself is the comment at the top of `lib/wrap.mjs`.

## Shapes I had to pin down

- `fun.biggestBounty` is `{ item, role }` and `buildAll.biggestBounty` is `{ item }`
  (paralleling `fastestAccept: { seconds, human, item }`). `biggestWin` is the claim
  item itself. `fastestPayout` uses the same `{ seconds, human, item }` shape as
  `fastestAccept`, with the *bounty* item (creator side) instead of a claim item.
- `fun.winStreak` is a plain number (null when there are no resolved claims, 0 when
  resolved claims exist but none were won).
- `fun.streak` is `{ weeks, from, to }` with `from`/`to` as `YYYY-MM-DD` (the Monday
  of the first week through the Sunday of the last), all UTC.
- `favouriteChain.share` is a 0–1 fraction rounded to 4 decimals. Ties in
  `favouriteChain`, `busiestMonth`, and `busiestDay` go to the earliest candidate in
  base → arbitrum → mainnet / calendar order.
- `buildAll.kinds` is the breakdown array itself (`[{ kind, count }]` sorted by count
  desc), over titles of bounties created in 2026.
- `generatedAt` is unix seconds, matching the indexer's `updatedAt`.

## Money rules

- Cancelled bounties: created items keep status `'cancelled'`, funded items keep
  status `'refunded'` (per the funded clause, even though it extends the item status
  enum), and both show `myEth: 0` since the funds were refunded; the historical pot
  is still in `amountEth`. Counts (`created.count`, `funded.count`) include cancelled
  bounties; ETH totals exclude them.
- A funded bounty the wallet joined and fully withdrew from is still listed with
  `myEth: 0`.
- `eth.earned` sums onchain `accepted.payout` (net of the 2.5% fee) for wins whose
  **acceptance** falls in 2026, whoever submitted the claim whenever — so a claim
  from before the indexed window still earns. `claims.won`, by contrast, counts won
  claims among claims **submitted** in 2026. The two sets can differ at the edges.
- Account-only wins (no onchain acceptance record) get an estimated payout
  `pot − pot×250/10000` from the account pot when one is known; with no known pot
  they count as wins with `payoutEth: 0`. Their `acceptedAt` is null and they add no
  "win" action to months/streaks (no acceptance timestamp exists in the account JSON).
- For account-only created/funded entries the wallet's stake is
  `relationship.contributionAmount`, falling back to the whole pot for creators.
  Account `bounties[].amount` is treated as the pot (per the endpoint research), not
  initial funding. Where an onchain stub (pre-2026 bounty referenced by a 2026 claim)
  carries zero funding, the account pot/contribution wins.
- `buildAll.totals.ethPosted` includes cancelled bounties' pots (posted, then
  refunded). `topFunders` excludes cancelled bounties and counts a creator's stake
  only on their 2026-created bounties, plus anyone's 2026 joins minus 2026
  withdrawals per bounty, clamped at 0. `topCreators.eth` is the creator's own
  funding (initial + own joins − withdrawals, cancelled excluded). `topClaimers`
  wins/earned come from acceptances in 2026; its `claims` counts claims submitted
  in 2026.

## Actions, claims, misc

- "Actions" (months, chains, streaks, quiet, personality) are: one `create` per
  created bounty, one `join` per BountyJoined by the wallet in 2026 (including
  top-ups of its own bounties), one `claim` per submitted claim, and one `win` per
  acceptance in 2026 naming the wallet. A creator accepting someone else's claim is
  not an action (it only feeds `fastestPayout`). Account-only funded entries have no
  join timestamp, so their join action is approximated by the bounty's creation time.
- Claim items on cancelled bounties get status `'bounty_cancelled'` and are counted
  in `claims.submitted` but in neither `pending` nor `notSelected`. A claim is
  `'won'` if either the index or the account JSON says so; `'not_selected'` covers
  losing to another accepted claim.
- Account spellings `bounty_canceled`/`canceled` are normalised to the spec's
  `bounty_cancelled`/`cancelled`. Account rows are filtered by chainId/chain and
  `currency: 'eth'`; bounties are matched by `bountyId` (or `id`) + `onChainId`,
  claims by (chainId, onChainId), and a claim's bounty id is sniffed from the nested
  `bounty` (`bountyId`/`id`/`onChainId`, else parsed out of its `url`).
- Claim web ids are only derived from a single global `offsets.claim` or an explicit
  account (chainId, onChainId) → claimId match — never inferred by majority vote the
  way the indexer's own calibration does — so buildAll claimIds stay null wherever
  `offsets.claim` is null.
- `profile.name` falls back to the ENS name when the account JSON has none.
- `categorise` checks specific themes before generic ones (so "photo of a dog" is
  Pets & nature, not IRL photo), uses whole-token or stem matching, and empty titles
  are excluded from kind counts rather than dumped into Wildcard.
- `bestProof` accepts any http(s)/ipfs proof URI (some are metadata JSON, not raw
  images — a pure function can't resolve them) and normalises `ipfs://` via
  `ipfs.io`. The same normalisation is applied to claim `img` fields.
- `buildWrap`'s `states` keys and `buildAll` chains are fixed to
  base/arbitrum/mainnet; malformed pieces (missing maps, string timestamps/wei,
  null fields) are coerced defensively — bad wei parses as 0, bad timestamps as
  null (and therefore outside 2026).
- Personality thresholds and their precedence are documented in a comment above
  `pickPersonality`. Two deviations from the example list: win rate uses resolved
  claims (won / won+not-selected) as the denominator, and an active wallet matching
  nothing else is "The Contender" instead of forcing a near-miss archetype.
