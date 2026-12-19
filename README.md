# Timering

Time the things you're trying to quit. See it clearly. Watch it shrink.

A minimalist web app: create a **habit** (e.g. "Doomscrolling"), hit **Start** whenever you catch yourself, **Stop** when you're done. Timering turns the sessions into stats, trends, and a funny-but-true reminder of what that time could have been.

## Features

- **Google sign-in.** Data is saved as one JSON file in a hidden app folder (`appDataFolder`) in the user's own Google Drive — no backend, no database. It syncs across devices and tabs, and works offline with a local cache.
- **Habits & sessions.** Count-up timers that survive reloads. You can run more than one habit at once, add past sessions, and delete sessions.
- **Stats per habit:** the longest session and when it happened, the total, the average per day / week / month, and a 14-day chart.
- **Trends:** the last 7 / 30 / 365 days compared with the period before. Going down is shown in green.
- **"Time, in perspective":** compares the last session, the longest session, today, this week, this month, this year and all time to real-world things ("You could have walked 9 km"). Tap ↻ for a different comparison.
- **Your hobbies** (Settings): comparisons speak in your terms — “you could have learned 3 songs on guitar”. Free text, English or Hebrew; common hobbies get specific units.
- **Habit type** (optional, per habit): pick from a list (smoking, short videos, gaming, drinking…) or write your own, and each comparison also shows what that time *in the habit* added up to — “In that time, you smoked ~8 packs.”
- **Optional daily limit** per habit, with a heads-up X minutes before and an alert when you reach it (in-app popup, sound, and an optional system notification).
- **A running popup you can't dismiss.** It stays docked at the bottom while a session runs. Tap the number to switch between *time since start*, *time left today* and *total today*; each habit has a default in its settings. In Chrome and Edge, **Pop out** opens it as a floating window that stays on top of other apps. The tab title also shows the live timer, and you can turn on a pinned system notification.
- **Installable app (PWA).** On a phone, use *Add to Home screen* / *Install app*. It opens full-screen and works offline. After a deploy, it updates itself the next time it's opened online.
- Light/dark theme, export and import as JSON.

## Run locally

```powershell
node server.js
```

Then open http://localhost:5180. There's no build step and nothing to install.

The port is 5180 on purpose: it's the localhost origin authorized for Timering's Google Client ID (Google Cloud project `timering-517717`, client "Timering web"). Google sign-in fails on any other port until you add it under *Authorized JavaScript origins*.

You can click **Try it without an account** to use the app without Google; the data then stays in that browser only.

## Set up Google sign-in (one time)

1. Go to [Google Cloud Console](https://console.cloud.google.com/), create a project (or pick an existing one).
2. **APIs & Services → Library →** enable **Google Drive API**.
3. **APIs & Services → OAuth consent screen →** set it up (External). Add the scope `.../auth/drive.appdata`. While the app is in *Testing*, add your own Google account as a test user.
4. **APIs & Services → Credentials → Create credentials → OAuth client ID →** *Web application*.
   - **Authorized JavaScript origins:** `http://localhost:5180` (and your production URL, e.g. `https://timering.example.com`).
   - No redirect URIs are needed.
5. Copy the Client ID into [js/config.js](js/config.js):

   ```js
   export const GOOGLE_CLIENT_ID = '1234567890-abc.apps.googleusercontent.com';
   ```

The app asks only for `drive.appdata`, so it can see its own data file and nothing else in the user's Drive.

## Deploy

It's static files, so any static host works (GitHub Pages, Netlify, Cloudflare Pages, Firebase Hosting…). Add the deployed origin to the OAuth client's *Authorized JavaScript origins*.

## Notes

- Google access tokens last about an hour. When one expires, the header shows **Reconnect**: one click, usually without asking again. Your changes keep saving locally in the meantime.
- Syncing merges instead of overwriting. Sessions from every device are combined, deletions are remembered, and for a habit's own settings the most recent edit wins.
- Web pages can't create a truly undismissable OS-level window. Timering gets close with the docked in-app popup, the always-on-top pop-out (Document Picture-in-Picture), the live tab title, and an optional pinned notification.

## Structure

```
index.html         shell
css/style.css      all styles
js/app.js          views, timer ticking, alerts, popup/pop-out
js/store.js        state, local cache, merge + Drive sync
js/google.js       Google Identity Services + Drive appData API
js/stats.js        totals, averages, trends, series
js/compare.js      "what else that time could be" catalog
js/config.js       your Google OAuth Client ID
server.js          tiny dev server
```
