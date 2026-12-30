import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/ml-api': {
        target: 'http://localhost:8500',
        changeOrigin: true,
        ws: true,
        rewrite: (path) => path.replace(/^\/ml-api/, ''),
      },
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      }
    }
  }
})
