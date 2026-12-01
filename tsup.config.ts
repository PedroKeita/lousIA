import { defineConfig } from 'tsup'

export default defineConfig({
  entry: { server: 'server/src/index.ts', puente: 'server/src/puente.ts' },
  outDir: 'dist',
  format: 'esm',
  platform: 'node',
  target: 'node20',
  clean: true,
  sourcemap: true,
  // dependências ficam em node_modules (o projeto roda da própria pasta)
})
