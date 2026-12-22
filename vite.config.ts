import fs from "node:fs";
import path from "node:path";

import react from "@vitejs/plugin-react-swc";
import { defineConfig } from "vitest/config";

const pkg = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "package.json"), "utf8"),
) as { version: string };

// https://vitejs.dev/config/
export default defineConfig(() => ({
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  server: {
    host: "::",
    port: 8080,
    // The CypherLog server in development (docs/LOCAL_DEVELOPMENT.md): run it with
    // CYPHERLOG_LISTEN=127.0.0.1:8090 CYPHERLOG_PUBLIC_URL=http://localhost:8080
    proxy: {
      "/api": { target: process.env.CYPHERLOG_DEV_SERVER ?? "http://127.0.0.1:8090", changeOrigin: false },
      "/mcp": { target: process.env.CYPHERLOG_DEV_SERVER ?? "http://127.0.0.1:8090", changeOrigin: false },
    },
  },
  plugins: [
    react(),
  ],
  build: {
    // Disable source maps to reduce bundle size
    // This is important for staying under Vercel's 10MB deployment limit
    sourcemap: false,
    // Increase chunk size warning limit (optional)
    chunkSizeWarningLimit: 1000,
  },
  test: {
    globals: true,
    environment: 'jsdom',
    // The StartOS package has its own tests (`npm test` there).
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: './src/test/setup.ts',
    onConsoleLog(log) {
      return !log.includes("React Router Future Flag Warning");
    },
    env: {
      DEBUG_PRINT_LIMIT: '0', // Suppress DOM output that exceeds AI context windows
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));