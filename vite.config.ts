import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Modalita' "pages": build per GitHub Pages, servita sotto /kpi-in-tasca/.
// La build normale usa percorsi relativi e funziona da qualsiasi cartella.
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: mode === 'pages' ? '/kpi-in-tasca/' : './',
  server: { port: 5174 },
  // Tabler e Recharts insieme superano la soglia di avviso predefinita (500 kB non compressi).
  build: { chunkSizeWarningLimit: 900 },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] }
}));
