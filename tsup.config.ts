import { defineConfig } from 'tsup'

export default defineConfig({
  entry: { server: 'server/src/main.ts', cli: 'scripts/cli.ts' },
  outDir: 'dist',
  format: 'esm',
  platform: 'node',
  target: 'node20',
  clean: true,
  sourcemap: true,
  // dependencies stay in node_modules (installed with the package); the web page is prebuilt in web/dist
})
