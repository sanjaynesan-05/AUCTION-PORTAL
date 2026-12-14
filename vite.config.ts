import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Where the FastAPI backend runs on this machine. The dev server forwards /api and /ws to it,
// so every device on the network only needs to reach this one address (port 5173).
const BACKEND = process.env.AUCTION_BACKEND_URL || 'http://127.0.0.1:8000';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
  server: {
    port: 5173,
    // Listen on all network interfaces so team devices on the local Wi-Fi can join
    host: true,
    proxy: {
      '/api': { target: BACKEND, changeOrigin: true },
      '/ws': { target: BACKEND.replace(/^http/, 'ws'), ws: true, changeOrigin: true },
    },
  },
});
