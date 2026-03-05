import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { nodePolyfills } from 'vite-plugin-node-polyfills'

export default defineConfig({
  plugins: [
    react(),
    nodePolyfills({
      // Polyfill all Node.js globals and modules needed by Web3Auth / eth-crypto
      include: ['buffer', 'process', 'util', 'stream', 'events', 'crypto', 'path', 'os', 'url', 'assert', 'http', 'https', 'zlib'],
      globals: {
        Buffer: true,
        global: true,
        process: true,
      },
      protocolImports: true,
    }),
  ],
  server: {
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
      "Cross-Origin-Embedder-Policy": "credentialless",
    },
  },
  resolve: {
    alias: {
      // Force libraries to use browser-compatible versions
      process: "process/browser",
      stream: "stream-browserify",
      zlib: "browserify-zlib",
      util: "util",
      buffer: "buffer",
    },
  },
  define: {
    // Polyfill global variables at BUILD TIME
    'global': 'globalThis',
  },
  build: {
    commonjsOptions: {
      transformMixedEsModules: true, // Critical for Web3Auth
    },
  },
  optimizeDeps: {
    esbuildOptions: {
      // Ensure Node.js globals are defined during dependency pre-bundling
      define: {
        global: 'globalThis',
      },
    },
    include: ['buffer', 'process'],
  },
})
