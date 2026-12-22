/// <reference types="vitest" />

import analog from '@analogjs/platform';
import { nxReadySignal } from '@nx/vite/plugins/nx-ready-signal.plugin';
import { defineConfig } from 'vite';
import { generateLlmsFull } from './scripts/generate-llms-full.mjs';

// https://vitejs.dev/config/
export default defineConfig(() => {
  return {
    resolve: {
      tsconfigPaths: true,
    },
    root: import.meta.dirname,
    cacheDir: `../../node_modules/.vite`,
    // Scan file-based routes before the first @defer import can race a re-bundle.
    optimizeDeps: {
      entries: ['src/main.ts', 'src/app/pages/**/*.page.ts'],
      include: ['mermaid'],
    },
    // Keep browser render hooks disabled across overlapping dev SSR requests.
    environments: {
      ssr: { define: { ngServerMode: 'true' } },
    },
    build: {
      outDir: '../../dist/apps/docs/client',
      reportCompressedSize: true,
      // Modern evergreen + Safari 16+ baseline: drops legacy transpilation
      // helpers/polyfills Vite would otherwise emit for older targets.
      target: ['es2022'],
    },
    server: {
      fs: {
        allow: ['.'],
      },
    },
    plugins: [
      {
        name: 'qalma-llms-full',
        buildStart() {
          generateLlmsFull();
        },
      },
      analog({
        // SSG : prérend les pages en HTML statique sans produire de serveur Node.
        // Sortie 100% statique → hébergeable sur Amplify (static) / S3+CloudFront.
        static: true,
        // Active le pipeline de contenu markdown (src/content/**) pour les
        // pages /docs/*. Sans `highlighter`, @analogjs/content n'enregistre
        // pas les plugins qui transforment les fichiers .md.
        content: {
          highlighter: 'prism',
        },
        prerender: {
          // Routes de départ. `discover` crawl ensuite les liens internes pour
          // découvrir automatiquement les autres pages. Les pages /docs/* qui
          // ont un contenu réel sont listées explicitement pour garantir leur
          // présence dans le sitemap, même si le crawl évolue.
          routes: [
            '/',
            '/examples',
            '/docs/introduction',
            '/docs/installation',
            '/docs/quick-start',
            '/kit',
          ],
          discover: true,
          // Sitemap pour le SEO. ⚠️ Remplace `host` par ton vrai domaine Route 53.
          sitemap: {
            host: 'https://qalma.dev/',
          },
        },
      }),
      nxReadySignal(),
    ],
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: ['src/test-setup.ts'],
      include: ['**/*.spec.ts'],
      reporters: ['default'],
    },
  };
});
