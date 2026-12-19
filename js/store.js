// App state: local cache (per account) + merge-based sync with the user's Google Drive.
import { uid, readJSON, writeJSON, SEC } from './utils.js';
import * as G from './google.js';

const ACCOUNT_KEY = 'timering:account';
const GUEST = 'guest';
export const COLORS = ['#c47f62', '#c9a04f', '#7f9f80', '#6f93a8', '#9488b3', '#b9808f', '#8a8a80'];
// Habits created before the calmer palette keep working: their old colour maps to its new tone.
const OLD = ['#ef6c57', '#f2a541', '#3fa37a', '#4a8fe2', '#9468d8', '#e05d9a', '#64748b'];
export const tone = (c) => (OLD.includes(c) ? COLORS[OLD.indexOf(c)] : c);

const listeners = new Set();
let account = readJSON(ACCOUNT_KEY); // { sub, email, name, picture } | { guest: true } | null
let data; // set below, once helpers exist
let status = { state: account?.sub ? (G.hasToken() ? 'synced' : 'reconnect') : 'local', msg: '' };
let syncTimer = null;
let syncing = false;
let syncAgain = false;
let rev = 0; // bumps on every local change

export const on = (fn) => (listeners.add(fn), () => listeners.delete(fn));
const emit = (what = 'data') => listeners.forEach((fn) => fn(what));

export function emptyData() {
  return {
    v: 1,
    habits: [],
    deleted: { habits: {}, sessions: {} },
    settings: { weekStart: 1, notify: false, sound: true, hobbies: [] },
    settingsAt: 0,
    updatedAt: 0,
  };
}

function normalize(d) {
  const base = emptyData();
  if (!d || typeof d !== 'object') return base;
  return {
    ...base,
    ...d,
    deleted: { habits: { ...(d.deleted?.habits || {}) }, sessions: { ...(d.deleted?.sessions || {}) } },
    settings: { ...base.settings, ...(d.settings || {}) },
    habits: (d.habits || []).map((h) => ({
      popup: 'elapsed',
      limit: { on: false, minutes: 60, warn: 5 },
      sessions: [],
      running: null,
      ...h,
    })),
  };
}

const localKey = (acc = account) => 'timering:data:' + (acc?.sub || GUEST);
function loadLocal(acc = account) {
  return normalize(readJSON(localKey(acc)));
}
data = loadLocal();
function saveLocal() {
  writeJSON(localKey(), data);
}

/* ---------- getters ---------- */
export const getAccount = () => account;
export const getStatus = () => status;
export const getData = () => data;
export const habits = () => data.habits;
export const habit = (id) => data.habits.find((h) => h.id === id);
export const settings = () => data.settings;
export const running = () => data.habits.filter((h) => h.running);

/* ---------- mutations ---------- */
function mutate(fn) {
  fn(data);
  data.updatedAt = Date.now();
  rev++;
  saveLocal();
  emit();
  scheduleSync();
}
function touch(h) {
  h.updatedAt = Date.now();
}

export function addHabit(title, extra = {}) {
  const id = uid();
  mutate((d) => {
    d.habits.push({
      id,
      title: title.trim() || 'Untitled',
      color: COLORS[d.habits.length % COLORS.length],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      sessions: [],
      running: null,
      popup: 'elapsed',
      limit: { on: false, minutes: 60, warn: 5 },
      ...extra,
    });
  });
  return id;
}

export function updateHabit(id, patch) {
  mutate((d) => {
    const h = d.habits.find((x) => x.id === id);
    if (!h) return;
    Object.assign(h, typeof patch === 'function' ? patch(h) : patch);
    touch(h);
  });
}

export function deleteHabit(id) {
  mutate((d) => {
    d.habits = d.habits.filter((h) => h.id !== id);
    d.deleted.habits[id] = Date.now();
  });
}

export function start(id) {
  mutate((d) => {
    const h = d.habits.find((x) => x.id === id);
    if (!h || h.running) return;
    h.running = Date.now();
    touch(h);
  });
}

export function stop(id) {
  let session = null;
  mutate((d) => {
    const h = d.habits.find((x) => x.id === id);
    if (!h || !h.running) return;
    const end = Date.now();
    if (end - h.running >= SEC) {
      session = { id: uid(), start: h.running, end };
      h.sessions.push(session);
    }
    h.running = null;
    touch(h);
  });
  return session;
}

export function addSession(id, startT, endT) {
  mutate((d) => {
    const h = d.habits.find((x) => x.id === id);
    if (!h) return;
    h.sessions.push({ id: uid(), start: startT, end: endT });
    h.sessions.sort((a, b) => a.start - b.start);
    touch(h);
  });
}

export function deleteSession(hid, sid) {
  mutate((d) => {
    const h = d.habits.find((x) => x.id === hid);
    if (!h) return;
    h.sessions = h.sessions.filter((s) => s.id !== sid);
    d.deleted.sessions[sid] = Date.now();
    touch(h);
  });
}

export function setSettings(patch) {
  mutate((d) => {
    Object.assign(d.settings, patch);
    d.settingsAt = Date.now();
  });
}

export function replaceAll(imported) {
  mutate((d) => {
    const merged = merge(d, normalize(imported));
    Object.assign(d, merged);
  });
}

/* ---------- merge (union of sessions, last-writer-wins for habit fields) ---------- */
export function merge(a, b) {
  a = normalize(a);
  b = normalize(b);
  const out = emptyData();
  const maxMerge = (x, y) => {
    const r = { ...x };
    for (const [k, v] of Object.entries(y)) r[k] = Math.max(r[k] || 0, v);
    return r;
  };
  out.deleted.habits = maxMerge(a.deleted.habits, b.deleted.habits);
  out.deleted.sessions = maxMerge(a.deleted.sessions, b.deleted.sessions);

  const byId = new Map();
  for (const h of [...a.habits, ...b.habits]) {
    if (out.deleted.habits[h.id]) continue;
    const prev = byId.get(h.id);
    if (!prev) {
      byId.set(h.id, structuredClone(h));
      continue;
    }
    const winner = (h.updatedAt || 0) > (prev.updatedAt || 0) ? structuredClone(h) : prev;
    const sessions = new Map();
    for (const s of [...prev.sessions, ...h.sessions]) sessions.set(s.id, s);
    winner.sessions = [...sessions.values()];
    byId.set(h.id, winner);
  }
  out.habits = [...byId.values()].sort((x, y) => (x.createdAt || 0) - (y.createdAt || 0));
  for (const h of out.habits) {
    h.sessions = h.sessions
      .filter((s) => !out.deleted.sessions[s.id])
      .sort((x, y) => x.start - y.start);
  }
  const newer = (b.settingsAt || 0) > (a.settingsAt || 0) ? b : a;
  out.settings = { ...newer.settings };
  out.settingsAt = newer.settingsAt || 0;
  out.updatedAt = Math.max(a.updatedAt || 0, b.updatedAt || 0);
  return out;
}

/* ---------- account + sync ---------- */
function setStatus(state, msg = '') {
  status = { state, msg };
  emit('status');
}

export function scheduleSync(delay = 1500) {
  if (!account?.sub) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(sync, delay);
}

export async function sync() {
  if (!account?.sub) return;
  if (!G.hasToken()) return setStatus('reconnect');
  if (syncing) {
    syncAgain = true;
    return;
  }
  syncing = true;
  setStatus('syncing');
  const startRev = rev;
  try {
    const remote = await G.readData();
    const merged = remote ? merge(data, remote) : data;
    if (!remote || JSON.stringify(normalize(remote)) !== JSON.stringify(merged)) {
      await G.writeData(merged);
    }
    // Keep anything the user changed while we were talking to Google.
    data = rev === startRev ? merged : merge(data, merged);
    saveLocal();
    emit();
    setStatus('synced');
    if (rev !== startRev) syncAgain = true;
  } catch (e) {
    if (e.status === 401) setStatus('reconnect');
    else setStatus(navigator.onLine ? 'error' : 'offline', e.message);
  } finally {
    syncing = false;
    if (syncAgain) {
      syncAgain = false;
      scheduleSync(500);
    }
  }
}

/** After Google sent us back with a token: load the profile, switch account if needed, sync. */
export async function finishSignIn() {
  const info = await G.userInfo();
  const next = { sub: info.sub, email: info.email, name: info.name, picture: info.picture };
  const guestData = loadLocal(null);
  const switching = account?.sub !== next.sub;
  account = next;
  writeJSON(ACCOUNT_KEY, account);
  if (switching) data = loadLocal();
  emit('account');
  await sync();
  return { guestHabits: switching ? guestData.habits.length : 0 };
}

export function importGuestData() {
  const guest = loadLocal(null);
  mutate((d) => Object.assign(d, merge(d, guest)));
  localStorage.removeItem(localKey(null));
}

export function useGuest() {
  account = { guest: true };
  writeJSON(ACCOUNT_KEY, account);
  data = loadLocal();
  setStatus('local');
  emit('account');
}

export async function signOut() {
  if (account?.sub && G.hasToken()) {
    try {
      await sync();
    } catch {}
  }
  if (account?.sub) localStorage.removeItem(localKey());
  G.signOut();
  account = null;
  localStorage.removeItem(ACCOUNT_KEY);
  data = loadLocal();
  setStatus('local');
  emit('account');
}

/** Another tab changed our local cache. */
export function reloadFromStorage(key) {
  if (key === localKey()) {
    data = loadLocal();
    emit();
  }
}
export const storageKey = () => localKey();
