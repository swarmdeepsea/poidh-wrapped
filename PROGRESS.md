# poidh Wrapped 2026 — progress log

Bounty: https://poidh.xyz/base/bounty/1592

| Field | Value |
|---|---|
| Phase | 2 — indexer |
| Live URL | (pending) |
| Repo URL | (pending) |
| Blockers | none |

## Phases
- [x] 0. Setup: dir, Muse CLI found (`muse exec` headless; models: muse-wonder-full-1.0 (strongest), muse-wonder-1.0, muse-ember-1.x, muse-spark-1.x), gh has swarmdeepsea, fly authed.
- [x] 1. Research: poidh /data endpoints, indexer.poidh.xyz API, deployed v3 ABI, id offsets (base 986, arb 180, mainnet 0), 2.5% fee (muse/RESEARCH-*.md)
- [ ] 2. Indexer + data
- [ ] 3. Server + OG images
- [ ] 4. Frontend
- [ ] 5. Repo + deploy
- [ ] 6. Verify, screenshots, final review

## Muse runs
| # | Prompt summary | Model | Outcome |
|---|---|---|---|
| 0 | Smoke test (write file + shell) | muse-wonder-full-1.0 | File writes OK; Muse's shell sandbox can't nest inside this environment (`sandbox_apply: Operation not permitted`), so all Muse runs use file + web tools only and I run commands. |
| 1 | Explore poidh /data endpoints: fields, contributions, claim timing, earned gross vs net, id ranges per chain, rate limits | muse-wonder-full-1.0 | Excellent. muse/RESEARCH-endpoints.md: found indexer.poidh.xyz API, no acceptedAt anywhere, `totals.eth.earned` is gross pre-fee, 2026 id ranges (mainnet 0-56, arb 180-350, base 986-1624). |
| 2 | Contract research: addresses, versions, event signatures, fee, id offsets, how app computes totals | muse-wonder-full-1.0 | Excellent, caught a trap: workspace PoidhV3.sol events differ from the deployed ABI (extra `round`, `isOpenBounty`, `imageUri`) — would have produced wrong topic hashes. v2 dead after Dec 2025 exploit, so 2026 = v3 only. muse/RESEARCH-contracts.md |
| 3 | Write lib/wrap.mjs: per-wallet wrap + all-poidh wrap from onchain index merged with poidh account JSON; fun stats, archetypes, title categories | muse-wonder-full-1.0 | Good, ran first time. 570 lines, careful wei/BigInt money rules, documented edge cases in muse/NOTES-wrap.md. I verified on live data (geesmike wallet, quiet wallet, global). |

## Example wallets

## Known gaps
