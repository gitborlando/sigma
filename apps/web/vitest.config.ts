import { defineConfig } from 'vitest/config'
import { webAlias } from './web-alias'

export default defineConfig({
  resolve: { alias: webAlias },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
})
