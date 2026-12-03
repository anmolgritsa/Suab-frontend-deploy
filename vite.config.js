
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

import { createSyncServer } from './server/syncServer.js'
import { buildServiceWorker } from './buildServiceWorker.js'

// Mount the sync API on both bare and base-prefixed paths.
function mountSyncApi(middlewares, sync, base) {
  const prefix = base.endsWith('/') ? base.slice(0, -1) : base

  middlewares.use((req, res, next) => {
    if (!req.url) return next()

    let url = req.url

    if (prefix && url.startsWith(prefix + '/')) {
      url = url.slice(prefix.length)
    }

    if (!url.startsWith('/api/')) return next()

    const original = req.url
    req.url = url

    sync.handler(req, res)
      .catch(() => false)
      .then((handled) => {
        req.url = original
        if (!handled) next()
      })
  })
}

function syncServerPlugin(base = '/') {
  const label = (file) =>
    `[sync-server] cross-browser sync API mounted on ${base}api/db (file: ${file})`

  return {
    name: 'suab-sync-server',

    async configureServer(server) {
      const sync = await createSyncServer()
      mountSyncApi(server.middlewares, sync, base)
      console.log(label('.data/db.json'))
    },

    async configurePreviewServer(server) {
      const sync = await createSyncServer()
      mountSyncApi(server.middlewares, sync, base)
      console.log(label('.data/db.json'))
    },
  }
}

export default defineConfig(() => {
  const base = '/Suab-frontend-deploy/'

  return {
    base,
    plugins: [
      react(),
      syncServerPlugin(base),
      buildServiceWorker(),
    ],
  }
})
