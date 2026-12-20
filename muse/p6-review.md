You are doing a rigorous code review of the "poidh Wrapped 2026" repo (shell unavailable — read files; you MAY fix clear bugs directly in the files, but list every change). Focus on correctness of NUMBERS first, then security, then robustness.

Read: METHOD.md, lib/config.mjs, lib/indexer.mjs, lib/enrich.mjs, lib/poidh.mjs, lib/rpc.mjs, lib/wrap.mjs, lib/og.mjs, server/index.mjs, public/app.js, public/index.html, muse/RESEARCH-contracts.md §2.1/§3/§4, muse/RESEARCH-endpoints.md §1b/§3/§4.

Check specifically:
1. Money: wei→ETH conversions, BigInt handling, joins/withdrawals netting, cancelled bounties, refunds (RefundClaimed after cancel), payout vs gross, the 2.5% fee, open bounties where the issuer also joined, any double counting between onchain and account-JSON sources in buildWrap (same bounty/claim counted twice under different ids: web id vs onchain id, v2 vs v3 id collisions, chain mix-ups since Base and Arbitrum share a contract address).
2. Year window: every count filtered to 2026 UTC correctly (created, joined, claim createdAt, acceptance ts). Bounties created before 2026 but won in 2026.
3. URL correctness: bounty web id = onchain id + offset per chain (base 986, arbitrum 180, mainnet 0); claim offsets (base 5316, arbitrum 434, mainnet learned); every link to https://poidh.xyz/<chain>/bounty/<id> uses the web id and correct chain slug.
4. buildAll: totals, topCreators/topClaimers/topFunders logic, fastestAccept, busiestDay, wallets count. Any obviously wrong aggregation.
5. Indexer: decoding with the deployed ABI, ordering of logs, checkpointing (a crash mid-window must not double-apply events on resume — check whether applyLogs is idempotent, e.g. joins arrays pushed twice), handling of reorgs/latest block, offsets calibration.
6. Server security: XSS via user-generated titles in server-rendered meta (esc), JSON boot injection (</script>), the /img proxy (SSRF: IP literals, redirects to private hosts, DNS names resolving to private IPs, size limits, content types, SVG), ENS input validation, path traversal in serveStatic, unbounded caches/memory on a 256MB machine, request amplification against poidh.xyz.
7. Frontend: all API strings escaped, only http(s) links, share URLs correctly encoded, story timers cleaned up.
Write findings to muse/REVIEW.md as a table: severity (bug/risk/nit), file:line, issue, fix applied (yes/no). Fix bugs you are confident about; for anything uncertain, describe it instead of changing it.
