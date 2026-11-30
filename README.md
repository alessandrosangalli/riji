# Notebook

> Working name — the final name is still being decided. It lives in `src/config.ts`, `package.json`, `index.html` and the PWA manifest in `vite.config.ts`.

A quiet daily notebook for tasks, with a focus timer. An installable web app (PWA) that works on your phone with no server:
your data stays on the device, or in a single JSON file in the Google Drive of whoever signs in.

- **Timer tasks**: ▶ starts a countdown; when it ends it chimes, vibrates and checks the task off.
- **Checkbox tasks**: tick and untick.
- **Different times on different days**: one task can have its own time and duration per weekday.
- **One-off tasks** on a single date.

## Stack

Vite 8 · React 19 · TypeScript 6 · Tailwind CSS 4 · Zustand 5 · Zod 4 · vite-plugin-pwa · Vitest.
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
- In Google mode, also in `Notebook.json` in your Drive, about a second after each change.
  When the app opens or comes back to the foreground, the most recent version (by `updatedAt`) wins.
- Google access tokens last an hour; when one expires, **Reconnect** appears next to the date.
