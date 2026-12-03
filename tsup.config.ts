import { defineConfig } from 'tsup'

export default defineConfig({
  entry: { server: 'server/src/main.ts' },
  outDir: 'dist',
  format: 'esm',
  platform: 'node',
  target: 'node20',
  clean: true,
  sourcemap: true,
  // dependencies stay in node_modules (the project runs from its own folder)
})
