import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// The playground runs Visi straight from this repo's source.
const visi = fileURLToPath(new URL('..', import.meta.url));
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { 'visi-react': `${visi}src/react/index.ts`, 'visi-core': `${visi}src/core` }, dedupe: ['react', 'react-dom'] },
  server: { fs: { allow: [visi] } },
});
