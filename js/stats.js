import { DAY, MIN, startOfDay, addDays, startOfWeek, startOfMonth, startOfYear } from './utils.js';

/** Sessions including the one currently running (end = null). */
export function allSessions(h) {
  const list = h.sessions.slice();
  if (h.running) list.push({ id: 'running', start: h.running, end: null, running: true });
  return list;
}

export const sessDur = (s, now) => Math.max(0, (s.end ?? now) - s.start);

/** Time spent inside [a, b), clipping sessions that cross the edges (e.g. midnight). */
export function totalBetween(h, a, b, now) {
  let t = 0;
  for (const s of allSessions(h)) {
    const x = Math.max(a, s.start);
    const y = Math.min(b, s.end ?? now);
    if (y > x) t += y - x;
  }
  return t;
}

export const todayTotal = (h, now) => totalBetween(h, startOfDay(now), now + 1, now);

export function longest(h, now) {
  let best = null;
  for (const s of allSessions(h)) {
    const dur = sessDur(s, now);
    if (!best || dur > best.dur) best = { ...s, dur };
  }
  return best;
}

export function lastSession(h, now) {
  if (h.running) return { start: h.running, end: null, running: true, dur: now - h.running };
  const s = h.sessions[h.sessions.length - 1];
  return s ? { ...s, dur: sessDur(s, now) } : null;
}

export function firstStart(h) {
  let f = h.running ?? Infinity;
  for (const s of h.sessions) f = Math.min(f, s.start);
  return f === Infinity ? null : f;
}

export function overview(h, now) {
  const first = firstStart(h);
  if (first == null) return null;
  const total = totalBetween(h, 0, now + 1, now);
  const days = Math.max(1, Math.round((startOfDay(now) - startOfDay(first)) / DAY) + 1);
  const perDay = total / days;
  return {
    total,
    days,
    count: h.sessions.length + (h.running ? 1 : 0),
    perDay,
    perWeek: perDay * 7,
    perMonth: perDay * 30.44,
    perYear: perDay * 365.25,
    first,
  };
}

/** Rolling window vs the window before it. Down is good. */
export function trend(h, now, days) {
  const w = days * DAY;
  const cur = totalBetween(h, now - w, now + 1, now);
  const prev = totalBetween(h, now - 2 * w, now - w, now);
  const first = firstStart(h);
  const enough = first != null && first < now - w;
  const pct = prev > 0 ? (cur - prev) / prev : cur > 0 ? Infinity : 0;
  return { cur, prev, pct, enough };
}

export function dailySeries(h, now, n = 14) {
  const out = [];
  const today = startOfDay(now);
  for (let i = n - 1; i >= 0; i--) {
    const a = addDays(today, -i);
    out.push({ t: a, v: totalBetween(h, a, addDays(a, 1), now) });
  }
  return out;
}

export function periodTotals(h, now, weekStart) {
  return {
    today: totalBetween(h, startOfDay(now), now + 1, now),
    week: totalBetween(h, startOfWeek(now, weekStart), now + 1, now),
    month: totalBetween(h, startOfMonth(now), now + 1, now),
    year: totalBetween(h, startOfYear(now), now + 1, now),
    all: totalBetween(h, 0, now + 1, now),
  };
}

export const limitMs = (h) => (h.limit?.on ? h.limit.minutes * MIN : null);

/* ---------- progress / motivation ---------- */

/** Time since the last session ended (null while running or before any session). */
export function sinceLast(h, now) {
  if (h.running || !h.sessions.length) return null;
  const end = Math.max(...h.sessions.map((s) => s.end));
  return Math.max(0, now - end);
}

/** Longest gap between sessions, including the current one. */
export function longestBreak(h, now) {
  const s = h.sessions.slice().sort((a, b) => a.start - b.start);
  let best = 0;
  let lastEnd = null;
  for (const x of s) {
    if (lastEnd != null) best = Math.max(best, x.start - lastEnd);
    lastEnd = Math.max(lastEnd ?? 0, x.end);
  }
  const cur = sinceLast(h, now);
  return Math.max(best, cur ?? 0);
}

/** Days in a row under the daily limit, counting back from today (today counts if under so far). */
export function limitStreak(h, now) {
  const lim = limitMs(h);
  const first = firstStart(h);
  if (!lim || first == null) return 0;
  let n = 0;
  for (let a = startOfDay(now); a >= startOfDay(first); a = addDays(a, -1)) {
    if (totalBetween(h, a, addDays(a, 1), now) > lim) break;
    n++;
  }
  return n;
}

/** Average length of a finished session. */
export function avgSession(h) {
  if (!h.sessions.length) return 0;
  return h.sessions.reduce((t, s) => t + (s.end - s.start), 0) / h.sessions.length;
}

/** Milestones, in the order they're usually reached. */
export function milestones(h, now) {
  const ov = overview(h, now);
  const brk = longestBreak(h, now);
  const wk = trend(h, now, 7);
  const list = [
    { id: 'first', label: 'First step', sub: 'You looked. That is where it begins.', done: !!ov },
    { id: 'day', label: 'A quiet day', sub: 'A full day without it.', done: brk >= DAY },
    { id: 'week', label: 'Seven days of noticing', sub: 'Tracked for a week.', done: !!ov && ov.days >= 7 },
    { id: 'down', label: 'Gently less', sub: 'A little less this week than the week before.', done: wk.enough && wk.prev > 0 && wk.cur < wk.prev },
    { id: '3d', label: 'Three calm days', sub: 'Three days without it.', done: brk >= 3 * DAY },
  ];
  if (limitMs(h)) list.push({ id: 'lim7', label: 'A week within bounds', sub: 'Seven days in a row within your limit.', done: limitStreak(h, now) >= 7 });
  list.push(
    { id: 'month', label: 'A month of noticing', sub: 'Tracked for 30 days.', done: !!ov && ov.days >= 30 },
    { id: '7d', label: 'A free week', sub: 'Seven days without it.', done: brk >= 7 * DAY },
    { id: 'half', label: 'Half as much', sub: 'The last 30 days at half the 30 before, or less.', done: (() => { const t = trend(h, now, 30); return t.enough && t.prev > 0 && t.cur <= t.prev / 2; })() },
  );
  return list;
}
