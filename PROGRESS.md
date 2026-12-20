# poidh Wrapped 2026 — progress log

Bounty: https://poidh.xyz/base/bounty/1592

| Field | Value |
|---|---|
| Phase | Done — shipped and verified live |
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
- [x] 6. Verify, screenshots, final review. Also: ui-deslop pass (trailing arrows, em dashes, reading instructions removed); OpenBot Teammate first-user test led to: hero print links to /all, story fits short desktop screens, a Pause button, no auto-close on the last slide, CANCELLED stamps, "N on cancelled bounties", tied busiest months, no personality spoiler on the cover, and a new **contact sheet** slide of winning proof photos. `npm run check`: **72/72** after adding claim-offset fallbacks (mainnet's was never learned).

## Muse runs
| # | Prompt summary | Model | Outcome |
|---|---|---|---|
| 0 | Smoke test (write file + shell) | muse-wonder-full-1.0 | File writes OK; Muse's shell sandbox can't nest inside this environment (`sandbox_apply: Operation not permitted`), so all Muse runs use file + web tools only and I run commands. |
| 1 | Explore poidh /data endpoints: fields, contributions, claim timing, earned gross vs net, id ranges per chain, rate limits | muse-wonder-full-1.0 | Excellent. muse/RESEARCH-endpoints.md: found indexer.poidh.xyz API, no acceptedAt anywhere, `totals.eth.earned` is gross pre-fee, 2026 id ranges (mainnet 0-56, arb 180-350, base 986-1624). |
| 2 | Contract research: addresses, versions, event signatures, fee, id offsets, how app computes totals | muse-wonder-full-1.0 | Excellent, caught a trap: workspace PoidhV3.sol events differ from the deployed ABI (extra `round`, `isOpenBounty`, `imageUri`) — would have produced wrong topic hashes. v2 dead after Dec 2025 exploit, so 2026 = v3 only. muse/RESEARCH-contracts.md |
| 3 | Write lib/wrap.mjs: per-wallet wrap + all-poidh wrap from onchain index merged with poidh account JSON; fun stats, archetypes, title categories | muse-wonder-full-1.0 | Good, ran first time. 570 lines, careful wei/BigInt money rules, documented edge cases in muse/NOTES-wrap.md. I verified on live data (geesmike wallet, quiet wallet, global). |
| 4 | Build the whole frontend (index.html, styles.css, app.js): story slides, receipts, share, quiet year, /all, compare, Farcaster SDK ready() | muse-wonder-full-1.0 | Good first draft (~1,300 lines) with the right art direction. Desktop looked strong; mobile had zero side padding, a squeezed pfp print, a blank best-proof slide and truncated receipts. |
| 5 | Design + bug pass with 4 screenshots attached (--image): 12 numbered issues | muse-wonder-full-1.0 | Fixed 11/12 and found the real cause of the blank slide (slide removal desynced the progress segments). I fixed the rest: a flex rule squeezing the pfp, money tiles, share grid, and the image proxy for IPFS CORP + metadata JSON. |
| 6 | Full repo review: money math, 2026 window, URL offsets, indexer idempotency, SSRF/XSS, memory | muse-wonder-full-1.0 | High value: 45 findings in muse/REVIEW.md, ~20 fixed directly, all verified by me with smoke tests. Fixes: a `$&` replacement injection in page(), /img SSRF (manual redirects + DNS private-IP check), streaming size caps, an ENS 500, claim double-count paths, the "biggest win" tile never rendering, and cache caps for 256MB. |
| 7 | Final review with REAL outputs attached (live /api/all + 5 wallet wraps + npm run check output) to hunt wrong numbers | muse-wonder-full-1.0 | Verified every total reconciles: per-chain sums, payout + fee = gross at 2.5%, leaderboards = per-wallet wraps, ids/URLs. Fixed 3 bugs: cancelled-bounty claims were unbucketed (17/86 didn't add up), "Whale" was unreachable behind "First Timer", and months a11y used the wrong noun. Updated METHOD.md. muse/FINAL-REVIEW.md |
| 8 | Final-review fix pass (frontend): role-aware share text, cover headline from wrap.headline, rank stamp, slide fitting for 1440x760 / 1366x650 / 1470x778 / 390x844, leaderboard names, pluralisation, proof-image preload | muse-wonder-full-1.0 | Good: all 6 items done against the new API fields; verified with Playwright at the 4 viewports. I fixed creator share text (it used created-only ETH 1.11 instead of the 1.47 headline), made the contact sheet skip dead upstream images, and stopped the share-card preview cropping. |

## Ship notes (Dec 20, 14:40 IST)
- Live checks passed: `/`, `/all`, `/w/<addr>` (crawler UA gets og/twitter/fc:miniapp + fc:frame meta pointing at the wallet's own 1200x630 / 1200x800 PNGs), `/c/a/b`, ENS (`vitalik.eth` resolves server-side), `/og/<addr>.png` 1200x630, `-sq` 1080x1080, `-3x2` 1200x800, `/og/compare/...`, `/api/*` 404s, `/img` blocks private hosts.
- Perf fix after the first live test: the native resvg addon pushed RSS to ~400MB on a 256MB machine, so the machine was health-flapping. Switched to resvg-wasm, pre-rendered the site/all cards at build, added 512MB swap, and split the poidh queue into two lanes (visitor > enrichment). Live RSS is now 119-156MB. Cold boot from auto-stop is ~6s for the first page; wallet cards take 2-9s on first render (poidh API), then they're cached.
- Muse: 7 substantive runs + 1 smoke test, all on muse-wonder-full-1.0. No quota issues (`muse usage` reported no data).
- Screenshots: shots/ (home, all, kenny wrap, swiftbotlab wrap, compare, quiet year at 1440 and 390; PNG cards: wrap-all-1200x630.png, wrap-kenny-1200x630.png, wrap-kenny-1080x1080.png, wrap-swiftbotlab-1200x630.png, site-og-1200x630.png).

## Example wallets (real 2026 activity)
- Prolific creator: `0x10fc964ef70c8467cd8c53e9ed9347422adf96a8` (@kenny): 213 bounties created in 2026, 1.47 ETH put in, 54 claims. https://poidh-wrapped.fly.dev/w/0x10fc964ef70c8467cd8c53e9ed9347422adf96a8
- Prolific claimer: `0x2481e29895b43e87e547a50fb0bb5aa1e70585eb` (@swiftbotlab): 17 wins from 85 visible claims, 0.0822 ETH earned (net). https://poidh-wrapped.fly.dev/w/0x2481e29895b43e87e547a50fb0bb5aa1e70585eb
- Big funder: `0x4200ac338555e25b20c8fe82ac02a5c8d4e5a5b4`: ~3.04 ETH into 275 bounties (113 created). https://poidh-wrapped.fly.dev/w/0x4200ac338555e25b20c8fe82ac02a5c8d4e5a5b4
- ENS demo: `vitalik.eth` funded 1 ETH into mainnet bounty #31.

## 2026 totals (index through Base 72811722 / Arbitrum 535004749 / Ethereum 26670155)
| Chain | Bounties | Claims visible (onchain) | Accepted | ETH posted | ETH paid (net) |
|---|---|---|---|---|---|
| Base | 639 | 5525 (5760 onchain) | 384 | 7.75 | 6.33 |
| Arbitrum | 171 | 702 (765) | 120 | 3.10 | 2.95 |
| Ethereum | 57 | 411 (432) | 35 | 5.20 | 4.59 |
| All | 867 | 6638 (6957) | 539 | 16.06 | 13.87 (+0.356 fees) |

Claims are those visible on poidh.xyz (it hides 319 banned/spam claims). ETH posted excludes 204 cancelled bounties (refunded). There are 1,657 unique wallets (224 creators, 1,446 claimers).

## Known gaps
- Hidden-claim filtering uses a poidh.xyz /data snapshot, refreshed hourly for open bounties (120 per refresh, polite rate). A claim banned between refreshes still counts until the next pass.
- Indexing runs to chain head with no reorg handling (fine at hourly cadence on L2s and mainnet).
- poidh.xyz profile totals are gross and all-time, so they will differ from our net 2026 numbers by design.
- Proof images load through our /img proxy (IPFS gateways send CORP same-origin). Large images (~600KB) load a beat later on the contact sheet.
- No rate limiting on the API beyond caches and the serial poidh queue.

## Final-review fixes (Dec 20, round 2)
- Share text by role (claimer: wins + ETH earned; creator: bounties posted + ETH put up; funder: backed N with ETH), plus "Top X% of 1,657 wallets". No more "0 wins, 0 ETH".
- Share card: no duplicate of the hero stat (tiles skip it and prefer non-zero values), percentile tile, polaroid no longer overlaps the footer; square version checked.
- Slides fit 1440x760, 1366x650, 1470x778 and 390x844 (clamp/vh sizing). The share slide's lower buttons scroll inside the print below ~700px tall.
- /all leaderboards show ENS or poidh @handles (data/names.json, refreshed hourly in the background; a small slur blocklist falls back to the short address). Pluralisation fixed.
- One "bounties backed" definition everywhere (@kenny: 314 on both). The @kenny 50 vs 52 claim mismatch was poidh labelling seam bounties #986/#180 as v2; now 52/52 with no cross-check mismatches. @swiftbotlab is 85 everywhere.
- Won-claim proof images are preloaded when the wrap renders; the contact sheet over-fetches and hides dead upstream images.
