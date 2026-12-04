import vitePluginNestedAssets from '@gitborlando/vite-plugin-nested-assets'
import react from '@vitejs/plugin-react'
import path from 'path'
import { defineConfig } from 'vite'
import { autoImportConfig } from './auto-import'

export default defineConfig(() => {
  return {
    plugins: [
      vitePluginNestedAssets({ base: 'src/view/assets' }),
      autoImportConfig,
      react({
        babel: {
          plugins: [
            'babel-plugin-transform-typescript-metadata',
            ['@babel/plugin-proposal-decorators', { legacy: true }],
            ['@babel/plugin-proposal-class-properties', { loose: true }],
          ],
        },
      }),
    ],
    resolve: {
      alias: {
        src: path.resolve(__dirname, 'src'),
        types: path.resolve(__dirname, '../../types'),
      },
    },
    build: { commonjsOptions: { transformMixedEsModules: true } },
    server: { open: true },
  }
})
