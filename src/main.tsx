import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@tabler/core/dist/css/tabler.min.css';
import './stile.css';
import { App } from './App';
import { registraServiceWorker } from './lib/aggiornamento';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// Il service worker si registra solo nella build pubblicata: in sviluppo confonderebbe con copie vecchie.
if (import.meta.env.PROD) {
  window.addEventListener('load', () => { void registraServiceWorker(import.meta.env.BASE_URL); });
}
