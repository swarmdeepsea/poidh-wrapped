Fix pass on the poidh Wrapped 2026 frontend (public/app.js, public/styles.css only — do NOT edit lib/ or server/, another engineer is changing those in parallel). Shell unavailable: edit files only, list every change in muse/NOTES-p8.md.

The server API is gaining these fields (code against them, tolerate their absence):
- wrap.headline = { kind: 'earned'|'contributed'|'claims'|'quiet', big: string (formatted number), unit: 'ETH'|'' , label: string } — the ONE headline stat, the same one the share card leads with.
- wrap.role = 'claimer'|'creator'|'funder'|'quiet' (dominant role).
- wrap.backed = number of bounties the wallet has ETH in (created or funded, excluding cancelled/refunded). Use this wherever "bounties backed" is shown.
- wrap.rank = { pct: number (1..100, "Top pct%"), of: number (total wallets, e.g. 1657), by: 'activity' } or null.
- /api/all top lists (topCreators, topClaimers, topFunders) items gain `name` (string|null: ENS, '@farcaster' or null) — display `name` when present, else the short address; keep linking to https://poidh.xyz/account/<address> plus the /w/<address> wrap link.

Fix:
1. Role-aware share text. shareText() hardcodes wins/earned, so creators tweet "4 wins, 0.0107 ETH earned" and vitalik.eth (a funder) tweets "0 wins, 0 ETH". Build it from wrap.role/headline: claimer → "17 wins, 0.0822 ETH earned"; creator → "213 bounties posted, 1.47 ETH put up"; funder → "backed 1 bounty with 1 ETH"; quiet → existing quiet copy. Append " · Top N% of 1,657 wallets" when rank exists. Never output "0 wins" or "0 ETH". Proper singular/plural everywhere.
2. Cover slide (slide 1) headline stat: use wrap.headline when present (fallback to current logic) so slide 1, the share card and the share text lead with the same stat. Add the rank as a small stamp/line on the cover ("TOP 4% OF 1,657 WALLETS") and on the personality slide.
3. Slides clip at short desktop viewports: at 1470x778 slide 1's big ETH number is cut off at the bottom, slide 5's tile .v values clip, and slide 9's bottom note clips. Make every slide fit the visible viewport at 1440x760, 1366x650, 1470x778 and 390x844 with no clipping: scale type with clamp() using vh/dvh (or container queries on the story/slide, e.g. container-type: size + cqh units), shrink the cover big number and kicker/caption spacing on short heights (e.g. @media (max-height: 800px) and (max-height: 680px)), and keep the existing internal scroll only as a last resort. Desktop story height is min(880px, calc(100dvh - 116px)).
4. /all leaderboards: use `name` as described; fix pluralisation everywhere on /all and in wraps (e.g. "1 bounties", "1 wins", "1 claims", "1 actions") with a small plural(n, word, pluralWord) helper.
5. Use wrap.backed for any "bounties backed" text.
6. Preload won-claim proof images as soon as a wrap is rendered (not when the contact-sheet slide becomes visible): create Image() objects for the best proof + up to 6 contact sheet images using the same /img?u= URLs, and render those <img> with loading="eager" so slide 7 has no blank frames. Keep the onerror retry/"didn't develop" handling.
Keep the art direction. No new dependencies.
