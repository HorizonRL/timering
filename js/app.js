import * as S from './store.js';
import * as G from './google.js';
import * as St from './stats.js';
import { compare, toll, KINDS } from './compare.js';
import { ENSO, HILLS, LOTUS, cairn } from './art.js';
import {
  esc, fmtClock, fmtDur, fmtDate, fmtTime, fmtDayLabel, dayKey, startOfDay,
  MIN, HOUR, DAY, readJSON, writeJSON,
} from './utils.js';

// Coming back from Google? Take the token out of the URL before the router reads it.
const oauth = G.handleRedirect();

const $app = document.getElementById('app');
const $dock = document.getElementById('dock');
const $modal = document.getElementById('modal');
const $toast = document.getElementById('toast');
const $import = document.getElementById('import-file');

let route = parseRoute();
const shifts = {}; // comparison "another one" offsets
const cmpSel = {}; // habitId -> chosen period for the comparison
const openDetails = new Set(); // folded sections the user opened
let sessionLimit = 20;
let pip = null; // Document Picture-in-Picture window
let dockSig = null;
let lastStatsAt = 0;
let pendingRender = false;
const runNotes = new Set(); // habitIds with a pinned "running" notification

/* ================= icons ================= */
const P = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  shuffle: '<path d="M4 4v5h5"/><path d="M20 20v-5h-5"/><path d="M5.6 15a7 7 0 0 0 12.3 2"/><path d="M18.4 9A7 7 0 0 0 6.1 7"/>',
  popout: '<path d="M14 4h6v6"/><path d="M20 4l-8 8"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  cloud: '<path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z"/>',
  alert: '<path d="M12 8v5M12 16.5v.01"/><circle cx="12" cy="12" r="9"/>',
};
const icon = (n) =>
  `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;
const PLAY = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.8v12.4a.8.8 0 0 0 1.2.7l10-6.2a.8.8 0 0 0 0-1.4l-10-6.2A.8.8 0 0 0 8 5.8z" fill="currentColor"/></svg>';
const STOP = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="6.5" width="11" height="11" rx="2.5" fill="currentColor"/></svg>';
const LOGO = '<svg class="logo" viewBox="0 0 24 24" fill="none" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="13.5" r="7.5" stroke="currentColor" stroke-width="2.3"/><path d="M12 13.5V9.5" stroke="var(--accent)" stroke-width="2.3"/><path d="M10 3.5h4" stroke="currentColor" stroke-width="2.3"/></svg>';
const GOOGLE_G = '<svg class="i" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.2C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.8c4.3-4 6.9-9.9 6.9-17.2z"/><path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.2C1 16.5 0 20.1 0 24s1 7.5 2.6 10.8l7.9-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.8c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.2-13.5-10l-7.9 6.2C6.6 42.6 14.6 48 24 48z"/></svg>';

/* ================= routing ================= */
function parseRoute() {
  const p = location.hash.replace(/^#\/?/, '').split('/');
  if (p[0] === 'h' && p[1]) return { name: p[2] === 'settings' ? 'habitSettings' : 'habit', id: p[1] };
  if (p[0] === 'settings') return { name: 'settings' };
  return { name: 'home' };
}
window.addEventListener('hashchange', () => {
  const prev = route;
  route = parseRoute();
  if (prev.id !== route.id) sessionLimit = 20;
  render();
  window.scrollTo(0, 0);
});

/* ================= render ================= */
function requestRender() {
  const a = document.activeElement;
  if (a && $app.contains(a) && a.matches('input[type=text],input[type=number],textarea')) {
    pendingRender = true;
    return;
  }
  render();
}
document.addEventListener('focusout', () => {
  if (pendingRender) setTimeout(() => {
    pendingRender = false;
    requestRender();
  }, 0);
});

function render() {
  const acc = S.getAccount();
  if (!acc) {
    $app.innerHTML = signinView();
    renderDock();
    return;
  }
  let body;
  if (route.name === 'settings') body = settingsView();
  else if (route.name === 'habit' || route.name === 'habitSettings') {
    const h = S.habit(route.id);
    if (!h) body = `<main class="wrap"><p class="empty">That habit doesn’t exist anymore. <a href="#/">Go back</a></p></main>`;
    else body = route.name === 'habit' ? habitView(h) : habitSettingsView(h);
  } else body = homeView();
  $app.innerHTML = headerView() + body;
  lastStatsAt = Date.now();
  renderDock();
  tick();
}

function headerView() {
  const acc = S.getAccount();
  const avatar = acc.picture
    ? `<img src="${esc(acc.picture)}" alt="" referrerpolicy="no-referrer" />`
    : `<span>${esc((acc.name || acc.email || 'G')[0].toUpperCase())}</span>`;
  return `<header class="top">
    <a href="#/" class="brand">${LOGO}<span>Timering</span></a>
    <div class="top-r">
      <span id="chip">${chipView()}</span>
      <a href="#/settings" class="avatar" aria-label="Settings" title="Settings">${avatar}</a>
    </div>
  </header>`;
}

function chipView() {
  const acc = S.getAccount();
  const { state, msg } = S.getStatus();
  if (!acc?.sub) return `<a href="#/settings" class="chip muted">Local only</a>`;
  switch (state) {
    case 'syncing': return `<span class="chip muted">${icon('cloud')}Saving…</span>`;
    case 'synced': return `<span class="chip ok">${icon('check')}Saved</span>`;
    case 'offline': return `<span class="chip muted">Offline</span>`;
    case 'error': return `<button class="chip warn" data-act="sync" title="${esc(msg)}">${icon('alert')}Retry sync</button>`;
    default: return `<button class="chip warn" data-act="reconnect">${icon('cloud')}Reconnect</button>`;
  }
}

/* ---------- sign in ---------- */
function signinView() {
  const google = G.configured()
    ? `<button class="btn primary big" data-act="signin">${GOOGLE_G}<span>Continue with Google</span></button>`
    : `<div class="note">Google sign-in isn’t set up yet — add your OAuth Client ID in <code>js/config.js</code> (see README).</div>`;
  return `<main class="signin">
    <div class="signin-art">${ENSO}</div>
    <h1>Timering</h1>
    <p class="lead">Notice where your time goes.<br />Gently let go of what doesn’t serve you.</p>
    <ol class="steps">
      <li><b>Notice.</b> When you catch yourself, tap Start. No judgment — just noticing.</li>
      <li><b>See.</b> Honest numbers, and what that time could hold instead.</li>
      <li><b>Let go.</b> A little less, day by day. Every hour returned is yours.</li>
    </ol>
    ${google}
    <button class="link" data-act="guest">Try it without an account</button>
    <p class="fine">Signed in, your data lives in a private app folder in your own Google Drive.</p>
  </main>`;
}

/* ---------- home ---------- */
function homeView() {
  const hs = S.habits();
  if (!hs.length) {
    return `<main class="wrap">
      <div class="empty-hero">
        ${LOTUS}
        <h2>What do you want to do less of?</h2>
        <p>You don’t have to quit today. Just begin to notice — every change starts with seeing clearly.</p>
        <button class="btn primary" data-act="new-habit">${icon('plus')}New habit</button>
      </div>
    </main>`;
  }
  return `<main class="wrap home n${Math.min(hs.length, 5)}">
    <header class="home-head">
      <p class="greet">${greeting()}</p>
      ${homeLine(hs)}
    </header>
    <div class="tiles">${hs.map(habitTile).join('')}</div>
    <button class="add-quiet" data-act="new-habit">${icon('plus')}<span>New habit</span></button>
    <div class="hills-wrap">${HILLS}</div>
  </main>`;
}

function greeting() {
  const hr = new Date().getHours();
  return hr < 5 ? 'Still up' : hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
}

/** A calm tile: name, one big number (running clock, or time free), a 7-day strip and today. */
function habitTile(h) {
  const now = Date.now();
  const lim = St.limitMs(h);
  const week = St.dailySeries(h, now, 7);
  const max = Math.max(lim || 0, ...week.map((d) => d.v), 10 * MIN);
  const has = h.sessions.length > 0;
  const big = h.running
    ? `<span class="tile-l">now</span><span class="tile-v" data-live="clock" data-h="${h.id}">${fmtClock(now - h.running)}</span>`
    : has
      ? `<span class="tile-l">free for</span><span class="tile-v free" data-live="free" data-h="${h.id}">${fmtSpan(St.sinceLast(h, now))}</span>`
      : `<span class="tile-l">not yet logged</span><span class="tile-v quiet">—</span>`;
  return `<div class="tile ${h.running ? 'is-running' : ''}" style="--c:${S.tone(h.color)}">
    <a class="tile-main" href="#/h/${h.id}" aria-label="${esc(h.title)}">
      <span class="tile-title"><i class="dot"></i>${esc(h.title)}</span>
      <span class="tile-big">${big}</span>
      <span class="tile-foot">
        <span class="week" aria-hidden="true">${week.map((d, i) => `<i class="${i === 6 ? 'today' : ''} ${lim && d.v > lim ? 'over' : ''}" style="height:${d.v ? Math.max(12, (d.v / max) * 100) : 0}%"></i>`).join('')}</span>
        <span class="tile-today">${St.todayTotal(h, now) || h.running ? `<span data-live="today" data-h="${h.id}">${fmtDur(St.todayTotal(h, now))}</span> today${lim ? ` <span class="muted">/ ${fmtDur(lim)}</span>` : ''}` : 'clear today'}</span>
      </span>
    </a>
    <button class="play ${h.running ? 'on' : ''}" data-act="toggle" data-h="${h.id}" aria-label="${h.running ? 'Stop' : 'Start'} ${esc(h.title)}">${h.running ? STOP : PLAY}</button>
  </div>`;
}

/* ---------- habit ---------- */
const RING_C = 2 * Math.PI * 88;

function habitView(h) {
  return `<main class="wrap" style="--c:${S.tone(h.color)}">
    <div class="page-head">
      <a href="#/" class="icon-btn" aria-label="Back">${icon('back')}</a>
      <h1>${esc(h.title)}</h1>
      <a href="#/h/${h.id}/settings" class="icon-btn" aria-label="Habit settings" title="Settings">${icon('gear')}</a>
    </div>
    <section class="hero ${h.running ? 'running' : ''}">
      <div class="ring">
        <svg viewBox="0 0 200 200" aria-hidden="true">
          <circle cx="100" cy="100" r="88" class="ring-bg"/>
          <circle cx="100" cy="100" r="88" class="ring-fg" data-live="ring" data-h="${h.id}" stroke-dasharray="${RING_C}" stroke-dashoffset="${RING_C}"/>
        </svg>
        <div class="ring-center">
          <div class="ring-time" data-live="heroclock" data-h="${h.id}"></div>
          <div class="ring-sub" data-live="herosub" data-h="${h.id}"></div>
        </div>
      </div>
      <button class="btn-main ${h.running ? 'on' : ''}" data-act="toggle" data-h="${h.id}">${h.running ? STOP + 'Stop' : PLAY + 'Start'}</button>
    </section>
    <div id="stats">${statsView(h)}</div>
  </main>`;
}

function trendBadge(t) {
  if (!t.enough) return `<span class="badge muted">not enough history</span>`;
  if (t.cur === 0 && t.prev === 0) return `<span class="badge muted">—</span>`;
  if (t.pct === Infinity) return `<span class="badge bad">new</span>`;
  const p = Math.round(Math.abs(t.pct) * 100);
  if (p === 0) return `<span class="badge muted">same</span>`;
  return t.pct < 0
    ? `<span class="badge good">↓ ${p}%</span>`
    : `<span class="badge bad">↑ ${p}%</span>`;
}

function statsView(h) {
  const now = Date.now();
  const ov = St.overview(h, now);
  if (!ov) {
    return `<p class="empty">No sessions yet. Hit <b>Start</b> next time you catch yourself — or <button class="link inline" data-act="add-session" data-h="${h.id}">add a past session</button>.</p>`;
  }
  const ws = S.settings().weekStart;
  const lg = St.longest(h, now);
  const tot = St.periodTotals(h, now, ws);
  const last = St.lastSession(h, now);
  const trends = [
    ['Week', 7, 'last 7 days vs the 7 before'],
    ['Month', 30, 'last 30 days vs the 30 before'],
    ['Year', 365, 'last 365 days vs the 365 before'],
  ].map(([label, days, hint]) => ({ label, hint, ...St.trend(h, now, days) }));

  const cmpRows = [
    ['Last session', last?.dur, `last:${last?.id || 'run'}`, 'last'],
    ['Today', tot.today, `day:${dayKey(now)}`, 'today'],
    ['This week', tot.week, 'week', 'week'],
    ['This month', tot.month, 'month', 'month'],
    ['This year', tot.year, 'year', 'year'],
    ['All time', tot.all, 'all', 'all'],
  ].filter(([, ms]) => ms >= 1000);

  const lim = St.limitMs(h);
  const streak = St.limitStreak(h, now);
  const sel = cmpRows.find(([, , , id]) => id === cmpSel[h.id]) || cmpRows.find(([, , , id]) => id === 'today') || cmpRows[0];
  const [selLabel, selMs, selKey] = sel;
  const k = `${h.id}:${selKey}`;
  const fold = (key, title, inner) =>
    `<details class="fold" data-k="${key}" ${openDetails.has(key) ? 'open' : ''}><summary><span>${title}</span></summary><div class="fold-body">${inner}</div></details>`;

  return `
  <section class="calm-cmp">
    <div class="cmp-tabs" role="tablist">
      ${cmpRows.map(([label, , , id]) => `<button role="tab" class="${id === sel[3] ? 'on' : ''}" data-act="cmp-period" data-h="${h.id}" data-v="${id}">${label}</button>`).join('')}
    </div>
    <div class="cmp-one">
      <div class="cmp-amount">${fmtDur(selMs)} <span>${esc(selLabel.toLowerCase())}</span></div>
      ${cmpLines(h, selMs, k, shifts[k] || 0)}
      <button class="link quiet-btn" data-act="shuffle" data-k="${esc(k)}">${icon('shuffle')}another way to see it</button>
    </div>
  </section>

  <section class="trio">
    <div><span class="trio-v">${fmtDur(tot.today)}</span><span class="trio-l">today</span></div>
    <div><span class="trio-v">${fmtDur(ov.perDay)}</span><span class="trio-l">a day, on average</span></div>
    ${lim
      ? `<div><span class="trio-v">${streak}</span><span class="trio-l">day${streak === 1 ? '' : 's'} within your limit</span></div>`
      : `<div><span class="trio-v">${trendWord(trends[0])}</span><span class="trio-l">this week vs last</span></div>`}
  </section>

  <section>
    ${chartView(h, now)}
  </section>

  ${milestonesView(h, now)}

  <section class="folds">
    ${fold('numbers', 'More numbers', `<div class="grid">
      ${stat('Longest session', fmtDur(lg.dur), lg.running ? 'running now' : `${fmtDate(lg.start)} · ${fmtTime(lg.start)}`)}
      ${stat('Total', fmtDur(ov.total), `${ov.count} session${ov.count === 1 ? '' : 's'}`)}
      ${averageCards(ov, tot).join('')}
    </div>
    <div class="card list-card trend-card">
      ${trends.map((t) => `<div class="trow">
        <div><div class="trow-l">${t.label}</div><div class="trow-h">${t.hint}</div></div>
        <div class="trow-v">${fmtDur(t.cur)} <span class="muted">vs ${fmtDur(t.prev)}</span></div>
        ${trendBadge(t)}
      </div>`).join('')}
    </div>`)}
    ${fold('sessions', `Sessions <span class="muted">· ${ov.count}</span>`, `<div class="fold-act"><button class="link inline" data-act="add-session" data-h="${h.id}">+ Add a past session</button></div>${sessionsView(h, now)}`)}
  </section>`;
}

/** "↓ 12%" / "same" / "—" for the week trend, in words-light form. */
function trendWord(t) {
  if (!t.enough || (t.cur === 0 && t.prev === 0)) return '—';
  if (t.pct === Infinity) return 'new';
  const p = Math.round(Math.abs(t.pct) * 100);
  if (p === 0) return 'same';
  return `<span class="${t.pct < 0 ? 'good' : 'soft-bad'}">${t.pct < 0 ? '↓' : '↑'} ${p}%</span>`;
}

function milestonesView(h, now) {
  const ms = St.milestones(h, now);
  const done = ms.filter((m) => m.done).length;
  const next = ms.find((m) => !m.done);
  return `<section class="path">
    ${cairn(done, ms.length)}
    <p class="path-text">${next
      ? `${done} of ${ms.length} milestones. Next: <b>${esc(next.label)}</b> — ${esc(next.sub.charAt(0).toLowerCase() + next.sub.slice(1))}`
      : 'Every milestone reached. Be quietly proud.'}</p>
  </section>`;
}

const hobbies = () => S.settings().hobbies || [];

/** Durations that can run for days ("free for 3d 4h"). */
function fmtSpan(ms) {
  if (ms < HOUR) return `${Math.max(1, Math.floor(ms / MIN))}m`;
  if (ms < 48 * HOUR) return `${Math.floor(ms / HOUR)}h ${String(Math.floor((ms % HOUR) / MIN)).padStart(2, '0')}m`;
  return `${Math.floor(ms / DAY)}d ${Math.floor((ms % DAY) / HOUR)}h`;
}

const LINES = [
  'Notice, without judgment.',
  'Awareness is already a kind of change.',
  'One moment, one choice.',
  'Be gentle with yourself — and honest.',
  'Less is lighter.',
  'The time you take back is yours.',
  'Not a diet. A mirror.',
  'Begin again, as many times as it takes.',
];

/** One encouraging line for the home screen, based on today vs your usual. */
function homeLine(hs) {
  const now = Date.now();
  let today = 0, usual = 0, tracked = false;
  for (const h of hs) {
    const ov = St.overview(h, now);
    if (!ov) continue;
    tracked = true;
    today += St.todayTotal(h, now);
    if (ov.days > 1) usual += (ov.total - St.todayTotal(h, now)) / (ov.days - 1);
  }
  const quote = LINES[Math.floor(now / DAY) % LINES.length];
  let msg = quote;
  if (tracked && usual > MIN) {
    const dayFrac = (now - startOfDay(now)) / DAY;
    if (today === 0) msg = `A clear day so far. Your usual is ${fmtDur(usual)}.`;
    else if (today < usual * Math.max(dayFrac, 0.25)) msg = `${fmtDur(today)} so far, lighter than your usual ${fmtDur(usual)}.`;
  }
  return `<p class="home-line">${esc(msg)}</p>`;
}


/** Comparison card body: what the addiction did with the time (if typed), then what you could have done. */
function cmpLines(h, ms, seed, shift) {
  const cost = toll(ms, seed, shift, h);
  const gain = compare(ms, seed, shift, hobbies());
  return `${cost ? `<p class="toll">${esc(cost)}</p>` : ''}<p>${esc(gain)}</p>`;
}

/** Addiction-type picker: preset list + free text ("Other"). */
function kindField(h = {}) {
  const kind = h.kind || '';
  return `<div class="field"><span>What kind of habit is it? <em class="muted">(optional)</em></span>
    <select name="kind" data-kind-select>
      <option value="" ${!kind ? 'selected' : ''}>Not specified</option>
      ${KINDS.map((k) => `<option value="${k.id}" ${kind === k.id ? 'selected' : ''}>${esc(k.label)}</option>`).join('')}
      <option value="custom" ${kind === 'custom' ? 'selected' : ''}>Other…</option>
    </select>
    <input type="text" name="kindText" class="kind-custom" placeholder="Describe it, e.g. Reddit, energy drinks…" maxlength="40" value="${esc(h.kindText || '')}" ${kind === 'custom' ? '' : 'hidden'} />
    <small class="muted">Used to show what this time in it actually adds up to.</small>
  </div>`;
}

/** Avg/week, /month, /year only appear once the history covers that period. */
function averageCards(ov, tot) {
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const cards = [stat('Avg / day', fmtDur(ov.perDay), `over ${plural(ov.days, 'day')}`)];
  if (ov.days >= 7) cards.push(stat('Avg / week', fmtDur(ov.perWeek), `over ${plural(Math.floor(ov.days / 7), 'week')}`));
  if (ov.days >= 30) cards.push(stat('Avg / month', fmtDur(ov.perMonth), `over ${plural(Math.floor(ov.days / 30.44), 'month')}`));
  if (ov.days >= 365) cards.push(stat('Avg / year', fmtDur(ov.perYear), `over ${plural(Math.floor(ov.days / 365.25), 'year')}`));
  // Fill the rest of the grid (6 cards total) with this period's totals.
  const fillers = [
    stat('This week', fmtDur(tot.week), ''),
    stat('This month', fmtDur(tot.month), ''),
    stat('This year', fmtDur(tot.year), ''),
  ];
  while (cards.length < 4 && fillers.length) cards.push(fillers.shift());
  return cards;
}

const stat = (label, value, sub) =>
  `<div class="card stat"><div class="stat-l">${label}</div><div class="stat-v">${value}</div>${sub ? `<div class="stat-s">${sub}</div>` : ''}</div>`;

function chartView(h, now) {
  const series = St.dailySeries(h, now, 14);
  const lim = St.limitMs(h);
  const max = Math.max(lim || 0, ...series.map((d) => d.v), 10 * MIN);
  return `<div class="card chart">
    <div class="bars">
      ${lim ? `<div class="limit-line" style="bottom:${(lim / max) * 100}%"><span>limit</span></div>` : ''}
      ${series.map((d, i) => `<div class="col ${i === series.length - 1 ? 'today' : ''}" title="${fmtDate(d.t)}: ${fmtDur(d.v)}">
        <i class="${lim && d.v > lim ? 'over' : ''}" style="height:${d.v ? Math.max(2, (d.v / max) * 100) : 0}%"></i>
      </div>`).join('')}
    </div>
    <div class="bars-x">${series.map((d) => `<span>${new Date(d.t).toLocaleDateString('en', { weekday: 'narrow' })}</span>`).join('')}</div>
  </div>`;
}

function sessionsView(h, now) {
  const all = St.allSessions(h).sort((a, b) => b.start - a.start);
  const shown = all.slice(0, sessionLimit);
  let html = '';
  let cur = null;
  for (const s of shown) {
    const k = dayKey(s.start);
    if (k !== cur) {
      if (cur) html += '</div>';
      cur = k;
      html += `<div class="day-h">${fmtDayLabel(s.start)}</div><div class="card list-card">`;
    }
    const dur = St.sessDur(s, now);
    html += `<div class="srow">
      <div class="srow-main">
        <div class="stime">${fmtTime(s.start)} – ${s.running ? '<b class="live">now</b>' : fmtTime(s.end)}</div>
        <div class="scmp">${esc(toll(dur, s.id, 0, h) || compare(dur, s.id, 0, hobbies()))}</div>
      </div>
      <div class="sdur">${fmtDur(dur)}</div>
      ${s.running ? '<span class="icon-btn sm ghost"></span>' : `<button class="icon-btn sm" data-act="del-session" data-h="${h.id}" data-s="${s.id}" aria-label="Delete session">${icon('x')}</button>`}
    </div>`;
  }
  if (cur) html += '</div>';
  if (all.length > shown.length) {
    html += `<button class="add-row" data-act="more">Show more (${all.length - shown.length})</button>`;
  }
  return html;
}

/* ---------- habit settings ---------- */
function habitSettingsView(h) {
  const lim = h.limit || { on: false, minutes: 60, warn: 5 };
  const popup = h.popup || 'elapsed';
  const opt = (v, title, desc) => `<label class="opt">
      <input type="radio" name="popup" value="${v}" ${popup === v ? 'checked' : ''} />
      <span><b>${title}</b><small>${desc}</small></span>
    </label>`;
  return `<main class="wrap" style="--c:${S.tone(h.color)}">
    <div class="page-head">
      <a href="#/h/${h.id}" class="icon-btn" aria-label="Back">${icon('back')}</a>
      <h1>Settings</h1>
      <span class="icon-btn ghost"></span>
    </div>
    <form id="habit-form" data-h="${h.id}" autocomplete="off">
      <section>
        <label class="field"><span>Name</span><input type="text" name="title" value="${esc(h.title)}" maxlength="60" required /></label>
        <div class="field"><span>Color</span>
          <div class="swatches">${S.COLORS.map((c) => `<label class="sw" style="--sw:${c}"><input type="radio" name="color" value="${c}" ${S.tone(h.color) === c ? 'checked' : ''} aria-label="${c}" /></label>`).join('')}</div>
        </div>
        ${kindField(h)}
      </section>

      <section>
        <h3>Daily limit <span class="hint">optional</span></h3>
        <div class="card pad">
          <label class="switch-row"><span>Alert me when I hit a daily limit</span><input type="checkbox" class="switch" name="limitOn" ${lim.on ? 'checked' : ''} /></label>
          <div class="limit-fields ${lim.on ? '' : 'disabled'}">
            <div class="row2">
              <label class="field"><span>Max per day</span>
                <div class="hm"><input type="number" name="lh" min="0" max="23" value="${Math.floor(lim.minutes / 60)}" /><em>h</em><input type="number" name="lm" min="0" max="59" value="${lim.minutes % 60}" /><em>m</em></div>
              </label>
              <label class="field"><span>Heads-up before</span>
                <div class="hm"><input type="number" name="warn" min="0" max="240" value="${lim.warn ?? 5}" /><em>min</em></div>
              </label>
            </div>
            <p class="hint-p">You’ll get a heads-up ${lim.warn ? `${lim.warn} min before` : '(off)'} and an alert when today’s total reaches the limit.</p>
          </div>
        </div>
      </section>

      <section>
        <h3>Running popup</h3>
        <div class="card pad">
          <label class="switch-row"><span>Show a popup while a session runs<small>Stays at the bottom of the screen until you stop the timer.</small></span><input type="checkbox" class="switch" name="showPopup" ${h.showPopup !== false ? 'checked' : ''} /></label>
        </div>
        <div class="opts ${h.showPopup !== false ? '' : 'disabled'}">
          <p class="opts-h">The popup shows</p>
          ${opt('elapsed', 'Time since start', 'Counts up from when you hit Start.')}
          ${opt('remaining', 'Time left today', lim.on ? 'Counts down to your daily limit.' : 'Needs a daily limit — shows time since start until you set one.')}
          ${opt('today', 'Total today', 'Everything you’ve spent on it today, live.')}
        </div>
      </section>
    </form>

    <section class="danger">
      <button class="btn danger-btn" data-act="delete-habit" data-h="${h.id}">Delete habit</button>
    </section>
  </main>`;
}

/* ---------- hobbies ---------- */
const HOBBY_SUGGESTIONS = ['Guitar', 'Reading', 'Running', 'Gym', 'Cooking', 'Drawing', 'Learning a language', 'Coding', 'Hiking', 'Family & friends'];

function hobbiesView() {
  const list = hobbies();
  const lower = list.map((x) => x.toLowerCase());
  const sugg = HOBBY_SUGGESTIONS.filter((x) => !lower.includes(x.toLowerCase()));
  return `<div class="card pad">
    <p class="hint-p hobby-intro">What would you rather be doing? Comparisons will speak in these terms — “you could have learned 3 songs on guitar”.</p>
    <div class="chips">
      ${list.map((x) => `<span class="chip-h">${esc(x)}<button data-act="del-hobby" data-v="${esc(x)}" aria-label="Remove ${esc(x)}">${icon('x')}</button></span>`).join('') || '<span class="muted">No hobbies yet.</span>'}
    </div>
    <div class="hobby-add">
      <input type="text" id="hobby-input" placeholder="Add a hobby, e.g. Guitar" maxlength="40" />
      <button class="btn" data-act="add-hobby">Add</button>
    </div>
    ${sugg.length ? `<div class="chips sugg">${sugg.map((x) => `<button class="chip-s" data-act="add-hobby" data-v="${esc(x)}">+ ${esc(x)}</button>`).join('')}</div>` : ''}
  </div>`;
}

function addHobby(value) {
  const input = document.getElementById('hobby-input');
  const v = String(value ?? input?.value ?? '').trim();
  if (!v) return input?.focus();
  if (!hobbies().some((x) => x.toLowerCase() === v.toLowerCase())) S.setSettings({ hobbies: [...hobbies(), v] });
  if (value == null) {
    // Typing in the box defers re-renders; draw the new chip now and keep typing.
    pendingRender = false;
    render();
    document.getElementById('hobby-input')?.focus();
  }
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'hobby-input') {
    e.preventDefault();
    addHobby();
  }
});

/* ---------- app settings ---------- */
function settingsView() {
  const acc = S.getAccount();
  const st = S.settings();
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  const account = acc.sub
    ? `<div class="card pad acct">
        ${acc.picture ? `<img src="${esc(acc.picture)}" alt="" referrerpolicy="no-referrer" />` : ''}
        <div class="acct-t"><b>${esc(acc.name || 'Signed in')}</b><small>${esc(acc.email || '')}</small></div>
        <button class="btn" data-act="sync">Sync now</button>
      </div>
      <p class="hint-p">Your data is stored in a hidden app folder in your Google Drive.</p>
      <button class="link" data-act="signout">Sign out</button>`
    : `<div class="card pad">
        <p>You’re using Timering without an account. Data stays in this browser only.</p>
        ${G.configured() ? `<button class="btn primary" data-act="signin">${GOOGLE_G}<span>Sign in with Google</span></button>` : '<p class="hint-p">Google sign-in is not configured (see README).</p>'}
      </div>
      <button class="link" data-act="signout">Back to start screen</button>`;
  return `<main class="wrap">
    <div class="page-head">
      <a href="#/" class="icon-btn" aria-label="Back">${icon('back')}</a>
      <h1>Settings</h1>
      <span class="icon-btn ghost"></span>
    </div>
    <section><h3>Account</h3>${account}</section>
    <section>
      <h3>Your hobbies</h3>
      ${hobbiesView()}
    </section>
    <section>
      <h3>Preferences</h3>
      <div class="card pad stack">
        <label class="switch-row"><span>Week starts on</span>
          <select data-set="weekStart">
            ${[[1, 'Monday'], [0, 'Sunday'], [6, 'Saturday']].map(([v, l]) => `<option value="${v}" ${st.weekStart === v ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
        </label>
        <label class="switch-row"><span>System notifications<small>Limit alerts + a pinned notice while a session runs${perm === 'denied' ? ' — blocked in your browser settings' : ''}</small></span>
          <input type="checkbox" class="switch" data-set="notify" ${st.notify && perm === 'granted' ? 'checked' : ''} ${perm === 'unsupported' ? 'disabled' : ''} />
        </label>
        <label class="switch-row"><span>Sound on alerts</span><input type="checkbox" class="switch" data-set="sound" ${st.sound ? 'checked' : ''} /></label>
      </div>
    </section>
    <section>
      <h3>Data</h3>
      <div class="card pad row-btns">
        <button class="btn" data-act="export">Export JSON</button>
        <button class="btn" data-act="import">Import JSON</button>
      </div>
    </section>
  </main>`;
}

/* ================= dock (the always-on running popup) ================= */
function popInfo(h, now) {
  const mode = h.popup || 'elapsed';
  const lim = St.limitMs(h);
  if (mode === 'remaining' && lim) {
    const rem = lim - St.todayTotal(h, now);
    return rem >= 0
      ? { value: fmtClock(rem), label: 'left today', over: false }
      : { value: '+' + fmtClock(-rem), label: 'over limit', over: true };
  }
  if (mode === 'today') {
    const t = St.todayTotal(h, now);
    return { value: fmtClock(t), label: 'today', over: !!lim && t > lim };
  }
  return { value: fmtClock(now - h.running), label: 'since start', over: !!lim && St.todayTotal(h, now) > lim };
}

function dockItem(h, inPip) {
  return `<div class="dock-item" style="--c:${S.tone(h.color)}">
    <span class="pulse" aria-hidden="true"></span>
    <div class="dock-t">
      ${inPip ? `<span class="dock-title">${esc(h.title)}</span>` : `<a class="dock-title" href="#/h/${h.id}">${esc(h.title)}</a>`}
      <button class="dock-val" data-act="cycle" data-h="${h.id}" title="Tap to switch what’s shown">
        <span class="dock-num" data-live="pop" data-h="${h.id}"></span>
        <span class="dock-lbl" data-live="poplbl" data-h="${h.id}"></span>
      </button>
    </div>
    ${inPip || !('documentPictureInPicture' in window) ? '' : `<button class="icon-btn sm" data-act="popout" aria-label="Pop out" title="Pop out — floats above other windows">${icon('popout')}</button>`}
    <button class="dock-stop" data-act="stop" data-h="${h.id}" aria-label="Stop ${esc(h.title)}">${STOP}</button>
  </div>`;
}

const popupHabits = () => (S.getAccount() ? S.running().filter((h) => h.showPopup !== false) : []);

function renderDock() {
  const run = popupHabits();
  const sig = run.map((h) => `${h.id}|${h.title}|${h.color}`).join(',') + '|' + location.hash;
  if (sig === dockSig) return;
  dockSig = sig;
  $dock.innerHTML = run.map((h) => dockItem(h, false)).join('');
  document.body.classList.toggle('has-dock', run.length > 0);
  renderPip();
  syncRunNotifications();
}

function renderPip() {
  if (!pip) return;
  const run = popupHabits();
  if (!run.length) {
    pip.close();
    pip = null;
    return;
  }
  pip.document.body.innerHTML = `<div class="pip">${run.map((h) => dockItem(h, true)).join('')}</div>`;
  updateLive(pip.document, Date.now());
}

async function popOut() {
  if (!('documentPictureInPicture' in window)) return toast('Pop-out works in Chrome and Edge.');
  if (pip) return pip.focus?.();
  const n = popupHabits().length || 1;
  pip = await documentPictureInPicture.requestWindow({ width: 320, height: 64 + 72 * n });
  const link = pip.document.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('css/style.css', location.href).href;
  pip.document.head.append(link);
  pip.document.title = 'Timering';
  pip.document.addEventListener('click', onClick);
  pip.addEventListener('pagehide', () => (pip = null));
  renderPip();
}

/* ================= live ticking ================= */
function updateLive(root, now) {
  root.querySelectorAll('[data-live]').forEach((el) => {
    const h = S.habit(el.dataset.h);
    if (!h) return;
    const lim = St.limitMs(h);
    switch (el.dataset.live) {
      case 'clock':
        el.textContent = fmtClock(h.running ? now - h.running : 0);
        break;
      case 'today':
        el.textContent = fmtDur(St.todayTotal(h, now));
        break;
      case 'free': {
        const f = St.sinceLast(h, now);
        if (f != null) el.textContent = fmtSpan(f);
        break;
      }
      case 'bar': {
        const t = St.todayTotal(h, now);
        el.style.width = Math.min(100, (t / lim) * 100) + '%';
        el.classList.toggle('over', t > lim);
        break;
      }
      case 'heroclock': {
        const f = St.sinceLast(h, now);
        el.textContent = h.running ? fmtClock(now - h.running) : f != null ? fmtSpan(f) : '—';
        el.classList.toggle('free', !h.running && f != null);
        break;
      }
      case 'herosub': {
        const t = St.todayTotal(h, now);
        el.textContent = h.running
          ? `today ${fmtDur(t)}${lim ? ` / ${fmtDur(lim)}` : ''}`
          : `${St.sinceLast(h, now) != null ? 'free · ' : ''}${t ? `${fmtDur(t)} today` : 'clear today'}${lim ? ` / ${fmtDur(lim)}` : ''}`;
        el.classList.toggle('over', !!lim && t > lim);
        break;
      }
      case 'ring': {
        const t = St.todayTotal(h, now);
        const frac = lim ? t / lim : h.running ? ((now - h.running) % HOUR) / HOUR : 0;
        el.setAttribute('stroke-dashoffset', RING_C * (1 - Math.min(1, frac)));
        el.classList.toggle('over', !!lim && t > lim);
        break;
      }
      case 'pop':
      case 'poplbl': {
        if (!h.running) return;
        const p = popInfo(h, now);
        el.textContent = el.dataset.live === 'pop' ? p.value : p.label;
        el.classList.toggle('over', p.over);
        break;
      }
    }
  });
}

function tick() {
  const now = Date.now();
  updateLive(document, now);
  if (pip) updateLive(pip.document, now);
  const run = S.getAccount() ? S.running() : [];
  document.title = run.length ? `${fmtClock(now - run[0].running)} · ${run[0].title}` : 'Timering';
  checkLimits(now);
  if (route.name === 'habit' && now - lastStatsAt > 15000) {
    const h = S.habit(route.id);
    const box = document.getElementById('stats');
    if (h?.running && box) {
      box.innerHTML = statsView(h);
      lastStatsAt = now;
    }
  }
}
setInterval(tick, 1000);

/* ================= daily limit alerts ================= */
const ALERTS_KEY = 'timering:alerts';
function checkLimits(now) {
  if (!S.getAccount()) return;
  let state = null;
  for (const h of S.running()) {
    const lim = St.limitMs(h);
    if (!lim) continue;
    state ||= readJSON(ALERTS_KEY, {});
    const k = `${h.id}:${dayKey(now)}`;
    const st = (state[k] ||= {});
    const t = St.todayTotal(h, now);
    const warnMs = (h.limit.warn || 0) * MIN;
    if (t >= lim && !st.limit) {
      st.limit = st.warn = true;
      saveAlerts(state);
      limitAlert(h, 'limit', t, lim);
    } else if (warnMs > 0 && t >= lim - warnMs && t < lim && !st.warn) {
      st.warn = true;
      saveAlerts(state);
      limitAlert(h, 'warn', t, lim);
    }
  }
}
function saveAlerts(state) {
  const today = dayKey(Date.now());
  for (const k of Object.keys(state)) if (!k.endsWith(':' + today)) delete state[k];
  writeJSON(ALERTS_KEY, state);
}

function limitAlert(h, kind, t, lim) {
  const left = Math.max(0, lim - t);
  const title = kind === 'limit' ? 'Daily limit reached' : `${Math.ceil(left / MIN)} min left`;
  const body = kind === 'limit'
    ? `You’ve spent ${fmtDur(t)} on “${h.title}” today — that’s your ${fmtDur(lim)} limit. ${toll(t, h.id + dayKey(Date.now()), 0, h) || compare(t, h.id + dayKey(Date.now()), 0, hobbies())}`
    : `Heads-up: you’re about to hit today’s ${fmtDur(lim)} limit for “${h.title}”.`;
  beep(kind === 'limit' ? 2 : 1);
  sysNotify(`Timering · ${title}`, body, { tag: `limit-${h.id}`, renotify: true, vibrate: [120, 80, 120], requireInteraction: kind === 'limit', data: { habit: h.id } });
  modal({
    title: `<span class="alert-dot" style="--c:${S.tone(h.color)}"></span>${title}`,
    body: `<p>${esc(body)}</p>`,
    buttons: [
      { label: 'Stop now', value: 'stop', kind: 'primary' },
      { label: kind === 'limit' ? 'Keep going' : 'Got it', value: 'ok', kind: 'ghost' },
    ],
    onAction: (v) => {
      if (v === 'stop') doStop(h.id);
    },
  });
}

function beep(times = 1) {
  if (!S.settings().sound) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    for (let i = 0; i < times; i++) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const t0 = ctx.currentTime + i * 0.28;
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.2, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
      o.connect(g).connect(ctx.destination);
      o.start(t0);
      o.stop(t0 + 0.25);
    }
    setTimeout(() => ctx.close(), 1500);
  } catch {}
}

function canNotify() {
  return S.settings().notify && 'Notification' in window && Notification.permission === 'granted';
}
/**
 * Show a system notification. Phones (and installed apps) only allow notifications from the
 * service worker — `new Notification()` throws there — so use it whenever it's available.
 */
async function sysNotify(title, body, opts = {}, force = false) {
  if (!force && !canNotify()) return;
  const o = { body, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', lang: 'en', ...opts };
  try {
    const reg = 'serviceWorker' in navigator && (await Promise.race([
      navigator.serviceWorker.getRegistration(),
      new Promise((r) => setTimeout(r, 1500)),
    ]));
    if (reg?.active) return await reg.showNotification(title, o);
  } catch {}
  try {
    const n = new Notification(title, o);
    n.onclick = () => {
      window.focus();
      n.close();
    };
  } catch {}
}

async function closeNotification(tag) {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    (await reg?.getNotifications({ tag }))?.forEach((n) => n.close());
  } catch {}
}

/** A pinned system notification per running session (when enabled). */
function syncRunNotifications() {
  const run = S.getAccount() ? S.running() : [];
  const ids = new Set(run.map((h) => h.id));
  for (const id of [...runNotes]) {
    if (!ids.has(id) || !canNotify()) {
      closeNotification(`run-${id}`);
      runNotes.delete(id);
    }
  }
  if (!canNotify()) return;
  for (const h of run) {
    if (runNotes.has(h.id)) continue;
    runNotes.add(h.id);
    sysNotify(`${h.title} — running`, `Started at ${fmtTime(h.running)}. Breathe. Tap Stop when you’re done.`, {
      tag: `run-${h.id}`,
      requireInteraction: true,
      silent: true,
      data: { habit: h.id },
      actions: [{ action: 'stop', title: 'Stop' }],
    });
  }
}

/* ================= modal + toast ================= */
function modal({ title, body = '', buttons = [{ label: 'OK', value: 'ok', kind: 'primary' }], onAction }) {
  $modal.innerHTML = `<form method="dialog" class="modal">
    <h2>${title}</h2>
    <div class="modal-body">${body}</div>
    <div class="modal-actions">${buttons.map((b) => `<button value="${b.value}" class="btn ${b.kind || ''}" ${b.kind === 'ghost' ? 'formnovalidate' : ''}>${b.label}</button>`).join('')}</div>
  </form>`;
  const form = $modal.querySelector('form');
  form.addEventListener('submit', (e) => {
    const v = e.submitter?.value ?? buttons[0].value;
    if (onAction && onAction(v, new FormData(form)) === false) e.preventDefault();
  });
  if (!$modal.open) $modal.showModal();
  $modal.querySelector('[autofocus]')?.focus();
}
const confirmModal = (title, text, label, fn) =>
  modal({
    title,
    body: `<p>${text}</p>`,
    buttons: [{ label, value: 'yes', kind: 'primary danger' }, { label: 'Cancel', value: 'no', kind: 'ghost' }],
    onAction: (v) => v === 'yes' && fn(),
  });

let toastTimer;
function toast(msg) {
  $toast.textContent = msg;
  $toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $toast.classList.remove("show"), 3600);
}

/* ================= actions ================= */
const START_MSGS = ['Noticed. That’s enough for now.', 'Breathe. You’re just watching it.', 'Seen, without judgment.'];
const STOP_MSGS = ['Noted. Back to your day.', 'Written down. Let it go.', 'Logged, without judgment.'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

function doStart(id) {
  const h = S.habit(id);
  const before = h ? St.milestones(h, Date.now()).filter((m) => m.done).length : 0;
  S.start(id);
  const after = S.habit(id);
  const won = after && St.milestones(after, Date.now()).filter((m) => m.done).length > before;
  toast(won ? 'First step. You looked — that is where it begins.' : pick(START_MSGS));
}
function doStop(id) {
  const h0 = S.habit(id);
  const avg = h0 ? St.avgSession(h0) : 0;
  const s = S.stop(id);
  if (!s) return;
  const dur = s.end - s.start;
  const msg = avg && h0.sessions.length >= 3 && dur < avg * 0.8 ? 'A little shorter than usual. Well done.' : pick(STOP_MSGS);
  toast(`${fmtDur(dur)} · ${msg}`);
}

/** Sign in / reconnect: goes to Google and comes back (no popup — works in the installed app). */
function doSignIn() {
  if (!navigator.onLine) return toast('You’re offline — connect to sign in.');
  G.startSignIn({ hint: S.getAccount()?.email });
}

/** Quietly get a fresh token when the saved one expired — no screen if you already said yes. */
const SILENT_KEY = 'timering:silentAt';
function silentReconnect() {
  const acc = S.getAccount();
  if (!acc?.sub || G.hasToken() || !navigator.onLine || !G.configured()) return false;
  if ($modal.open || document.querySelector('#app input:focus, #app select:focus')) return false;
  // At most once every 10 minutes, so a failure can never turn into a redirect loop.
  if (Date.now() - Number(localStorage.getItem(SILENT_KEY) || 0) < 10 * MIN) return false;
  localStorage.setItem(SILENT_KEY, String(Date.now()));
  G.startSignIn({ hint: acc.email, silent: true });
  return true;
}

async function finishSignIn() {
  try {
    const { guestHabits } = await S.finishSignIn();
    if (guestHabits) {
      modal({
        title: 'Bring your local habits?',
        body: `<p>You have ${guestHabits} habit${guestHabits === 1 ? '' : 's'} saved in this browser without an account. Add ${guestHabits === 1 ? 'it' : 'them'} to your Google account?</p>`,
        buttons: [{ label: 'Add to my account', value: 'yes', kind: 'primary' }, { label: 'No thanks', value: 'no', kind: 'ghost' }],
        onAction: (v) => {
          if (v === 'yes') {
            S.importGuestData();
            toast('Local habits added');
          }
        },
      });
    }
  } catch (e) {
    toast(e.message || 'Sign-in failed');
  }
}

function newHabitModal() {
  modal({
    title: 'New habit',
    body: `<label class="field"><span>What are you trying to cut down?</span><input type="text" name="title" placeholder="e.g. Doomscrolling" maxlength="60" required autofocus /></label>
      ${kindField()}
      <label class="field"><span>Daily limit in minutes <em class="muted">(optional)</em></span><input type="number" name="limit" min="1" max="1440" placeholder="e.g. 30" /></label>`,
    buttons: [{ label: 'Create', value: 'create', kind: 'primary' }, { label: 'Cancel', value: 'cancel', kind: 'ghost' }],
    onAction: (v, fd) => {
      if (v !== 'create') return;
      const title = String(fd.get('title') || '').trim();
      if (!title) return false;
      const lim = parseInt(fd.get('limit'), 10);
      const extra = { kind: fd.get('kind') || '', kindText: String(fd.get('kindText') || '').trim() };
      if (lim > 0) extra.limit = { on: true, minutes: lim, warn: Math.min(5, Math.floor(lim / 2)) };
      const id = S.addHabit(title, extra);
      location.hash = `#/h/${id}`;
    },
  });
}

function addSessionModal(hid) {
  const d = new Date(Date.now() - 30 * MIN);
  d.setSeconds(0, 0);
  const local = new Date(d.getTime() - d.getTimezoneOffset() * MIN).toISOString().slice(0, 16);
  modal({
    title: 'Add past session',
    body: `<label class="field"><span>Started</span><input type="datetime-local" name="start" value="${local}" required /></label>
      <label class="field"><span>Duration (minutes)</span><input type="number" name="dur" min="1" max="1440" value="30" required /></label>`,
    buttons: [{ label: 'Add', value: 'add', kind: 'primary' }, { label: 'Cancel', value: 'cancel', kind: 'ghost' }],
    onAction: (v, fd) => {
      if (v !== 'add') return;
      const start = new Date(fd.get('start')).getTime();
      const dur = parseInt(fd.get('dur'), 10) * MIN;
      if (!start || !(dur > 0)) return false;
      if (start + dur > Date.now()) {
        toast('That session would end in the future');
        return false;
      }
      S.addSession(hid, start, start + dur);
      toast('Session added');
    },
  });
}

function exportData() {
  const blob = new Blob([JSON.stringify(S.getData(), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `timering-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$import.addEventListener('change', async () => {
  const f = $import.files[0];
  $import.value = '';
  if (!f) return;
  try {
    const json = JSON.parse(await f.text());
    if (!Array.isArray(json.habits)) throw new Error();
    S.replaceAll(json);
    toast('Imported and merged');
  } catch {
    toast('That file doesn’t look like a Timering export');
  }
});

function act(a, ds) {
  const h = ds.h ? S.habit(ds.h) : null;
  switch (a) {
    case 'signin':
    case 'reconnect':
      return doSignIn();
    case 'guest':
      return S.useGuest();
    case 'sync':
      return S.sync();
    case 'toggle':
      if (!h) return;
      return h.running ? doStop(h.id) : doStart(h.id);
    case 'stop':
      return h && doStop(h.id);
    case 'new-habit':
      return newHabitModal();
    case 'add-session':
      return addSessionModal(ds.h);
    case 'del-session':
      return confirmModal('Delete session?', 'This removes it from your stats for good.', 'Delete', () => S.deleteSession(ds.h, ds.s));
    case 'delete-habit':
      return h && confirmModal(`Delete “${esc(h.title)}”?`, 'All its sessions and stats will be gone. This can’t be undone.', 'Delete habit', () => {
        if (h.running) S.stop(h.id);
        S.deleteHabit(h.id);
        location.hash = '#/';
      });
    case 'cmp-period': {
      cmpSel[ds.h] = ds.v;
      const box = document.getElementById('stats');
      if (box) box.innerHTML = statsView(S.habit(ds.h));
      return;
    }
    case 'shuffle': {
      shifts[ds.k] = (shifts[ds.k] || 0) + 1;
      const box = document.getElementById('stats');
      if (box && route.id) box.innerHTML = statsView(S.habit(route.id));
      return;
    }
    case 'cycle': {
      if (!h) return;
      const modes = St.limitMs(h) ? ['elapsed', 'remaining', 'today'] : ['elapsed', 'today'];
      const next = modes[(modes.indexOf(h.popup || 'elapsed') + 1) % modes.length];
      S.updateHabit(h.id, { popup: next });
      return;
    }
    case 'popout':
      return popOut().catch(() => toast('Couldn’t open the pop-out window'));
    case 'more':
      sessionLimit += 40;
      return render();
    case 'signout':
      return S.getAccount()?.sub
        ? confirmModal('Sign out?', 'Your data stays safe in your Google Drive.', 'Sign out', () => S.signOut())
        : S.signOut();
    case 'add-hobby':
      return addHobby(ds.v);
    case 'del-hobby':
      return S.setSettings({ hobbies: hobbies().filter((x) => x !== ds.v) });
    case 'export':
      return exportData();
    case 'import':
      return $import.click();
  }
}

function onClick(e) {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  e.preventDefault();
  act(el.dataset.act, el.dataset);
}
document.addEventListener('click', onClick);

/* habit settings + app settings: save on change */
document.addEventListener('change', (e) => {
  if (e.target.matches('[data-kind-select]')) {
    const custom = e.target.parentElement.querySelector('.kind-custom');
    custom.hidden = e.target.value !== 'custom';
    if (!custom.hidden && !e.target.closest('#habit-form')) custom.focus();
  }
  const form = e.target.closest('#habit-form');
  if (form) {
    const fd = new FormData(form);
    const id = form.dataset.h;
    const minutes = Math.max(1, (parseInt(fd.get('lh'), 10) || 0) * 60 + (parseInt(fd.get('lm'), 10) || 0));
    const title = String(fd.get('title') || '').trim();
    S.updateHabit(id, (h) => ({
      title: title || h.title,
      color: fd.get('color') || h.color,
      popup: fd.get('popup') || 'elapsed',
      showPopup: fd.get('showPopup') === 'on',
      kind: fd.get('kind') || '',
      kindText: String(fd.get('kindText') || '').trim(),
      limit: {
        on: fd.get('limitOn') === 'on',
        minutes,
        warn: Math.max(0, parseInt(fd.get('warn'), 10) || 0),
      },
    }));
    // Today's alerts should fire again if the limit changed.
    const state = readJSON(ALERTS_KEY, {});
    delete state[`${id}:${dayKey(Date.now())}`];
    writeJSON(ALERTS_KEY, state);
    return;
  }
  const set = e.target.dataset.set;
  if (!set) return;
  if (set === 'weekStart') return S.setSettings({ weekStart: Number(e.target.value) });
  if (set === 'sound') return S.setSettings({ sound: e.target.checked });
  if (set === 'notify') {
    if (!e.target.checked) return S.setSettings({ notify: false });
    Notification.requestPermission().then((p) => {
      if (p === 'granted') {
        S.setSettings({ notify: true });
        toast('Notifications on');
        sysNotify('Notifications are on', 'A gentle nudge will come when you near your limit.', { tag: 'hello' }, true);
      } else {
        e.target.checked = false;
        toast('Notifications are blocked in your browser settings');
      }
    });
  }
});

/* ================= wiring ================= */
S.on((what) => {
  if (what === 'status') {
    const chip = document.getElementById('chip');
    if (chip) chip.innerHTML = chipView();
    return;
  }
  if (what === 'account') {
    dockSig = null;
    if (!S.getAccount()) location.hash = '';
    render();
    return;
  }
  dockSig = null;
  requestRender();
  renderDock();
});

window.addEventListener('storage', (e) => S.reloadFromStorage(e.key));
// "Stop" pressed on a running notification (sent by the service worker, or via ?stop= when the app was closed).
navigator.serviceWorker?.addEventListener('message', (e) => {
  if (e.data?.type === 'stop' && S.habit(e.data.habit)?.running) doStop(e.data.habit);
});
{
  const q = new URLSearchParams(location.search);
  const stopId = q.get('stop');
  if (stopId) {
    history.replaceState(null, '', location.pathname + location.hash);
    setTimeout(() => S.habit(stopId)?.running && doStop(stopId), 300);
  }
}
document.addEventListener('toggle', (e) => {
  const d = e.target;
  if (!d.matches?.('details[data-k]')) return;
  d.open ? openDetails.add(d.dataset.k) : openDetails.delete(d.dataset.k);
}, true);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (!silentReconnect()) S.scheduleSync(200);
});
setInterval(() => S.scheduleSync(0), 60 * 1000);
window.addEventListener('online', () => S.scheduleSync(0));

render();

if (oauth?.ok) finishSignIn();
else if (oauth && !oauth.silent) toast(oauth.error);
else if (!oauth) {
  if (!silentReconnect()) S.scheduleSync(0);
}

if ('serviceWorker' in navigator) {
  // Check for a new version on every launch / return to the app, and switch to it right away.
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded) return;
    reloaded = true;
    location.reload();
  });
  navigator.serviceWorker
    .register('sw.js', { updateViaCache: 'none' })
    .then((reg) => {
      reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    })
    .catch(() => {});
}
