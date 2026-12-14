import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
// Archivo with its width axis: condensed (62%) for display, normal (100%) for UI text
import '@fontsource-variable/archivo/wdth.css';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// The app is live data over a local API, so it uses no service worker.
// Remove any worker left over from earlier versions so it can't serve stale files.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations()
    .then((registrations) => registrations.forEach((registration) => registration.unregister()))
    .catch(() => undefined);
}
