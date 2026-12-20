# poidh Wrapped 2026

**Your 2026 on [poidh](https://poidh.xyz), developed.** Enter any wallet or ENS name and get a year-in-review story of your poidh bounties, claims, wins and ETH across Ethereum, Arbitrum and Base. Every number links to the bounty on poidh.xyz it came from.

**Live:** https://poidh-wrapped.fly.dev · Built for [poidh bounty #1592](https://poidh.xyz/base/bounty/1592)

![poidh Wrapped 2026](shots/home-desktop.png)

| Story (390px) | Share card |
|---|---|
| <img src="shots/wrap-kenny-mobile.png" width="260"> | <img src="shots/wrap-swiftbotlab-1200x630.png" width="480"> |

> **Read-only. No wallet connection, no sign-up, no signatures, never asks for a seed phrase or private key.** The app reads public onchain events and poidh.xyz's public JSON. It sends no transactions and has no keys.

## What you get

- **A story for any wallet** (`/w/<address or name.eth>`): tap or use the arrow keys, and it auto-advances. Slides cover:
  - bounties you created and funded
  - claims submitted and won
  - ETH put in and ETH earned
  - your best proof pic, plus a contact sheet of your other winning proof photos
  - fun numbers: biggest bounty, busiest month, fastest acceptance, favourite chain, weekly streak, win streak, favourite kind of bounty
  - a 12-month film strip
  - your **poidh personality**
- **Receipts:** after the story comes the full proof sheet. Each bounty and claim links to `https://poidh.xyz/<chain>/bounty/<id>`.
- **Share images**, rendered server-side as PNGs:
  - `/og/<address>.png` (1200×630, for X and Farcaster)
  - `/og/<address>-sq.png` (1080×1080)
  - `/og/<address>-3x2.png` (1200×800, for the Farcaster mini-app embed)
- **Share links that unfurl:** `/w/<address>` serves `og:image`, `twitter:card=summary_large_image` and `fc:miniapp`/`fc:frame` embed meta. A cast or tweet shows that wallet's card, and on Farcaster it gets an Open button.
- **A quiet year is still a wrap.** Wallets with no 2026 activity get a "roll still in the canister" story, not an error.
- **All of poidh 2026** (`/all`): global totals, per-chain split, top creators, claimers and funders, biggest bounty, fastest acceptance.
- **Compare** (`/c/<a>/<b>`): two wallets side by side, with a shareable card at `/og/compare/<a>/<b>.png`.

## Data method (short)

The app uses onchain PoidhV3 events as the ledger and poidh.xyz's public JSON as the official view:

- `npm run index` scans `eth_getLogs` on Base, Arbitrum and Ethereum from each chain's first 2026 or v3 block. It then enriches the index from `poidh.xyz/<chain>/bounty/<id>/data` so banned claims are hidden, as on the site.
- Each wrap also merges `poidh.xyz/account/<address>/data` for the profile, proof images and statuses, and cross-checks the counts.
- "ETH earned" is the contract's net payout after poidh's 2.5% fee.
- `npm run check` compares the index with poidh.xyz for sample bounties on each chain (latest run: 72/72 fields match).

The 2026 totals: **867 bounties, 6,638 visible claims, 539 accepted, 16.06 ETH posted and 13.87 ETH paid to winners** across Base, Arbitrum and Ethereum.

Full details, definitions and caveats are in **[METHOD.md](METHOD.md)**.

## Run it

```bash
npm install
npm run index      # builds data/<chain>.json (incremental; first run ~15 min)
npm run check      # optional: compare sample bounties with poidh.xyz
npm start          # http://localhost:8080
```

Environment: `PORT` (8080), `PUBLIC_ORIGIN` (absolute origin used in share meta), `DATA_DIR` (where the live index is kept; the committed `data/` snapshot seeds it), `NO_REFRESH=1` (skip startup and hourly re-index), `ENS_RPC`.

## Stack

Node 22 and [Hono](https://hono.dev). Share images use [satori](https://github.com/vercel/satori) and [resvg](https://github.com/yisibl/resvg-js). ENS uses [viem](https://viem.sh). The frontend is vanilla ES modules with no build step. It's deployed on Fly.io (one shared-cpu-1x 256 MB machine with auto stop/start).

```
lib/config.mjs    chains, contracts, offsets
lib/indexer.mjs   chunked eth_getLogs indexer (deployed PoidhV3 ABI)
lib/enrich.mjs    poidh.xyz /data enrichment (visible claims, status)
lib/poidh.mjs     polite cached client for poidh.xyz JSON
lib/wrap.mjs      per-wallet + all-poidh stats (pure functions)
lib/og.mjs        share cards (satori → PNG)
server/index.mjs  routes, ENS, meta tags, hourly refresh
public/           the app
```

## Licence

MIT. Fonts: Anton, Space Mono, Archivo (SIL OFL) and Permanent Marker (Apache 2.0).
