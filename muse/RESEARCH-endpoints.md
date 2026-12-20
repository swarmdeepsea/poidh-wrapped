# poidh Wrapped 2026 — RESEARCH: public data endpoints

Researched 2026-12-20 (live fetches; bounty maxima are as of that day and will grow).
Primary live examples cited inline as `[E#]`:

- [E1] `https://poidh.xyz/skill.md` (agent skill, 84,131 B)
- [E2] `https://docs.poidh.xyz/` + `/developers/building-on-poidh.html`, `/using-poidh/getting-paid.html`, `/contracts/api.html`
- [E3] `https://poidh.xyz/base/bounty/1592/data` (the Wrapped bounty; in-progress, joined/open)
- [E4] `https://poidh.xyz/account/0x4123282cf01ff00d31ce2834863dd266a2fe6806/data` (geesmike)
- [E5] `https://poidh.xyz/base/bounty/987/data` (completed, solo-accepted), `.../base/bounty/986/data`, `.../base/bounty/985/data`
- [E6] `https://poidh.xyz/mainnet/bounty/3/data` (completed via vote), `.../mainnet/bounty/0/data`, `.../mainnet/bounty/56/data`
- [E7] `https://poidh.xyz/base/bounty/664/data` (v2, completed via vote), `.../arbitrum/bounty/180/data`, `.../arbitrum/bounty/179/data`, `.../arbitrum/bounty/350/data` (canceled)
- [E8] `https://poidh.xyz/bounties/data?limit=5|100|500`, `?limit=2&cursor=1797700068`
- [E9] `https://indexer.poidh.xyz/openapi/doc` (OpenAPI 3.0.3), `https://indexer.poidh.xyz/swagger`
- [E10] `https://indexer.poidh.xyz/api/v1/...` (bounties, claims, participations, transactions, users, leaderboard)
- [E11] `https://poidh.xyz/account/0x0000000000000000000000000000000000000000/data` (empty wallet), `.../account/0x25f1c570e1d7db11f1ef7507d5ea455c51d89e66/data`
- [C1] local contract source `ref/poidh-v3-src/PoidhV3.sol`

## 0. Endpoint inventory (all read-only, no auth seen)

| Endpoint | What | Pagination / limits | Usable to enumerate all bounties? |
|---|---|---|---|
| `GET https://poidh.xyz/{chain}/bounty/{id}/data` chain ∈ `mainnet,arbitrum,base` | One bounty + claims + comments | n/a | Only by brute-forcing ids (see §6 ranges; feasible: 2,033 ids total) |
| `GET https://poidh.xyz/account/{address}/data` | One wallet: profile, totals, bounties, claims, NFTs, comments, related users | none (all history) | Per-wallet Wrapped in **one request** |
| `GET https://poidh.xyz/bounties/data` [E8] | Recent **open** (`inProgress:true`) bounties, newest first, all chains mixed. Body `{items:[...], nextCursor}` | `limit` default 20, observed cap 100 (`limit=500` returned byte-identical 181,945 B to `limit=100`); `cursor=<createdAt>` pages backwards (verified: `cursor=1797700068` → next items); `offset` and `chainId` are **ignored** (verified) | **No** — completed/canceled bounties excluded; no chain filter |
| `GET https://indexer.poidh.xyz/api/v1/bounties` [E9][E10] | List/filter all bounties (incl. completed/canceled/v2). Filters (AND): `chainId,id,onChainId,issuer,inProgress,isJoinedBounty,isCanceled,isMultiplayer,isVoting` | `limit` default 50, max 100 (`limit=101` → HTTP 400); `offset` ≥0. Order observed: `id` ascending | **Yes — cheapest full enumeration** (17+4+1 pages, §6) |
| `GET /api/v1/bounties/{chainId}/{bountyId}` (indexer) | One bounty + relations. `bountyId` = frontend `id`. `include=issuer,claims,participants,votes,transactions` (all by default; `?include=` = none, verified) | n/a | — |
| `GET /api/v1/claims`, `/api/v1/claims/{chainId}/{claimId}` (indexer) | Claims; filters `chainId,id,onChainId,bountyId,issuer,owner,isAccepted,isVoting`; detail `include=bounty,issuer,owner` | limit ≤100, offset | For claim-side enumeration |
| `GET /api/v1/participations` (indexer) | Per-participant contributions; filters `chainId,bountyId,userAddress` | limit ≤100, offset | **Yes — the contribution source** (§2) |
| `GET /api/v1/transactions` (indexer) | Indexed tx log; filters `chainId,bountyId,claimId,index,address,tx,action` | limit ≤100, offset | For timestamps (claim/accept times, §3) |
| `GET /api/v1/votes` (indexer) | Vote tallies per round; filters `chainId,bountyId,claimId,round` | limit ≤100, offset | — |
| `GET /api/v1/users`, `/api/v1/users/{address}` (indexer) | User + `withdrawalAmount{Degen,Base,Arbitrum,Mainnet}`; detail `include=bounties,issuedClaims,ownedClaims,participations,transactions,leaderboard`, optional `chainId` restricts relations | limit ≤100, offset | Wallet discovery |
| `GET /api/v1/leaderboard` (indexer) | `{address,chainId,earned,paid,nfts}`; filters `chainId,address` | limit ≤100, offset | Population/denominator discovery |
| MCP `https://poidh.xyz/api/mcp` [E1] | Tools incl. `find_bounties` (open bounties / text search over all), `get_bounty`, `get_account`, `get_leaderboard` | UNVERIFIED (not called; needs MCP client) | Possibly; indexer is simpler |
| `https://poidh.xyz/feed`, `https://poidh.xyz/analytics` | HTML pages [E1, bounty 1619 text] | — | No JSON variant verified |
| `https://poidh.xyz/api/bounty-drafts/recent`, `https://poidh.xyz/d/{CID}/data` [E1] | Unfunded offchain drafts | — | Not bounties; ignore |
| Onchain v3 contracts [E1][C1] | `bountyCounter()` + `bounties(id)`, `claimCounter()` + `claims(id)`, index arrays | `getBounties/getClaimsByBountyId/getBountiesByUser/getClaimsByUser(offset)` pagination is **broken onchain** (always newest 10, zero-padded) [E1] | Authoritative fallback (§8) |

Indexer accuracy: "≈99.9% historically accurate", offchain derived [E1][E2]. `/data` endpoints are frontend conveniences over the same indexed data [E1].

## 1a. Bounty `/data` JSON — every field

Example perfect small payloads: [E5] 986 (1,950 B), [E7] 350 (2,318 B), [E6] 56 — full key sets below are from non-truncated responses.

| Field | Type (observed) | Meaning / units |
|---|---|---|
| `id` | int | **Frontend bounty id**, per chain (see §1c). Builds the URL |
| `onChainId` | int | Id in the governing contract (v2 or v3) on that chain |
| `chainId` | int | 1 mainnet, 42161 arbitrum, 8453 base |
| `title`, `description` | string | As posted (can be `""`, e.g. base 985 [E5]) |
| `amount` | **string, wei** (native token smallest unit) | Pot size. For completed/canceled bounties this is the **historical** pot — onchain `bounty.amount` is zeroed at acceptance [C1:776], yet completed 987 still reports `"1770000000000000"` [E5] |
| `issuer` | address string (lowercase hex) | Bounty creator |
| `createdAt` | **string, unix seconds** | Bounty creation. (Indexer & `/bounties/data` emit it as a **number** — parse both) |
| `inProgress` | bool | Not finalized |
| `isJoinedBounty` | bool | Someone other than issuer has contributed (correlates with `hasParticipants`; inferred from [E3][E5]) |
| `isCanceled` | bool | Canceled |
| `isMultiplayer` | bool | Open bounty type (others may join); `false` = solo. Note open-with-no-joiners: `isMultiplayer:true, isJoinedBounty:false` [E5] |
| `isVoting` | bool | A vote round exists/ existed? On completed-via-vote [E7] 664 still `true` — treat as "has voting", not "vote open now" (use `votingInProgress`) |
| `deadline` | int (unix s) \| null | **Voting deadline**, not a submission deadline: mainnet 3 [E6] `deadline - voteStartedAt = 172800` = 2 days = `votingPeriod` [C1:27]; same for 664 [E7]. `null` when no vote |
| `ban` | array | `[]` in every sample. Exact contents UNVERIFIED (claims list = non-banned claims [E1]) |
| `extra` | `{bountyId:int, chainId:int, album:string\|null}` | `bountyId` duplicates `id`; `album` also seen as `""` |
| `status` | string | `in_progress` \| `completed` \| `canceled` |
| `statusLabel` | string | `In progress` \| `Completed` \| `Canceled` (capitalised here; account JSON uses lowercase — §1b) |
| `statusEmoji` | string | 💰 / ✅ / ❌ |
| `acceptingClaims` | bool | Currently open for claims |
| `votingInProgress` | bool | Vote round started and unresolved (may stay `true` past deadline until someone resolves [E1]) |
| `voteResolved` | bool | Latest vote round resolved |
| `voteStartedAt` | string unix s \| null | When current/latest vote started |
| `voteResolution` | `{tx, action, timestamp}` \| null | `action:"voting resolved"`, `timestamp` **string unix s** [E6]. **Not always present when resolved**: v2 bounty 664 has `voteResolved:true, voteResolution:null` [E7]; solo-accepted bounties have `null` [E5] |
| `winningClaim` | object \| null | See below |
| `hasClaims`, `hasParticipants` | bool | `hasParticipants:false` for open bounties with issuer only → means non-issuer participants exist (inferred) |
| `priceUsd` | number (float) | USD value of `amount` at fetch time (volatile; 0.001 ETH → 1.54679). Do not persist as historical |
| `currency` | string | `"eth"` on the 3 live chains (§5) |
| `url` | string | `https://poidh.xyz/{chain}/bounty/{id}` |
| `skillUrl`, `docsUrl`, `githubUrl` | string | Constants |
| `claims[]` | array | See §3. Keys: `claimId, uri, isAccepted, issuerAddress, issuerName, farcasterHandle, twitterHandle, profileUrl, profileDataUrl, title, description` |
| `comments[]` | array | `[]` or comments. [E1]: author address/name/handles/profile URL, reply parent, timestamp, reaction counts. Exact key names UNVERIFIED (no non-empty sample captured in full) |

`winningClaim` (bounty `/data` form): `{claimId:int, title, description, uri, winner:{identity}}` — **no `onChainId`** here (account form has one, §1b).
Identity object (used everywhere): `{address, accountType:"user"\|"protocol_contract", isProtocolContract:bool, contractLabel:string|null, name:string|null, farcasterHandle, twitterHandle, pfpUrl, profileUrl, profileDataUrl}` — in `winningClaim.winner` the `accountType/isProtocolContract/contractLabel/pfpUrl` keys may be omitted [E5][E6]; for protocol contracts `profileUrl/profileDataUrl/pfpUrl` are `null` [E4 `currentOwner`].

**There is NO `participants` list, NO per-participant amounts, NO withdrawals, NO transactions in bounty `/data`** (verified: full payloads [E5][E6][E7]; `"participants":` absent from [E3] despite `hasParticipants:true`).

`/bounties/data` item = bounty fields minus `ban, extra, status*, acceptingClaims, voting*, vote*, winningClaim, currency, skill/docs/githubUrl, claims, comments`; `createdAt` is a number [E8].

Indexer `Bounty` schema [E9]: `{id, chainId, onChainId, createdAt(BigInteger: int|string), title, description, amount:string, issuer, inProgress, isJoinedBounty, isCanceled, isMultiplayer, isVoting, deadline:int|null}` — no status/USD/currency wrapper; derive status from flags.

## 1b. Account `/data` JSON — every field

Top-level keys (complete, from empty wallet [E11]): `address, profile, skillUrl, docsUrl, githubUrl, poidhScore, summary, totals, bounties[], claims[], nfts[], comments[], relatedUsers[]`. No withdrawal/pending-withdrawal field exists here (`"withdraw` absent from [E4]; onchain `pendingWithdrawals(address)` [C1:119] or indexer user `withdrawalAmount*` are the sources for that — indexer units UNVERIFIED, all-zero in samples).

| Field | Type | Meaning |
|---|---|---|
| `address` | string | Requested address (lowercased) |
| `profile` | identity object (§1a) | Resolved name/handles/pfp; all nullable |
| `poidhScore` | int | Reputation/activity score (0 for empty wallet) |
| `summary` | object of ints | `bounties, bountiesCreated, bountiesFunded, bountiesFundedButNotCreated, activeBounties, completedBounties, canceledBounties, claimsSubmitted, claimsWon, claimsPending, claimsNotSelected, claimsOnCanceledBounties, nftsHeld, commentsAuthored, relatedUsers`. **All-time, all chains** (incl. pre-2026 and v2 in [E4]) |
| `totals.eth` / `totals.degen` | `{paid, earned, inContract}` each `{amountCrypto:number, amountUSD:number}` | **All-time floats in token units (ETH / DEGEN), not wei, not 2026-filtered.** Semantics verified in §4. Float artifacts occur (`11.223353300000001` [E4]) — never use for Wrapped sums; recompute from wei strings |
| `bounties[]` | array | Bounties this wallet created **or funded** (full description included). Per item below |
| `claims[]` | array | Claims this wallet submitted. Per item §3 |
| `nfts[]` | array | Claim NFTs currently held (**not** a complete ownership history [E1]). Exact subkeys UNVERIFIED; indexer equivalent = claims where `owner=` wallet (`ownedClaims`) [E10]. Use `summary.nftsHeld` for count |
| `comments[]` | array | Public non-deleted comments authored; [E1] lists body, timestamp, reply parent/target, up/down counts, related bounty. Exact subkeys UNVERIFIED |
| `relatedUsers[]` | array | Social-graph neighbours. [E1] lists subkeys `address,name,farcasterHandle,twitterHandle,pfpUrl,profileUrl,profileDataUrl,relationships,relatedBountyUrls` (documented, not independently parsed — UNVERIFIED against live JSON) |

`account.bounties[]` item [E4]: `{bountyId, onChainId, chainId, chain:"base"|..., currency:"eth"|..., networkStatus:"active"|"retired", protocolVersion:"v2"|"v3", liveProtocolSupported:bool, title, status, statusLabel (lowercase: "in progress"), statusEmoji, acceptingClaims, votingInProgress, voteResolved, voteStartedAt, voteResolution, inProgress, isCanceled, url, dataUrl, creator:{identity}, winningClaim:{claimId,onChainId,title,winner:{identity}}|null, description, amount:string-wei, amountFormatted:string, priceUsd:number, createdAt:string-unix-s, deadline:int|null, isMultiplayer, isJoinedBounty, album:string|null, relationship:{...}}`

- `amountFormatted` — **string** decimal in token units (`"10300000000000000"` → `"0.0103"`). Prefer `amount` + BigInt.
- `relationship` = `{createdByProfile:bool, fundedByProfile:bool, contributionAmount:string-wei, contributionAmountFormatted:string}` — this wallet's own stake in that bounty (§2).
- Trust `protocolVersion`/`liveProtocolSupported` here: [E4] correctly tags base 664 as `v2 / liveProtocolSupported:false` and 987+ as `v3`.

## 1c. `id` vs `onChainId` — read carefully

- **URL/`id` is a per-chain frontend sequence that concatenates v2 history + v3**: `frontendId = v3OnChainId + offset`, offset mainnet `0`, arbitrum `180`, base `986` [E1]. Evidence: base 1592 → `onChainId 606` (1592−986) [E3]; base 987 → 1, base 986 → 0 [E5]; arbitrum 350 → 170, 180 → 0 [E7]; mainnet `id == onChainId` (0, 3, 56) [E6].
- Frontend ids **below** the offset are v2 bounties whose `onChainId` is the **v2** contract id (base 664 → v2 664 [E7]; base 985 → 985 [E5]). Note: [E1] text says "≤ offset" is v2, but live data shows id == offset (986/180) is already v3 `onChainId 0` — the live boundary is `< offset` = v2.
- `id` is **unique per chain** (id 0/1/2 exist on all three chains [E10]) — key = `(chainId, id)`. `onChainId` is unique only per (chain, contract version): v2 id 176 and v3 id 176 are different bounties [E1]. Use `(chainId, id)` as the Wrapped primary key; keep `onChainId` + `protocolVersion` as attributes. Never pass a v2 `onChainId` to the v3 contract.
- The poidh.xyz URL is built from `id` (frontend): `https://poidh.xyz/{chainSlug}/bounty/{id}` = the `url` field [E3]. Claim deep-link form `.../bounty/{id}?claim={claimId}` appears in bounty text [E8 item 1619] — UNVERIFIED as a stable contract.
- Claim ids have the same split: `claimId` (frontend/indexer) vs `onChainId`, both present in account claims and indexer claims, **only `claimId` in bounty `/data` claims/winningClaim**. Observed v3 offsets: base 5316 (5320→4, 9205→3889 [E4]), arbitrum 434 (435→1 [E10]), mainnet 0 (14→14 [E10]); v2 claims `claimId == onChainId`. [E1] warns: never infer onchain claim id from an assumed offset for writes (read-only Wrapped only needs `claimId` for display/linking).

## 2. Contributions (open / multiplayer bounties)

- **Bounty `/data`: no participant list, no amounts, no withdrawals** — only `isJoinedBounty/isMultiplayer/hasParticipants` booleans (§1a).
- **Account `/data` `bounties[].relationship.contributionAmount`** (string wei) + `contributionAmountFormatted`: the *profile wallet's* current stake in each bounty it created/funded [E4: 1592 → `"4300000000000000"` of the `0.0103` pot].
- **Indexer `participations`** is the global source: `{userAddress, bountyId, chainId, amount:string-wei}`, filterable by bounty or user [E10]. For 1592 it returns 4 rows (0.001 + 0.0043 + 0.001 + 0.004 = 0.0103 ETH = pot) and for geesmike exactly his 4 `contributionAmount`s — i.e. rows are **current stakes that sum to the pot** (also embedded as `participants[]` in indexer bounty detail). Issuer is a participant too.
- Join/contribution events also appear in indexer `transactions` with human-formatted actions like `"+0.002 eth"` [E10 bounty 1189] — display strings, not a stable machine format; don't parse amounts from them.
- **Withdrawals of contributions** (participant exits an open bounty pre-completion; onchain `WithdrawFromOpenBounty` [C1:161]): no representation found in `/data` payloads. Whether indexer `participations.amount` decrements/disappears and which transaction `action` string denotes an exit: UNVERIFIED (treat participation rows as current state; contribution *history* requires onchain events `BountyJoined`/`WithdrawFromOpenBounty`).
- Cancelled open bounties: contributors reclaim individually onchain (`RefundClaimed`, pull payments [C1]). Whether participation rows persist after cancel: UNVERIFIED. For Wrapped, exclude canceled bounties' contributions from "ETH put in" (see §8) — but the row being present does not prove the money stayed in.

## 3. Claims: fields, statuses, winner, acceptance time

**Bounty `/data` `claims[]`** [E3][E5][E6]: `{claimId:int(frontend), uri:string, isAccepted:bool, issuerAddress, issuerName:string|null, farcasterHandle, twitterHandle, profileUrl, profileDataUrl, title, description}`.
- **No `createdAt`, no `onChainId`, no tx hash** on bounty-data claims. `uri` is the raw proof/metadata URI (may be `""`, IPFS gateway, JSON metadata, or direct media — not pre-resolved [E1]). Banned claims are excluded [E1].

**Account `/data` `claims[]`** [E4][E11]: `{claimId, onChainId, chainId, chain, title, description, proofUri, createdAt:string-unix-s, creationTx:hash, isAccepted:bool, claimStatus, currentOwner:{identity}, bounty:{compact bounty — same status/creator/winningClaim/url/dataUrl fields as §1b but no description/amount/relationship}}`.
- `createdAt` here is the **claim's** submission time — the field to bucket claims into 2026.
- `currentOwner` = current holder of the claim NFT; while a claim is escrowed this is the v3 core contract (`accountType:"protocol_contract"`) [E4]; after acceptance the NFT goes to the bounty issuer [C1:795] and may move on — it is **not** the winner signal.
- `claimStatus` observed live: `"won"`, `"pending"`, `"not_selected"` [E4][E11]. Documented also `"bounty_canceled"` [E1] (counted in `summary.claimsOnCanceledBounties`; no live sample captured — treat value list as `{won, pending, not_selected, bounty_canceled}` + UNVERIFIED others). `isAccepted:true` ⟺ `claimStatus:"won"` in all samples.

**Indexer `Claim`** [E9]: `{id, chainId, onChainId, title, description, url (=proof uri), issuer, isAccepted, isVoting, bountyId, owner}` — **no `createdAt`** in schema either. Claim creation times live in `transactions` (`action:"claim created"`, `timestamp` int, `claimId` set [E10]) or in account `/data`.

**Who won:** `bounty.winningClaim` (non-null ⇒ `{claimId, title, ..., winner.address}`), equivalently the one `claims[]` entry with `isAccepted:true`, or account-side `claimStatus:"won"`. All three agree in samples [E4][E5][E6].

**When was it accepted:** **there is no `acceptedAt` field anywhere** (verified absent from [E3][E4]).
- Voted bounties (v3): `voteResolution.timestamp` (string unix s) + `voteResolution.tx` — mainnet 3: `"1779741479"` [E6]. But v2 resolved bounties expose `voteResolution:null` [E7 664], and solo-accepted bounties (986/987 [E5]) have null vote fields entirely.
- Reliable universal source: indexer `transactions` rows `action:"claim accepted"` (`claimId:null`, join by `bountyId+chainId`) e.g. base 987 → `timestamp 1769044555` [E10]; `action:"voting resolved"` rows carry `claimId` (1189 → 1781202487, matching account `voteResolution.timestamp` [E4][E10]). Onchain equivalent: `ClaimAccepted` event [C1:143] block timestamp. Note `transaction.address` semantics for `"claim accepted"` are inconsistent across samples (issuer on 987, winner on v2 620 [E10]) — UNVERIFIED, don't rely on it.
- Consequence for Wrapped: "won in 2026" must be defined explicitly — claim `createdAt` in 2026 **or** acceptance timestamp in 2026 can differ (claims on pre-2026 bounties, long votes). Acceptance time requires 1 extra indexer query per completed bounty, or the event scan in §8.

## 4. ETH earned & the protocol fee

**Contract (v3, authoritative)** [C1]: `FEE_BPS = 250` (2.5%), `BPS_DENOM = 10_000` [PoidhV3.sol:17-18]. In `_acceptClaim` [PoidhV3.sol:770-790]:

```
fee    = (bountyAmount * 250) / 10_000      // integer division, truncates
payout = bountyAmount - fee                  // = pot * 97.5%, rounded up in winner's favour ≤1 wei
pendingWithdrawals[claimIssuer] += payout    // pull payment; winner calls withdraw()
pendingWithdrawals[treasury]    += fee
```
`bountyAmount` = full pot at acceptance (all contributions pooled); fee applies once, on acceptance only (not on joins/claims/refunds). Same 2.5% in docs [E2 getting-paid]. V2 source not read in this pass — v2 fee UNVERIFIED here.

**Account `totals.eth.earned` is GROSS (pre-fee)** — verified by arithmetic, twice:
- geesmike [E4]: `earned = 0.00727`. His 3 won bounties' pots: base 987 `0.00177` [E5] + (v2) 667 `0.0022` + (v2) 620 `0.0033` [E10] = **0.00727 exactly**. Net-of-fee would be 0.00708825 — not what's reported.
- lenonmc21 [E11]: `earned = 0.0011` = full pot of base 664 [E7].

Related `totals` semantics (same wallet [E4]):
- `paid = 0.0005` = his contribution to **completed** bounty 664 only (`"500000000000000"` [E10]). Contributions to canceled bounties: whether excluded/refunded in `paid` is UNVERIFIED (no such sample in his set).
- `inContract = 0.0073` = 0.001 (1405) + 0.002 (1507) + 0.0043 (1592) = contributions still locked in **active** bounties. Whether unwithdrawn winnings (`pendingWithdrawals`) also add in is UNVERIFIED (indexer shows his `withdrawalAmount*=0` [E10]).
- `totals` = indexer leaderboard rows summed by currency: base row `earned 0.00727, paid 0.0005` [E10] matches `totals.eth`; the Degen row `paid 50` matches `totals.degen.paid=50` (§5). All-time, float, both contract versions.

⇒ For Wrapped "ETH earned": sum won pots in wei (BigInt) for gross; for what winners actually can withdraw, `net = gross − Σ (potᵢ × 25 / 1000)` per-bounty integer formula above (label which one the UI shows). Don't read either figure from `totals`.

## 5. Chains & currencies

| chainId | Slug | Currency | Status | Notes |
|---|---|---|---|---|
| 1 | `mainnet` | `eth` | Live, v3 only (first bounty 2026 [E6]) | Core `0xE731dFadBFf20542E10D09D26Fc71445C70d4232` [E1] |
| 42161 | `arbitrum` | `eth` | Live, v2 (≤179) + v3 (≥180) | v3 core `0x5555Fa783936C260f77385b4E153B9725feF1719` [E1] |
| 8453 | `base` | `eth` | Live, v2 (≤985) + v3 (≥986) | v3 core `0x5555Fa78...1719` [E1] |
| 666666666 | (Degen Chain) | `degen` (DEGEN token amounts) | **Retired** [E1][E2] | Survives only in aggregates (see below) |

- Degen footprint today: **no** indexer bounties/claims under `chainId=666666666` (both return `[]` [E10]); `https://poidh.xyz/degen/bounty/1/data` → 404 (slug dead or id unknown — UNVERIFIED which). But leaderboard has Degen rows (e.g. `earned:203750` [E10]) and account `totals.degen` can be non-zero while the same account's `bounties[]/claims[]` contain **no** Degen records at all (geesmike: `totals.degen.paid=50`, NFT count on Degen = 1 in leaderboard, zero `666666666`/`currency:"degen"` records in his payload [E4][E10]) — UNVERIFIED inconsistency; presumably legacy leaderboard-only data.
- For Wrapped (mainnet/arbitrum/base only): filter `chainId ∈ {1, 42161, 8453}` everywhere and **ignore `totals.degen`**; guard against `currency != "eth"` rows appearing in account arrays rather than assuming absence. Account records mark retired data with `networkStatus:"retired"` / `liveProtocolSupported:false` [E1] (also used for v2).

## 6. Bounty id ranges (probed 2026-12-20)

Method: indexer list ordering/binary search on `offset` → exact boundaries confirmed on `/data` (200 vs 404). A missing id returns **HTTP 404** from `/data` (body not exposed by the fetch tool; indexer detail for a missing bounty also 404, list returns `[]`). Ids are contiguous from 0 in sampled ranges (`id == offset` in indexer list at every probe); that *every* individual id serves 200 on `/data` is UNVERIFIED (banned/removed ids could 404 — handle per-id 404s).

| Chain | First id (`createdAt`) | Last v2 id | **First 2026 id** (`createdAt` ≥ 1767225600) | **Max id** (max+1 → 404) | Bounties created in 2026 |
|---|---|---|---|---|---|
| mainnet | 0 (`"1778735771"` [E6]) | — (no v2) | **0** (1778735771) | **56** (57 → 404) [E6] | 57 (0–56) |
| arbitrum | 0 (1716912423 [E10]) | 179 (`"1765247253"` [E7]) | **180** (`"1768937835"`, v3 onChain 0 [E7]) | **350** (351 → 404) [E7] | 171 (180–350) |
| base | 0 (1716568737 [E10]) | 985 (`"1765247227"` [E5]) | **986** (`"1768930349"`, v3 onChain 0 [E5]) | **1624** (1625 → 404) | 639 (986–1624) |

- Why the 2026 boundary is exactly the v3 boundary on arb/base: ids are sequentially allocated per contract, so `createdAt` is non-decreasing in `onChainId`; last-v2 ids (985/179) are Dec 2025 and first-v3 ids (986/180) are Jan 2026, with no ids in between. Spot probes base 900/950/968 and arb 170/175 confirm monotonic approach [E10]. (Assumes no v2 bounty was created after that chain's last v2 id — true by construction of the frontend sequence; v2 was exploited/retired Dec 2025 [E1].)
- Totals **867 bounties created in 2026** (57+171+639) across the three chains as of the probe date; 2,033 bounties all-time (57+351+1625). New bounties append at the top daily — re-probe maxima at build time (higher ids may exist before year-end; also *claims/wins in 2026 on pre-2026 bounties* are a different set, §3).

## 7. Rate limiting, caching, sizes, errors

- **Rate limiting:** none encountered — ~70 fetches this session at interactive pace, zero 429/503. Any formal limit: UNVERIFIED (none documented in [E1][E2][E9] for GET reads; draft publication via MCP is rate-limited [E1]).
- **Caching headers:** UNVERIFIED — the fetch tool exposes only status, `Content-Type` (`application/json` for data endpoints; `text/markdown` for skill.md), byte count, and `Cache: miss` (its own cache). No `Cache-Control`/`ETag`/`Retry-After` values could be observed; do not assume conditional-request support — cache client-side by `(chainId,id)` + status (terminal-state bounties are effectively immutable except `priceUsd`).
- **Sizes:** bounty `/data` 833 B (empty) – 50,822 B (1592, many claims); account `/data` 1,258 B (empty wallet) – 71,939 B (geesmike); `/bounties/data?limit=100` 181,945 B; indexer list ×100 up to ≈108 KB (descriptions dominate — no field projection exists except `include=` on detail).
- **Errors:** missing bounty `/data` → 404 (also `id 999999`); invalid chain slug `/degen/.../data` → 404; malformed account address `/account/notanaddress/data` → 400; indexer `limit=101` → 400; indexer missing bounty detail → 404 (OpenAPI documents `{error:string}` 400 bodies [E9]); unknown-but-valid wallet → **200 with zeroed payload** (not 404 [E11]) — handy for Wrapped empty states.
- **Type traps:** `/data` string-ifies big ints/unix times, indexer & feed use numbers (indexer `BigInteger` fields flip-flop: bounty 1189 votes are `{yes:1050000000000000 (number), no:"12700000000000000" (string)}` [E10]).

## 8. Recommended indexing strategy

**Per-wallet wrap (the product path) — 1 request per wallet:**
1. `GET /account/{address}/data` on demand (server-side, cacheable for minutes). Filter client-side: `chainId ∈ {1,42161,8453}`; bounties by `createdAt ∈ [1767225600, 1798761600)`; claims by claim `createdAt` in 2026. This one payload already carries `relationship.contributionAmount`, claim statuses/times, nested winning claims, identities and URLs. Empty wallet returns a valid zero payload — no special error path.
2. Only gaps to fill per wallet: (a) pot of a won claim whose bounty is *not* in `bounties[]` (claimer didn't fund it) → the nested `bounty` object under claims has no `amount`, so fetch that bounty's `/data` (or indexer detail `?include=`) lazily; (b) exact acceptance timestamps, only if the design buckets wins by acceptance date → indexer `transactions?action=claim accepted` per completed bounty (or just bucket wins by claim `createdAt` + `claimStatus:"won"` and document the choice).
3. Money math: `BigInt(amount)` / `BigInt(contributionAmount)` wei strings; gross earned = Σ won pots; net earned = Σ `pot − pot*250/10000` (integer, per bounty, §4). Exclude `status:"canceled"` bounties from "ETH contributed" (refunds make stake ≠ spend — state the rule); never use `totals` (all-time floats, gross, includes Degen-era quirks).

**Global 2026 wrap / leaderboards / denominators — batch via indexer, not `/data`:**
4. Enumerate bounties per chain: `/api/v1/bounties?chainId=X&limit=100&offset=N` until short page (base 17, arb 4, mainnet 1 page for *all time*; keep only `id` ≥ first-2026 ids from §6 for the 2026 set — 867 bounties — and re-probe maxima via one list page / one `/data` 404-check at build time). Don't use `/bounties/data` (open-only, cursor by `createdAt`, no chain filter).
5. Join: `participations?chainId=X` (paged) for who funded what; `claims?chainId=X` (paged) for claimants/`isAccepted`; `transactions?action=claim created|claim accepted|voting resolved` per chain for the timestamps the claim schema lacks. Key everything `(chainId, frontendId)`; store `onChainId`/`protocolVersion` alongside. Normalise numbers with `BigInt(String(x))` (mixed types, §7).
6. Hydrate display data (status label, winner identity, claim proof URIs, comments) from bounty `/data` only for the subset actually rendered (top bounties, a wallet's wins) — full-scan of 867 `/data` files is also acceptable at this scale if cached, but the indexer pages are ~20× fewer requests.
7. Refresh: re-run list pages from `offset = lastKnownCount` (ids are append-only & ascending) + re-fetch non-terminal bounties; treat `completed/canceled` rows as immutable (except `priceUsd`, which is not stored). Verify money-critical aggregates against onchain at snapshot time if publishing rankings: `bountyCounter()`+`bounties(id)` / `ClaimAccepted` events per [E1] (avoid the broken `getBounties(offset)`-family getters), since the indexer is ≈99.9% accurate.
8. Politeness: no rate limit was observed, but there is no documented budget — keep concurrency low (e.g. ≤4), cache aggressively, and back off on any 429/5xx (UNVERIFIED behaviour).

### Open UNVERIFIED items (don't guess in code)

- Exact subkeys of account `nfts[]`, account/bounty `comments[]`; live (vs [E1]-documented) subkeys of `relatedUsers[]`; contents of bounty `ban[]` when non-empty; full `claimStatus` enum beyond `won/pending/not_selected/bounty_canceled`.
- Contribution-withdrawal representation in indexer (`participations` mutation, transaction action string) and whether canceled-bounty contributions persist there; whether `totals.paid` excludes canceled contributions; whether `totals.inContract` includes unwithdrawn winnings; units of indexer `withdrawalAmount*`.
- V2 contract fee bps (only v3's 250 bps read [C1]); `transaction.address` meaning on `"claim accepted"` rows.
- HTTP caching headers / `ETag` support, any formal rate limit, CORS (not testable with the fetch tool used here).
- Whether every frontend id in §6 ranges returns 200 on `/data` (banned ids may 404); MCP tool schemas/limits.
- Degen legacy inconsistency: non-zero `totals.degen`/leaderboard rows with no underlying bounty/claim records reachable today.



