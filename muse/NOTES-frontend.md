# Frontend notes — poidh Wrapped 2026

## Files written

- `public/index.html` — shell with `<!--META-->` in `<head>` (no `<title>` of its own) and `<!--BOOT-->` immediately before the module script. Preloads Anton, links `/styles.css`, defines `window.EXAMPLES` with three placeholder addresses (`0x00…01/02/03`) for you to fill in.
- `public/styles.css` — all styling. @font-face for Anton, Space Mono (400/700), Permanent Marker, Archivo variable (weight 100–900), all `font-display: swap`. DARKROOM / PROOF SHEET palette matched to `lib/og.mjs`. Film grain is an inline SVG feTurbulence data-URI fixed layer. `prefers-reduced-motion` disables the develop animation, shimmer, and transitions.
- `public/app.js` — single ES module (no imports, no build). Client router (History API) for `/`, `/w/:q`, `/all`, `/c/:a/:b`. Story engine: film-frame progress segments, tap-left/right + prev/next buttons, Arrow keys + Space, swipe, hold-to-pause (>250ms), 5.5s auto-advance (paused when tab hidden or reduced motion), Esc → summary. Slides skip when their data is absent; quiet years get the 3-slide unexposed-film story. Everything from the API goes through `esc()`; links/images pass `safeUrl()` (http(s) only).
- `public/icon.svg` — tiny tilted instant print with a red dot (also used as favicon and topbar mark).

## Behaviour worth knowing

- `/w/:q` with `window.__BOOT__.wrap` renders instantly with no fetch. Boot data is only reused when its address/ENS matches the URL, so SPA navigation to a second wallet fetches correctly.
- Without boot data: skeleton print with "developing 0x12…ab…" then `GET /api/wrap/:q`. A 400 routes back to the landing form with the server's message shown inline (prefilled via `/?q=`).
- Best-proof slide: the image uses `loading=lazy` + `referrerpolicy=no-referrer`; on error the slide removes itself.
- Share: `/og/<slug>.png` (download attr), `/og/<slug>-sq.png`, X intent, Farcaster compose (`embeds[]`), copy link, compare prefill (`/?compare=<slug>`), link to `/all`. Slug = ENS or address, matching the server.
- Compare highlights each numeric row's winner with a yellow cell + ★ and prints a verdict line; download uses the server's `/og/compare/:a/:b.png`.
- Farcaster mini app: when framed or `?miniApp=true`, dynamically imports `https://esm.sh/@farcaster/miniapp-sdk` and calls `sdk.actions.ready()` after first render, wrapped so failure never blocks.
- Story tap handling deliberately ignores taps on real links/buttons inside slides (and pauses the story for 4s), so receipts and share buttons stay clickable.

## Things for you to wire up

1. **Example wallets**: replace the three placeholder `q` values in `window.EXAMPLES` in `public/index.html` with real, interesting 2026 wallets.
2. **`/icon.png`**: the server's mini-app embed references `${ORIGIN}/icon.png` as the splash image. Render `public/icon.svg` to a PNG (e.g. 512×512 on `#F3ECDD`) and drop it in as `public/icon.png`.
3. **Fonts**: expected at `/fonts/Anton-Regular.ttf`, `SpaceMono-Regular.ttf`, `SpaceMono-Bold.ttf`, `PermanentMarker-Regular.ttf`, `Archivo-var.ttf` (same files `lib/og.mjs` already reads from `public/fonts/`).
4. **METHOD.md**: "How we count" links point at `https://github.com/swarmdeepsea/poidh-wrapped/blob/main/METHOD.md` — make sure that file exists on `main`, or adjust the URL in `public/app.js` (`METHOD_URL`).
5. `public/app.js` is ~49KB unminified, slightly over the 40KB ideal; gzip will bring it well under. Split into `public/js/*.js` only if you want finer caching.

## Not verified (no shell this session)

I couldn't run the server or a browser: please check first paint on `/w/<known wallet>` (boot path), the quiet-year story, `/all`, a compare, and the hero develop animation at 390px and 1440px. One thing to eyeball: story slides with long receipt lists scroll internally — confirm the scroll feels right under touch, since swipe-to-navigate is horizontal-only by design.
