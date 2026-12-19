import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json'

// base './' keeps asset paths relative, so the build works on GitHub Pages
// under /<repo-name>/ as well as at a domain root.
export default defineConfig({
  base: './',
  // App version from package.json, shown under the footer buttons.
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // The test reports under /reports/ are separate pages: the app must not answer for them offline.
      workbox: { navigateFallbackDenylist: [/\/reports\//] },
      includeAssets: ['favicon.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'Tip Calculator',
        short_name: 'Tip Calculator',
        description: 'Calculate tip, total and per-person share when splitting a bill.',
        theme_color: '#0b1020',
        background_color: '#0b1020',
        display: 'standalone',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
