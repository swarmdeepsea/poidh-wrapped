You are researching data sources for "poidh Wrapped 2026" (a read-only year-in-review web app for poidh.xyz bounties). Do NOT run shell commands (the shell is unavailable); use your web fetch tools and file read/write tools only.

poidh publishes public JSON:
- Per bounty: https://poidh.xyz/<chain>/bounty/<id>/data  (chain slugs: mainnet, arbitrum, base). Example: https://poidh.xyz/base/bounty/1592/data
- Per account: https://poidh.xyz/account/<address>/data  Example: https://poidh.xyz/account/0x4123282cf01ff00d31ce2834863dd266a2fe6806/data
- Also look at https://poidh.xyz/skill.md and https://docs.poidh.xyz/ for any other documented endpoints (lists, feeds, leaderboards, "recent bounties", pagination) that would let us enumerate all bounties per chain cheaply.

Fetch several real examples and answer precisely, citing which URL showed what:
1. Every field of the bounty /data JSON and the account /data JSON: meaning, type, units (wei vs ETH, unix seconds vs ISO). Especially: `id` vs `onChainId`; is `id` unique per chain or global across chains? Is the poidh.xyz URL built from `id`?
2. Contributions: for open/multiplayer bounties ("isJoinedBounty", "isMultiplayer", "hasParticipants"), where do per-participant contribution amounts appear (bounty data? account data `relationship.contributionAmount`)? Does a bounty /data include participants list? Withdrawals?
3. Claims: in bounty /data `claims[]`, is there a createdAt? In account /data `claims[]`, fields claimStatus values (won, not_selected, pending, ...). How to know the winning claim and when it was accepted (any acceptedAt / voteResolution timestamp)?
4. ETH earned: what does account `totals.eth.earned` represent; does it net out the protocol fee? Check the poidh v3 contract source in ref/poidh-v3-src (read the .sol files) for the fee (bps) applied when a claim is accepted, and state the exact formula for the winner payout.
5. Currency: some bounties are in "degen" (Degen chain?) — which chains/currencies exist in the data; our app covers only mainnet, arbitrum, base (ETH).
6. Bounty id ranges: find the highest existing bounty id per chain (mainnet, arbitrum, base) by probing /data (binary search on 404 vs 200; report what a missing id returns). Also find, per chain, the approximate first bounty id created in 2026 (createdAt >= 1767225600 = 2026-01-01T00:00:00Z) by binary search on createdAt.
7. Rate limiting / caching headers observed, response size, any errors.

Write your findings to muse/RESEARCH-endpoints.md as a concise, structured reference (tables welcome) with a final "Recommended indexing strategy" section. Be factual; mark anything unverified as UNVERIFIED.
