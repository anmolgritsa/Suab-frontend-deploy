# Deploying SUAB to GitHub Pages

The app is deployed from the **`anmolgritsa/Suab-frontend-deploy`** repository
and served by GitHub Pages at:

    https://anmolgritsa.github.io/Suab-frontend-deploy/

Every push to `main` builds the app and republishes it automatically via
[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml). Manual runs
are also available from the **Actions** tab ("Deploy SUAB Frontend to GitHub
Pages" → "Run workflow").

## One-time setup

### 1. Push this source to the deploy repository

The deploy repo holds the **source** (not build output) — the workflow builds
it in CI:

```bash
git remote add deploy https://github.com/anmolgritsa/Suab-frontend-deploy.git
git push deploy main
```

### 2. Enable GitHub Pages from GitHub Actions

In `Suab-frontend-deploy` → **Settings → Pages**:

- **Source**: **GitHub Actions** → Save

No branch selection is needed — the official `actions/deploy-pages` action
publishes the built artifact directly. No personal access token or
`DEPLOY_TOKEN` secret is required; the workflow uses the built-in
`GITHUB_TOKEN` with `permissions: pages: write, id-token: write`.

### 3. That's it

The first push triggers the workflow: checkout → Node 20 → `npm ci` →
`npm run build` → upload `dist/` → deploy. The site goes live at the URL
above (allow a minute or two for the first Pages build).

## How it works

- `vite.config.js` sets `base: '/Suab-frontend-deploy/'`, so all built asset
  URLs match the Pages sub-path. Local dev, `vite preview` and the browser
  test scripts are unaffected — they read the resolved URL from the Vite
  server.
- The generated service worker (`buildServiceWorker.js`) and the PWA
  manifest (`public/manifest.webmanifest`) use the same
  `/Suab-frontend-deploy/` base, so offline precache and install work on
  Pages too.
- The workflow uses the official Pages actions
  (`actions/configure-pages` + `actions/upload-pages-artifact` +
  `actions/deploy-pages`) with a `github-pages` environment, so each deploy
  is atomic and listed under **Environments** in the repo.

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| Workflow fails at "Deploy to GitHub Pages" with a Pages error | **Settings → Pages → Source** is not set to **GitHub Actions** (step 2) |
| 404 on the live site | The deploy ran before Pages was enabled — re-run the workflow from the Actions tab |
| Assets 404 but the page loads | `base` in `vite.config.js` doesn't match the Pages path — keep it `/Suab-frontend-deploy/` |
| Service worker install fails / offline mode broken | The generated `sw.js` precache paths must carry the base prefix — check `buildServiceWorker.js` wasn't reverted |
