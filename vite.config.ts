import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// linked in the start page footer
const commit = execSync('git rev-parse --short HEAD').toString().trim();

export default defineConfig({
  plugins: [react()],
  define: { __COMMIT__: JSON.stringify(commit) },
  resolve: { alias: { re2js: fileURLToPath(new URL('src/re2js-stub.ts', import.meta.url)) } },
});
