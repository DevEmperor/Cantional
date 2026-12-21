import { createReadStream, existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cloudflare } from '@cloudflare/vite-plugin';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig, type Plugin } from 'vite';

/** A file of an installed package (the workspace keeps them in the root node_modules). */
function modulePath(path: string): string {
  for (const base of ['./node_modules/', '../node_modules/']) {
    const p = fileURLToPath(new URL(base + path, import.meta.url));
    if (existsSync(p)) return p;
  }
  throw new Error(`Not installed: ${path}`);
}

/**
 * Files for reading PDFs and pictures, served from /ocr/<version>/. Text recognition (Tesseract) for
 * photos and scanned PDFs: its worker, its core in three builds (the browser takes the fastest it can run)
 * and the trained data for English and German. And the PDF reader's image decoders (pdf.js), which scans
 * from office scanners need (JBIG2, fax and JPEG 2000 pictures), each also as plain script for a browser
 * without WebAssembly. About 9 MB, so never part of the first visit: loaded when a PDF or picture is read,
 * then kept by the service worker. The version names both libraries.
 */
const version = (pkg: string): string => JSON.parse(readFileSync(modulePath(`${pkg}/package.json`), 'utf8')).version;
const OCR_VERSION = `${version('tesseract.js')}-${version('pdfjs-dist')}`;
const OCR_FILES: Record<string, string> = {
  'worker.min.js': 'tesseract.js/dist/worker.min.js',
  'core/tesseract-core-lstm.wasm.js': 'tesseract.js-core/tesseract-core-lstm.wasm.js',
  'core/tesseract-core-simd-lstm.wasm.js': 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  'core/tesseract-core-relaxedsimd-lstm.wasm.js': 'tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js',
  'lang/eng.traineddata.gz': '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
  'lang/deu.traineddata.gz': '@tesseract.js-data/deu/4.0.0_best_int/deu.traineddata.gz',
  'pdf/jbig2.wasm': 'pdfjs-dist/wasm/jbig2.wasm',
  'pdf/jbig2_nowasm_fallback.js': 'pdfjs-dist/wasm/jbig2_nowasm_fallback.js',
  'pdf/openjpeg.wasm': 'pdfjs-dist/wasm/openjpeg.wasm',
  'pdf/openjpeg_nowasm_fallback.js': 'pdfjs-dist/wasm/openjpeg_nowasm_fallback.js',
  'pdf/qcms_bg.wasm': 'pdfjs-dist/wasm/qcms_bg.wasm',
  // Their licences go along with them (BSD and MIT ask for that).
  'pdf/LICENSE_JBIG2': 'pdfjs-dist/wasm/LICENSE_JBIG2',
  'pdf/LICENSE_OPENJPEG': 'pdfjs-dist/wasm/LICENSE_OPENJPEG',
  'pdf/LICENSE_QCMS': 'pdfjs-dist/wasm/LICENSE_QCMS',
  'pdf/LICENSE': 'pdfjs-dist/LICENSE',
  'LICENSE': 'tesseract.js/LICENSE.md',
};
function ocrFiles(): Plugin {
  const prefix = `/ocr/${OCR_VERSION}/`;
  return {
    name: 'cantional-ocr-files',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split('?')[0];
        const src = path.startsWith(prefix) ? OCR_FILES[path.slice(prefix.length)] : undefined;
        if (!src) return next();
        // The trained data stays packed: the library unpacks it itself.
        const type = path.endsWith('.gz') ? 'application/octet-stream' : path.endsWith('.wasm') ? 'application/wasm' : path.endsWith('.js') ? 'text/javascript' : 'text/plain';
        res.setHeader('Content-Type', type);
        createReadStream(modulePath(src)).pipe(res);
      });
    },
    generateBundle() {
      if (this.environment?.name !== 'client') return;
      for (const [name, src] of Object.entries(OCR_FILES)) this.emitFile({ type: 'asset', fileName: `ocr/${OCR_VERSION}/${name}`, source: readFileSync(modulePath(src)) });
    },
  };
}

/** Built files loaded only when a PDF or a picture is imported: cached when used, not on the first visit. */
const ON_DEMAND = /^(?:ocr\/|assets\/(?:pdf|ocr)[-.])/;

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
      const built = Object.keys(bundle).filter((f) => !f.endsWith('.map') && !f.startsWith('.') && f !== 'index.html' && !ON_DEMAND.test(f));
      const pub = readdirSync(new URL('./public', import.meta.url)).filter((f) => !f.startsWith('_') && f !== 'sw.js');
      const files = ['/', ...built.map((f) => '/' + f), ...pub.map((f) => '/' + f)];
      const source = readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8')
        .replace('"__PRECACHE__"', JSON.stringify(files))
        .replace('__VERSION__', Date.now().toString(36))
        .replace('__OCR__', `/ocr/${OCR_VERSION}/`);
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
  plugins: [svelte(), cloudflare({ viteEnvironment: { name: 'worker' } }), ocrFiles(), serviceWorker()],
  define: { __APP_VERSION__: JSON.stringify(VERSION), __OCR_VERSION__: JSON.stringify(OCR_VERSION) },
  // The PDF reader's worker (lib/pdf-worker.ts) is a module like the app.
  worker: { format: 'es' },
  environments: {
    client: {
      build: {
        // Old iPads stay on iPadOS 15 (Safari 15).
        target: ['safari15', 'es2020'],
        chunkSizeWarningLimit: 400,
        rollupOptions: {
          output: {
            // Named, so the service worker can leave them out of the first visit (ON_DEMAND).
            manualChunks(id) {
              if (id.includes('/node_modules/pdfjs-dist/')) return 'pdf';
              if (id.includes('/node_modules/tesseract.js/')) return 'ocr';
              return undefined;
            },
          },
        },
      },
    },
  },
});
