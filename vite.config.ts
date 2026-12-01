import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const LOUSA_PORT = Number(process.env.LOUSA_PORT ?? 5175)

export default defineConfig({
  root: 'web',
  plugins: [react()],
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 4000 },
  server: {
    port: 5173,
    proxy: {
      '/ws': { target: `ws://127.0.0.1:${LOUSA_PORT}`, ws: true },
      '/imagens': { target: `http://127.0.0.1:${LOUSA_PORT}` },
      // a página de dev (5173) fala com a API do servidor; o Origin original é preservado
      '/api': { target: `http://127.0.0.1:${LOUSA_PORT}` },
    },
  },
  test: { root: '.', include: ['**/*.test.ts'], exclude: ['node_modules/**', 'dist/**'] },
} as never)
