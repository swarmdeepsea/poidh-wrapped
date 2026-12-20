# poidh contracts research — for "poidh Wrapped 2026"

Researched 2026-12-20. Sources: workspace `ref/poidh-v3-src`, `ref/poidh-v3-README.md`,
`ref/poidh-v3-docs`, `ref/poidh-app-src`; GitHub `picsoritdidnthappen/poidh-v3`,
`picsoritdidnthappen/poidh-v2-contracts`, `picsoritdidnthappen/poidh-app`;
<https://docs.poidh.xyz/developers/building-on-poidh.html>; Etherscan/Basescan
address + tx pages fetched directly. No shell was used.
Items I could not confirm are marked **UNVERIFIED**.

> **Critical finding up front:** the workspace `ref/poidh-v3-src/PoidhV3.sol` is
> **not byte-identical to the deployed v3**. The deployed contract (upstream
> `picsoritdidnthappen/poidh-v3` `src/PoidhV3.sol` on `main`, and the ABI the
> live app actually calls, `ref/poidh-app-src/constant/abi/abi.ts`) has
> **different event signatures** — most events carry an extra trailing
> `uint256 round`, `BountyCreated` adds `bool isOpenBounty`, `ClaimCreated`
> adds `string imageUri`, `BountyJoined`/`WithdrawFromOpenBounty` add a
> running-balance field — and it has **no** `ClaimSubmittedForVote`,
> `ResetVotingPeriod`, or legacy `VoteClaim` events at all.
> **For indexing 2026 on-chain data, use §2.1 (deployed). §2.2 (workspace
> snapshot) will give you wrong topic0 hashes for most events.**

---

## 1. Contract addresses per chain and version

### 1.1 v3 (live in 2026)

Authoritative source for what the live app calls:
`ref/poidh-app-src/utils/config.ts:9-60` (`chains` record; `contracts.mainContract`
/ `contracts.nftContract`). Cross-checked against
<https://docs.poidh.xyz/developers/building-on-poidh.html> ("poidh v3 Core
Contracts" / "poidh v3 NFT Contracts") — all addresses agree, **except** the
docs page's mainnet core URL is typo'd (`0xe731dfadbf205…`, one `f` short);
the app's own test calls out exactly this typo class
(`ref/poidh-app-src/utils/__tests__/protocolContracts.test.ts:9-15,33-40`).
Use the `config.ts` checksummed value.

| Chain | Chain ID | v3 core (`PoidhV3`) | v3 claim NFT (`PoidhClaimNFT`) | Source |
|---|---|---|---|---|
| Ethereum mainnet | 1 | `0xE731dFadBFf20542E10D09D26Fc71445C70d4232` | `0x9c5F45D5e1382e4058D334d93C6c01442012a4D9` | `utils/config.ts:17-18` |
| Arbitrum One | 42161 | `0x5555fa783936c260f77385b4e153b9725fef1719` | `0x27E117Cc9A8DA363442e7Bd0618939E3EEEACF6A` | `utils/config.ts:29-30` |
| Base | 8453 | `0x5555fa783936c260f77385b4e153b9725fef1719` (same address as Arbitrum) | `0x27E117Cc9A8DA363442e7Bd0618939E3EEEACF6A` (same as Arbitrum) | `utils/config.ts:43-44` |
| Degen Chain | 666666666 | `0x18e5585ca7ce31b90bc8bb7aaf84152857ce243f` | `0x39f04b7897dcaf9dc454e433f43fb1c3bb528e11` | `utils/config.ts:55-56` |

Note the deterministic deployment: Arbitrum and Base share identical core and
NFT addresses; do not merge their data — key every record by `(chainId, tx)`.

**Which are live in 2026**

- Mainnet 1, Arbitrum 42161, Base 8453 on **v3**: live. These are the only
  contracts the current app writes to (`chains[…].contracts.mainContract` is
  the target of every write, e.g. `components/global/ClaimFundsButton.tsx:54-59`,
  `trpc/routers/web3.ts:145`, `mcp/transactions.ts:62`). Mainnet exists only on
  v3: `utils/utils.ts:429` (`if (chainId === 1) return true; // mainnet existed only on v3`).
- Degen 666666666: **retired**, read-only/historical. Evidence:
  `utils/protocolContracts.ts:12-13` labels the Degen pair "historical poidh
  Degen … contract"; `app/account/[address]/data/route.ts:208` sets
  `networkStatus = chainId === 666666666 ? 'retired' : 'active'` and
  `liveProtocolSupported` requires `active && v3` (lines 221-222); the docs
  page lists Degen Chain under "retired networks". Its explorer,
  `explorer.degen.tips`, no longer resolves in DNS (fetch failed 2026-12-20).
  **UNVERIFIED:** the docs page lists `0x18e5…243f` under "poidh v3 Core
  Contracts", but the app deliberately labels it just "core" (not "v3 core",
  `protocolContracts.ts:13`). Treat its exact bytecode/version as UNVERIFIED.

**Deployment blocks (core contracts)**

Read from the "Contract Creator … at txn" link on the explorer address page,
then the creation tx's block. Only fetchable ones are listed; the rest are
UNVERIFIED (Arbiscan returned HTTP 403 to the fetcher; the Degen explorer is
gone; I did not spend fetches on every NFT contract).

| Contract | Creation tx | Block | Timestamp (UTC) | Source |
|---|---|---|---|---|
| v3 core, Base `0x5555…1719` | `0xcc7f9ca0d08433e8f0d4a15ca9a1a71dcc7ba76ace756af5c40bfeee00f370fb` | **41026079** | 2026-01-19 16:51:45 | basescan.org/address/0x5555fa783936c260f77385b4e153b9725fef1719 → /tx/0xcc7f… |
| v3 core, Mainnet `0xE731…4232` | `0x5f0ed49370cac485c2c68f11297017cde9b74ec3abc8036b8582c1a8ab64ff22` | **25088349** | 2026-05-13 19:37:59 | etherscan.io/address/0xE731dFadBFf20542E10D09D26Fc71445C70d4232 → /tx/0x5f0e… |
| v3 core, Arbitrum `0x5555…1719` | UNVERIFIED | UNVERIFIED | UNVERIFIED | arbiscan.io returned 403 |
| v3 core+NFT, Degen | UNVERIFIED | UNVERIFIED | UNVERIFIED | explorer.degen.tips DNS dead |
| v3 NFT contracts (all chains) | UNVERIFIED | UNVERIFIED | — | not fetched |

Safe `fromBlock` for a 2026 indexer: Base `41026079`, Mainnet `25088349`.
For Arbitrum, start from the Base deployment date (2026-01-19) minus a
buffer until you confirm the block yourself — **UNVERIFIED**.

### 1.2 v2 (dead in 2026 — history only)

v2 was exploited on Base on 2025-12-08 and is no longer used by the app:
docs page ("🚨 THE POIDH V2 CONTRACTS ARE LISTED FOR INFORMATIONAL PURPOSES
ONLY AND SHOULD NOT BE USED UNDER ANY CIRCUMSTANCES 🚨 … the contracts are no
longer utilized within the app");
`ref/poidh-v3-docs/POIDH_V3_SECURITY_REPORT.md:5,15-18` (exploit + whitehack
txs, v2 repo link). The only v2 reading left in the app is recovering a
bounty's original title/description from its creation receipt
(`trpc/routers/bounties.ts:20-23,170-189`).

| Chain | Chain ID | v2 core (`PoidhV2`) | v2 NFT (`PoidhV2Nft`) | Source |
|---|---|---|---|---|
| Arbitrum One | 42161 | `0x0aa50ce0d724cc28f8f7af4630c32377b4d5c27d` | `0xddfb1a53e7b73dba09f79fca24765c593d447a80` | core: `trpc/routers/bounties.ts:22` + docs page; NFT: docs page |
| Base | 8453 | `0xb502c5856f7244dccdd0264a541cc25675353d39` | `0xddfb1a53e7b73dba09f79fca24765c593d447a80` (same as Arbitrum) | core: `trpc/routers/bounties.ts:21` + docs page; NFT: docs page |
| Degen Chain | 666666666 | `0x2445BfFc6aB9EEc6C562f8D7EE325CddF1780814` | `0xDdfb1A53E7b73Dba09f79FCA24765C593D447a80` (same address, other chain) | docs page only — **single-source, treat Degen v2 addresses as lower-confidence** |
| Ethereum mainnet | 1 | — (never deployed; mainnet starts at v3) | — | `utils/utils.ts:429` |

Deployment block, v2 core on Base: creation tx
`0xdd6353f2c14200d71fd6de273b7634e9fd3f2a0613ed539dd6523349ec9fa1fa`, block
**14542728**, 2024-05-16 15:53:23 UTC (basescan.org address → tx page).
v2 core on Arbitrum, all v2 Degen, all v2 NFT deployment blocks: **UNVERIFIED**.

v2 source: `picsoritdidnthappen/poidh-v2-contracts`,
`packages/evm/contracts/PoidhV2.sol` (+ `PoidhV2Nft.sol`); the repo also
contains an Anchor/Solana skeleton (`programs/poidh`) that appears unused —
UNVERIFIED whether a Solana deployment ever existed; nothing in the app
references one.

### 1.3 v1 (pre-app, "classic")

- Arbitrum v1 claim NFT: `0xdffe8a4a4103f968ffd61fd082d08c41dcf9b940` —
  single secondary source: a bounty text mirrored at
  `poidh.borodutch.com/arbitrum/bounty/345` listing "Arbitrum v1
  `0xdffe8a4a4103f968ffd61fd082d08c41dcf9b940`" alongside the (correct) v2/v3
  NFT addresses, corroborated by an OpenSea asset page on that contract
  ("poidh deployment - pics or it didn't happen").
- v1 core contract address(es): **UNVERIFIED — not found.** No v1 repo exists
  under github.com/picsoritdidnthappen (public repos, via
  `api.github.com/users/picsoritdidnthappen/repos`: `poidh-app`,
  `poidh-frame`, `poidh-v2-contracts`, `poidh-v3`, `wei-names`), the docs
  never list v1 addresses, and the app's data model knows only `v2 | v3`
  (`app/account/[address]/data/route.ts:196`). v1 lived at
  classic.poidh.xyz (paragraph.com/@poidh/celebrating-1-year-of-poidh).
  For Wrapped 2026 this is out of scope: no v1 activity is in the app DB.

### 1.4 Other chains

- Base Sepolia: a deploy script exists (`script/deploy/BaseSepolia.s.sol`,
  `ref/poidh-v3-README.md:65`; `ref/poidh-v3-docs/deployment/BASE_SEPOLIA.md`)
  but no deployed address is recorded anywhere I read — **UNVERIFIED**,
  testnet only, ignore for Wrapped.
- No other mainnet chains in `utils/config.ts`. The full chain set is
  {1, 42161, 8453, 666666666}.

---

## 2. Event signatures

Listed verbatim, with `indexed` preserved. No topic hashes computed (per brief).

### 2.1 DEPLOYED v3 — use this for 2026 indexing

Source: upstream `picsoritdidnthappen/poidh-v3` `src/PoidhV3.sol:124-198`
(raw.githubusercontent.com/picsoritdidnthappen/poidh-v3/main/src/PoidhV3.sol),
cross-checked field-for-field against the ABI the live app ships,
`ref/poidh-app-src/constant/abi/abi.ts:66-479` (event entries at lines
94, 139, 176, 226, 277, 308, 346, 374, 411, 448, 462, 477). They agree exactly.

```solidity
event BountyCreated(
  uint256 indexed id,
  address indexed issuer,
  string title,
  string description,
  uint256 amount,
  uint256 createdAt,
  bool isOpenBounty,
  uint256 round
);

event ClaimCreated(
  uint256 indexed id,
  address indexed issuer,
  uint256 indexed bountyId,
  address bountyIssuer,
  string title,
  string description,
  uint256 createdAt,
  string imageUri,
  uint256 round
);

event ClaimAccepted(
  uint256 indexed bountyId,
  uint256 indexed claimId,
  address indexed claimIssuer,
  address bountyIssuer,
  uint256 bountyAmount,
  uint256 payout,
  uint256 fee,
  uint256 round
);

event BountyJoined(
  uint256 indexed bountyId,
  address indexed participant,
  uint256 amount,
  uint256 latestBountyBalance,
  uint256 round
);

event BountyCancelled(uint256 indexed bountyId, address indexed issuer, uint256 issuerRefund, uint256 round);

event WithdrawFromOpenBounty(
  uint256 indexed bountyId,
  address indexed participant,
  uint256 amount,
  uint256 latestBountyAmount,
  uint256 round
);

event Withdrawal(address indexed user, uint256 amount);
event WithdrawalTo(address indexed user, address indexed to, uint256 amount);

event VotingStarted(
  uint256 indexed bountyId,
  uint256 indexed claimId,
  uint256 deadline,
  uint256 issuerYesWeight,
  uint256 round
);

event VoteCast(
  address indexed voter,
  uint256 indexed bountyId,
  uint256 indexed claimId,
  bool support,
  uint256 weight,
  uint256 round
);

event VotingResolved(
  uint256 indexed bountyId, uint256 indexed claimId, bool passed, uint256 yes, uint256 no, uint256 round
);

event RefundClaimed(uint256 indexed bountyId, address indexed participant, uint256 amount, uint256 round);
```

Notes for indexing deployed v3:

- That is the **complete** event set (12 events). There is no
  `ClaimSubmittedForVote`, no `ResetVotingPeriod`, and no legacy `VoteClaim`
  in the deployed ABI — vote start is `VotingStarted` only, and
  `submitClaimForVote` also emits the issuer's automatic YES `VoteCast`
  (workspace snapshot shows this pattern at `PoidhV3.sol:648-651`; upstream
  emits `VotingStarted` + issuer `VoteCast`, `src/PoidhV3.sol:650,675` region).
  `resetVotingPeriod(uint256)` still exists as a function
  (`abi.ts:848-854`) but emits only `VotingResolved` in the deployed build
  (inferred from the ABI having no other candidate event — **UNVERIFIED**
  at the emit-site level; I read upstream's event block and the
  `_acceptClaim`/`voteClaim` emit sites, not every emit in `resolveVote`).
- `round` = `voteRound[bountyId]` at emit time (0 before any vote). It is
  part of the ABI data payload, not a topic — but it changes topic0 vs the
  workspace snapshot, which is the whole trap.
- `title` vs `name`: deployed events call the string `title`; the
  `Bounty`/`Claim` structs still call it `name` (`abi.ts:531,612`).
  Parameter names don't affect topic0, but they do affect JSON-ABI decoders
  keyed by name.
- Claim-NFT mint/transfer is visible only as ERC721 `Transfer` on the NFT
  contract (`ref/poidh-v3-docs/integration.md:303`): mint to escrow is
  `Transfer(0x0, core, claimId)`, acceptance is
  `Transfer(core, bountyIssuer, claimId)` — see §3.

### 2.2 Workspace snapshot v3 (DO NOT use for on-chain 2026 data)

Source: `ref/poidh-v3-src/PoidhV3.sol:124-184`. Included because the brief
asked for the workspace source, and to make the divergence explicit:

```solidity
event BountyCreated(
  uint256 indexed id,
  address indexed issuer,
  string name,
  string description,
  uint256 amount,
  uint256 createdAt
);
event ClaimCreated(
  uint256 indexed id,
  address indexed issuer,
  uint256 indexed bountyId,
  address bountyIssuer,
  string name,
  string description,
  uint256 createdAt
);
event ClaimAccepted(
  uint256 indexed bountyId,
  uint256 indexed claimId,
  address indexed claimIssuer,
  address bountyIssuer,
  uint256 bountyAmount,
  uint256 payout,
  uint256 fee
);
event BountyJoined(uint256 indexed bountyId, address indexed participant, uint256 amount);
event ClaimSubmittedForVote(uint256 indexed bountyId, uint256 indexed claimId);
event BountyCancelled(uint256 indexed bountyId, address indexed issuer, uint256 issuerRefund);
event ResetVotingPeriod(uint256 indexed bountyId);
event VoteClaim(address indexed voter, uint256 indexed bountyId, uint256 indexed claimId); // "legacy"
event WithdrawFromOpenBounty(uint256 indexed bountyId, address indexed participant, uint256 amount);
event Withdrawal(address indexed user, uint256 amount);
event WithdrawalTo(address indexed user, address indexed to, uint256 amount);
event VotingStarted(uint256 indexed bountyId, uint256 indexed claimId, uint256 deadline, uint256 issuerYesWeight);
event VoteCast(address indexed voter, uint256 indexed bountyId, uint256 indexed claimId, bool support, uint256 weight);
event VotingResolved(uint256 indexed bountyId, uint256 indexed claimId, bool passed, uint256 yes, uint256 no);
event RefundClaimed(uint256 indexed bountyId, address indexed participant, uint256 amount);
```

Only `Withdrawal` and `WithdrawalTo` are identical between §2.1 and §2.2.
Everything else differs in topic0. `ref/poidh-v3-docs/integration.md:142-160,295-303`
describes this snapshot's event set (including `ClaimSubmittedForVote` and
`VoteClaim`), so the docs in `ref/` match the snapshot, not the deployment.

### 2.3 v2 events (needed only for pre-2026 history; v2 is dead in 2026)

Source: `picsoritdidnthappen/poidh-v2-contracts`
`packages/evm/contracts/PoidhV2.sol` "Events" block (fetched raw from
GitHub `main`). **No parameter is indexed in v2** — every filter must be on
topic0 + contract address alone, then decode data.

```solidity
event BountyCreated(
    uint256 id,
    address issuer,
    string name,
    string description,
    uint256 amount,
    uint256 createdAt
);
event ClaimCreated(
    uint256 id,
    address issuer,
    uint256 bountyId,
    address bountyIssuer,
    string name,
    string description,
    uint256 createdAt
);
event ClaimAccepted(
    uint256 bountyId,
    uint256 claimId,
    address claimIssuer,
    address bountyIssuer,
    uint256 fee
);
event BountyJoined(uint256 bountyId, address participant, uint256 amount);
event ClaimSubmittedForVote(uint256 bountyId, uint256 claimId);
event BountyCancelled(uint256 bountyId, address issuer);
event ResetVotingPeriod(uint256 bountyId);
event VoteClaim(address voter, uint256 bountyId, uint256 claimId);
event WithdrawFromOpenBounty(uint256 bountyId, address participant, uint256 amount);
```

- That is v2's complete set (9 events): no `Withdrawal*` (v2 pushed ETH
  directly — see §3), no `VotingStarted/VoteCast/VotingResolved` (vote
  weight and outcome are **not** in v2 events; `VoteClaim` doesn't even
  record yes/no), no `RefundClaimed` (v2 refunded in a loop inside cancel).
- `BountyCreated` in v2 has the **same signature** as the workspace v3
  snapshot's (both `(uint256,address,string,string,uint256,uint256)`) —
  the app relies on this: `legacyBountyCreatedEvent = parseAbiItem('event
  BountyCreated(uint256 id, address issuer, string name, string
  description, uint256 amount, uint256 createdAt)')`
  (`trpc/routers/bounties.ts:16-18`) and distinguishes v2 from v3 logs by
  emitter address + presence of `title` in decoded args (lines 176-189).
- Same-signature trap across versions: v2 `BountyJoined` ==
  snapshot-v3 `BountyJoined` in types, but **deployed** v3 differs
  (extra fields). Always partition by contract address first.

---

## 3. Protocol fee, payout formula, claim-NFT recipient

### 3.1 v3 (deployed + snapshot agree on the math)

- Fee constant: `FEE_BPS = 250`, `BPS_DENOM = 10_000` → **2.5%**
  (`ref/poidh-v3-src/PoidhV3.sol:17-18`; identical in upstream `main`;
  also exposed on-chain as `FEE_BPS()` / `BPS_DENOM()`, `abi.ts:482-493`).
- Where applied: **only at claim acceptance**, on the bounty's full current
  `amount` (issuer funding + all open-bounty contributions still in it).
  No fee on creation, joining, cancelling, refunds, or withdrawals.
- Formula (`PoidhV3.sol:770-771`, in `_acceptClaim`):
  `fee = (bountyAmount * FEE_BPS) / BPS_DENOM` (integer division, truncates);
  `payout = bountyAmount - fee`.
- Who gets what (pull payments — nothing is pushed):
  `pendingWithdrawals[claimIssuer] += payout`;
  `pendingWithdrawals[treasury] += fee` (`PoidhV3.sol:788-790`).
  `treasury` is an immutable constructor arg (`PoidhV3.sol:30,261-279`);
  read it per deployment via `treasury()` (`abi.ts:872-878`) — the actual
  treasury address per chain is **not in any file I read (UNVERIFIED)**;
  fetch it on-chain.
  The winner's ETH only leaves the contract when they call `withdraw()` /
  `withdrawTo(address)` (`PoidhV3.sol:306-332`), emitting `Withdrawal`
  (and `WithdrawalTo`). So for Wrapped: "earned" time = `ClaimAccepted`
  block; "received" time = later `Withdrawal`. Don't conflate them.
- `ClaimAccepted` (deployed) carries `bountyAmount`, `payout`, and `fee`
  explicitly — you never need to recompute the fee from events.
- **Claim NFT recipient: the bounty issuer, not the winner.**
  At claim creation the NFT is minted into escrow (the core contract
  itself): `poidhNft.mintToEscrow(claimId, uri)` → `_mint(poidh, tokenId)`
  (`PoidhV3.sol:588-589`; `ref/poidh-v3-src/PoidhClaimNFT.sol:34-38`).
  On acceptance: `poidhNft.transferFrom(address(this), bounty.issuer,
  claimId)` (`PoidhV3.sol:795`). Losing/unaccepted claims' NFTs stay in
  the core contract forever (that's why the app needs
  `getProtocolContractLabel` to avoid showing the core contract as a
  "user" NFT owner — `utils/protocolContracts.ts:3-9`). NFT token id ==
  claim id.

### 3.2 v2 (for historical Wrapped cuts)

- Same 2.5%, different expression: `fee = (bountyAmount * 25) / 1000;
  payout = bountyAmount - fee` (`PoidhV2.sol` `_acceptClaim`, lines
  548-552 of the fetched file).
- v2 **pushed** payments: fee sent to `treasury` via `.call{value: fee}`
  in the same tx (lines 561-563), payout pushed to the claim issuer, and
  the NFT moved with `safeTransfer(address(this), bounty.issuer, claimId)`
  (line 555) — recipient is again the **bounty issuer**. This push +
  callback pattern is exactly the exploited class
  (`POIDH_V3_SECURITY_REPORT.md:46-55`).
- v2 `ClaimAccepted` carries only `fee` — no `bountyAmount`/`payout`.
  For v2 history, winner payout = (bounty amount at acceptance) − fee,
  and the bounty amount must be reconstructed from `BountyCreated.amount`
  + Σ `BountyJoined.amount` − Σ `WithdrawFromOpenBounty.amount`, or read
  from the payout internal transfer. **UNVERIFIED** that the app DB's
  `amount` field always equals that reconstruction (see §6 caveats).

---

## 4. poidh.xyz URL id → on-chain bounty id

### 4.1 The two ids

- The URL is `https://poidh.xyz/{netname}/bounty/{id}` where `id` is the
  **indexer database id** (`Bounties.id`, composite key `id_chainId`),
  not the on-chain id. Evidence: `trpc/routers/bounties.ts:37-46`
  (`fetch` looks up `prisma.bounties.findUniqueOrThrow({ where:
  { id_chainId: { ...input } } })` from the page's `{id, chainId}`);
  the JSON twin is `https://poidh.xyz/{chain}/bounty/{id}/data`, which
  returns **both** `id` and `onChainId` (docs example:
  `"id": 1271, "onChainId": 285, "chainId": 8453`).
- Every on-chain call in the app converts first: components receive
  `onChainId={bounty.data.onChainId}` and pass `BigInt(onChainId)` as the
  contract argument (e.g. `components/bounty/FormJoinBounty.tsx:87-90`,
  `components/bounty/Withdraw.tsx:38-40`, `components/bounty/Voting.tsx:219-221`,
  `components/claims/ClaimItem.tsx:174-176`). The DB row stores `onChainId`
  as a separate column (selected in `trpc/routers/bounties.ts:93`,
  `app/account/[address]/data/route.ts:50,67,117`).
- DB ids are **per-chain sequences**, not global: the key is
  `(id, chainId)` everywhere. (There's also an unused-looking helper
  `calcId = chainId * 100_000 + id` in `utils/web3.ts:45-53`; I found no
  caller in the paths I read — don't use it.)

### 4.2 The offset

The v3 contract restarted `bountyCounter` from 0 on each chain
(`PoidhV3.sol:72,374-389`: first bounty gets `bountyId = bountyCounter`),
while the DB/URL sequence continued across the v2→v3 migration. The join
point per chain is a named constant:

```ts
// ref/poidh-app-src/utils/constants.ts:22-24
export const ARBITRUM_LAST_PRE_V3_BOUNTY = 180;
export const DEGEN_LAST_PRE_V3_BOUNTY    = 1197;
export const BASE_LAST_PRE_V3_BOUNTY     = 986;
```

For **v3 bounties**: `urlId = onChainId + OFFSET`, i.e.
`onChainId = urlId − OFFSET`, with OFFSET = 986 (Base), 180 (Arbitrum),
1197 (Degen), 0 (Mainnet — no v2 predecessor, no constant).

Verification and confidence, per chain:

- **Base (verified, two independent data points):**
  `mcp/__tests__/server.test.ts:87` — `/** Base bounty 1271 is on-chain
  id 285 (Base offset 986). */` (1271 − 986 = 285, and the fixture's
  `onChainId: 285` at line 90); your brief's example (Base URL 1592 →
  onChainId 606; 1592 − 986 = 606). The docs' `/data` example for 1271
  independently shows `onChainId: 285`.
- **Arbitrum / Degen (inferred, no explicit data point in src):** the
  same constants are used as the v2/v3 cut for those chains in exactly
  parallel code (`utils/utils.ts:422-433`,
  `app/account/[address]/data/route.ts:200-206`), and boundary tests
  assert DB id 180 is legacy / 181 is current on 42161
  (`mcp/__tests__/actions.test.ts:237-243`). That proves the cut, not the
  arithmetic identity `urlId − OFFSET = onChainId` — mark Arbitrum/Degen
  offset arithmetic **inferred, verify against one `/data` response each**
  before trusting it in bulk.
- **Mainnet (UNVERIFIED arithmetic):** no offset constant exists and every
  mainnet bounty is v3 (`utils/utils.ts:429`), so `urlId = onChainId` is
  the natural reading, but no file I read states it. Verify against one
  `/mainnet/bounty/{id}/data` response.

Boundary semantics (all chains): DB/URL `id <= LAST_PRE_V3` ⇒ v2,
`id > LAST_PRE_V3` ⇒ v3. Sources: `utils/utils.ts:428-433` (`isV3Bounty`),
`app/account/[address]/data/route.ts:195-206` (`getNetworkInfo`),
`mcp/__tests__/actions.test.ts:238-242` (`[8453, 986, false], [8453, 987,
true], [42161, 180, false], [42161, 181, true], [1, 1, true]`).

⚠ **Naming trap:** `isV3Bounty(chainId, onChainId)` in `utils/utils.ts:428`
names its second parameter `onChainId`, but **every caller passes the DB
id**: `isV3Bounty(bounty.chainId, bounty.id)` (`mcp/actions.ts:148`),
`isV3Bounty(chain.id, bounty.data.id)` (`components/bounty/BountyInfo.tsx:399,894`).
If you feed it (or copy its logic with) a true on-chain id, early v3
bounties (onChainId ≤ 986 on Base) will misclassify as v2.

⚠ **Off-by-one at the seam (UNVERIFIED):** if `urlId = onChainId + 986`
holds at the first v3 bounty, then DB 987 ↔ onChainId 1 — i.e. v3
onChainId 0 either has no DB row, is a test bounty, or the DB sequence
and v2's on-chain counter diverge by one at the seam. Nothing in the app
src resolves this (the id assignment happens in the off-chain indexer,
which is not in this repo). It doesn't affect the formula for the two
verified Base points, but don't assert anything about onChainId 0.
For **v2-era rows** (`urlId <= OFFSET`) there is no offset to apply, and
whether `urlId == onChainId` for v2 is **UNVERIFIED** — the app always
reads the stored `onChainId` column rather than assuming identity
(e.g. the legacy check `args.id === BigInt(bounty.onChainId)` in
`trpc/routers/bounties.ts:186`). Do the same: pull `onChainId` from
`/data` (or the DB/indexer) instead of assuming.

### 4.3 Claim ids (same pattern, less evidence)

Claims also have a DB `id` and a stored `onChainId`
(`trpc/routers/claims.ts:303-315`; written from the on-chain receipt as
`onChainId: Number(claimId)` in `components/claims/FormClaim.tsx:188`).
On-chain, claim ids start at the constructor's `_startClaimIndex`
(≥ 1; claim 0 is a reserved sentinel — `PoidhV3.sol:73,262,274,283-298`).
Deployment docs in `ref/` use `POIDH_START_CLAIM_INDEX=1`
(`ref/poidh-v3-docs/deployment/BASE.md:18` etc.), but the value actually
used for each live deployment is **UNVERIFIED** — there is no per-chain
claim offset constant in the app, so never derive a claim's on-chain id
arithmetically; read `onChainId`.

---

## 5. Useful view functions

Signatures from the deployed ABI (`ref/poidh-app-src/constant/abi/abi.ts`),
identical in `ref/poidh-v3-src/PoidhV3.sol:805-885` for the `get*` helpers.
Structs for decoding tuple returns:

```solidity
struct Bounty { uint256 id; address issuer; string name; string description;
                uint256 amount; address claimer; uint256 createdAt; uint256 claimId; }
struct Claim  { uint256 id; address issuer; uint256 bountyId; address bountyIssuer;
                string name; string description; uint256 createdAt; bool accepted; }
```
(`PoidhV3.sol:38-58`; `claimer`: `0` = active, `== issuer` = cancelled,
other = accepted-claim winner; `claimId` = accepted claim id or 0.)

### 5.1 Paginated helpers (all return fixed 10-slot arrays, newest-first)

| Function | Returns | Notes |
|---|---|---|
| `getBounties(uint256 offset)` | `Bounty[]` (10) | Walks backwards from the end; **pads with zero-value structs** past the start — filter `id`/issuer `0x0` rows. `PoidhV3.sol:809-817`, `abi.ts:661-683` |
| `getBountiesLength()` | `uint256` | `bounties.length`; `abi.ts:710-716` |
| `getClaimsByBountyId(uint256 bountyId, uint256 offset)` | `Claim[]` (10) | Same padding caveat. `abi.ts:717-742` |
| `getBountiesByUser(address user, uint256 offset)` | `Bounty[]` (10) | Bounties **issued** by user only. `abi.ts:684-709` |
| `getClaimsByUser(address user, uint256 offset)` | `Claim[]` (10) | Claims **submitted** by user. `abi.ts:743-768` |
| `getParticipants(uint256 bountyId)` | `(address[] , uint256[])` | Parallel arrays: participant addresses + current contribution amounts. Issuer is slot 0 on open bounties; empty on solo. Withdrawn slots read `address(0)`/0. `abi.ts:769-778` |
| `getParticipantsPaged(uint256 bountyId, uint256 offset, uint256 limit)` | `(address[] addrs, uint256[] amts)` | True paging, no padding. `abi.ts:779-792` |

There is **no** `bountyContributions` function in any version — the thing
you want is `getParticipants` / `participantAmounts` (below). Also note
`getBounties*` only ever returns 10 at a time and counts `offset` from the
**end** of the array (`for (i = length; i > offset && counter < 10; i--)`),
so it's a poor bulk-export tool; events are the reliable bulk source.

### 5.2 Public getters (auto-generated, all `view`)

| Getter | Signature | Use |
|---|---|---|
| `bounties` | `bounties(uint256) → (id, issuer, name, description, amount, claimer, createdAt, claimId)` | Single bounty by **on-chain** id. Note: `amount` is zeroed on acceptance/cancel. `abi.ts:525-540` |
| `claims` | `claims(uint256) → (id, issuer, bountyId, bountyIssuer, name, description, createdAt, accepted)` | `abi.ts:604-619` |
| `bountyCounter` / `claimCounter` | `() → uint256` | Next id to be assigned. `abi.ts:551-557, 590-596` |
| `participants` | `participants(uint256 bountyId, uint256 idx) → address` | `abi.ts:816-831` |
| `participantAmounts` | `participantAmounts(uint256 bountyId, uint256 idx) → uint256` | Contribution at that slot. `abi.ts:800-815` |
| `bountyClaims` | `bountyClaims(uint256 bountyId, uint256 idx) → uint256` (claim id) | `abi.ts:541-550` |
| `userBounties` / `userClaims` | `(address user, uint256 idx) → uint256` | `abi.ts:879-898` |
| `pendingWithdrawals` | `pendingWithdrawals(address account) → uint256` | **The pull-payment balance** — earned-but-not-yet-withdrawn. `abi.ts:832-838` |
| `bountyCurrentVotingClaim` | `(uint256 bountyId) → uint256` | 0 = no active vote. `abi.ts:558-564`; app wrapper `utils/web3.ts:5-21` |
| `bountyVotingTracker` | `(uint256 bountyId) → (uint256 yes, uint256 no, uint256 deadline)` | Live vote weights. `abi.ts:565-575`; wrapper `utils/web3.ts:23-43` |
| `voteRound` | `(uint256 bountyId) → uint256` | Current round id (the events' `round`). `abi.ts:909-915` |
| `voteWeightSnapshot` | `(uint256 bountyId, address participant) → uint256` | Snapshotted voting weight for the current round. `abi.ts:916-925` |
| `everHadExternalContributor` | `(uint256 bountyId) → bool` | Whether direct `acceptClaim` is still allowed. `abi.ts:652-660`; read via `trpc/routers/web3.ts` (`getEverHadExternalContributor`, used at `bounties.ts:102-107`) |
| `treasury` / `poidhNft` | `() → address` | Fee recipient / NFT contract per deployment. `abi.ts:839-847, 872-878` |
| `FEE_BPS` / `BPS_DENOM` / `MAX_PARTICIPANTS` / `MIN_BOUNTY_AMOUNT` / `MIN_CONTRIBUTION` / `votingPeriod` | `() → uint256` | 250 / 10000 / 150 / per-deploy / per-deploy / 2 days. `abi.ts:480-514, 926-932`; defaults in `ref/poidh-v3-docs/integration.md:24-30` (0.001 ETH / 0.00001 ETH on Base+Arbitrum; 1 DEGEN / 1 DEGEN on Degenchain — these are script defaults, read on-chain to be sure) |

### 5.3 Write functions (for decoding tx input data)

From `abi.ts`: `createSoloBounty(string,string)` payable,
`createOpenBounty(string,string)` payable, `joinOpenBounty(uint256)`
payable, `withdrawFromOpenBounty(uint256)`, `cancelSoloBounty(uint256)`,
`cancelOpenBounty(uint256)`, `claimRefundFromCancelledOpenBounty(uint256)`,
`createClaim(uint256,string,string,string)`,
`submitClaimForVote(uint256,uint256)`, `voteClaim(uint256,bool)`,
`resolveVote(uint256)`, `resetVotingPeriod(uint256)`,
`acceptClaim(uint256,uint256)`, `withdraw()`, `withdrawTo(address)`.
Vote pass rule: `passed = yes > (yes + no) / 2` (snapshot weights;
issuer auto-yes at vote start), resolution is permissionless after the
2-day deadline (`PoidhV3.sol:27,684-704` snapshot; same constants upstream).

### 5.4 v2 views (historical)

v2 has the same helper names — `getBountiesLength`, `getBounties`,
`getClaimsByBountyId`, `getBountiesByUser`, `getClaimsByUser`,
`getParticipants` (`PoidhV2.sol` lines 569-660 of the fetched file) —
but **no** `pendingWithdrawals`, `voteRound`, `voteWeightSnapshot`, or
`everHadExternalContributor`, and (from its state vars) `treasury`,
`poidhV2Nft`, `votingPeriod`, `bountyCurrentVotingClaim`,
`bountyVotingTracker` getters exist. Exact v2 helper signatures
(arg/return shapes) I only eyeballed at search-result level — treat
details beyond the names as **UNVERIFIED** until you read the file.

---

## 6. How the app computes "paid", "earned", "inContract" for an account

Short version: **the app does not compute `paid`/`earned` from chain data
at request time at all.** It reads pre-aggregated rows from an indexer-
maintained `Leaderboard` table and sums them in JS. Only `inContract` is
computed live — from indexer DB rows (not RPC). Detail below, all from
`ref/poidh-app-src/trpc/routers/accounts.ts`, procedure `accounts.stats`
(lines 368-568), which is what feeds the profile page and, re-exported,
`app/account/[address]/data/route.ts:1336-1352`
(`paid: stats.eth.totalPaid`, `earned: stats.eth.totalEarn`,
`inContract: stats.eth.amountInContract`, same for degen).

### 6.1 paid / earned — read from `prisma.leaderboard`, summed per currency

```ts
const ethChainIds: ChainId[] = [8453, 42161, 1];            // accounts.ts:375
const degenChainId: ChainId = 666666666;                    // accounts.ts:377
ethStats   = prisma.leaderboard.findMany({ where: { address, chainId: { in: ethChainIds } } });   // 431-439
degenStats = prisma.leaderboard.findUnique({ where: { address_chainId: { address, chainId: degenChainId } } }); // 441-449
totalEthPaid = ethStats.reduce((acc, s) => acc + Number(s.paid ?? 0), 0);     // 478-481
totalEthEarn = ethStats.reduce((acc, s) => acc + Number(s.earned ?? 0), 0);   // 483-486
totalDegenPaid = Number(degenStats?.paid ?? 0);  totalDegenEarn = Number(degenStats?.earned ?? 0); // 488-490
```

- So the unit of account is **"ETH chains combined" (Base+Arbitrum+Mainnet)
  vs "Degen"**, never per-chain in this endpoint. Amounts are then wrapped
  as `{amountCrypto, amountUSD}` via `convertAmount` (lines 39-50,
  529-566) using a live price fetch (`fetchPrice`). Whether the
  `Leaderboard.paid/earned` columns are stored in whole-ETH decimal or
  wei: they're passed through `Number(...).toString()` straight into
  `amountCrypto` with **no `formatEther`** on this path (contrast §6.2,
  which does use it), so the columns must already be in ETH/DEGEN units —
  **inferred from the code, UNVERIFIED against the DB schema** (the Prisma
  schema file is not present in `ref/poidh-app-src`).
- **Who writes `Leaderboard`? Not this app.** A search of
  `ref/poidh-app-src` for `prisma.leaderboard.(create|update|upsert|delete)`
  returns nothing. The writer is the external indexer (docs:
  indexer.poidh.xyz, "populated by an offchain indexer listening to
  onchain events"), whose source is not in this workspace. Therefore the
  **exact event-level definitions of `paid` and `earned` are UNVERIFIED
  from available sources.** What the app code does pin down:
  - They are per-`(address, chainId)` lifetime totals with a third column
    `nfts` (claim NFTs held) — summed the same way (lines 492-495) and
    used by `trpc/routers/leaderboard.ts` for rankings and by
    `trpc/claimVoteWeight.ts:35-36,62-78`, which re-sums the identical
    columns for a different feature — so `paid`/`earned` are the app's
    single canonical money totals, shared by profile, leaderboard, and
    score. The poidh-score formulas on top of them:
    `scoreETH = earned*1000 + paid*1000 + NFTheld*10`,
    `scoreDegen = earned/500 + paid/500 + NFTheld*10`
    (`accounts.ts:15-37,507-523`).
  - The natural reading (issuer-side money out = `paid`, claimant-side
    winnings = `earned`; likely *net of the 2.5% fee* on the earned side
    since that's what's credited on-chain) is **UNVERIFIED** — for
    Wrapped, recompute both from events (`ClaimAccepted.payout` for
    earned; funded-and-settled contributions for paid) and treat any
    match/mismatch with the indexer's numbers as a finding, not a given.
  - Known data-quality caution from the codebase itself: at least one
    profile path re-derives "raised" from raw `ParticipationsBounties`
    with heavy validation (regex-checked wei strings, dedupe, sums must
    equal `b.amount`) instead of trusting stored totals, and it hardcodes
    the v3 cut as `b.id >= 986` (Base) / `>= 180` (Arbitrum) on the **DB
    id** (`accounts.ts:156-197,179-180`; same literals in
    `app/api/analytics/route.ts:26,58,93,105`, `poidhAnalytics.ts:48`).
    Note `>= 986` here vs `> 986` in `isV3Bounty` — an off-by-one
    inconsistency between app paths at the exact seam bounty. Flagged,
    not resolved: **UNVERIFIED which side of the seam DB 986/180 the
    indexer treats as first-v3 for money totals.**

### 6.2 inContract (`amountInContract`) — live sum of DB participation rows

```ts
// accounts.ts:379-427 (ETH group), 466-476 (sum)
ethParticipationsInProgress = prisma.participationsBounties.findMany({
  where: { userAddress: address, chainId: { in: [8453, 42161, 1] },
           bounty: { is: { inProgress: true, isCanceled: false, ban: { none: {} } } } },
  select: { amount: true } });
ethInContractWei = participations.map(p => BigInt(p.amount)).reduce(+);   // 466-468
ethAmountInContract = formatEther(ethInContractWei);                      // 474
```

- Definition, precisely: **Σ of the account's `ParticipationsBounties.amount`
  (wei) over bounties the indexer currently flags `inProgress && !isCanceled`
  (and not banned)**, split ETH-chains vs Degen, converted with
  `formatEther`. It is a DB sum — no RPC call, no `getParticipants` read.
- Consequences / caveats for Wrapped:
  - It counts money **locked in still-open bounties**, keyed by
    participation rows. Whether a *solo* bounty's issuer gets a
    participation row from the indexer is **UNVERIFIED** (on-chain, solo
    bounties have no `participants` array — `PoidhV3.sol:246,489`). If no
    row is written for solo issuers, solo escrow is invisible in
    `inContract`. The on-chain ground truth per bounty is
    `bounties(id).amount` while active (it's zeroed at settlement).
  - It excludes bounties mid-vote only insofar as the indexer's
    `inProgress` flag does — and that flag (like `isVoting`) is known to
    go stale: `app/account/[address]/data/route.ts:247-259` comments that
    "the indexed bounty.isVoting flag can remain true after resolution",
    and `mcp/__tests__/actions.test.ts:254-258` documents a paid-out
    bounty left flagged as voting. Treat DB-flag-based totals as
    eventually-consistent.
  - Banned bounties are excluded (`ban: { none: {} }`), so `inContract`
    is a *moderated* view, not a pure on-chain sum.

### 6.3 Not to confuse: claimable withdrawals (`withdrawalBase` etc.)

The profile's "claim funds" balance is a different number: per-chain
`withdrawalBase / withdrawalArbitrum / withdrawalDegen / withdrawalMainnet`
fields on the user record, rendered by
`components/global/ClaimFundsButton.tsx:27-33,223-259` and claimed by
calling the v3 `withdraw()` (lines 54-59). These mirror the on-chain
`pendingWithdrawals(address)` (§5.2) — i.e. payouts/fees/refunds already
credited but not yet withdrawn. For Wrapped: `earned` (lifetime, §6.1)
≠ pending withdrawals (current unclaimed) ≠ `inContract` (locked in open
bounties, §6.2). All three are indexer-mediated in the app; on-chain you
can verify the second exactly (`pendingWithdrawals`) and reconstruct the
other two from the §2.1 events.

---

## Appendix A — UNVERIFIED items, consolidated

1. Deployment blocks/txs: v3 Arbitrum core, all Degen contracts, all NFT
   contracts, v2 Arbitrum/Degen (§1.1-1.2). Arbiscan fetches return 403;
   `explorer.degen.tips` no longer resolves.
2. Degen `0x18e5…243f` bytecode version: docs say v3, app labels it only
   "core" (§1.1).
3. v1 core contract address(es); v1 NFT address rests on secondary
   sources (§1.3). Possible Solana/Anchor deployment in the v2 repo (§1.2).
4. Deployed-v3 `resetVotingPeriod` emit set (inferred `VotingResolved`
   only) and every non-event-block emit site upstream (§2.1).
5. Treasury address per chain/version — read `treasury()` on-chain (§3.1).
6. URL↔onChain arithmetic beyond Base: Arbitrum/Degen inferred, Mainnet
   unstated; seam off-by-one (onChainId 0) unresolved; v2-era
   `urlId == onChainId` unstated (§4.2). Actual `_startClaimIndex` used
   per deployment (§4.3).
7. Exact v2 view-function signatures beyond names (§5.4); v2 DB `amount`
   vs event reconstruction (§3.2).
8. Indexer-side definitions and units of `Leaderboard.paid/earned/nfts`
   (no writer or schema in the app repo); solo-bounty participation rows;
   `>=986` vs `>986` seam inconsistency in money paths (§6.1-6.2).

## Appendix B — source map (where to re-check fast)

- Live addresses/chains: `ref/poidh-app-src/utils/config.ts`
- Deployed ABI (events+functions): `ref/poidh-app-src/constant/abi/abi.ts`
- Deployed v3 Solidity: github.com/picsoritdidnthappen/poidh-v3 `src/PoidhV3.sol`
- Workspace v3 snapshot (divergent events!): `ref/poidh-v3-src/PoidhV3.sol`,
  `PoidhClaimNFT.sol`; docs `ref/poidh-v3-docs/integration.md`,
  `POIDH_V3_SECURITY_REPORT.md`
- v2 Solidity + legacy addresses: github.com/picsoritdidnthappen/poidh-v2-contracts
  `packages/evm/contracts/PoidhV2.sol`; `ref/poidh-app-src/trpc/routers/bounties.ts:16-23`
- Address book (v2+v3, human docs): https://docs.poidh.xyz/developers/building-on-poidh.html
- ID offset constants: `ref/poidh-app-src/utils/constants.ts:22-24`;
  `isV3Bounty` `utils/utils.ts:428-433`; Base data point
  `mcp/__tests__/server.test.ts:87`
- Account money totals: `ref/poidh-app-src/trpc/routers/accounts.ts:368-568`;
  re-export `app/account/[address]/data/route.ts:1336-1352`;
  claimable balance UI `components/global/ClaimFundsButton.tsx`

