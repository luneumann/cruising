import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './',
  server: { port: 5199, strictPort: true },
  build: { chunkSizeWarningLimit: 1500 },
  test: { include: ['tests/**/*.test.ts'] },
})
