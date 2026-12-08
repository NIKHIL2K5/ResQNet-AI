import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  envDir: '..',
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react-vendor';
          if (/node_modules\/(recharts|d3-[^/]+)\//.test(id)) return 'charts-vendor';
          if (/node_modules\/(leaflet|react-leaflet)\//.test(id)) return 'maps-vendor';
          if (/node_modules\/gsap\//.test(id)) return 'motion-vendor';
          if (/node_modules\/@tanstack\//.test(id)) return 'query-vendor';
          if (/node_modules\/react-router\//.test(id)) return 'router-vendor';
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
      '/socket.io': {
        target: 'http://localhost:4000',
        ws: true,
      },
    },
  },
});
