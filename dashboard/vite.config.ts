import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Same origin in dev: the httpOnly session cookie just works, no CORS needed.
    proxy: { '/api': 'http://localhost:8000' },
  },
})
