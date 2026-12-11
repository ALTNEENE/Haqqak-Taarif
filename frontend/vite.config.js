import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    allowedHosts: [
      'https://traffic-violation-frontend.onrender.com',
      'https://haqqak-taarif.onrender.com',
    ],
    proxy: {
      '/api': {
        target: 'https://haqqak-taarif.onrender.com',
        changeOrigin: true,
      },
    },
  },
  preview: {
    allowedHosts: [
      'https://traffic-violation-frontend.onrender.com',
      'https://haqqak-taarif.onrender.com',
    ],
  }
})
