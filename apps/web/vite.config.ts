import vitePluginNestedAssets from '@gitborlando/vite-plugin-nested-assets'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { webAlias } from './web-alias'

export default defineConfig(() => {
  const target = process.env.VITE_API_TARGET ?? 'http://localhost:3000'
  return {
    plugins: [
      vitePluginNestedAssets({ base: 'src/view/assets' }),
      react({
        babel: {
          plugins: [
            ['@babel/plugin-proposal-decorators', { legacy: true }],
            ['@babel/plugin-proposal-class-properties', { loose: true }],
          ],
        },
      }),
    ],
    resolve: { alias: webAlias },
    build: { commonjsOptions: { transformMixedEsModules: true } },
    server: {
      open: true,
      proxy: {
        '/api': { target, changeOrigin: false },
        '/collab': { target, changeOrigin: false, ws: true },
      },
    },
  }
})
