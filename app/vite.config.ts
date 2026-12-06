import { readFileSync, readdirSync } from 'node:fs';
import { cloudflare } from '@cloudflare/vite-plugin';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig, type Plugin } from 'vite';

/**
 * Emits the service worker with the list of all built files, so the whole app is cached
 * for offline use on the first visit.
 */
function serviceWorker(): Plugin {
  return {
    name: 'cantional-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      if (this.environment?.name !== 'client') return;
      const built = Object.keys(bundle).filter((f) => !f.endsWith('.map') && !f.startsWith('.') && f !== 'index.html');
      const pub = readdirSync(new URL('./public', import.meta.url)).filter((f) => !f.startsWith('_') && f !== 'sw.js');
      const files = ['/', ...built.map((f) => '/' + f), ...pub.map((f) => '/' + f)];
      const source = readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8')
        .replace('"__PRECACHE__"', JSON.stringify(files))
        .replace('__VERSION__', Date.now().toString(36));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

/**
 * App version (package.json), shown in the settings and returned by /api/health. CANTIONAL_VERSION
 * overrides it, to test the update notice with two local builds.
 */
const VERSION: string = process.env.CANTIONAL_VERSION || JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version;

export default defineConfig({
  plugins: [svelte(), cloudflare({ viteEnvironment: { name: 'worker' } }), serviceWorker()],
  define: { __APP_VERSION__: JSON.stringify(VERSION) },
  environments: {
    client: {
      build: {
        // Old iPads stay on iPadOS 15 (Safari 15).
        target: ['safari15', 'es2020'],
        chunkSizeWarningLimit: 400,
      },
    },
  },
});
