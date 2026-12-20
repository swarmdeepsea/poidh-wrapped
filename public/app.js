// poidh Wrapped 2026 — frontend. Vanilla ES module, no build step.

const app = document.getElementById('app');
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const ORIGIN = location.origin;
const METHOD_URL = 'https://github.com/swarmdeepsea/poidh-wrapped/blob/main/METHOD.md';
const BOUNTY_URL = 'https://poidh.xyz/base/bounty/1592';
const CHAIN_NAMES = { base: 'Base', arbitrum: 'Arbitrum', mainnet: 'Ethereum' };
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/* ---------- tiny helpers ---------- */

export function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function safeUrl(u) {
  if (typeof u !== 'string') return null;
  const t = u.trim();
  return /^https?:\/\/[^\s"<>]+$/i.test(t) ? t : null;
}

export function shortAddr(a) {
  const s = String(a || '');
  return s.length > 12 ? `${s.slice(0, 6)}…${s.slice(-4)}` : s;
}

export function displayName(w) {
  if (!w) return '';
  if (w.ens) return w.ens;
  if (w.profile && w.profile.farcaster) return '@' + w.profile.farcaster;
  if (w.profile && w.profile.name) return w.profile.name;
  return shortAddr(w.address);
}

export function fmtEthNum(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v === 0) return '0';
  const sign = v < 0 ? '-' : '';
  const a = Math.abs(v);
  let s;
  if (a >= 100) s = a.toFixed(2);
  else if (a >= 1) s = a.toFixed(4);
  else s = a.toPrecision(4);
  if (s.includes('.')) s = s.replace(/\.?0+$/, '');
  return `${sign}${s}`;
}

export function fmtEth(n) {
  return `${fmtEthNum(n)} ETH`;
}

export function plural(n, word, pluralWord) {
  return Number(n) === 1 ? word : (pluralWord || `${word}s`);
}

export function fmtInt(n) {
  const v = Number(n);
  return Number.isFinite(v) ? v.toLocaleString('en-US') : String(n == null ? '0' : n);
}

/* Anton number with ETH as a small Space Mono suffix (items 8 & 10) */
function ethBigHtml(n) {
  return `<span class="v-num">${esc(fmtEthNum(n))}</span><span class="v-eth">ETH</span>`;
}

/* receipt amount: number + small ETH */
function ethAmtHtml(n) {
  return `${esc(fmtEthNum(n))} <span class="r-eth">ETH</span>`;
}

export function fmtDate(ts) {
  const t = Number(ts);
  if (!Number.isFinite(t) || !t) return '';
  const d = new Date(t * 1000);
  return `${MONTH_SHORT[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

export function sprockets(extra) {
  return `<div class="sprockets ${extra || ''}" aria-hidden="true">${'<i></i>'.repeat(24)}</div>`;
}

function stamp(label, cls) {
  return `<span class="stamp ${cls || ''}">${esc(label)}</span>`;
}

function extLink(url, label, cls) {
  const u = safeUrl(url);
  if (!u) return esc(label);
  return `<a class="${cls || ''}" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`;
}

/* ---------- receipts ---------- */

function statusStamp(label, cls) {
  return `<span class="status-stamp ${cls || ''}">${esc(label)}</span>`;
}

function receiptRow(url, title, amtHtml, metaText, stampHtml) {
  const inner = `<span class="r-top"><span class="r-title">${esc(title)}</span>${amtHtml ? `<span class="r-amt">${amtHtml}</span>` : ''}</span>
    <span class="r-meta">${metaText ? `<span>${esc(metaText)}</span>` : ''}${stampHtml || ''}${url ? '<span class="go" aria-hidden="true">↗</span>' : ''}</span>`;
  const u = safeUrl(url);
  return `<li class="receipt">${u
    ? `<a class="receipt-link" href="${esc(u)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(title)} on poidh.xyz">${inner}</a>`
    : `<span class="receipt-plain">${inner}</span>`}</li>`;
}

function bountyReceipt(it, opts) {
  const o = opts || {};
  const title = (it.title || 'Untitled bounty').trim() || 'Untitled bounty';
  const amt = o.amtKey ? it[o.amtKey] : it.amountEth;
  const meta = [CHAIN_NAMES[it.chain] || it.chain || '', it.createdAt ? fmtDate(it.createdAt) : ''].filter(Boolean).join(' · ');
  const auto = it.status === 'cancelled' ? 'CANCELLED' : it.status === 'refunded' ? 'REFUNDED' : it.status === 'voting' ? 'VOTING' : '';
  return receiptRow(it.url, title, ethAmtHtml(amt), meta,
    o.stamp ? statusStamp(o.stamp, o.stampCls || '') : auto ? statusStamp(auto, 'muted') : '');
}

function claimReceipt(it) {
  const title = (it.bountyTitle || it.title || 'Claim').trim() || 'Claim';
  const won = it.status === 'won';
  const meta = [CHAIN_NAMES[it.chain] || it.chain || '', it.createdAt ? fmtDate(it.createdAt) : ''].filter(Boolean).join(' · ');
  let stampHtml;
  let amtHtml = '';
  if (won) {
    stampHtml = statusStamp(Number(it.payoutEth) > 0 ? 'PAID' : 'WON');
    if (Number(it.payoutEth) > 0) amtHtml = ethAmtHtml(it.payoutEth);
  } else if (it.status === 'pending') stampHtml = statusStamp('PENDING', 'muted');
  else if (it.status === 'bounty_cancelled') stampHtml = statusStamp('BOUNTY CANCELLED', 'muted');
  else stampHtml = statusStamp('NOT SELECTED', 'muted');
  return receiptRow(it.url, title, amtHtml, meta, stampHtml);
}

function receiptList(items, fn) {
  if (!items || !items.length) return '<p class="mono" style="font-size:13px">Nothing here yet this year.</p>';
  return `<ul class="receipts">${items.map(fn).join('')}</ul>`;
}

/* short ETH for small fun tiles (receipts keep full precision) */
function tileEth(x) {
  const n = Number(x) || 0;
  return n >= 1 ? Number(n.toFixed(2)) : Number(n.toPrecision(3));
}

/* ---------- months histogram ---------- */

const MONTH_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function tiedMonths(months, busiest) {
  const m = Array.isArray(months) ? months.map(Number) : [];
  const top = busiest ? Number(busiest.count) : Math.max(0, ...m);
  const names = m.map((c, i) => (c === top && top > 0 ? MONTH_LONG[i] : null)).filter(Boolean);
  return names.length > 1 ? names.join(' & ') : (busiest && busiest.name) || names[0] || '';
}

function monthsChart(months, busiest, onPaper, noun = 'action') {
  const m = Array.isArray(months) && months.length === 12 ? months : Array(12).fill(0);
  const max = Math.max(1, ...m.map(Number));
  const busiestIdx = busiest && typeof busiest.month === 'number' ? busiest.month : m.indexOf(Math.max(...m.map(Number)));
  const bars = m.map((c, i) => {
    const n = Number(c) || 0;
    const h = Math.max(3, Math.round((n / max) * 100));
    const label = `${MONTH_SHORT[i]}: ${n} ${plural(n, noun, noun === 'bounty' ? 'bounties' : undefined)}`;
    const isBusiest = i === busiestIdx && n > 0;
    return `<div class="bar-col">
      <span class="count${isBusiest ? ' busiest-count' : ''}" aria-hidden="true">${n || ''}</span>
      <div class="bar ${isBusiest ? 'busiest' : ''}" style="height:${h}%" role="img" aria-label="${esc(label)}" title="${esc(label)}"></div>
    </div>`;
  }).join('');
  const labels = MONTH_SHORT.map((x) => `<span aria-hidden="true">${x[0]}</span>`).join('');
  return `<div>
    <div class="months ${onPaper ? 'on-paper' : ''}" role="group" aria-label="${esc(noun === 'bounty' ? 'Bounties created per month, January to December 2026' : 'Actions per month, January to December 2026')}">${bars}</div>
    <div class="months-labels">${labels}</div>
    <p class="visually-hidden">${esc(m.map((c, i) => `${MONTH_SHORT[i]} ${Number(c) || 0}`).join(', '))}</p>
  </div>`;
}

/* ---------- share ---------- */

function shareSlug(w) { return encodeURIComponent(w.ens || w.address || ''); }

/* Dominant role: server wrap.role wins, then headline kind, then old-API inference */
function inferRole(w) {
  if (!w) return 'quiet';
  if (w.role) return w.role;
  if (w.quiet) return 'quiet';
  const kind = w.headline && w.headline.kind;
  if (kind === 'quiet') return 'quiet';
  if (kind === 'earned' || kind === 'claims') return 'claimer';
  const earned = Number(w.eth && w.eth.earned) || 0;
  const putIn = Number(w.eth && w.eth.contributed) || 0;
  const createdN = (w.created && Number(w.created.count)) || 0;
  const fundedN = (w.funded && Number(w.funded.count)) || 0;
  if (kind === 'contributed') return createdN > 0 && (fundedN === 0 || Number(w.created.eth) >= Number(w.funded && w.funded.eth)) ? 'creator' : 'funder';
  if (earned > 0 && earned >= putIn) return 'claimer';
  if (putIn > 0) return createdN > 0 && (fundedN === 0 || Number(w.created.eth) >= Number(w.funded && w.funded.eth)) ? 'creator' : 'funder';
  if (w.claims && Number(w.claims.submitted) > 0) return 'claimer';
  if (createdN > 0) return 'creator';
  if (fundedN > 0) return 'funder';
  return 'quiet';
}

/* Bounties this wallet has ETH in (server wrap.backed; fallback = funded count) */
function backedCount(w) {
  if (w && Number.isFinite(Number(w.backed)) && w.backed != null) return Number(w.backed);
  return (w && w.funded && Number(w.funded.count)) || 0;
}

function rankText(w) {
  const r = w && w.rank;
  if (!r || !(Number(r.pct) > 0)) return '';
  return Number(r.of) > 0 ? `Top ${Number(r.pct)}% of ${fmtInt(r.of)} ${plural(r.of, 'wallet')}` : `Top ${Number(r.pct)}%`;
}

function rankStampHtml(w) {
  const r = w && w.rank;
  if (!r || !(Number(r.pct) > 0)) return '';
  const label = Number(r.of) > 0 ? `TOP ${Number(r.pct)}% OF ${fmtInt(r.of)} ${plural(r.of, 'wallet').toUpperCase()}` : `TOP ${Number(r.pct)}%`;
  return `<span class="rank-stamp">${esc(label)}</span>`;
}

/* Headline as a plain-text clause, e.g. "0.0822 ETH earned" — never a zero stat */
function headlineClause(w) {
  const h = w && w.headline;
  if (!h || h.big == null) return '';
  const big = String(h.big).trim();
  if (!big || Number(big.replace(/,/g, '')) === 0) return '';
  const amount = h.unit ? `${big} ${h.unit}` : big;
  return h.label ? `${amount} ${h.label}` : amount;
}

function shareText(w) {
  const role = inferRole(w);
  const rank = rankText(w);
  const rankSuffix = rank ? ` · ${rank}` : '';
  if (w.quiet || role === 'quiet') {
    return `My poidh Wrapped 2026: a quiet year${rankSuffix}. 2027 is unexposed film. pics or it didn't happen 📸`;
  }
  const won = (w.claims && Number(w.claims.won)) || 0;
  const submitted = (w.claims && Number(w.claims.submitted)) || 0;
  const earned = Number(w.eth && w.eth.earned) || 0;
  const contributed = Number(w.eth && w.eth.contributed) || 0;
  const createdN = (w.created && Number(w.created.count)) || 0;
  const createdEth = Number(w.created && w.created.eth) || 0;
  const fundedEth = Number(w.funded && w.funded.eth) || 0;
  const backed = backedCount(w);
  const clauses = [];
  if (role === 'creator') {
    if (createdN > 0) clauses.push(`${fmtInt(createdN)} ${plural(createdN, 'bounty', 'bounties')} posted`);
    // same figure as the cover/share card headline (all ETH the wallet put in)
    const putUp = contributed > 0 ? contributed : createdEth;
    if (w.headline && w.headline.unit === 'ETH' && w.headline.big) clauses.push(`${w.headline.big} ETH put up`);
    else if (putUp > 0) clauses.push(`${fmtEth(putUp)} put up`);
  } else if (role === 'funder') {
    const eth = fundedEth > 0 ? fundedEth : contributed;
    if (backed > 0 && eth > 0) clauses.push(`backed ${fmtInt(backed)} ${plural(backed, 'bounty', 'bounties')} with ${fmtEth(eth)}`);
    else if (backed > 0) clauses.push(`backed ${fmtInt(backed)} ${plural(backed, 'bounty', 'bounties')}`);
    else if (eth > 0) clauses.push(`${fmtEth(eth)} put up`);
  } else { /* claimer (and any unknown role with claim activity) */
    if (won > 0) clauses.push(`${fmtInt(won)} ${plural(won, 'win')}`);
    if (earned > 0) clauses.push(`${fmtEth(earned)} earned`);
    if (!clauses.length && submitted > 0) clauses.push(`${fmtInt(submitted)} ${plural(submitted, 'claim')} submitted`);
  }
  if (!clauses.length) {
    const hc = headlineClause(w);
    if (hc) clauses.push(hc);
  }
  if (!clauses.length) {
    return `My poidh Wrapped 2026: a quiet year${rankSuffix}. 2027 is unexposed film. pics or it didn't happen 📸`;
  }
  return `My poidh Wrapped 2026: ${clauses.join(', ')}${rankSuffix}. pics or it didn't happen 📸`;
}

function shareActionsHtml(w, isAll) {
  const slug = isAll ? 'all' : shareSlug(w);
  const pageUrl = isAll ? `${ORIGIN}/all` : `${ORIGIN}/w/${slug}`;
  const text = isAll
    ? 'All of poidh, wrapped: every bounty of 2026. pics or it didn\'t happen 📸'
    : shareText(w);
  const xUrl = `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(pageUrl)}`;
  const fcUrl = `https://farcaster.xyz/~/compose?text=${encodeURIComponent(text)}&embeds[]=${encodeURIComponent(pageUrl)}`;
  return `<div class="share-actions">
    <a class="btn red" href="/og/${slug}.png" download>Download PNG (1200×630)</a>
    <a class="btn plain" href="/og/${slug}-sq.png" download>Square (1080×1080)</a>
    <a class="btn" href="${esc(xUrl)}" target="_blank" rel="noopener noreferrer">Share on X</a>
    <a class="btn" href="${esc(fcUrl)}" target="_blank" rel="noopener noreferrer">Share on Farcaster</a>
    <button type="button" class="btn yellow" data-copy="${esc(pageUrl)}">Copy link</button>
    ${isAll ? '' : `<a class="btn plain" href="/?compare=${slug}">Compare with a friend</a>
    <a class="btn plain" href="/all">See all of poidh 2026</a>`}
  </div>`;
}

function wireCopyButtons(root) {
  root.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const url = btn.getAttribute('data-copy');
      const old = btn.textContent;
      try {
        await navigator.clipboard.writeText(url);
        btn.textContent = 'Copied ✓';
      } catch {
        btn.textContent = url;
      }
      if (btn._copyTimer) clearTimeout(btn._copyTimer);
      btn._copyTimer = setTimeout(() => { if (btn.isConnected) btn.textContent = old; }, 2200);
    });
  });
}

/* ---------- story engine ---------- */

let storyCleanup = null;

function mountStory(slides, whoLabel, onFinish) {
  if (storyCleanup) { storyCleanup(); storyCleanup = null; }
  const el = document.createElement('div');
  el.className = 'story-shell';
  el.innerHTML = `
    <div class="story" role="region" aria-label="${esc(whoLabel)} story">
      ${sprockets()}
      <div class="story-progress" aria-hidden="true">
        ${slides.map(() => '<div class="seg"><div class="fill"></div></div>').join('')}
      </div>
      <div class="story-head">
        <span class="who">${esc(whoLabel)}</span>
        <span aria-live="polite" class="slide-count mono"></span>
        <button type="button" class="story-close" aria-label="Skip story, go to summary">×</button>
      </div>
      <div class="slide-viewport">
        ${slides.map((s, i) => `<section class="slide${i === 0 ? ' active' : ''}" data-slide="${esc(s.id)}" aria-label="${esc(s.label || s.id)}">${s.html}</section>`).join('')}
      </div>
      <div class="story-nav">
        <button type="button" data-dir="-1" aria-label="Previous slide">← prev</button>
        <span class="story-hint">tap sides to move <span class="paused-tag" hidden>· paused</span></span>
        <button type="button" class="story-pause" aria-pressed="false" data-no-nav>Pause</button>
        <button type="button" data-dir="1" aria-label="Next slide">next →</button>
      </div>
      ${sprockets('bottom')}
    </div>`;
  document.body.classList.add('story-open');

  const storyEl = el.querySelector('.story');
  const segEls = Array.from(el.querySelectorAll('.seg'));
  const slideEls = Array.from(el.querySelectorAll('.slide'));
  const slideDefs = slides.slice();
  const countEl = el.querySelector('.slide-count');
  const pausedTag = el.querySelector('.paused-tag');
  const DURATION = 5500;
  let idx = 0;
  let elapsed = 0;
  let lastTick = null;
  let raf = null;
  let holdPaused = false;
  let userPaused = false;
  let finished = false;
  let pressTimer = null;
  let pressedAt = 0;
  let wasHold = false;
  let userPauseTimer = null;
  let swipeResetTimer = null;
  let destroyed = false;
  let touchStartX = null;
  let touchStartY = null;

  let manualPaused = false;
  const isPaused = () => REDUCED || holdPaused || userPaused || manualPaused || document.hidden || finished;
  const pauseBtn = el.querySelector('.story-pause');
  if (REDUCED && pauseBtn) pauseBtn.hidden = true;
  pauseBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    manualPaused = !manualPaused;
    pauseBtn.textContent = manualPaused ? 'Play' : 'Pause';
    pauseBtn.setAttribute('aria-pressed', String(manualPaused));
    lastTick = null;
    renderProgress();
  });

  function renderProgress() {
    segEls.forEach((seg, i) => {
      const fill = seg.querySelector('.fill');
      seg.classList.toggle('done', i < idx);
      if (i < idx) fill.style.width = '100%';
      else if (i > idx) fill.style.width = '0%';
      else fill.style.width = `${Math.min(100, (elapsed / DURATION) * 100)}%`;
    });
    countEl.textContent = `${idx + 1} / ${slideEls.length}`;
    pausedTag.hidden = !isPaused() || finished;
  }

  function show(i) {
    idx = Math.max(0, Math.min(slideEls.length - 1, i));
    elapsed = 0;
    lastTick = null;
    slideEls.forEach((s, j) => s.classList.toggle('active', j === idx));
    renderProgress();
    const active = slideEls[idx];
    if (active) requestAnimationFrame(() => fitTileValues(active));
  }

  function finish() {
    if (finished) return;
    finished = true;
    document.body.classList.remove('story-open');
    stopLoop();
    renderProgress();
    if (onFinish) onFinish();
  }

  function next() {
    if (finished) return;
    if (idx >= slideEls.length - 1) finish();
    else show(idx + 1);
  }

  function prev() {
    if (finished) {
      finished = false;
      document.body.classList.add('story-open');
      startLoop();
    }
    show(idx - 1);
  }

  /* Remove a slide (best-proof total failure) without desyncing progress */
  function removeSlideAt(i) {
    if (i < 0 || i >= slideEls.length || slideEls.length <= 1) return;
    const wasActive = i === idx;
    slideEls[i].remove();
    slideEls.splice(i, 1);
    slideDefs.splice(i, 1);
    if (segEls[i]) { segEls[i].remove(); segEls.splice(i, 1); }
    if (i < idx) idx -= 1;
    if (wasActive) show(Math.min(idx, slideEls.length - 1));
    else renderProgress();
  }

  function tick(ts) {
    if (destroyed || finished) { raf = null; return; }
    if (lastTick == null) lastTick = ts;
    const dt = Math.min(ts - lastTick, 250); /* clamp tab-switch spikes */
    lastTick = ts;
    if (!isPaused()) {
      elapsed += dt;
      if (elapsed >= DURATION) {
        if (idx >= slideEls.length - 1) { elapsed = DURATION; userPaused = true; renderProgress(); return; }
        next();
        if (finished) { raf = null; return; }
      } else {
        renderProgress();
      }
    }
    raf = requestAnimationFrame(tick);
  }
  function startLoop() {
    if (destroyed || finished || raf != null) return;
    lastTick = null;
    raf = requestAnimationFrame(tick);
  }
  function stopLoop() {
    if (raf != null) cancelAnimationFrame(raf);
    raf = null;
  }
  startLoop();

  const viewport = el.querySelector('.slide-viewport');

  function onPointerDown(e) {
    pressedAt = Date.now();
    wasHold = false;
    if (pressTimer) clearTimeout(pressTimer);
    pressTimer = setTimeout(() => { holdPaused = true; wasHold = true; renderProgress(); }, 250);
    if (e.pointerType === 'touch') { touchStartX = e.clientX; touchStartY = e.clientY; }
  }
  function clearPress() {
    if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
    if (holdPaused) { holdPaused = false; renderProgress(); }
  }
  viewport.addEventListener('pointerdown', onPointerDown);
  viewport.addEventListener('pointerup', clearPress);
  viewport.addEventListener('pointercancel', clearPress);
  viewport.addEventListener('pointerleave', clearPress);

  el.querySelectorAll('.story-nav button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dir = Number(btn.dataset.dir);
      if (dir > 0) next(); else prev();
    });
  });

  let swiped = false;
  viewport.addEventListener('touchend', (e) => {
    if (touchStartX == null) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStartX;
    const dy = t.clientY - touchStartY;
    touchStartX = null; touchStartY = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      swiped = true;
      if (swipeResetTimer) clearTimeout(swipeResetTimer);
      swipeResetTimer = setTimeout(() => { swiped = false; }, 400);
      if (dx < 0) next(); else prev();
    }
  }, { passive: true });

  // Tap left/right half navigates — unless the tap landed on a real link or
  // button inside the slide, which must keep working (and pauses the story).
  viewport.addEventListener('click', (e) => {
    if (finished) return;
    if (swiped) { swiped = false; return; }
    if (wasHold || Date.now() - pressedAt > 300) { wasHold = false; return; } // hold, not a tap
    if (e.target.closest('a, button, input, textarea, select, [data-no-nav]')) {
      userPaused = true;
      renderProgress();
      if (userPauseTimer) clearTimeout(userPauseTimer);
      userPauseTimer = setTimeout(() => { userPaused = false; lastTick = null; }, 4000);
      return;
    }
    const r = viewport.getBoundingClientRect();
    if (e.clientX - r.left < r.width / 2) prev(); else next();
  });

  el.querySelector('.story-close').addEventListener('click', finish);

  function storyOnScreen() {
    const r = storyEl.getBoundingClientRect();
    const vh = window.innerHeight || document.documentElement.clientHeight;
    const visible = Math.min(r.bottom, vh) - Math.max(r.top, 0);
    return visible > vh * 0.5;
  }

  function onKey(e) {
    /* Inert once finished, removed, or scrolled away to the summary */
    if (destroyed || finished || !document.body.contains(el) || !storyOnScreen()) return;
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.target && e.target.isContentEditable) return;
    if (e.key === ' ' && (tag === 'BUTTON' || tag === 'A')) return; // let the control handle it
    if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); next(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
    else if (e.key === 'Escape') { finish(); }
  }
  document.addEventListener('keydown', onKey);

  function onVis() { lastTick = null; if (!finished) renderProgress(); }
  document.addEventListener('visibilitychange', onVis);

  function onResize() { const a = slideEls[idx]; if (a) fitTileValues(a); }
  window.addEventListener('resize', onResize);

  wireBestProofImages(el, removeSlideAt, slideEls);
  renderProgress();
  requestAnimationFrame(() => { const a = slideEls[0]; if (a) fitTileValues(a); });

  storyCleanup = () => {
    destroyed = true;
    stopLoop();
    if (pressTimer) clearTimeout(pressTimer);
    if (userPauseTimer) clearTimeout(userPauseTimer);
    if (swipeResetTimer) clearTimeout(swipeResetTimer);
    pressTimer = userPauseTimer = swipeResetTimer = null;
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('resize', onResize);
    document.body.classList.remove('story-open');
  };

  return el;
}

/* Shrink tile values until they fit on one line (fun numbers, money) */
function fitTileValues(root) {
  root.querySelectorAll('.tile .v, .cover-stat .cs-num').forEach((v) => {
    if (!v.clientWidth) return; /* hidden slide — fitted when shown */
    v.style.fontSize = '';
    let size = parseFloat(getComputedStyle(v).fontSize) || 32;
    let guard = 12;
    while (v.scrollWidth > v.clientWidth && size > 13 && guard-- > 0) {
      size -= 2;
      v.style.fontSize = `${size}px`;
    }
  });
}

/* IPFS gateway fallback: original → ipfs.io → dweb.link, then drop slide */
const IPFS_GATEWAYS = ['https://ipfs.io/ipfs/', 'https://dweb.link/ipfs/'];

function ipfsPathOf(url) {
  const m = /\/ipfs\/(.+)$/.exec(url || '');
  return m ? m[1] : null;
}

function wireBestProofImages(storyRoot, removeSlideAt, slideEls) {
  storyRoot.querySelectorAll('[data-best-proof] img').forEach((img) => {
    const photo = img.closest('.photo');
    let step = 0;
    const gateways = [];
    // first try our same-origin proxy (/img), then public IPFS gateways directly
    const path = ipfsPathOf(img.dataset.orig || img.getAttribute('src'));
    if (path) {
      for (const g of IPFS_GATEWAYS) {
        const candidate = g + path;
        if (candidate !== img.getAttribute('src')) gateways.push(candidate);
      }
    }
    const markLoaded = () => { if (photo) photo.classList.add('loaded'); };
    img.addEventListener('load', markLoaded);
    img.addEventListener('error', () => {
      if (step < gateways.length) {
        img.src = gateways[step];
        step += 1;
        return;
      }
      // the best proof is dead upstream: fall back to the wallet's next winning photo
      let alts = [];
      try { alts = JSON.parse(img.dataset.alts || '[]'); } catch { alts = []; }
      if (alts.length) {
        const alt = alts.shift();
        const nextAlt = alt.img;
        img.dataset.alts = JSON.stringify(alts);
        const cap = img.closest('.print')?.querySelector('.caption');
        if (cap) {
          cap.textContent = alt.title || 'winning proof, 2026';
          if (alt.url) { const a = document.createElement('a'); a.href = alt.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.setAttribute('aria-label', 'View this bounty on poidh'); a.textContent = ' ↗'; cap.append(a); }
        }
        img.alt = alt.title ? `Proof: ${alt.title}` : 'Winning proof photo';
        img.dataset.orig = nextAlt;
        gateways.length = 0; step = 0;
        const ap = ipfsPathOf(nextAlt);
        if (ap) for (const g of IPFS_GATEWAYS) gateways.push(g + ap);
        img.src = `/img?u=${encodeURIComponent(nextAlt)}`;
        return;
      }
      const slide = img.closest('.slide');
      const i = slide ? slideEls.indexOf(slide) : -1;
      if (i >= 0) removeSlideAt(i);
      else if (slide) slide.remove();
    });
    if (img.complete && img.naturalWidth > 0) markLoaded();
    else if (img.complete && img.src) img.dispatchEvent(new Event('error'));
  });
}

function slideShell(photoCls, inner, caption, scroll) {
  return `<div class="print">
    <div class="photo ${photoCls || ''}">
      <div class="slide-photo-pad ${scroll ? 'scroll' : ''}">${inner}</div>
    </div>
    <div class="caption">${esc(caption)}</div>
  </div>`;
}

/* ---------- wrap slides ---------- */

/* Winning-proof pics for the contact sheet (best proof excluded), best first */
function contactSheetWins(w) {
  const fun = (w && w.fun) || {};
  return ((w && w.claims && w.claims.items) || [])
    .filter((c) => c.status === 'won' && safeUrl(c.img) && c.img !== (fun.bestProof && fun.bestProof.img))
    .sort((a, b) => (Number(b.payoutEth) || 0) - (Number(a.payoutEth) || 0))
    .slice(0, 10); /* over-fetch: some proof URLs are dead upstream; the sheet shows the first 6 that develop */
}

/* Contact sheet: hide frames whose image is dead, show the first 6 live ones, renumber, fix the count. */
window.__poidhSheet = function (img) {
  const sheet = img.closest('.contact-sheet');
  img.closest('.cs-frame')?.classList.add('dead');
  if (!sheet) return;
  const live = [...sheet.querySelectorAll('.cs-frame')].filter((f) => !f.classList.contains('dead'));
  live.forEach((f, i) => {
    f.classList.toggle('over', i >= 6);
    const n = f.querySelector('.csh-num');
    if (n) n.textContent = `${String(i + 1).padStart(2, '0')}A`;
  });
  const shown = Math.min(6, live.length);
  const h = sheet.parentElement?.querySelector('.slide-title');
  if (h) h.textContent = `${shown} more ${shown === 1 ? 'pic' : 'pics'} that got paid`;
};

/* Warm the cache for best-proof + contact-sheet pics as soon as a wrap renders,
   so those slides aren't blank by the time they become visible. Same /img URLs as the <img>s. */
let proofPreloads = [];
function preloadProofImages(w) {
  if (!w || w.quiet) return;
  const fun = w.fun || {};
  const urls = [];
  const best = fun.bestProof ? safeUrl(fun.bestProof.img) : null;
  if (best) urls.push(`/img?u=${encodeURIComponent(best)}`);
  for (const c of contactSheetWins(w)) {
    const u = safeUrl(c.img);
    if (u) urls.push(`/img?u=${encodeURIComponent(u)}`);
  }
  proofPreloads = [...new Set(urls)].map((src, i) => {
    const im = new Image();
    im.decoding = 'async';
    if (i === 0 && 'fetchPriority' in im) im.fetchPriority = 'high';
    im.src = src;
    return im;
  });
}

function activeChains(w) {
  const out = [];
  if (w.chains) {
    for (const slug of Object.keys(CHAIN_NAMES)) {
      const c = w.chains[slug];
      if (c && Number(c.actions) > 0) out.push(slug);
    }
  }
  return out;
}

function buildWrapSlides(w) {
  const name = displayName(w);
  const fun = w.fun || {};
  const slides = [];

  if (w.quiet) {
    slides.push({
      id: 'quiet-cover', label: 'Quiet year cover',
      html: `<div class="print">
        <div class="photo"><div class="slide-photo-pad">
          <div>
            <span class="kicker yellow">poidh Wrapped 2026</span>
            <div class="slide-title" style="color:var(--paper)${name.length > 8 ? `;font-size:${Math.max(18, Math.min(40, Math.floor(370 / (name.length + 2))))}px;overflow-wrap:normal` : ''}">${esc(name)}'s 2026, developed.</div>
          </div>
          <div class="blank-frame">
            <div>
              <div class="big-num" style="color:var(--paper)">0</div>
              <p class="mono" style="color:var(--paper2);font-size:13px;letter-spacing:2px">FRAMES EXPOSED</p>
            </div>
          </div>
          <div>${stamp('QUIET YEAR', 'blue big')}</div>
        </div></div>
        <div class="caption">unexposed film, 2026</div>
      </div>`,
    });
    slides.push({
      id: 'quiet-copy', label: 'Quiet year',
      html: slideShell('photo-paper', `
        <div>
          <span class="kicker red">The darkroom report</span>
          <div class="slide-title">Your 2026 roll is still in the canister.</div>
          <p style="font-size:18px">No bounties, no claims, no pics. Officially, it didn't happen. The good news: 2027 is a fresh roll.</p>
        </div>
        <div data-no-nav>
          <a class="btn red" href="https://poidh.xyz" target="_blank" rel="noopener noreferrer" style="width:100%">Open bounties on poidh.xyz ↗</a>
          <p class="mono" style="font-size:12.5px;color:var(--faded);margin-top:12px;text-align:center">Post a bounty. Claim one. Bring proof.</p>
        </div>`, 'time to shoot something'),
    });
    slides.push(shareSlide(w, false));
    return slides;
  }

  // 1. Cover
  const pfp = safeUrl(w.profile && w.profile.pfp);
  const chains = activeChains(w);
  const personalityName = (fun.personality && fun.personality.name) || '';
  /* headline stat: server wrap.headline (same stat as share card/text), else legacy fallback */
  const earned = Number(w.eth && w.eth.earned) || 0;
  const putIn = Number(w.eth && w.eth.contributed) || 0;
  let coverStat = '';
  const hl = w.headline;
  const hlBig = hl && hl.big != null ? String(hl.big).trim() : '';
  if (hl && hlBig && Number(hlBig.replace(/,/g, '')) !== 0 && hl.kind !== 'quiet') {
    const hlLabel = hl.label || (hl.kind === 'earned' ? 'ETH earned from proof' : hl.kind === 'contributed' ? 'ETH put on the line' : hl.kind === 'claims' ? 'claims submitted' : '');
    const hlNum = hl.unit === 'ETH'
      ? `<span class="v-num">${esc(hlBig)}</span><span class="v-eth">ETH</span>`
      : hl.unit
        ? `<span class="v-num">${esc(hlBig)}</span><span class="v-eth">${esc(hl.unit)}</span>`
        : `<span class="v-num">${esc(hlBig)}</span>`;
    coverStat = `<div class="cover-stat"><div class="cs-num">${hlNum}</div>${hlLabel ? `<div class="cs-label">${esc(hlLabel)}</div>` : ''}</div>`;
  } else if (earned > 0 && earned >= putIn) coverStat = `<div class="cover-stat"><div class="cs-num">${ethBigHtml(earned)}</div><div class="cs-label">ETH earned from proof</div></div>`;
  else if (putIn > 0) coverStat = `<div class="cover-stat"><div class="cs-num">${ethBigHtml(putIn)}</div><div class="cs-label">ETH put on the line</div></div>`;
  else if (w.claims && w.claims.submitted > 0) coverStat = `<div class="cover-stat"><div class="cs-num"><span class="v-num">${esc(w.claims.submitted)}</span></div><div class="cs-label">${esc(plural(w.claims.submitted, 'claim'))} submitted</div></div>`;
  else if (w.created && w.created.count > 0) coverStat = `<div class="cover-stat"><div class="cs-num"><span class="v-num">${esc(w.created.count)}</span></div><div class="cs-label">${esc(plural(w.created.count, 'bounty', 'bounties'))} posted</div></div>`;
  const coverRank = rankStampHtml(w);
  slides.push({
    id: 'cover', label: 'Cover',
    html: slideShell('', `
      <div>
        <span class="kicker yellow">poidh Wrapped 2026</span>
        <div class="cover-row" style="margin-top:14px">
          <div style="min-width:0">
            <div class="slide-title" style="color:var(--paper)${name.length > 8 ? `;font-size:${Math.max(18, Math.min(40, Math.floor(370 / (name.length + 2))))}px;overflow-wrap:normal` : ''}">${esc(name)}'s 2026, developed.</div>
            <p class="slide-sub" style="color:var(--paper2)">A year of pics or it didn't happen, now in print.</p>
          </div>
          ${pfp ? `<div class="print pfp-print"><div class="photo"><img class="cover" src="/img?u=${encodeURIComponent(pfp)}" alt="Profile picture for ${esc(name)}" loading="eager" decoding="async" referrerpolicy="no-referrer"></div><div class="caption">${esc(name)}</div></div>` : ''}
        </div>
        ${coverStat}
      </div>
      <div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${chains.map((c) => `<span class="badge ${c === 'base' ? 'yellow' : ''}">${esc(CHAIN_NAMES[c])}</span>`).join('') || '<span class="badge">2026</span>'}
        </div>
        ${coverRank ? `<div class="rank-line">${coverRank}</div>` : ''}
        ${w.claims && w.claims.won > 0 ? `<div style="margin-top:18px">${stamp('PROOF ✓', 'big')}</div>` : ''}
      </div>`, `${name}, 2026`),
  });

  // 2. Bounties made
  if (w.created && w.created.count > 0) {
    slides.push({
      id: 'created', label: 'Bounties made',
      html: slideShell('photo-paper on-paper', `
        <div data-no-nav>
          <span class="kicker red">Bounties made</span>
          <div class="big-num">${esc(w.created.count)}</div>
          <p class="slide-sub">put <span class="hl">${esc(fmtEth(w.created.eth))}</span> on the line for proof</p>
        </div>
        <div data-no-nav class="slide-sub">${receiptList((w.created.items || []).slice(0, 5), (it) => bountyReceipt(it))}</div>`,
        w.created.count === 1 ? 'one bounty, one demand for pics' : 'you asked, the internet answered', true),
    });
  }

  // 3. Funded
  if (w.funded && w.funded.count > 0) {
    slides.push({
      id: 'funded', label: 'Bounties funded',
      html: slideShell('photo-yellow', `
        <div data-no-nav>
          <span class="kicker">Bounties funded</span>
          <div class="big-num">${esc(w.funded.count)}</div>
          <p class="slide-sub">chipped in <strong>${esc(fmtEth(w.funded.eth))}</strong> to other people's bounties</p>
        </div>
        <div data-no-nav class="slide-sub">${receiptList((w.funded.items || []).slice(0, 5), (it) => bountyReceipt(it, { amtKey: 'myEth' }))}</div>`,
        'backing other people\'s proof', true),
    });
  }

  // 4. Claims
  if (w.claims && w.claims.submitted > 0) {
    const rate = w.claims.submitted ? Math.round((w.claims.won / w.claims.submitted) * 100) : 0;
    const wins = (w.claims.items || []).filter((c) => c.status === 'won');
    slides.push({
      id: 'claims', label: 'Claims',
      html: slideShell('', `
        <div data-no-nav>
          <span class="kicker yellow">Claims submitted</span>
          <div class="fraction" style="color:var(--paper)">${esc(w.claims.won)}<span class="den">/${esc(w.claims.submitted)}</span></div>
          <p class="slide-sub" style="color:var(--paper2)">${esc(rate)}% win rate · ${esc(w.claims.pending || 0)} pending · ${esc(w.claims.notSelected || 0)} not selected${w.claims.bountyCancelled ? ` · ${esc(w.claims.bountyCancelled)} on cancelled ${esc(plural(w.claims.bountyCancelled, 'bounty', 'bounties'))}` : ''}</p>
        </div>
        <div data-no-nav class="on-ink slide-sub">${wins.length ? receiptList(wins.slice(0, 4), claimReceipt) : '<p class="mono" style="font-size:13px;color:var(--paper2)">No wins yet. The next pic could be the one.</p>'}</div>`,
        w.claims.won > 0 ? 'proof, accepted. paid.' : 'pics submitted, verdict pending', true),
    });
  }

  // 5. ETH
  if (w.eth && (Number(w.eth.contributed) > 0 || Number(w.eth.earned) > 0)) {
    const net = (Number(w.eth.earned) || 0) - (Number(w.eth.contributed) || 0);
    const netCopy = net > 0
      ? `Net +${fmtEth(net)}. Proof literally paid.`
      : net < 0
        ? `Net −${fmtEth(Math.abs(net))}. You funded the ecosystem's photo habit. Respect.`
        : 'Perfectly balanced. ETH in, ETH out.';
    slides.push({
      id: 'eth', label: 'ETH in and earned',
      html: slideShell('photo-paper', `
        <div>
          <span class="kicker red">The money shot</span>
          <div class="stat-tiles money-tiles" style="margin-top:16px">
            <div class="tile yellow"><span class="v">${ethBigHtml(w.eth.contributed)}</span><span class="l">put in</span></div>
            <div class="tile red"><span class="v">${ethBigHtml(w.eth.earned)}</span><span class="l">earned</span></div>
          </div>
          <p style="font-size:18px;margin-top:18px"><span class="hl"><strong>${esc(netCopy)}</strong></span></p>
        </div>
        <p class="mono" style="font-size:12px;color:var(--faded)">Earned is what the contract paid after poidh's 2.5% fee. Gross pots live in the receipts below.</p>`,
        'follow the ETH'),
    });
  }

  // 6. Best proof — skipped when missing; eager load + IPFS fallbacks in mountStory
  const bpImg = fun.bestProof ? safeUrl(fun.bestProof.img) : null;
  if (fun.bestProof && bpImg) {
    const bp = fun.bestProof;
    const bpUrl = safeUrl(bp.url);
    slides.push({
      id: 'best-proof', label: 'Best proof',
      html: `<div class="print" data-best-proof>
        <div class="photo best-proof-photo">
          <div class="best-proof-skeleton shimmer" aria-hidden="true"><span class="mono" style="color:var(--paper);font-size:13px">developing proof…</span></div>
          <img class="cover" src="/img?u=${encodeURIComponent(bpImg)}" data-orig="${esc(bpImg)}" data-alts="${esc(JSON.stringify((w.claims.items || []).filter((c) => c.status === 'won' && safeUrl(c.img) && c.img !== bpImg).slice(0, 3).map((c) => ({ img: safeUrl(c.img), title: c.title || c.bountyTitle || '', url: safeUrl(c.url) || '' }))))}" alt="${esc(bp.title ? 'Proof: ' + bp.title : 'Best proof photo')}" loading="eager" fetchpriority="high" decoding="async" referrerpolicy="no-referrer">
        </div>
        <div class="caption" data-no-nav>${esc(bp.title || bp.bountyTitle || 'best proof of 2026')}${bpUrl ? ` <a href="${esc(bpUrl)}" target="_blank" rel="noopener noreferrer" aria-label="View this bounty on poidh">↗</a>` : ''}</div>
      </div>`,
    });
  }

  // 6b. Contact sheet: up to 6 winning proof pics (other than the best proof), each a receipt
  const sheetWins = contactSheetWins(w);
  if (sheetWins.length >= 2) {
    slides.push({
      id: 'contact-sheet', label: 'Contact sheet',
      html: slideShell('', `
        <div>
          <span class="kicker yellow">Contact sheet</span>
          <h2 class="slide-title" style="color:var(--paper)">${Math.min(6, sheetWins.length)} more ${esc(plural(Math.min(6, sheetWins.length), 'pic'))} that got paid</h2>
          <div class="contact-sheet" data-no-nav>
            ${sheetWins.map((c, i) => `<a class="cs-frame${i >= 6 ? ' over' : ''}" href="${esc(safeUrl(c.url) || '#')}" target="_blank" rel="noopener noreferrer" aria-label="${esc((c.title || c.bountyTitle || 'Winning proof') + ' on poidh')}">
              <span class="csh-num">${String(i + 1).padStart(2, '0')}A</span>
              <img src="/img?u=${encodeURIComponent(safeUrl(c.img))}" alt="${esc(c.title || 'Winning proof')}" loading="eager" decoding="async" referrerpolicy="no-referrer" onerror="if(!this.dataset.retry){this.dataset.retry=1;const u=this.src;setTimeout(()=>{this.src=u+'&r=1'},1500)}else{window.__poidhSheet(this)}">
              <span class="csh-cap">${esc(c.title || c.bountyTitle || '')}</span>
            </a>`).join('')}
          </div>
        </div>`, 'proof sheet, 2026'),
    });
  }

  // 7. Fun stats
  const funTiles = [];
  if (fun.biggestBounty && fun.biggestBounty.item) {
    funTiles.push({ vHtml: ethBigHtml(tileEth(fun.biggestBounty.item.amountEth)), l: 'biggest bounty', url: fun.biggestBounty.item.url, cls: 'yellow' });
  }
  const biggestWinItem = fun.biggestWin && (fun.biggestWin.item || fun.biggestWin);
  if (biggestWinItem) {
    funTiles.push({ vHtml: ethBigHtml(tileEth(biggestWinItem.payoutEth)), l: 'biggest win', url: biggestWinItem.url, cls: 'red' });
  }
  if (fun.busiestMonth && fun.busiestMonth.count > 0) {
    funTiles.push({ v: fun.busiestMonth.name || MONTH_SHORT[fun.busiestMonth.month] || '', l: `busiest month · ${fun.busiestMonth.count} ${plural(fun.busiestMonth.count, 'action')}`, cls: '' });
  }
  if (fun.fastestAccept && fun.fastestAccept.human) {
    funTiles.push({ v: fun.fastestAccept.human, l: 'fastest acceptance', url: fun.fastestAccept.item && fun.fastestAccept.item.url, cls: '' });
  }
  if (fun.favouriteChain && fun.favouriteChain.name) {
    const sh = Number(fun.favouriteChain.share) || 0;
    const pct = sh > 1 ? Math.round(sh) : Math.round(sh * 100);
    funTiles.push({ v: fun.favouriteChain.name, l: pct ? `favourite chain · ${pct}%` : 'favourite chain', cls: 'yellow' });
  }
  if (fun.streak && fun.streak.weeks > 1) {
    funTiles.push({ v: `${fun.streak.weeks} wks`, l: 'longest streak', cls: '' });
  }
  const winStreakN = typeof fun.winStreak === 'number' ? fun.winStreak : (fun.winStreak && (fun.winStreak.count || fun.winStreak.wins || fun.winStreak.length)) || 0;
  if (winStreakN > 1) {
    funTiles.push({ v: `×${winStreakN}`, l: 'win streak', cls: 'red' });
  }
  if (fun.favouriteKind && fun.favouriteKind.kind) {
    funTiles.push({ v: `${fun.favouriteKind.emoji || ''} ${fun.favouriteKind.kind}`.trim(), l: 'favourite kind', cls: '' });
  }
  if (funTiles.length) {
    slides.push({
      id: 'fun', label: 'Fun stats',
      html: slideShell('photo-paper', `
        <div data-no-nav>
          <span class="kicker red">From the contact sheet</span>
          <div class="slide-title">The fun numbers</div>
          <div class="fun-grid">
            ${funTiles.slice(0, 6).map((t) => {
              const inner = `<span class="v">${t.vHtml || `<span class="v-num">${esc(t.v)}</span>`}</span><span class="l">${esc(t.l)}</span>`;
              const u = safeUrl(t.url);
              return u
                ? `<a class="tile ${t.cls}" href="${esc(u)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none">${inner}</a>`
                : `<div class="tile ${t.cls}">${inner}</div>`;
            }).join('')}
          </div>
        </div>
        `,
        'the numbers behind the pics', true),
    });
  }

  // 8. Months
  const months = Array.isArray(w.months) ? w.months : null;
  if (months && months.some((x) => Number(x) > 0)) {
    slides.push({
      id: 'months', label: 'Month by month',
      html: slideShell('', `
        <div>
          <span class="kicker yellow">Frame by frame</span>
          <div class="slide-title" style="color:var(--paper)">Your year on the strip</div>
          <div style="color:var(--paper)">${monthsChart(months, fun.busiestMonth, false)}</div>
          ${fun.busiestMonth ? `<p class="slide-sub" style="color:var(--paper2);margin-top:14px">Busiest: <strong style="color:var(--yellow)">${esc(tiedMonths(months, fun.busiestMonth))}</strong> with ${esc(fun.busiestMonth.count)} ${esc(plural(fun.busiestMonth.count, 'action'))}${tiedMonths(months, fun.busiestMonth).includes(' & ') ? ' each' : ''}.</p>` : ''}
        </div>
        <p class="mono" style="font-size:12px;color:var(--paper2)">Creates, funds, claims and wins — counted per month, UTC.</p>`,
        'twelve frames of 2026'),
    });
  }

  // 9. Personality
  if (fun.personality && fun.personality.name) {
    slides.push({
      id: 'personality', label: 'Personality',
      html: slideShell('photo-red', `
        <div>
          <span class="kicker" style="color:var(--yellow)">poidh personality</span>
          <div class="slide-title" style="font-size:clamp(28px,min(9vw,7.5dvh),52px)">${esc(fun.personality.name)}</div>
          <p style="font-size:clamp(15px,2.8dvh,19px);max-width:26em">${esc(fun.personality.blurb || '')}</p>
        </div>
        <div>${stamp(fun.personality.name.toUpperCase(), 'big')}${rankStampHtml(w) ? `<div class="rank-line">${rankStampHtml(w)}</div>` : ''}</div>`,
        'that\'s the verdict'),
    });
  }

  // 10. Share
  slides.push(shareSlide(w, false));
  return slides;
}

function shareSlide(w, isAll) {
  const slug = isAll ? 'all' : shareSlug(w);
  const alt = isAll ? 'All of poidh 2026 share card' : `${displayName(w)}'s poidh Wrapped 2026 share card`;
  return {
    id: 'share', label: 'Share',
    html: `<div class="print">
      <div class="photo photo-white">
        <div class="slide-photo-pad scroll" data-no-nav>
          <span class="kicker red">Take the print home</span>
          <div class="slide-title">Share your year</div>
          <img class="share-card-img" src="/og/${slug}.png" width="1200" height="630" alt="${esc(alt)}" loading="eager" decoding="async">
          ${shareActionsHtml(w, isAll)}
        </div>
      </div>
      <div class="caption">pics or it didn't happen</div>
    </div>`,
  };
}

/* ---------- summary ---------- */

function statusStampForBounty(it) {
  if (it.status === 'cancelled') return { stamp: 'CANCELLED', stampCls: 'blue' };
  if (it.status === 'won') return { stamp: 'PAID' };
  if (it.status === 'voting') return { stamp: 'VOTING', stampCls: 'blue' };
  return {};
}

function wrapSummaryHtml(w) {
  const name = displayName(w);
  const cc = w.crossCheck || {};
  const mismatches = Array.isArray(cc.mismatches) ? cc.mismatches : [];
  const backed = w.backed != null && Number.isFinite(Number(w.backed)) ? Number(w.backed) : null;
  const rankLine = rankText(w);
  const backedLine = backed != null || rankLine
    ? `<p class="mono" style="font-size:13px;color:var(--faded)">${[backed != null ? `${fmtInt(backed)} ${plural(backed, 'bounty', 'bounties')} backed` : '', rankLine].filter(Boolean).join(' · ')}</p>`
    : '';
  return `<div class="summary" id="summary">
    <span class="kicker red">The full proof sheet</span>
    <h2>${esc(name)}: all the receipts</h2>
    ${backedLine}
    <p class="mono" style="font-size:13px;color:var(--faded)">Amounts are bounty pots unless marked as yours.</p>

    <section aria-label="Bounties created">
      <h3>Bounties made <span class="badge yellow">${esc(w.created ? w.created.count : 0)}</span> <span class="eth">${esc(fmtEth(w.created ? w.created.eth : 0))}</span></h3>
      <div class="box">${receiptList(w.created ? w.created.items : [], (it) => bountyReceipt(it, statusStampForBounty(it)))}</div>
    </section>

    <section aria-label="Bounties funded">
      <h3>Bounties funded <span class="badge">${esc(w.funded ? w.funded.count : 0)}</span> <span class="eth">${esc(fmtEth(w.funded ? w.funded.eth : 0))}</span></h3>
      <div class="box">${receiptList(w.funded ? w.funded.items : [], (it) => bountyReceipt(it, { amtKey: 'myEth', ...statusStampForBounty(it) }))}</div>
    </section>

    <section aria-label="Claims">
      <h3>Claims <span class="badge red">${esc(w.claims ? w.claims.won : 0)} won / ${esc(w.claims ? w.claims.submitted : 0)}</span> <span class="eth">${esc(fmtEth(w.eth ? w.eth.earned : 0))} earned</span></h3>
      <div class="box ink-box on-ink">${receiptList(w.claims ? w.claims.items : [], claimReceipt)}</div>
    </section>

    <div class="share-block">
      <h3>Share this year</h3>
      <div class="print" style="margin-top:14px">
        <div class="photo" style="background:var(--white)"><img class="share-card-img" src="/og/${shareSlug(w)}.png" width="1200" height="630" alt="${esc(name)}'s poidh Wrapped 2026 share card" loading="lazy"></div>
        <div class="caption">developed &amp; ready to pin up</div>
      </div>
      ${shareActionsHtml(w, false)}
    </div>

    <div class="data-note">
      <p><strong>Data:</strong> onchain PoidhV3 events + poidh.xyz account JSON. Source for this wrap: ${esc(cc.source || 'onchain')}.</p>
      ${mismatches.length ? `<ul>${mismatches.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>` : '<p>Sources agree — no cross-check mismatches.</p>'}
      <p><a href="${esc(METHOD_URL)}" target="_blank" rel="noopener noreferrer">How we count ↗</a> · Earned is net of poidh's 2.5% fee.</p>
    </div>
  </div>`;
}

/* ---------- all-poidh slides ---------- */

function topListHtml(rows, kind) {
  if (!rows || !rows.length) return '<p class="mono" style="font-size:13px">No data yet.</p>';
  const items = rows.map((r) => {
    const addr = r.address || '';
    const acct = `https://poidh.xyz/account/${encodeURIComponent(addr)}`;
    const rowName = typeof r.name === 'string' && r.name.trim() ? r.name.trim() : null;
    const label = rowName || shortAddr(addr);
    let right = '';
    if (kind === 'creators') right = `${esc(r.count)} · ${esc(fmtEth(r.eth))}`;
    else if (kind === 'claimers') right = `${esc(r.wins)} ${esc(plural(r.wins, 'win'))}/${esc(r.claims)} · ${esc(fmtEth(r.earned))}`;
    else right = `${esc(fmtEth(r.eth))} · ${esc(r.bounties)} ${esc(plural(r.bounties, 'bounty', 'bounties'))}`;
    return `<li class="receipt"><span class="receipt-plain">
      <span class="r-top"><span class="r-title"><a href="${esc(acct)}" target="_blank" rel="noopener noreferrer" style="color:inherit">${esc(label)} ↗</a></span><span class="r-amt">${right}</span></span>
      <span class="r-meta">${rowName ? `<span>${esc(shortAddr(addr))}</span>` : ''}<a href="/w/${encodeURIComponent(addr)}">wrap ↗</a></span>
    </span></li>`;
  }).join('');
  return `<ul class="receipts">${items}</ul>`;
}

function buildAllSlides(a) {
  const t = a.totals || {};
  const slides = [];

  slides.push({
    id: 'all-cover', label: 'All of poidh cover',
    html: slideShell('', `
      <div>
        <span class="kicker yellow">All of poidh · 2026</span>
        <div class="big-num" style="color:var(--paper);margin-top:10px">${esc(t.bounties ?? 0)}</div>
        <div class="slide-title" style="color:var(--paper)">${esc(plural(t.bounties ?? 0, 'bounty', 'bounties'))} posted.</div>
        <p class="marker" style="color:var(--yellow);font-size:22px;margin:6px 0 0">${esc(t.claims ?? 0)} ${esc(plural(t.claims ?? 0, 'pic'))} submitted as proof</p>
      </div>
      <div class="stat-tiles">
        <div class="tile"><span class="v">${esc(t.wallets ?? 0)}</span><span class="l">${esc(plural(t.wallets ?? 0, 'wallet'))} showed up</span></div>
        <div class="tile yellow"><span class="v">${esc(t.accepted ?? 0)}</span><span class="l">${esc(plural(t.accepted ?? 0, 'claim'))} accepted</span></div>
      </div>`, 'everyone, 2026'),
  });

  slides.push({
    id: 'all-eth', label: 'ETH totals',
    html: slideShell('photo-paper', `
      <div>
        <span class="kicker red">The money shot</span>
        <div class="slide-title">ETH on the line</div>
        <div class="stat-tiles" style="margin-top:14px">
          <div class="tile yellow"><span class="v">${ethBigHtml(t.ethPosted)}</span><span class="l">posted</span></div>
          <div class="tile red"><span class="v">${ethBigHtml(t.ethPaid)}</span><span class="l">paid to winners</span></div>
          <div class="tile"><span class="v">${ethBigHtml(t.fees)}</span><span class="l">in poidh fees (2.5%)</span></div>
          <div class="tile"><span class="v"><span class="v-num">${esc(t.cancelled ?? 0)}</span></span><span class="l">${esc(plural(t.cancelled ?? 0, 'bounty', 'bounties'))} cancelled</span></div>
        </div>
      </div>
      <p class="mono" style="font-size:12px;color:var(--faded)">Paid is net to winners, after the fee. Posted includes top-ups.</p>`,
      'proof has a price', true),
  });

  const pc = a.perChain || {};
  const chainOrder = ['base', 'arbitrum', 'mainnet'];
  if (chainOrder.some((s) => pc[s])) {
    slides.push({
      id: 'all-chains', label: 'Per chain',
      html: slideShell('photo-paper', `
        <div>
          <span class="kicker red">Three darkrooms</span>
          <div class="slide-title">Chain by chain</div>
          ${chainOrder.filter((s) => pc[s]).map((s, i) => `
            <div class="tile ${i === 0 ? 'yellow' : ''}" style="margin-top:12px;transform:rotate(${i % 2 ? '.8deg' : '-.8deg'})">
              <span class="v">${esc(CHAIN_NAMES[s] || s)}</span>
              <span class="l">${esc(pc[s].bounties)} ${esc(plural(pc[s].bounties, 'bounty', 'bounties'))} · ${esc(pc[s].claims)} ${esc(plural(pc[s].claims, 'claim'))} · ${esc(fmtEth(pc[s].ethPosted))} posted</span>
            </div>`).join('')}
        </div>
        <p class="mono" style="font-size:12px;color:var(--faded)">Same rules everywhere: pics or it didn't happen.</p>`,
        'base, arbitrum, ethereum', true),
    });
  }

  if (Array.isArray(a.months) && a.months.some((x) => Number(x) > 0)) {
    const busiest = a.months.indexOf(Math.max(...a.months.map(Number)));
    slides.push({
      id: 'all-months', label: 'Month by month',
      html: slideShell('', `
        <div>
          <span class="kicker yellow">Frame by frame</span>
          <div class="slide-title" style="color:var(--paper)">2026 on the strip</div>
          <div style="color:var(--paper)">${monthsChart(a.months, { month: busiest }, false, 'bounty')}</div>
          ${a.busiestDay ? `<p class="slide-sub" style="color:var(--paper2);margin-top:14px">Busiest day: <strong style="color:var(--yellow)">${esc(a.busiestDay.date)}</strong> · ${esc(a.busiestDay.count)} ${esc(plural(a.busiestDay.count, 'action'))}.</p>` : ''}
        </div>
        <p class="mono" style="font-size:12px;color:var(--paper2)">Bounties created per month, all chains, UTC.</p>`,
        'the whole year, exposed'),
    });
  }

  const leaderSlides = [
    ['all-creators', 'Top creators', a.topCreators, 'creators', 'most bounties posted'],
    ['all-claimers', 'Top claimers', a.topClaimers, 'claimers', 'most proof, accepted'],
    ['all-funders', 'Top funders', a.topFunders, 'funders', 'most ETH put in'],
  ];
  for (const [id, label, rows, kind, caption] of leaderSlides) {
    if (!rows || !rows.length) continue;
    slides.push({
      id, label,
      html: slideShell('photo-white', `
        <div data-no-nav>
          <span class="kicker red">Receipts wall</span>
          <div class="slide-title">${esc(label)}</div>
          ${topListHtml(rows.slice(0, 8), kind)}
        </div>
        <p class="mono" style="font-size:12px;color:var(--faded)">Tap a name or address for their poidh account, or "wrap ↗" for their year.</p>`,
        caption, true),
    });
  }

  const extras = [];
  if (a.biggestBounty && a.biggestBounty.item) {
    extras.push({ vHtml: ethBigHtml(a.biggestBounty.item.amountEth), l: 'biggest bounty of 2026', url: a.biggestBounty.item.url, cls: 'yellow' });
  }
  if (a.fastestAccept && a.fastestAccept.human) {
    extras.push({ v: a.fastestAccept.human, l: 'fastest acceptance', url: a.fastestAccept.item && a.fastestAccept.item.url, cls: 'red' });
  }
  if (extras.length) {
    slides.push({
      id: 'all-records', label: 'Records',
      html: slideShell('photo-paper', `
        <div data-no-nav>
          <span class="kicker red">2026 records</span>
          <div class="slide-title">Biggest &amp; fastest</div>
          <div class="fun-grid">
            ${extras.map((t2) => {
              const inner = `<span class="v">${t2.vHtml || `<span class="v-num">${esc(t2.v)}</span>`}</span><span class="l">${esc(t2.l)}</span>`;
              const u = safeUrl(t2.url);
              return u ? `<a class="tile ${t2.cls}" href="${esc(u)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none">${inner}</a>` : `<div class="tile ${t2.cls}">${inner}</div>`;
            }).join('')}
          </div>
          ${a.biggestBounty && a.biggestBounty.item ? `<p class="slide-sub" style="margin-top:16px">“${esc(a.biggestBounty.item.title || 'Untitled')}”</p>` : ''}
        </div>
        <p class="mono" style="font-size:12px;color:var(--faded)">Linked straight to the bounty. Check the proof yourself.</p>`,
        'the record frames', true),
    });
  }

  const kinds = a.kinds && Array.isArray(a.kinds.breakdown) ? a.kinds.breakdown : (Array.isArray(a.kinds) ? a.kinds : null);
  if (kinds && kinds.length) {
    slides.push({
      id: 'all-kinds', label: 'Favourite kinds',
      html: slideShell('photo-yellow', `
        <div>
          <span class="kicker">What people wanted proof of</span>
          <div class="slide-title">Favourite kinds</div>
          <ul class="receipts">
            ${kinds.slice(0, 8).map((k) => `<li class="receipt"><span class="receipt-plain"><span class="r-top"><span class="r-title">${esc(k.kind)}</span><span class="r-amt">${esc(k.count)}</span></span></span></li>`).join('')}
          </ul>
        </div>
        <p class="mono" style="font-size:12px">Guessed from bounty titles. Blame the titles, not us.</p>`,
        '2026 in subjects', true),
    });
  }

  slides.push(shareSlide({ ens: null, address: 'all' }, true));
  return slides;
}

/* ---------- page chrome ---------- */

function headerHtml() {
  return `<div class="site-chrome">${sprockets()}
  <header class="topbar">
    <a class="brand" href="/"><img src="/icon.svg" alt="" width="30" height="30"><span>POIDH WRAPPED 2026</span></a>
    <nav aria-label="Main">
      <a href="/all"><span class="nav-long">All of poidh</span><span class="nav-short">All</span></a>
      <a href="/#compare">Compare</a>
    </nav>
  </header></div>`;
}

function footerHtml() {
  return `<footer class="footer">
    ${sprockets('on-paper')}
    <div class="inner">
      <div>
        <div class="anton" style="font-size:24px;letter-spacing:1px">POIDH WRAPPED 2026</div>
        <p class="small">pics or it didn't happen. Read-only: no wallet connect, no signatures, ever.</p>
      </div>
      <p class="small">
        Built for <a href="${esc(BOUNTY_URL)}" target="_blank" rel="noopener noreferrer">poidh bounty #1592 ↗</a><br>
        Data: onchain PoidhV3 events + poidh.xyz account JSON ·
        <a href="${esc(METHOD_URL)}" target="_blank" rel="noopener noreferrer">How we count ↗</a>
      </p>
    </div>
  </footer>`;
}

function setTitle(t) { document.title = t; }

function skeletonHtml(msg) {
  return `<div class="skeleton" role="status" aria-live="polite">
    <div class="print">
      <div class="photo"><div class="shimmer"><span class="mono" style="color:var(--paper);font-size:14px">${esc(msg)}</span></div></div>
      <div class="caption">developing…</div>
    </div>
  </div>`;
}

function errorPageHtml(title, msg) {
  return `<div class="error-page" role="alert">
    <div class="print">
      <div class="photo"><div class="slide-photo-pad" style="justify-content:center;text-align:center">
        <div>
          <div class="slide-title" style="color:var(--paper)">${esc(title)}</div>
          <p class="slide-sub" style="color:var(--paper2)">${esc(msg)}</p>
          <p style="margin-top:18px"><a class="btn yellow" href="/">Develop another year</a></p>
        </div>
      </div></div>
      <div class="caption">this frame didn't come out</div>
    </div>
  </div>`;
}

function goToSummary() {
  const s = document.getElementById('summary');
  if (!s) return;
  s.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'start' });
  const h = s.querySelector('h2');
  if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
}

/* ---------- landing ---------- */

function renderLanding(opts) {
  const o = opts || {};
  setTitle('poidh Wrapped 2026 — your year, developed');
  const params = new URLSearchParams(location.search);
  const prefill = params.get('q') || '';
  const comparePrefill = params.get('compare') || '';
  const examples = Array.isArray(window.EXAMPLES) ? window.EXAMPLES : [];

  app.innerHTML = `
    ${headerHtml()}
    <div class="wrap hero">
      <div class="hero-grid">
        <div class="hero-copy">
          <span class="kicker red">Ethereum · Arbitrum · Base</span>
          <h1>Your 2026 on poidh, <em>developed.</em></h1>
          <p class="lede">Paste any wallet or ENS name. We develop its whole year of bounties, claims and proof pics into a story you can share.</p>
          <form id="develop-form" class="develop-form" novalidate>
            <label class="visually-hidden" for="q">Wallet address or ENS name</label>
            <input id="q" class="text-input" type="text" placeholder="0x… or name.eth" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(prefill)}">
            <button class="btn red" type="submit">Develop my year</button>
          </form>
          <div id="form-error" role="alert" aria-live="assertive">${o.error ? `<div class="form-error"><strong>That frame's blank.</strong> ${esc(o.error)} Check the address or try an ENS name like vitalik.eth.</div>` : ''}</div>
          ${examples.length ? `<div class="examples">
            <div class="lbl">No wallet handy? Develop one of these:</div>
            <div class="row">${examples.map((e) => `<button type="button" class="chip" data-example="${esc(e.q)}">${esc(e.label)}</button>`).join('')}</div>
          </div>` : ''}
          <div class="hero-links">
            <a href="/all">All of poidh 2026</a>
            <a href="#compare">Compare two wallets</a>
          </div>
          <p class="readonly-line">Read-only. No wallet connect, no signatures, ever.<br>
          <a href="${esc(BOUNTY_URL)}" target="_blank" rel="noopener noreferrer">built for poidh bounty #1592 ↗</a></p>
        </div>
        <a class="print hero-print" href="/all" aria-label="Open the all of poidh 2026 wrap">
          <div class="photo">
            <div class="develop-veil" aria-hidden="true"></div>
            <img class="cover" src="/og/all.png" width="1200" height="630" alt="All of poidh 2026 wrapped card showing the year's bounty totals" fetchpriority="high">
          </div>
          <div class="caption">all of poidh, 2026</div>
        </a>
      </div>

      <div class="how">
        <div class="card">
          <span class="kicker red">Step 1</span>
          <h3>Drop the film</h3>
          <p>A 0x address or an ENS name. That's the whole roll — no connect, no signing.</p>
        </div>
        <div class="card">
          <span class="kicker">Step 2</span>
          <h3>We develop it</h3>
          <p>Bounties, claims, ETH and proof pics from Ethereum, Arbitrum and Base, frame by frame.</p>
        </div>
        <div class="card">
          <span class="kicker red">Step 3</span>
          <h3>Pin up the print</h3>
          <p>Download your card, share it, compare it. Every number links to the real bounty.</p>
        </div>
      </div>

      <div class="compare-box" id="compare">
        <span class="kicker red">Contact sheet</span>
        <h2>Compare two wallets</h2>
        <p style="margin:0">Two rolls of film, one light table. Who brought more proof in 2026?</p>
        <form id="compare-form" novalidate>
          <div class="compare-fields">
            <div>
              <label class="visually-hidden" for="cmp-a">First wallet or ENS</label>
              <input id="cmp-a" class="text-input" type="text" placeholder="0x… or name.eth" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(comparePrefill)}">
            </div>
            <div>
              <label class="visually-hidden" for="cmp-b">Second wallet or ENS</label>
              <input id="cmp-b" class="text-input" type="text" placeholder="0x… or name.eth" autocomplete="off" autocapitalize="off" spellcheck="false">
            </div>
            <button class="btn" type="submit">Compare wallets</button>
          </div>
        </form>
      </div>
    </div>
    ${footerHtml()}`;

  const form = document.getElementById('develop-form');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = document.getElementById('q').value.trim();
    if (!q) {
      document.getElementById('form-error').innerHTML = '<div class="form-error"><strong>Empty canister.</strong> Paste a 0x address or an ENS name first.</div>';
      return;
    }
    navigate(`/w/${encodeURIComponent(q)}`);
  });
  app.querySelectorAll('[data-example]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(`/w/${encodeURIComponent(btn.getAttribute('data-example'))}`));
  });
  document.getElementById('compare-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const a = document.getElementById('cmp-a').value.trim();
    const b = document.getElementById('cmp-b').value.trim();
    if (!a || !b) return;
    navigate(`/c/${encodeURIComponent(a)}/${encodeURIComponent(b)}`);
  });
  if (location.hash === '#compare') {
    const c = document.getElementById('compare');
    if (c) c.scrollIntoView();
  } else {
    window.scrollTo(0, 0);
  }
  miniAppReady();
}

function allSummaryHtml(a) {
  const t = a.totals || {};
  return `<div class="summary" id="summary">
    <span class="kicker red">The full proof sheet</span>
    <h2>All of poidh — the receipts</h2>
    <p class="mono" style="font-size:13px;color:var(--faded)">${esc(t.bounties ?? 0)} ${esc(plural(t.bounties ?? 0, 'bounty', 'bounties'))} · ${esc(t.claims ?? 0)} ${esc(plural(t.claims ?? 0, 'claim'))} · ${esc(fmtEth(t.ethPosted))} posted · ${esc(fmtEth(t.ethPaid))} paid.</p>

    <section aria-label="Top creators">
      <h3>Top creators</h3>
      <div class="box">${topListHtml(a.topCreators || [], 'creators')}</div>
    </section>
    <section aria-label="Top claimers">
      <h3>Top claimers</h3>
      <div class="box ink-box on-ink">${topListHtml(a.topClaimers || [], 'claimers')}</div>
    </section>
    <section aria-label="Top funders">
      <h3>Top funders</h3>
      <div class="box">${topListHtml(a.topFunders || [], 'funders')}</div>
    </section>

    <div class="share-block">
      <h3>Share the year</h3>
      <div class="print" style="margin-top:14px">
        <div class="photo" style="background:var(--white)"><img class="share-card-img" src="/og/all.png" width="1200" height="630" alt="All of poidh 2026 share card" loading="lazy"></div>
        <div class="caption">all of poidh, 2026</div>
      </div>
      ${shareActionsHtml({ ens: null, address: 'all' }, true)}
    </div>

    <div class="data-note">
      <p><strong>Data:</strong> onchain PoidhV3 events across Ethereum, Arbitrum and Base.</p>
      <p><a href="${esc(METHOD_URL)}" target="_blank" rel="noopener noreferrer">How we count ↗</a></p>
    </div>
  </div>`;
}

/* ---------- data fetching ---------- */

async function fetchJson(url) {
  const res = await fetch(url, { headers: { accept: 'application/json' } });
  let data = null;
  try { data = await res.json(); } catch { /* non-json error body */ }
  if (!res.ok) {
    const msg = (data && data.error) || `Request failed (${res.status}).`;
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return data;
}

/* ---------- wrap page ---------- */

function renderWrap(w) {
  preloadProofImages(w);
  const name = displayName(w);
  setTitle(`${name}'s poidh Wrapped 2026`);
  if (storyCleanup) { storyCleanup(); storyCleanup = null; }
  app.innerHTML = `${headerHtml()}<div id="story-slot"></div>${wrapSummaryHtml(w)}${footerHtml()}`;
  const slides = buildWrapSlides(w);
  const storyEl = mountStory(slides, `${name} · poidh Wrapped 2026`, goToSummary);
  document.getElementById('story-slot').replaceWith(storyEl);
  wireCopyButtons(app);
  miniAppReady();
  window.scrollTo(0, 0);
}

async function renderWrapPage(q, seq) {
  const boot = window.__BOOT__ && window.__BOOT__.wrap;
  const qlc = String(q).toLowerCase();
  const bootMatches = boot && ((boot.address && boot.address.toLowerCase() === qlc) || (boot.ens && boot.ens.toLowerCase() === qlc));
  if (bootMatches) {
    // server-rendered wrap: payoff on first paint, no fetch
    renderWrap(boot);
    return;
  }
  setTitle('Developing… · poidh Wrapped 2026');
  app.innerHTML = `${headerHtml()}${skeletonHtml(`developing ${shortAddr(q)}…`)}${footerHtml()}`;
  try {
    const w = await fetchJson(`/api/wrap/${encodeURIComponent(q)}`);
    if (seq !== routeSeq) return; /* superseded by a newer navigation */
    renderWrap(w);
  } catch (err) {
    if (seq !== routeSeq) return;
    if (err.status === 400) {
      history.replaceState({}, '', `/?q=${encodeURIComponent(q)}`);
      renderLanding({ error: err.message });
    } else {
      app.innerHTML = `${headerHtml()}${errorPageHtml('The developer jammed', 'We couldn\'t load that wrap. The chain data might be catching up — try again in a bit.')}${footerHtml()}`;
      miniAppReady();
    }
  }
}

/* ---------- all page ---------- */

async function renderAllPage(seq) {
  setTitle('All of poidh, wrapped — 2026');
  app.innerHTML = `${headerHtml()}${skeletonHtml('developing all of poidh…')}${footerHtml()}`;
  try {
    const a = await fetchJson('/api/all');
    if (seq !== routeSeq) return;
    if (storyCleanup) { storyCleanup(); storyCleanup = null; }
    app.innerHTML = `${headerHtml()}<div id="story-slot"></div>${allSummaryHtml(a)}${footerHtml()}`;
    const storyEl = mountStory(buildAllSlides(a), 'All of poidh · 2026', goToSummary);
    document.getElementById('story-slot').replaceWith(storyEl);
    wireCopyButtons(app);
    miniAppReady();
    window.scrollTo(0, 0);
  } catch {
    if (seq !== routeSeq) return;
    app.innerHTML = `${headerHtml()}${errorPageHtml('The developer jammed', 'We couldn\'t load the all-poidh wrap. Try again in a bit.')}${footerHtml()}`;
    miniAppReady();
  }
}

/* ---------- compare page ---------- */

function compareRows(wa, wb) {
  const fa = wa.fun || {};
  const fb = wb.fun || {};
  const get = (w, path) => path.reduce((o, k) => (o == null ? 0 : o[k]), w);
  const rows = [
    { label: 'Bounties made', a: get(wa, ['created', 'count']), b: get(wb, ['created', 'count']), fmt: (v) => String(v) },
    { label: 'ETH put in', a: get(wa, ['eth', 'contributed']), b: get(wb, ['eth', 'contributed']), fmt: fmtEth },
    { label: 'Claims', a: get(wa, ['claims', 'submitted']), b: get(wb, ['claims', 'submitted']), fmt: (v) => String(v) },
    { label: 'Wins', a: get(wa, ['claims', 'won']), b: get(wb, ['claims', 'won']), fmt: (v) => String(v) },
    { label: 'ETH earned', a: get(wa, ['eth', 'earned']), b: get(wb, ['eth', 'earned']), fmt: fmtEth },
    { label: 'Biggest bounty', a: fa.biggestBounty ? fa.biggestBounty.item.amountEth : 0, b: fb.biggestBounty ? fb.biggestBounty.item.amountEth : 0, fmt: fmtEth },
    { label: 'Personality', aText: (fa.personality && fa.personality.name) || '—', bText: (fb.personality && fb.personality.name) || '—' },
    { label: 'Favourite chain', aText: (fa.favouriteChain && fa.favouriteChain.name) || '—', bText: (fb.favouriteChain && fb.favouriteChain.name) || '—' },
  ];
  return rows;
}

async function renderComparePage(qa, qb, seq) {
  setTitle('Compare · poidh Wrapped 2026');
  app.innerHTML = `${headerHtml()}${skeletonHtml(`developing ${shortAddr(qa)} vs ${shortAddr(qb)}…`)}${footerHtml()}`;
  try {
    const [wa, wb] = await Promise.all([
      fetchJson(`/api/wrap/${encodeURIComponent(qa)}`),
      fetchJson(`/api/wrap/${encodeURIComponent(qb)}`),
    ]);
    if (seq !== routeSeq) return;
    const na = displayName(wa);
    const nb = displayName(wb);
    setTitle(`${na} vs ${nb} · poidh Wrapped 2026`);
    const rows = compareRows(wa, wb);
    let scoreA = 0;
    let scoreB = 0;
    const rowHtml = rows.map((r) => {
      if (r.aText !== undefined) {
        return `<tr><td class="row-label">${esc(r.label)}</td><td class="val" data-who="${esc(na)}">${esc(r.aText)}</td><td class="val" data-who="${esc(nb)}">${esc(r.bText)}</td></tr>`;
      }
      const aWin = Number(r.a) > Number(r.b);
      const bWin = Number(r.b) > Number(r.a);
      if (aWin) scoreA++;
      if (bWin) scoreB++;
      return `<tr><td class="row-label">${esc(r.label)}</td>
        <td class="val ${aWin ? 'hl-cell' : ''}" data-who="${esc(na)}"><span class="anton">${esc(r.fmt(r.a))}</span>${aWin ? ' <span aria-label="winner">★</span>' : ''}</td>
        <td class="val ${bWin ? 'hl-cell' : ''}" data-who="${esc(nb)}"><span class="anton">${esc(r.fmt(r.b))}</span>${bWin ? ' <span aria-label="winner">★</span>' : ''}</td></tr>`;
    }).join('');
    const verdict = scoreA === scoreB
      ? `Dead heat, ${scoreA}–${scoreB}. The light table declares a tie.`
      : `${scoreA > scoreB ? na : nb} brought more proof (${Math.max(scoreA, scoreB)}–${Math.min(scoreA, scoreB)}).`;
    app.innerHTML = `
      ${headerHtml()}
      <div class="compare-head">
        <span class="kicker red">The light table</span>
        <h1>${esc(na)} vs ${esc(nb)}</h1>
        <p class="verdict">${esc(verdict)}</p>
      </div>
      <div class="sheet">
        <table>
          <thead><tr>
            <th scope="col">Frame</th>
            <th scope="col"><a href="/w/${encodeURIComponent(wa.ens || wa.address)}">${esc(na)}</a></th>
            <th scope="col"><a href="/w/${encodeURIComponent(wb.ens || wb.address)}">${esc(nb)}</a></th>
          </tr></thead>
          <tbody>${rowHtml}</tbody>
        </table>
        <div class="share-actions" style="max-width:520px;margin:22px auto 0">
          <a class="btn red" href="/og/compare/${encodeURIComponent(wa.ens || wa.address)}/${encodeURIComponent(wb.ens || wb.address)}.png" download>Download compare PNG</a>
          <a class="btn plain" href="/w/${encodeURIComponent(wa.ens || wa.address)}">${esc(na)}'s full wrap</a>
          <a class="btn plain" href="/w/${encodeURIComponent(wb.ens || wb.address)}">${esc(nb)}'s full wrap</a>
        </div>
      </div>
      ${footerHtml()}`;
    miniAppReady();
    window.scrollTo(0, 0);
  } catch (err) {
    if (seq !== routeSeq) return;
    app.innerHTML = `${headerHtml()}${errorPageHtml('One frame is blank', err.message || 'We couldn\'t develop one of those wallets.')}${footerHtml()}`;
    miniAppReady();
  }
}

/* ---------- farcaster mini app ---------- */

let miniAppTried = false;
function miniAppReady() {
  if (miniAppTried) return;
  const inFrame = window.parent !== window;
  const flagged = new URLSearchParams(location.search).get('miniApp') === 'true';
  if (!inFrame && !flagged) return;
  miniAppTried = true;
  import('https://esm.sh/@farcaster/miniapp-sdk')
    .then((mod) => {
      const sdk = mod.sdk || mod.default;
      if (sdk && sdk.actions && sdk.actions.ready) return sdk.actions.ready();
      return null;
    })
    .catch(() => { /* never block the page on the SDK */ });
}

/* ---------- router ---------- */

let routeSeq = 0;
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

function navigate(path) {
  const here = location.pathname + location.search + location.hash;
  if (path === here) { window.scrollTo(0, 0); return; } /* no duplicate history entries */
  history.pushState({}, '', path);
  route();
}

function route() {
  routeSeq += 1;
  const seq = routeSeq;
  if (storyCleanup) { storyCleanup(); storyCleanup = null; }
  document.body.classList.remove('story-open');
  const path = location.pathname;
  const wMatch = /^\/w\/(.+)$/.exec(path);
  const cMatch = /^\/c\/(.+?)\/(.+)$/.exec(path);
  if (path === '/' || path === '') renderLanding();
  else if (path === '/all') renderAllPage(seq);
  else if (wMatch) renderWrapPage(decodeURIComponent(wMatch[1]), seq);
  else if (cMatch) renderComparePage(decodeURIComponent(cMatch[1]), decodeURIComponent(cMatch[2]), seq);
  else renderLanding();
}

// SPA-ify same-origin links generated with plain hrefs.
document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest('a[href]');
  if (!a) return;
  const href = a.getAttribute('href');
  if (!href || !href.startsWith('/') || href.startsWith('/og/')) return;
  if (a.hasAttribute('download') || a.target === '_blank') return;
  e.preventDefault();
  navigate(href);
});

window.addEventListener('popstate', route);
route();





