// Comment fabriquer l'appli. Quand : lu par « npm run dev », « npm test » et « npm run build ».
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { version } from './package.json'

// La page ne charge que ses propres fichiers et ne parle qu'à sa propre adresse.
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'"

export default defineConfig({
  // Le résultat va dans apps/toeic/site/, le dossier que le serveur distribue.
  build: { outDir: '../site', emptyOutDir: true },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'csp',
      apply: 'build', // en développement, Vite a besoin de scripts que cette règle interdit
      transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
    },
    // L'appli ouverte compare sa version à ce fichier : voir src/composants/Version.tsx.
    { name: 'version', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: `${JSON.stringify({ version })}\n` }) } },
    // Le « service worker » garde une copie de l'appli dans le navigateur : elle marche sans réseau.
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script-defer',
      manifestFilename: 'manifest.json',
      // skipWaiting et clientsClaim : une mise à jour remplace l'ancienne dès l'ouverture suivante.
      workbox: { skipWaiting: true, clientsClaim: true, globPatterns: ['**/*.{js,css,html,png,json}'], globIgnores: ['version.json'], maximumFileSizeToCacheInBytes: 5_000_000 },
      manifest: {
        name: 'Réviser le TOEIC',
        short_name: 'TOEIC',
        lang: 'fr',
        display: 'standalone',
        background_color: '#f3f5f1',
        theme_color: '#f3f5f1',
        icons: [
          { src: 'icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
    }),
  ],
})
