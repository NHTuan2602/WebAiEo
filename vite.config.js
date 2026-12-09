import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { lexiprepSyncPlugin } from './syncPlugin.js'

const commitShort = String(
  process.env.RAILWAY_GIT_COMMIT_SHA ||
  process.env.VERCEL_GIT_COMMIT_SHA ||
  process.env.GITHUB_SHA ||
  'build'
).trim().slice(0, 8)

const APP_BUILD_ID = String(
  process.env.APP_BUILD_ID ||
  `${commitShort}-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`
).trim()

function emitBuildMetaPlugin(buildId) {
  let outDir = 'dist'
  return {
    name: 'emit-build-meta',
    apply: 'build',
    configResolved(config) {
      outDir = config.build?.outDir || 'dist'
    },
    closeBundle() {
      try {
        const targetDir = path.resolve(process.cwd(), outDir)
        fs.mkdirSync(targetDir, { recursive: true })
        fs.writeFileSync(
          path.join(targetDir, 'build-meta.json'),
          JSON.stringify({ buildId, builtAt: new Date().toISOString() }, null, 2),
          'utf8'
        )
      } catch (err) {
        console.warn('[emit-build-meta] Failed writing build-meta.json:', err?.message || err)
      }
    }
  }
}

// https://vite.dev/config/
export default defineConfig({
  define: {
    __APP_BUILD_ID__: JSON.stringify(APP_BUILD_ID)
  },
  plugins: [
    react(),
    lexiprepSyncPlugin({ persistFile: process.env.SYNC_STATE_FILE || '.data/dev-sync-state.json' }),
    emitBuildMetaPlugin(APP_BUILD_ID)
  ],
  preview: {
    host: '0.0.0.0',
    allowedHosts: true,
  },
})
