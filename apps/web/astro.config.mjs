import { defineConfig } from 'astro/config'
export default defineConfig({
  site: 'https://veraosc.com.br',
  publicDir: '../../.cache/web',
  outDir: '../../dist',
  build: { inlineStylesheets: 'always' },
  vite: { server: { fs: { allow: ['../..'] } } },
  devToolbar: { enabled: false },
})
