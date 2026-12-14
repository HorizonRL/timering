export const SEC = 1000;
export const MIN = 60 * SEC;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;

export const uid = () =>
  Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

export function startOfDay(t) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
export function addDays(t, n) {
  const d = new Date(t);
  d.setDate(d.getDate() + n);
  return d.getTime();
}
export function startOfWeek(t, weekStart = 1) {
  const d = new Date(startOfDay(t));
  d.setDate(d.getDate() - ((d.getDay() - weekStart + 7) % 7));
  return d.getTime();
}
export function startOfMonth(t) {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}
export function startOfYear(t) {
  return new Date(new Date(t).getFullYear(), 0, 1).getTime();
}
export const dayKey = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

const pad = (n) => String(n).padStart(2, '0');

/** 1:02:03 or 02:03 */
export function fmtClock(ms) {
  const s = Math.floor(Math.max(0, ms) / SEC);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
}

/** Human duration: 45s, 12m, 2h 05m, 140h */
export function fmtDur(ms) {
  ms = Math.max(0, ms);
  if (ms < MIN) return `${Math.floor(ms / SEC)}s`;
  const total = Math.floor(ms / MIN);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h >= 100) return `${h.toLocaleString('en')}h`;
  if (h) return `${h}h ${pad(m)}m`;
  return `${m}m`;
}

export function fmtDate(t, withYear) {
  const d = new Date(t);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('en', {
    month: 'short',
    day: 'numeric',
    ...(withYear || !sameYear ? { year: 'numeric' } : {}),
  });
}
export const fmtTime = (t) =>
  new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

export function fmtDayLabel(t) {
  const today = startOfDay(Date.now());
  const d = startOfDay(t);
  if (d === today) return 'Today';
  if (d === addDays(today, -1)) return 'Yesterday';
  return new Date(t).toLocaleDateString('en', { weekday: 'short' }) + ', ' + fmtDate(t);
}

export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
export function rng(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const readJSON = (k, fallback = null) => {
  try {
    const v = localStorage.getItem(k);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
};
export const writeJSON = (k, v) => localStorage.setItem(k, JSON.stringify(v));
