import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

/* One Content-Security-Policy for the built app: only this site's own code runs, nothing is sent anywhere. */
export const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "media-src 'self' blob:",
  "font-src 'self' data:",
  "connect-src 'self' blob: data:",
  'frame-src https://www.youtube-nocookie.com',
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "manifest-src 'self'"
].join('; ')

export const SECURITY_HEADERS = {
  'Content-Security-Policy': CSP + "; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin'
}

const cspMeta = () => ({
  name: 'inkwell-csp',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }]
})

export default defineConfig({
  plugins: [
    react(),
    cspMeta(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script',
      includeAssets: ['icon-192.png', 'icon-512.png'],
      workbox: {
        clientsClaim: true, skipWaiting: true,                 // take over on the very first visit, so everything used is kept for offline
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,png,jpg,svg,woff,woff2,mjs}'],
        globIgnores: ['vendor/**'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/privacy\.html$/, /^\/licenses\.txt$/, /^\/vendor\//, /^\/bg\//, /^\/downloads\//, /^\/\.well-known\//],
        runtimeCaching: [{
          urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/vendor/'),
          handler: 'CacheFirst',
          options: { cacheName: 'inkwell-ocr', expiration: { maxEntries: 20 } }
        }, {
          // handwriting engine (14 MB): fetched the first time it's needed, then kept for offline use
          urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.endsWith('.wasm'),
          handler: 'CacheFirst',
          options: { cacheName: 'inkwell-engines', expiration: { maxEntries: 4 } }
        }]
      },
      manifest: {
        name: 'Inkwell Notes',
        short_name: 'Inkwell',
        description: 'Stylus-first themed notes, encrypted on your device',
        theme_color: '#0b0c0e',
        background_color: '#0b0c0e',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        scope: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
        ],
        share_target: { action: '/share', method: 'GET', params: { title: 'title', text: 'text', url: 'url' } },
        shortcuts: [
          { name: 'Quick note', url: '/?new=quick', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Ink page', url: '/?new=ink', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Checklist', url: '/?new=checklist', icons: [{ src: 'icon-192.png', sizes: '192x192' }] }
        ]
      }
    })
  ],
  build: { chunkSizeWarningLimit: 2000, sourcemap: false },
  server: { host: '127.0.0.1', port: 5173 },
  preview: { host: '127.0.0.1', port: 4173, headers: SECURITY_HEADERS }
})
