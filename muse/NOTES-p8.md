# NOTES-p8 — frontend fix pass (public/app.js + public/styles.css only)

Scope honoured: only `public/app.js` and `public/styles.css` edited (plus this notes
file). `lib/` and `server/` untouched. No new dependencies. Shell not used; edits
made with file tools only, so nothing was executed — verification is by re-reading
the edited regions (see "Not verified" at the end).

All new API fields (`wrap.headline`, `wrap.role`, `wrap.backed`, `wrap.rank`,
`/api/all` row `name`) are read defensively: every code path below works when the
field is absent/`null` (old API) and uses it when present.

## 1. Role-aware share text — `shareText(w)` rewritten (app.js, share section)

- New `inferRole(w)`: `w.role` if present, else `w.quiet`, else `headline.kind`
  (`quiet`→quiet, `earned`/`claims`→claimer, `contributed`→creator vs funder by
  whether `created` exists and `created.eth >= funded.eth`), else legacy
  inference (earned ≥ put-in → claimer; put-in → creator/funder as above;
  claims submitted → claimer; created → creator; funded → funder; else quiet).
- New `backedCount(w)`: `Number(w.backed)` when `w.backed != null` and finite,
  else `funded.count` (fallback only for funder share copy).
- New `rankText(w)`: `Top <pct>% of <fmtInt(of)> wallet(s)` when `w.rank.pct > 0`
  (just `Top <pct>%` when `of` missing), `''` when rank is null/absent.
- New `headlineClause(w)`: plain-text `"<big> [<unit>] [<label>]"` from
  `wrap.headline`; returns `''` for missing/empty/numerically-zero `big`
  (commas stripped before the zero check).
- `shareText(w)` now builds clauses per role and joins them:
  - claimer → `"<won> win(s)"` (only if `won > 0`), `"<fmtEth(earned)> earned"`
    (only if `earned > 0`); if both are zero and `submitted > 0`,
    `"<submitted> claim(s) submitted"`.
  - creator → `"<created.count> bounty/bounties posted"` (if > 0),
    `"<fmtEth(putUp)> put up"` (if > 0) where `putUp = created.eth` if > 0 else
    `eth.contributed`. Wins/earned are never mentioned for a creator.
  - funder → `"backed <backed> bounty/bounties with <fmtEth(eth)>"` when both
    `backedCount(w) > 0` and `eth > 0` (`eth = funded.eth` if > 0 else
    `eth.contributed`); degrades to backed-only or `"<eth> put up"`.
  - quiet (`w.quiet` or role `quiet`) → existing quiet copy verbatim.
  - If a non-quiet role produces no clause, `headlineClause(w)` is used; if that
    is also empty, the quiet copy is returned. Zero clauses are never emitted,
    so the text can no longer contain "0 wins" or "0 ETH".
  - ` · Top N% of 1,657 wallets` (via `rankText`, comma-formatted with new
    `fmtInt`) is appended before the closing ". pics or it didn't happen 📸"
    whenever `rankText` is non-empty — including the quiet copy, inserted as
    "a quiet year · Top … . 2027 is unexposed film. …".
  - All counts go through the new `plural()` helper and `fmtInt()` (thousands
    separators), e.g. "1 bounty posted", "17 wins".

Examples produced: claimer "My poidh Wrapped 2026: 17 wins, 0.0822 ETH earned. …";
creator "… 213 bounties posted, 1.47 ETH put up. …"; funder "… backed 1 bounty
with 1 ETH. …" (vitalik.eth no longer tweets "0 wins, 0 ETH").

## 2. Cover headline + rank stamps (app.js, `buildWrapSlides`, slide 1 and personality slide)

- Cover stat now prefers `wrap.headline`: renders `headline.big` as-is (server
  formatting preserved, not re-formatted) in `.cs-num .v-num`, plus
  `<span class="v-eth">ETH</span>` when `unit === 'ETH'` (any other non-empty
  unit is shown the same way), and `headline.label` in `.cs-label` (label
  fallbacks by kind when `label` is missing: earned → "ETH earned from proof",
  contributed → "ETH put on the line", claims → "claims submitted"). A headline
  whose `big` is numerically zero, empty, or `kind: 'quiet'` is ignored, so
  slide 1, the share card and `shareText` lead with the same stat.
- Legacy fallback kept unchanged in behaviour (biggest of earned / put-in, else
  claims submitted, else bounties posted), except its labels are now
  pluralised: "1 claim submitted" / "1 bounty posted".
- New `rankStampHtml(w)` returns `<span class="rank-stamp">TOP <pct>% OF
  <fmtInt(of)> WALLETS</span>` (plural-aware, omitted when `of` missing → just
  `TOP <pct>%`; empty string when rank is null/absent).
- Cover slide: rank stamp rendered in a new `.rank-line` div under the chain
  badges and above the "PROOF ✓" stamp.
- Personality slide: rank stamp rendered in a `.rank-line` div under the
  personality stamp. Its title/blurb inline font sizes were also switched to
  height-aware clamps (see §4).
- Summary (`wrapSummaryHtml`): new line under the h2 showing
  `"<backed> bounty/bounties backed"` (from `w.backed`, only when present) and
  `rankText(w)`, joined with " · "; the line is omitted entirely when both are
  absent. This is the one place "bounties backed" is printed, and it uses
  `wrap.backed` (item 5) — the funded slide keeps showing `funded.count`,
  since that slide is specifically "bounties funded".

## 3. New tiny helpers (app.js, top helpers block)

- `export function plural(n, word, pluralWord)` — `Number(n) === 1 ? word :
  (pluralWord || word + 's')`.
- `export function fmtInt(n)` — `Number(n).toLocaleString('en-US')` with a
  string fallback for non-finite input. Used for rank `of` (1,657) and share
  counts.

## 4. Pluralisation sweep (app.js, item 4 of the brief)

Every count-attached noun now goes through `plural()`:

- `monthsChart`: bar `aria-label`/`title` uses `plural(n, noun, 'bounties')`
  (local `plural` variable removed — it shadowed the helper).
- Wrap claims slide: "· N on cancelled bounty/bounties".
- Wrap fun-stats tile: "busiest month · N action/actions".
- Wrap months slide: "with N action/actions".
- Contact-sheet title: "N more pic/pics that got paid".
- Cover fallback labels: claim/claims, bounty/bounties (see §2).
- `rankText` / `rankStampHtml`: wallet/wallets, WALLET/WALLETS.
- Summary backed line: bounty/bounties backed.
- `/all` `topListHtml`: claimers "N win/wins/<claims>", funders
  "N bounty/bounties".
- `/all` cover slide: "bounty/bounties posted.", "N pic/pics submitted as
  proof", tile labels "wallet/wallets showed up", "claim/claims accepted".
- `/all` ETH slide: "bounty/bounties cancelled" tile label.
- `/all` per-chain tiles: "N bounty/bounties · N claim/claims · …".
- `/all` months slide: "N action/actions" for the busiest day.
- `allSummaryHtml` header line: "N bounty/bounties · N claim/claims · …".
- Left alone on purpose: generic copy with no attached count ("No bounties, no
  claims, no pics", "other people's bounties", captions like "most bounties
  posted" on leaderboard slides) and already-singular conditionals (created
  slide caption, monthsChart previously handled N=1).

## 5. `/all` leaderboard names (app.js, `topListHtml`)

- Row label is now `r.name` (trimmed, only when it's a non-empty string) else
  `shortAddr(r.address)` — covers ENS names and `'@farcaster'` handles alike,
  escaped via `esc()`.
- Label still links to `https://poidh.xyz/account/<address>` (new tab), and
  the `/w/<address>` "wrap ↗" link is unchanged.
- When a name is shown, the short address is added as a plain-text chip in
  `.r-meta` before the wrap link, so the address stays visible.
- Leaderboard slide helper text changed from "Tap an address…" to "Tap a name
  or address for their poidh account, or "wrap ↗" for their year."

## 6. Proof-image preloading (app.js, item 6 of the brief)

- New `contactSheetWins(w)` extracts the exact previous contact-sheet
  selection (won claims with a `safeUrl(c.img)`, best-proof image excluded,
  sorted by `payoutEth` desc, `.slice(0, 6)`). `buildWrapSlides` now calls it
  instead of inlining the filter/sort/slice, so the preloader and the slide
  can never drift apart.
- New `preloadProofImages(w)`: no-op for quiet/missing wraps; builds the same
  `/img?u=<encodeURIComponent(url)>` URLs the slides render — best proof first,
  then up to 6 contact-sheet images — de-dupes with `Set`, and creates one
  `new Image()` per URL (`decoding = 'async'`, `fetchPriority = 'high'` on the
  best proof where supported). The `Image` objects are kept in the module-level
  `proofPreloads` array (replaced per wrap) so they aren't GC'd before loading.
- `renderWrap(w)` calls `preloadProofImages(w)` as its first statement — i.e.
  as soon as a wrap is rendered (including the server-boot path), not when the
  contact-sheet slide becomes visible.
- Contact-sheet `<img>`s changed `loading="lazy"` → `loading="eager"` and
  gained `referrerpolicy="no-referrer"` (matching the best-proof img). The
  inline `onerror` retry (`&r=1` after 1.5 s, then `.dead` →
  "didn't develop") is untouched, as is the best-proof IPFS-gateway fallback
  in `wireBestProofImages`. Summary share-card images keep `loading="lazy"`.

## 7. Slide fitting at short viewports (styles.css, item 3 of the brief)

Kept as-is (already present): desktop `.story { height: min(880px,
calc(100dvh - 116px)) }` and the `.slide-photo-pad { overflow-y: auto }`
last-resort internal scroll (plus `.slide { overflow-y: auto }`). The changes
below make content fit before that scroll is needed at 1470×778, 1440×760,
1366×650 and 390×844.

Height-relative type/layout (dvh-based, works everywhere):

- `.big-num`: `clamp(56px,17vw,92px)` → `clamp(40px, min(17vw,11dvh), 92px)`.
- `.slide-title`: → `clamp(24px, min(8vw,5.2dvh), 44px)`.
- `.cover-stat`: margin → `clamp(8px,2.2dvh,18px) 0 6px`; `.cs-num` →
  `clamp(36px, min(15vw,10.5dvh), 84px)` (fixes slide 1's cut-off ETH number).
- `.tile`: padding → `clamp(8px,1.6dvh,12px) 14px`, `min-height` →
  `clamp(76px,13dvh,104px)`. `.tile .v` → `clamp(18px, min(6.2vw,4.4dvh),
  36px)` (fixes slide 5 tile `.v` clipping; `fitTileValues` still shrinks
  further at runtime).
- `.money-tiles .tile .v` → `clamp(28px, min(12vw,7.5dvh), 60px)`.
- `.fraction` → `clamp(48px, min(22vw,13dvh), 110px)`.
- `.months` height → `clamp(100px,22dvh,180px)`, margin-top clamped likewise.
- `.slide-photo-pad`: padding → `clamp(12px,2.6dvh,20px)`, gap →
  `clamp(8px,1.8dvh,14px)`.
- app.js personality slide inline styles: title →
  `clamp(28px,min(9vw,7.5dvh),52px)`, blurb → `clamp(15px,2.8dvh,19px)`
  (fixes the bottom stamp/note clipping on that slide).

Container queries (progressive enhancement over the dvh values):

- `.story` gains `container-type: size; container-name: story;` and
  `.slide-viewport` gains `container-type: size; container-name: slidevp;`
  (both already have explicit/flex sizes, so size containment changes
  nothing else).
- `@supports (height: 1cqh)` re-states `.big-num`, `.cs-num`, `.slide-title`,
  `.slide-photo-pad`, `.tile`, `.tile .v`, `.money-tiles .tile .v`,
  `.fraction`, `.months` and `.rank-stamp` in `cqh` (nearest container =
  the slide viewport), so type scales with the slide itself.
- `@container story (max-height: 720px)`: cover-stat top margin 6px, pfp
  print 92px. `@container story (max-height: 560px)`: `.cs-num` capped at
  `clamp(30px, min(13vw,13cqh), 56px)`, pfp 76px, `.stamp.big` 17px.

Short-height media queries (apply at any width, story chrome only):

- `@media (max-height: 800px)`: sprocket bars 20px (holes 9px); progress
  padding 8/12/2, segments 9px; story-head padding 4/12/6, close button
  38px; slide padding 6/12/10; print padding 9px; caption 8/4/10 at 17px;
  story-nav 6/10/8 with 40px buttons; kicker 11px/2px; `.slide-sub` 13px;
  `.cover-row` margin-top 6px `!important` (beats the inline 14px in app.js);
  cover-stat margin 8/0/2, label 11px/3px; pfp print 92px; stat/fun grids
  gap+margin 10px; tiles `min-height: clamp(64px,16cqh,88px)`; receipt rows
  padding 7px; contact-sheet gap 6px/margin 10px, frame images
  `aspect-ratio: 4/3`; share card image `max-height: 26dvh`; `.stamp.big`
  20px.
- `@media (max-height: 680px)`: story `min-height: 0`; sprockets 14px and
  the bottom sprocket bar hidden (already the case on ≤639px story mode);
  progress 6/10/0, segments 8px/1px border; head 2/10/4 at 11px, close
  34px; slide 4/10/6; print 7px; caption 6/4/8 at 15px; nav 4/10 (+
  safe-area) with 36px/12px buttons, pause 28px; slide pad 10px/gap 6px;
  slide-title margin 3px; tiles min-height 58px, padding 7/10, label 10px;
  pfp 76px; cover-stat margin 6/0/0; rank line 6px, rank stamp 10px/1px;
  contact frames `aspect-ratio: 16/10`, captions clamped to 1 line; share
  card `max-height: 20dvh`, share actions gap 6/margin 8, buttons 38px/12px;
  `.stamp.big` 17px/3px border; month labels 10px.

Rank stamp styling (new): `.rank-stamp` (Space Mono 700, yellow text/border
on translucent ink, −2° rotation, `clamp(10px,1.8dvh,12px)`), `.rank-line`
(`margin-top: clamp(8px,1.8dvh,14px)`), `.photo-red .rank-stamp` lighter
backdrop for the personality slide. Art direction otherwise untouched.

Fit expectations at the named sizes: desktop story heights are 662px
(1470×778 / 1440×760) and 534px (1366×650, where the 680px block also sheds
~90px of chrome); cover number, tile values and chart now scale off the
slide height (dvh, or cqh where supported), and the scrollable receipt
slides keep their internal scroll. 390×844 is > 800px tall, so only the
dvh/cqh clamps and existing mobile story rules apply there.

## Not verified

Shell was off-limits for this pass, so no browser run, screenshot or test
execution was done. The headline/role/rank/`name` rendering and the four
viewport sizes still need a visual check once the server fields land
(especially: a creator and a funder share text, the cover at 1366×650, and
the contact sheet appearing already-loaded).
