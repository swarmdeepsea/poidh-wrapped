You are researching onchain data for "poidh Wrapped 2026". Do NOT run shell commands (shell unavailable); use file read/write and web fetch tools.

Read the poidh sources in this workspace: ref/poidh-v3-src (PoidhV3 Solidity, MIT), ref/poidh-v3-README.md, ref/poidh-v3-docs, and the poidh web app source ref/poidh-app-src (look at utils/config.ts, trpc/routers/*, any abi files, chain config). Also browse github.com/picsoritdidnthappen (other repos, older contract versions v1/v2) if needed.

Produce muse/RESEARCH-contracts.md with:
1. Every poidh contract address per chain (Ethereum mainnet 1, Arbitrum 42161, Base 8453, and any others like Degen) and per version (v1, v2, v3), with deployment block if findable, and which are live in 2026. Cite the file/line or URL.
2. Exact event signatures (Solidity event declarations, with indexed params) for the v3 contract (and v2 if still used in 2026): bounty created, joined/contributed, withdrawn, claim created, claim accepted, vote submitted/resolved, bounty cancelled, refunds, etc. Also compute nothing yourself — just list them; I will compute topic hashes.
3. The protocol fee: exact bps and where it's applied; winner payout formula; who receives the claim NFT.
4. How poidh.xyz's bounty URL id maps to on-chain bounty id (e.g. base bounty 1592 has onChainId 606 — look for an offset constant per chain/version in poidh-app src).
5. Useful view functions (getBounties, getParticipants, bountyContributions, etc.) with signatures.
6. Anything in poidh-app src that shows how they compute "paid", "earned", "inContract" totals for an account.
Be precise and cite sources. Mark unverified items UNVERIFIED.
