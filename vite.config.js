import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    host: '127.0.0.1',
    port: 5177,
    proxy: {
      '/hips-proxy': {
        target: 'https://alasky.cds.unistra.fr',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/hips-proxy/, ''),
      },
    },
  },
  preview: {
    host: '127.0.0.1',
    port: 4177,
    proxy: {
      '/hips-proxy': {
        target: 'https://alasky.cds.unistra.fr',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/hips-proxy/, ''),
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
        },
      },
    },
  },
});
