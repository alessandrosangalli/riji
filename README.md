# Riji

*Riji* (日记, rìjì) is Chinese for diary — literally "the day's record".

A quiet daily notebook for tasks, with a focus timer. An installable web app (PWA) that works on your phone with no server:
your data stays on the device, or in a single JSON file in the Google Drive of whoever signs in.

- **Timer tasks**: ▶ starts a countdown you can stretch or trim (−5, −1, +1, +5 min); when it ends it chimes and checks the task off, even with the screen locked.
- **Checkbox tasks**: tick and untick.
- **Subtasks**: break a task into steps. Each step is its own checkbox, timer, rounds or pomodoro, with its own length and settings; ▶ starts a step's timer, which checks off just that step. Steps are ticked per day, in the list and on the timer screen, and can be reordered. A checkbox task checks itself off when its last step is done.
- **Different times on different days**: one task can have its own time and duration per weekday.
- **One-off tasks** on a single date.
- **Until done**: shows on its days until checked off once, then disappears.
- **Skip**: "Skip this day" sets a whole day aside, or skip one task on one day from its editor. Skipped tasks disappear from the day, don't count and don't remind; Settings → Skipped lists them from today on, with Restore.
- **Seal book**: tap 日记 under the day's tasks. Each completed day gets a stamp on the month's page; a week or month with no open day earns a seal of its own (from 3 and 10 sealed days). Days off and days without tasks don't break one. Editing or deleting tasks later never changes earned seals; unticking a task does.
- **Postpone**: from a task's editor, push a task from the viewed day by 1, 2, 3 or 5 days or 1 month. Scheduled days in between are skipped so it stays out of sight until the new date.

## Android app

**Download:** <https://github.com/alessandrosangalli/riji/releases/latest/download/riji.apk>

The same code wrapped with Capacitor. On top of the web app it has:

- **Reminders**: each task can notify on time, or 1, 5, 15 or 60 minutes before. The next four weeks are scheduled on the phone
  (rescheduled whenever the app opens or data changes),
  so they fire with the app closed, the screen locked, after a reboot and offline.
- **Timer end** as a real notification with the chime.
- **Google sign-in** that renews itself (no "Reconnect").

`.github/workflows/android.yml` builds a signed APK on every push to `main` and publishes it as a GitHub Release.
Install it once (allow "install unknown apps" for your browser); later versions install over it.

For Google sign-in inside the app, the Google Cloud project also needs an **Android** OAuth client with
package name `io.github.alessandrosangalli.riji` and the SHA-1 of the signing key:
`39:D7:BB:F8:4D:46:F3:24:A5:48:7F:41:6C:30:76:A8:E5:67:30:63`.

The signing key is `android/riji-release.jks`, committed on purpose so CI can sign updates with the same key.
Fine for a personal sideloaded app; move it to CI secrets before distributing the APK more widely.

Local build: `npm run build && npx cap sync android && cd android && ./gradlew assembleRelease` (JDK 21, Android SDK 36).

## Stack

Vite 8 · React 19 · TypeScript 6 · Tailwind CSS 4 · Zustand 5 · Zod 4 · vite-plugin-pwa · Vitest · Capacitor 8 (Android).
Google sign-in through Google Identity Services and Drive REST via `fetch`, with the `drive.file` scope (the app only sees files it created).

## Develop

```bash
npm install
npm run dev        # http://localhost:5173
npm run test:run
npm run build
```

Without `VITE_GOOGLE_CLIENT_ID` the app runs in no-account mode only (localStorage).

## Turning on Google Drive

1. In the [Google Cloud Console](https://console.cloud.google.com/), create a project and enable the **Google Drive API**.
2. Under *Google Auth Platform → Branding / Audience*, set up the consent screen (**External**) and add yourself as a test user.
   `drive.file` is a non-sensitive scope, so the app can be published without Google's verification review.
3. Under *Clients*, create an **OAuth client ID** of type *Web application* with these authorised JavaScript origins:
   - `http://localhost:5173`
   - `https://<your-user>.github.io`
4. Locally: copy `.env.example` to `.env.local` and fill in `VITE_GOOGLE_CLIENT_ID`.
5. On GitHub: *Settings → Secrets and variables → Actions*, add the secret `VITE_GOOGLE_CLIENT_ID`.

No API key or client secret is needed.

## Deploying to GitHub Pages

`.github/workflows/deploy.yml` tests, builds and publishes on every push to `main`.
In the repository, set *Settings → Pages → Source* to **GitHub Actions**.

## How data is stored

- Always in `localStorage`, so it works offline.
- In Google mode, also in `Riji.json` in your Drive, about a second after each change.
  When the app opens or comes back to the foreground, the most recent version (by `updatedAt`) wins.
- Google access tokens last an hour; when one expires, **Reconnect** appears next to the date.
