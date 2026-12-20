Final review pass on "poidh Wrapped 2026" before ship. Shell unavailable: read files; fix only clear bugs directly in files and list every change. A previous review is in muse/REVIEW.md (don't repeat it; check that its fixes are correct and didn't introduce regressions — especially server/index.mjs /img proxy, page() replacers, getWrap in-flight dedupe, and lib/wrap.mjs claim dedupe/tombstones).

This time you also have REAL OUTPUTS to sanity-check numbers against:
- muse/DATA-SAMPLES.md: live JSON from /api/all and /api/wrap for 5 real wallets (prolific creator @kenny, top claimer, big funder, vitalik.eth, geesmike).
- muse/CHECK-OUTPUT.txt: npm run check output comparing the index against poidh.xyz /data (72/72 fields match).

Look for WRONG NUMBERS and internal inconsistencies in those outputs, e.g.:
- totals that don't add up (perChain sums vs totals; ethPaid + fees vs gross; wins > claims; earned > sum of payouts; contributed vs created.eth + funded.eth; months array sum vs action counts; favouriteChain share).
- items whose status, amount, url chain slug or id look wrong (url id must be web id: base onchain+986, arbitrum +180, mainnet +0).
- personality/archetype choices that contradict the stats; fun stats that are implausible; dates outside 2026.
- topCreators/topClaimers/topFunders ordering and values vs the per-wallet wraps of the same addresses (e.g. kenny's created count in topCreators vs his wrap).
Trace each suspicious number back to the code in lib/wrap.mjs and explain whether it is a bug or a defensible definition. Fix real bugs. Also re-read METHOD.md and update it if any definition there no longer matches the code (keep its tone and format).

Write findings to muse/FINAL-REVIEW.md: a table (severity, where, issue, evidence from the samples, fixed yes/no) plus a short "numbers I verified" list.
