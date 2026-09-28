import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// In development the browser only talks to Vite: /api goes to the
// generated Trust API and /auth to the auth service, so no CORS is needed.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: process.env.API_URL ?? 'http://localhost:8080',
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
      '/auth': process.env.AUTH_URL ?? 'http://localhost:3080',
    },
  },
})
