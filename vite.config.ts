import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { handleApi } from './backend/api.mjs'

const rootDirectory = path.dirname(fileURLToPath(import.meta.url))

function nodeApi(): Plugin {
  const mount = (server: { middlewares: { use: (middleware: (request: { url?: string }, response: unknown, next: () => void) => void) => void } }) => {
    server.middlewares.use((request, response, next) => {
      if (!request.url?.startsWith('/api/')) return next()
      void handleApi(request, response, next)
    })
  }
  return {
    name: 'sumitra-node-api',
    configureServer: mount,
    configurePreviewServer: mount,
  }
}

export default defineConfig(() => ({
  root: path.resolve(rootDirectory, './frontend'),
  base: '/',
  plugins: [react(), nodeApi(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(rootDirectory, './frontend/src'),
    },
  },
  server: {
    host: process.env.HOST || '0.0.0.0',
    port: parseInt(process.env.PORT || '8443'),
    strictPort: true,
  },
  preview: {
    host: process.env.HOST || '0.0.0.0',
    port: parseInt(process.env.PORT || '8443'),
  },
}))
