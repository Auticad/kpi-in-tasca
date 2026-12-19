import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import purgeCSSPlugin from '@fullhuman/postcss-purgecss';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

// Scrive in sw.js due cose ricavate dalla build:
// - l'elenco dei file JavaScript e CSS generati (compresi quelli caricati in differita, che la pagina
//   principale non cita) da salvare per l'uso offline;
// - un codice di versione, calcolato sulla pagina e su quell'elenco (i nomi a codice cambiano con il
//   contenuto): il service worker cambia solo quando cambia l'applicazione.
function versioneServiceWorker(): Plugin {
  let cartella = 'dist';
  return {
    name: 'versione-service-worker',
    apply: 'build',
    configResolved(config) { cartella = resolve(config.root, config.build.outDir); },
    closeBundle() {
      const generati = readdirSync(resolve(cartella, 'assets')).filter((n) => /\.(js|css)$/.test(n)).sort().map((n) => `assets/${n}`);
      const versione = createHash('sha256').update(readFileSync(resolve(cartella, 'index.html'))).update(generati.join('\n')).digest('hex').slice(0, 10);
      const sw = resolve(cartella, 'sw.js');
      writeFileSync(sw, readFileSync(sw, 'utf-8').replace('__VERSIONE__', versione).replace('__ASSET__', JSON.stringify(generati)));
    }
  };
}

// Modalita' "pages": build per GitHub Pages, servita sotto /kpi-in-tasca/.
// La build normale usa percorsi relativi e funziona da qualsiasi cartella.
export default defineConfig(({ mode, command }) => ({
  plugins: [react(), versioneServiceWorker()],
  // Tabler arriva con tutti i suoi stili (790 kB, 98 kB compressi) e il browser non disegna nulla finché non
  // li ha letti. Nella build si tolgono le regole che nessun file dell'app può usare; in sviluppo e nei test no.
  css: {
    postcss: {
      plugins: command === 'build'
        ? [purgeCSSPlugin({ content: ['./index.html', './src/**/*.{ts,tsx}'], safelist: { standard: ['html', 'body'] }, keyframes: true })]
        : []
    }
  },
  base: mode === 'pages' ? '/kpi-in-tasca/' : './',
  server: { port: 5174 },
  // Tabler e Recharts insieme superano la soglia di avviso predefinita (500 kB non compressi).
  build: { chunkSizeWarningLimit: 900 },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] }
}));
