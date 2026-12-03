import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const BOARD_PORT = Number(process.env.LOUSA_PORT ?? 5175)

export default defineConfig({
  root: 'web',
  plugins: [react()],
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 4000 },
  server: {
    port: 5173,
    proxy: {
      '/ws': { target: `ws://127.0.0.1:${BOARD_PORT}`, ws: true },
      '/imagens': { target: `http://127.0.0.1:${BOARD_PORT}` },
      // the dev page (5173) talks to the server API; the original Origin is preserved
      '/api': { target: `http://127.0.0.1:${BOARD_PORT}` },
    },
  },
  test: { root: '.', include: ['**/*.test.ts'], exclude: ['node_modules/**', 'dist/**'] },
} as never)
