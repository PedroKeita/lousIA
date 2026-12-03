import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { cpSync, createReadStream, existsSync } from 'node:fs'
import { join, normalize, resolve } from 'node:path'

const BOARD_PORT = Number(process.env.LOUSA_PORT ?? 5175)

/** Excalidraw's fonts, served by us (not a CDN) so the board works offline. */
const FONTS_DIR = resolve('node_modules/@excalidraw/excalidraw/dist/prod/fonts')

function excalidrawFonts() {
  return {
    name: 'excalidraw-fonts',
    configureServer(server: {
      middlewares: {
        use: (
          fn: (req: { url?: string }, res: NodeJS.WritableStream & { setHeader(k: string, v: string): void }, next: () => void) => void,
        ) => void
      }
    }) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? '').split('?')[0]
        if (!url.startsWith('/fonts/')) return next()
        const file = normalize(join(FONTS_DIR, decodeURIComponent(url.slice('/fonts/'.length))))
        if (!file.startsWith(FONTS_DIR) || !existsSync(file)) return next()
        res.setHeader('Content-Type', 'font/woff2')
        createReadStream(file).pipe(res)
      })
    },
    closeBundle() {
      cpSync(FONTS_DIR, resolve('web/dist/fonts'), { recursive: true })
    },
  }
}

export default defineConfig({
  root: 'web',
  plugins: [react(), excalidrawFonts()],
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 4000 },
  server: {
    port: 5173,
    proxy: {
      '/ws': { target: `ws://127.0.0.1:${BOARD_PORT}`, ws: true },
      '/images': { target: `http://127.0.0.1:${BOARD_PORT}` },
      // the dev page (5173) talks to the server API; the original Origin is preserved
      '/api': { target: `http://127.0.0.1:${BOARD_PORT}` },
    },
  },
  test: { root: '.', include: ['**/*.test.ts'], exclude: ['node_modules/**', 'dist/**'] },
} as never)
