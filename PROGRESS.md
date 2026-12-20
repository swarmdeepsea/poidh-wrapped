# poidh Wrapped 2026 — progress log

Bounty: https://poidh.xyz/base/bounty/1592

| Field | Value |
|---|---|
| Phase | 6 — verify, final review, polish |
| Live URL | https://poidh-wrapped.fly.dev |
| Repo URL | https://github.com/swarmdeepsea/poidh-wrapped |
| Blockers | none (safwaan-guard: 4 push/deploy per hour, so pushes are batched) |

## Phases
- [x] 0. Setup: dir, Muse CLI found (`muse exec` headless; models: muse-wonder-full-1.0 (strongest), muse-wonder-1.0, muse-ember-1.x, muse-spark-1.x), gh has swarmdeepsea, fly authed.
- [x] 1. Research: poidh /data endpoints, indexer.poidh.xyz API, deployed v3 ABI, id offsets (base 986, arb 180, mainnet 0), 2.5% fee (muse/RESEARCH-*.md)
- [x] 2. Indexer + data: chunked eth_getLogs, deployed v3 ABI, checkpointed windows; Base via Tenderly public gateway (publicnode/base.org need archive tokens), Arbitrum arb1, mainnet mevblocker. Enrichment from poidh /data marks hidden (banned) claims. `npm run check`: 69/72 fields match; the 3 diffs are banned claims poidh hides, handled by enrichment.
- [x] 3. Server (Hono) + satori/resvg cards: 1200x630, 1080x1080, 1200x800 (fc:miniapp needs 3:2), compare card; ENS via viem; /img proxy (IPFS gateways send CORP same-origin; claim URIs are NFT metadata JSON)
- [x] 4. Frontend: Darkroom/proof-sheet story (Muse draft + Muse design pass + my fixes)
- [x] 5. Repo + first deploy (Fly app poidh-wrapped, 1x shared-cpu-1x 256MB, auto stop/start)
- [ ] 6. Verify, screenshots, final review

## Muse runs
| # | Prompt summary | Model | Outcome |
|---|---|---|---|
| 0 | Smoke test (write file + shell) | muse-wonder-full-1.0 | File writes OK; Muse's shell sandbox can't nest inside this environment (`sandbox_apply: Operation not permitted`), so all Muse runs use file + web tools only and I run commands. |
| 1 | Explore poidh /data endpoints: fields, contributions, claim timing, earned gross vs net, id ranges per chain, rate limits | muse-wonder-full-1.0 | Excellent. muse/RESEARCH-endpoints.md: found indexer.poidh.xyz API, no acceptedAt anywhere, `totals.eth.earned` is gross pre-fee, 2026 id ranges (mainnet 0-56, arb 180-350, base 986-1624). |
| 2 | Contract research: addresses, versions, event signatures, fee, id offsets, how app computes totals | muse-wonder-full-1.0 | Excellent, caught a trap: workspace PoidhV3.sol events differ from the deployed ABI (extra `round`, `isOpenBounty`, `imageUri`) — would have produced wrong topic hashes. v2 dead after Dec 2025 exploit, so 2026 = v3 only. muse/RESEARCH-contracts.md |
| 3 | Write lib/wrap.mjs: per-wallet wrap + all-poidh wrap from onchain index merged with poidh account JSON; fun stats, archetypes, title categories | muse-wonder-full-1.0 | Good, ran first time. 570 lines, careful wei/BigInt money rules, documented edge cases in muse/NOTES-wrap.md. I verified on live data (geesmike wallet, quiet wallet, global). |
| 4 | Build the whole frontend (index.html, styles.css, app.js): story slides, receipts, share, quiet year, /all, compare, Farcaster SDK ready() | muse-wonder-full-1.0 | Good first draft (~1,300 lines) with the right art direction. Desktop looked strong; mobile had zero side padding, a squeezed pfp print, a blank best-proof slide and truncated receipts. |
| 5 | Design + bug pass with 4 screenshots attached (--image): 12 numbered issues | muse-wonder-full-1.0 | Fixed 11/12 and found the real cause of the blank slide (slide removal desynced the progress segments). I fixed the rest: a flex rule squeezing the pfp, money tiles, share grid, and the image proxy for IPFS CORP + metadata JSON. |
| 6 | Full repo review: money math, 2026 window, URL offsets, indexer idempotency, SSRF/XSS, memory | muse-wonder-full-1.0 | (running) |

## Example wallets (real 2026 activity)
- Prolific creator: `0x10fc964ef70c8467cd8c53e9ed9347422adf96a8` (@kenny): 213 bounties created in 2026, 1.47 ETH put in, 54 claims. https://poidh-wrapped.fly.dev/w/0x10fc964ef70c8467cd8c53e9ed9347422adf96a8
- Prolific claimer: `0x2481e29895b43e87e547a50fb0bb5aa1e70585eb` (@swiftbotlab): 17 wins from 86 claims. https://poidh-wrapped.fly.dev/w/0x2481e29895b43e87e547a50fb0bb5aa1e70585eb
- Big funder: `0x4200ac338555e25b20c8fe82ac02a5c8d4e5a5b4`: ~3.04 ETH into 275 bounties (113 created). https://poidh-wrapped.fly.dev/w/0x4200ac338555e25b20c8fe82ac02a5c8d4e5a5b4
- ENS demo: `vitalik.eth` funded 1 ETH into mainnet bounty #31.

## 2026 totals (index through Base 72811722 / Arbitrum 535004749 / Ethereum 26670155)
| Chain | Bounties | Claims (pre-hide) | Accepted | ETH posted | ETH paid (net) |
|---|---|---|---|---|---|
| Base | 639 | 5760 | 384 | 9.09 | 6.33 |
| Arbitrum | 171 | 765 | 120 | 3.37 | 2.95 |
| Ethereum | 57 | 432 | 35 | 14.67 | 4.59 |
| All | 867 | 6957 | 539 | 27.13 | 13.87 (fees 0.356) |

## Known gaps
