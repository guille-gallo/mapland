import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'

/**
 * Dev only: serve the Vercel functions in /api from the Vite dev server,
 * so `pnpm dev` runs the app and API together (no `vercel dev` needed).
 * /api/zones → api/zones/index.ts, /api/zones/check → api/zones/check.ts
 */
function vercelApiDev(): Plugin {
  return {
    name: 'vercel-api-dev',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api', async (req, res) => {
        const route = (req.url ?? '/').split('?')[0].replace(/\/$/, '')
        const base = path.resolve('api', `.${route}`)
        const file = [`${base}.ts`, path.join(base, 'index.ts')].find((f) => fs.existsSync(f))

        const send = (code: number, data?: unknown) => {
          res.statusCode = code
          if (data === undefined) return res.end()
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify(data))
        }
        if (!file || route.includes('_utils')) return send(404, { error: 'Not found' })

        let raw = ''
        for await (const chunk of req) raw += chunk
        const vreq = Object.assign(req, { body: raw ? JSON.parse(raw) : undefined, query: {}, cookies: {} })
        const vres = Object.assign(res, {
          status(code: number) {
            res.statusCode = code
            return vres
          },
          json(data: unknown) {
            send(res.statusCode, data)
            return vres
          },
        })

        try {
          const mod = await server.ssrLoadModule(file)
          await mod.default(vreq, vres)
        } catch (err) {
          console.error(err)
          if (!res.writableEnded) send(500, { error: 'Internal server error' })
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Expose all .env vars (DATABASE_URL, NEON_AUTH_JWKS_URL, …) to the dev API handlers
  Object.assign(process.env, loadEnv(mode, process.cwd(), ''))

  return {
    plugins: [react(), vercelApiDev()],
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            vendor: ['react', 'react-dom'],
            mapbox: ['mapbox-gl'],
          },
        },
      },
    },
  }
})
