import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const allowedHosts = [
  'traffic-violation-frontend.onrender.com',
  'haqqak-taarif.onrender.com',
  '.onrender.com',
]

const apiProxy = {
  '/api': {
    target: 'https://haqqak-taarif.onrender.com',
    changeOrigin: true,
    secure: true,
  },
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    allowedHosts,
    proxy: apiProxy,
  },
  preview: {
    host: true,
    allowedHosts,
    proxy: apiProxy,
  },
})
