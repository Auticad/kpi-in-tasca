import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

// Scrive in sw.js un codice di versione ricavato dalla pagina costruita (che contiene i nomi a codice
// di JavaScript e CSS): il service worker cambia solo quando cambia l'applicazione.
function versioneServiceWorker(): Plugin {
  let cartella = 'dist';
  return {
    name: 'versione-service-worker',
    apply: 'build',
    configResolved(config) { cartella = resolve(config.root, config.build.outDir); },
    closeBundle() {
      const versione = createHash('sha256').update(readFileSync(resolve(cartella, 'index.html'))).digest('hex').slice(0, 10);
      const sw = resolve(cartella, 'sw.js');
      writeFileSync(sw, readFileSync(sw, 'utf-8').replace('__VERSIONE__', versione));
    }
  };
}

// Modalita' "pages": build per GitHub Pages, servita sotto /kpi-in-tasca/.
// La build normale usa percorsi relativi e funziona da qualsiasi cartella.
export default defineConfig(({ mode }) => ({
  plugins: [react(), versioneServiceWorker()],
  base: mode === 'pages' ? '/kpi-in-tasca/' : './',
  server: { port: 5174 },
  // Tabler e Recharts insieme superano la soglia di avviso predefinita (500 kB non compressi).
  build: { chunkSizeWarningLimit: 900 },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] }
}));
