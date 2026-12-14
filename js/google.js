// Google sign-in (Google Identity Services token flow) + Drive "appDataFolder" storage.
// The data file lives in the user's own Google Drive, in a hidden folder only Timering can see.
import { GOOGLE_CLIENT_ID } from './config.js';

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const SCOPES = `openid email profile ${DRIVE_SCOPE}`;
const FILE_NAME = 'timering-data.json';

let client = null;
let token = null;
let expiresAt = 0;
let fileId = null;
let handlers = null;
let loading = null;

export const configured = () => !!GOOGLE_CLIENT_ID;
export const hasToken = () => !!token && Date.now() < expiresAt;
export function clearToken() {
  token = null;
  expiresAt = 0;
}

/** Load the GIS script early so the sign-in click can open its popup synchronously. */
export function preload() {
  if (!configured()) return Promise.resolve();
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const ready = () => {
      client = google.accounts.oauth2.initTokenClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: SCOPES,
        callback: (r) => handlers?.ok(r),
        error_callback: (e) => handlers?.err(e),
      });
      resolve();
    };
    if (window.google?.accounts?.oauth2) return ready();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = ready;
    s.onerror = () => {
      loading = null;
      reject(new Error('Could not reach Google sign-in. Check your connection.'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/** Must be called from a user gesture (click). */
export function requestToken({ hint, prompt = '' } = {}) {
  return new Promise((resolve, reject) => {
    if (!client) {
      preload().catch(() => {});
      return reject(new Error('Google sign-in is still loading — try again in a second.'));
    }
    handlers = {
      ok: (r) => {
        handlers = null;
        if (r.error) return reject(new Error(r.error_description || r.error));
        if (!google.accounts.oauth2.hasGrantedAllScopes(r, DRIVE_SCOPE)) {
          return reject(
            new Error('Timering needs permission to keep its own data file in your Google Drive.'),
          );
        }
        token = r.access_token;
        expiresAt = Date.now() + (Number(r.expires_in || 3600) - 60) * 1000;
        resolve(token);
      },
      err: (e) => {
        handlers = null;
        const msg =
          e?.type === 'popup_closed'
            ? 'The Google window was closed.'
            : e?.type === 'popup_failed_to_open'
              ? 'Your browser blocked the Google popup. Allow popups for this site.'
              : e?.message || 'Sign-in failed.';
        reject(new Error(msg));
      },
    };
    client.requestAccessToken({ prompt, login_hint: hint });
  });
}

export function signOut() {
  try {
    if (token) google.accounts.oauth2.revoke(token, () => {});
  } catch {}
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
