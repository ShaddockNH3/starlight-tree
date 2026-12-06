import { cpSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import { defineConfig, type Plugin } from 'vite';

const rootDir = dirname(fileURLToPath(import.meta.url));

/**
 * Serves MediaPipe WASM binaries during dev and copies them into dist/mediapipe/wasm on build
 * without committing ~30MB of binary assets into Git.
 */
function mediapipeWasmPlugin(): Plugin {
  const wasmDir = resolve(rootDir, 'node_modules/@mediapipe/tasks-vision/wasm');
  const files = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm'];

  return {
    name: 'mediapipe-wasm-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const urlPath = (req.url ?? '').split('?')[0];
        const match = files.find((name) => urlPath.endsWith(`/mediapipe/wasm/${name}`));
        if (!match) {
          next();
          return;
        }
        const filePath = resolve(wasmDir, match);
        if (!existsSync(filePath)) {
          next();
          return;
        }
        res.setHeader(
          'Content-Type',
          match.endsWith('.wasm') ? 'application/wasm' : 'application/javascript; charset=utf-8'
        );
        res.end(readFileSync(filePath));
      });
    },
    writeBundle(options) {
      const outDir = options.dir
        ? resolve(options.dir, 'mediapipe/wasm')
        : resolve(rootDir, 'dist/mediapipe/wasm');
      mkdirSync(outDir, { recursive: true });
      for (const name of files) {
        const src = resolve(wasmDir, name);
        if (existsSync(src)) {
          cpSync(src, resolve(outDir, name));
        }
      }
    }
  };
}

export default defineConfig({
  base: './',
  plugins: [vue(), tailwindcss(), mediapipeWasmPlugin()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three-vendor';
          if (id.includes('node_modules/@mediapipe/tasks-vision')) return 'mediapipe-vendor';
          if (id.includes('node_modules/vue') || id.includes('node_modules/lucide-vue-next')) {
            return 'ui-vendor';
          }
          return undefined;
        }
      }
    }
  }
});
