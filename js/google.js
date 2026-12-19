// Google sign-in (OAuth 2.0 redirect flow, no popup) + Drive "appDataFolder" storage.
// The data file lives in the user's own Google Drive, in a hidden folder only Timering can see.
//
// Why redirect and not a popup: installed phone apps (PWAs) handle popups badly, and a popup
// can't run without a tap. A redirect with prompt=none can quietly fetch a fresh token on
// launch when the user already said yes once, so the app doesn't ask to "Reconnect" every time.
import { GOOGLE_CLIENT_ID } from './config.js';
import { readJSON, writeJSON } from './utils.js';

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const SCOPES = `openid email profile ${DRIVE_SCOPE}`;
const FILE_NAME = 'timering-data.json';
const TOKEN_KEY = 'timering:token';
const STATE_KEY = 'timering:oauth';

let token = null;
let expiresAt = 0;
let fileId = null;

// Access tokens last about an hour; keep them across app launches.
const saved = readJSON(TOKEN_KEY);
if (saved?.token && saved.exp > Date.now()) {
  token = saved.token;
  expiresAt = saved.exp;
}

export const configured = () => !!GOOGLE_CLIENT_ID;
export const hasToken = () => !!token && Date.now() < expiresAt;
export function clearToken() {
  token = null;
  expiresAt = 0;
  localStorage.removeItem(TOKEN_KEY);
}
function setToken(t, expiresIn) {
  token = t;
  expiresAt = Date.now() + (expiresIn - 60) * 1000;
  writeJSON(TOKEN_KEY, { token, exp: expiresAt });
}

/** Must exactly match an "Authorized redirect URI" of the OAuth client. */
const redirectUri = () => location.origin + location.pathname.replace(/index\.html$/, '');

/**
 * Leaves the page for Google and comes back with a token in the URL.
 * silent: prompt=none — succeeds without any screen if the user already consented,
 * otherwise comes straight back with an error.
 */
export function startSignIn({ hint, silent = false } = {}) {
  const state = Math.random().toString(36).slice(2) + Date.now().toString(36);
  writeJSON(STATE_KEY, { state, route: location.hash, silent });
  const p = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri(),
    response_type: 'token',
    scope: SCOPES,
    include_granted_scopes: 'true',
    state,
  });
  if (hint) p.set('login_hint', hint);
  if (silent) p.set('prompt', 'none');
  location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${p}`);
}

/** Call once at startup, before reading the route. Returns null if this isn't a sign-in return. */
export function handleRedirect() {
  const h = location.hash;
  if (!/(^#|&)(access_token|error)=/.test(h)) return null;
  const p = new URLSearchParams(h.slice(1));
  const st = readJSON(STATE_KEY);
  localStorage.removeItem(STATE_KEY);
  history.replaceState(null, '', location.pathname + location.search + (st?.route || ''));
  const silent = !!st?.silent;
  if (!st || p.get('state') !== st.state) return { ok: false, silent, error: 'Sign-in didn’t complete. Please try again.' };
  if (p.get('error')) {
    const e = p.get('error');
    return { ok: false, silent, error: e === 'access_denied' ? 'Sign-in was cancelled.' : `Google sign-in failed (${e}).` };
  }
  if (!(p.get('scope') || '').includes(DRIVE_SCOPE)) {
    return { ok: false, silent, error: 'Timering needs permission to keep its own data file in your Google Drive.' };
  }
  setToken(p.get('access_token'), Number(p.get('expires_in') || 3600));
  return { ok: true, silent };
}

export function signOut() {
  if (token) {
    fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    }).catch(() => {});
  }
  clearToken();
  fileId = null;
}

async function api(url, opts = {}) {
  if (!hasToken()) throw Object.assign(new Error('Not connected to Google'), { status: 401 });
  const r = await fetch(url, {
    ...opts,
    headers: { Authorization: `Bearer ${token}`, ...(opts.headers || {}) },
  });
  if (r.status === 401) clearToken();
  if (!r.ok) throw Object.assign(new Error(`Google API error ${r.status}`), { status: r.status });
  return r;
}

export async function userInfo() {
  return (await api('https://www.googleapis.com/oauth2/v3/userinfo')).json();
}

async function findFile() {
  if (fileId) return fileId;
  const q = encodeURIComponent(`name='${FILE_NAME}' and trashed=false`);
  const r = await api(
    `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id)&orderBy=modifiedTime desc&pageSize=1`,
  );
  fileId = (await r.json()).files?.[0]?.id || null;
  return fileId;
}

export async function readData() {
  const id = await findFile();
  if (!id) return null;
  try {
    return await (await api(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`)).json();
  } catch (e) {
    if (e.status === 404) {
      fileId = null;
      return null;
    }
    throw e;
  }
}

export async function writeData(obj) {
  const body = JSON.stringify(obj);
  const id = await findFile();
  if (id) {
    await api(`https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    return;
  }
  const b = 'timering' + Math.random().toString(36).slice(2);
  const meta = { name: FILE_NAME, parents: ['appDataFolder'], mimeType: 'application/json' };
  const multipart =
    `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n` +
    `--${b}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${b}--`;
  const r = await api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${b}` },
    body: multipart,
  });
  fileId = (await r.json()).id;
}
