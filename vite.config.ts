import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/gateway-keyinfo': {
        target: 'https://tushare10000.xyz',
        changeOrigin: true,
        rewrite: () => '/docs/keyinfo',
      },
      '/gateway-api': {
        target: 'https://tushare10000.xyz',
        changeOrigin: true,
        rewrite: () => '/',
      },
    },
  },
})
