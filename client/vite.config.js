import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';

// Uses the port that the API uses. Nothing else is taken from its settings,
// because everything in this project can end up in the visitor's browser.
function apiPort() {
  const file = new URL('../server/.env', import.meta.url);
  return (existsSync(file) && parseEnv(readFileSync(file, 'utf8')).PORT) || 4300;
}

// The browser only ever talks to this website, which passes requests that
// start with /api on to the API.
const proxy = { '/api': process.env.API_URL ?? `http://127.0.0.1:${apiPort()}` };

// Even if someone managed to insert a script, the browser would not run it.
// Only for the finished website, because Vite's development mode needs more.
const POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' blob:",
  "connect-src 'self'",
  "form-action 'self'",
  "base-uri 'none'",
].join('; ');

const contentSecurityPolicy = {
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: { 'http-equiv': 'Content-Security-Policy', content: POLICY },
      injectTo: 'head-prepend',
    },
  ],
};

export default defineConfig({
  plugins: [react(), tailwindcss(), contentSecurityPolicy],
  server: { port: 5173, strictPort: true, proxy },
  preview: { port: 5173, strictPort: true, proxy },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.jsx'],
    setupFiles: './tests/setup.js',
  },
});
