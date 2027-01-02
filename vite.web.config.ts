import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  root: resolve('src'),
  publicDir: resolve('public'),
  plugins: [react()],
  resolve: {
    alias: {
      '@shared': resolve('shared'),
      '@renderer': resolve('src')
    }
  },
  build: {
    outDir: resolve('dist'),
    emptyOutDir: true
  },
  server: {
    port: 4173,
    strictPort: true
  },
  preview: {
    port: 4173,
    strictPort: true
  }
})
