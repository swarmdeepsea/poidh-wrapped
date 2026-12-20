# Design + bug fix pass — changes

Files touched: `public/styles.css`, `public/app.js`. `public/index.html` needed no changes.
Not run or screenshot-verified (shell unavailable in this pass) — please re-shoot
390px landing, story at 390×844, best-proof slide, and a 360px pass.

## Numbered fixes

1. **Mobile side padding.** The root cause was `.hero { padding: 26px 0 40px }` zeroing the
   `.wrap` horizontal pad. Now there's one `--page-pad: 20px` variable used by `.wrap`,
   `.narrow`, `.topbar`, `.footer .inner`, `.skeleton`, `.summary`, `.compare-head`,
   `.sheet`, `.error-page`, `.noscript`, and `.hero` only overrides the vertical padding.
   Summary boxes and the compare box get slightly tighter inner padding below 640px.

2. **Hero print on mobile.** Below 640px the hero grid becomes a flex column and
   `.hero-print` is `order: -1` at `min(70%, 320px)` wide, still tilted, above the headline,
   with a compact caption. Headline uses `clamp(34px, 10.5vw, 44px)` and tighter lede/form
   spacing on mobile so the input stays in the first screen at 390×844. Desktop unchanged.

3. **Mobile header.** Brand is `white-space: nowrap` at 15px with a 24px icon below 640px.
   Nav now carries long/short labels (`All of poidh` / `All`, `Compare`) toggled at 640px;
   nav links never wrap and gained vertical tap padding. `headerHtml()` wraps sprockets +
   header in `.site-chrome` so story mode can hide it as one unit.

4. **Story fills the viewport on mobile.** `mountStory()` adds `body.story-open`. Below
   640px that hides `.site-chrome`, `.summary` and `.footer`, locks body scroll, hides the
   story's bottom sprocket strip, and makes `.story` exactly `100dvh`: sprockets, progress
   frames, one-line meta row (ellipsis who + count + close), slide fills the rest, compact
   nav with safe-area padding. `finish()` / cleanup remove the class so the summary returns.
   Desktop keeps the framed column.

5. **Best-proof slide.** Image is now `loading="eager" fetchpriority="high" decoding="async"`
   (also applied to the pfp and the share-slide card; summary cards below the fold keep lazy).
   A "developing proof…" shimmer skeleton sits in the print until `load` fades the image in.
   `wireBestProofImages()` (now wired inside `mountStory`) retries IPFS URLs through
   `https://ipfs.io/ipfs/<cid…>` then `https://dweb.link/ipfs/<cid…>` (skipping a gateway
   that equals the original; subpaths/query after the CID are preserved). Only when every
   source fails is the slide removed — via a new `removeSlideAt()` that also removes its
   progress segment and fixes index/count (the old `wireBestProof` removed the slide DOM only,
   desyncing segments, count and active slide — that was the blank slide). Slide is still
   skipped entirely when `bestProof`/image URL is missing. Cached-broken images
   (`complete` + `naturalWidth 0`) re-trigger the error path.

6. **Receipt rows.** New stacked row (`receiptRow()`): the whole row is one link to
   poidh.xyz with ↗; title on its own line, 2-line `-webkit-line-clamp`, `overflow-wrap:
   anywhere`; meta line below (chain · date · status stamp); amount right-aligned on the
   title line with a small ETH. Old single-line flex + dotted-leader layout removed.
   Claim/bounty status uses a new legible `.status-stamp` (11px Anton, 2px border, light
   backing so it reads on ink boxes; muted variant for pending/not selected/cancelled)
   instead of the tiny rotated stamp. Top-creator/claimer/funder and kinds rows restyled
   to match.

7. **Cover slide.** The pfp caption was hardcoded `the photographer`; it now uses
   `wrap.fun.personality.name` (falling back to the display name). Added a headline stat in
   huge Anton filling the empty middle: ETH earned if it's the larger ETH figure, else ETH
   put in, else claims submitted, else bounties posted — ETH shown as a small yellow
   Space Mono suffix, with a mono label under it.

8. **Fun numbers.** ETH tiles now render number + small `ETH` suffix instead of
   `0.01128 ETH` in Anton; `.tile .v` is `nowrap` at `clamp(20px, 6.2vw, 36px)`, and a small
   `fitTileValues()` shrinks any overflowing tile/cover value in 2px steps until it fits one
   line. Fitting runs when a slide becomes active and on window resize (hidden slides are
   skipped, then fitted on show). Tile grids use `minmax(0,1fr)` so they can't force overflow.

9. **Months.** Month letters and counts are now 11px bold; the busiest bar's count is always
   rendered and gets a red pill (`.busiest-count`) so it can't be missed.

10. **Money slide.** Both numbers use `ethBigHtml()`: Anton number + `ETH` as a small
    Space Mono suffix; tile labels shortened to "put in" / "earned" to avoid duplication.
    Same treatment on the all-poidh ETH slide for consistency. New `fmtEthNum()` underpins
    `fmtEth()` (and no longer strips trailing zeros off integers without a decimal point).

11. **Summary page.** Uses the same `bountyReceipt()`/`claimReceipt()`, so it gets the new
    rows and stamps automatically.

12. **Contrast, focus, overflow.** `--red-dark: #B92E1B` backs white text (buttons, red
    tiles, red badges, personality slide) and `.kicker.red` text on paper — brand red
    `#E0412A` failed AA at small sizes. `--faded` darkened to `#635846`. `.badge` now sets
    `color: var(--ink)` explicitly — the "BASE" chip was inheriting paper-white from the
    dark cover photo onto yellow. Status stamps on ink use light red/blue variants.
    Focus rings are now an ink outline + yellow halo (inverted on dark surfaces) — yellow
    alone was near-invisible on paper. `overflow-x: clip` on html/body, `img { max-width:
    100% }`, break-word on slide/summary/compare headings and captions at small widths.

## app.js bugs found and fixed

- **Keyboard stayed live after the story.** `onKey` only checked the story was in the DOM,
  so after Esc/last slide (or scrolling to the summary) arrows and Space still drove the
  story and blocked page scroll. It now bails when finished/destroyed, when a modifier key
  is held, in contentEditable fields, and unless the story covers >50% of the viewport.
- **Timer/RAF leaks.** The rAF loop ran forever after finishing and re-rendered progress
  every frame even when paused. There's now `startLoop()/stopLoop()`, the loop stops on
  finish, a `destroyed` flag guards ticks, and cleanup clears the hold-pause, link-pause
  and swipe timers plus the resize listener (previously only rAF + 2 listeners were cleared).
- **Hold could navigate.** A 250ms hold released before the 300ms tap check still counted
  as a tap. A `wasHold` flag set by the hold timer now suppresses that click.
- **Swipe flag could stick.** `swiped` was only cleared if a click followed; it now also
  auto-resets after 400ms.
- **Tab-switch time spikes.** Frame delta clamped to 250ms so returning to the tab can't
  fast-forward a slide.
- **Stale fetch races.** Two fast navigations between wallets (or all/compare) could render
  whichever fetch finished last. A `routeSeq` token is bumped per route and every async
  render bails if superseded, in both success and error paths.
- **History.** The SPA link interceptor hijacked cmd/ctrl/shift/middle clicks (breaking
  open-in-new-tab) — it now only handles plain left clicks. `navigate()` to the current URL
  no longer pushes duplicate entries. `history.scrollRestoration = 'manual'` plus explicit
  scroll-to-top on landing renders makes Back land predictably; `#compare` still scrolls
  to the compare box.
- **Best-proof removal desync** (see item 5) — removed the old `wireBestProof` entirely.
- **Focus after story.** Finishing now moves focus to the summary heading (`tabindex=-1`)
  instead of leaving it on the close button.
- **Copy buttons.** Repeated clicks no longer stack restore timers; the restore checks the
  button is still connected.
- **Tap zones after finish** no longer navigate a dead story.

## Checked and left alone

- Summary share-card images keep `loading="lazy"` (below the fold, real scrolling page).
- The `window.__BOOT__` first-paint path, Farcaster mini-app hook, and `esc()`/`safeUrl()`
  usage all looked correct; every new template goes through the same escaping.
- Old `.receipt .amt/.meta` helper rules remain in CSS only for safety with any cached
  markup; the dotted-leader rules are gone.
