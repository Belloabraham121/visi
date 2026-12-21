import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// The playground runs Incantly straight from this repo's source.
const incantly = fileURLToPath(new URL('..', import.meta.url));
const here = fileURLToPath(new URL('.', import.meta.url));

// Talk live: the page asks this dev server for a short-lived Gemini token and connects with that, not the key. The key
// comes from the page's Settings (kept in that browser only) or from playground/.env.local as GEMINI_API_KEY=... (not committed).
function geminiToken(mode) {
  const envKey = loadEnv(mode, here, '').GEMINI_API_KEY || process.env.GEMINI_API_KEY;
  // A key typed in the page's Settings comes in the request body and is used for that one token only; it is never stored or logged here.
  const readBody = (req) =>
    new Promise((resolve) => {
      let text = '';
      req.on('data', (chunk) => {
        text += chunk;
        if (text.length > 10_000) req.destroy();
      });
      req.on('end', () => {
        try {
          resolve(JSON.parse(text || '{}'));
        } catch {
          resolve(null);
        }
      });
    });
  return {
    name: 'gemini-token',
    configureServer(server) {
      server.middlewares.use('/api/gemini-token', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        if (req.method !== 'POST') {
          res.statusCode = 405;
          return res.end(JSON.stringify({ error: 'Use POST.' }));
        }
        const sent = await readBody(req);
        if (sent === null || typeof sent !== 'object' || Array.isArray(sent)) {
          res.statusCode = 400;
          return res.end(JSON.stringify({ error: 'Send a JSON object, such as { "key": "..." } or {}.' }));
        }
        const key = (typeof sent.key === 'string' && sent.key.trim()) || envKey;
        if (!key) {
          res.statusCode = 503;
          return res.end(JSON.stringify({ error: 'No Gemini key. Add one in Settings, or put GEMINI_API_KEY=... in incantly/playground/.env.local and restart the playground.' }));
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
  resolve: { alias: { 'incantly-mascot': `${incantly}src/react/index.ts`, 'incantly-mascot': `${incantly}src/react/index.ts`, 'incantly-core': `${incantly}src/core` }, dedupe: ['react', 'react-dom'] },
  server: { fs: { allow: [incantly] } },
}));
