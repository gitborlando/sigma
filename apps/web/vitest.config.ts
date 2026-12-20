import path from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      src: path.resolve(__dirname, 'src'),
      types: path.resolve(__dirname, '../../types'),
    },
  },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
})
