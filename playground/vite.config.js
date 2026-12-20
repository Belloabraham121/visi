import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// The playground runs Visi straight from this repo's source.
const visi = fileURLToPath(new URL('..', import.meta.url));
const here = fileURLToPath(new URL('.', import.meta.url));

// Talk live: the page asks this dev server for a short-lived Gemini token, so the API key stays on this computer and
// never reaches the browser. Put the key in playground/.env.local as GEMINI_API_KEY=... (that file is not committed).
function geminiToken(mode) {
  const key = loadEnv(mode, here, '').GEMINI_API_KEY || process.env.GEMINI_API_KEY;
  return {
    name: 'gemini-token',
    configureServer(server) {
      server.middlewares.use('/api/gemini-token', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        if (req.method !== 'POST') {
          res.statusCode = 405;
          return res.end(JSON.stringify({ error: 'Use POST.' }));
        }
        if (!key) {
          res.statusCode = 503;
          return res.end(JSON.stringify({ error: 'No Gemini key. Put GEMINI_API_KEY=... in visi/playground/.env.local and restart the playground.' }));
        }
        try {
          const now = Date.now();
          const made = await fetch('https://generativelanguage.googleapis.com/v1beta/auth_tokens', {
            method: 'POST',
            headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
            // One session, started within a minute, open for at most 30 minutes.
            body: JSON.stringify({ uses: 1, expireTime: new Date(now + 30 * 60e3).toISOString(), newSessionExpireTime: new Date(now + 60e3).toISOString() }),
          });
          const body = await made.json().catch(() => ({}));
          if (!made.ok || !body.name) {
            res.statusCode = 502;
            return res.end(JSON.stringify({ error: `Gemini did not give a token (${made.status}): ${body.error?.message ?? 'no reason given'}` }));
          }
          res.end(JSON.stringify({ token: body.name }));
        } catch (error) {
          res.statusCode = 502;
          res.end(JSON.stringify({ error: `Could not reach Gemini: ${error.message}` }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), geminiToken(mode)],
  resolve: { alias: { 'visi-react': `${visi}src/react/index.ts`, 'visi-core': `${visi}src/core` }, dedupe: ['react', 'react-dom'] },
  server: { fs: { allow: [visi] } },
}));
