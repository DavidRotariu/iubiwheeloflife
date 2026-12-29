// One isolated copy of the production build per Playwright project: node e2e/serve.mjs <port>
import { spawn } from 'node:child_process';
import http from 'node:http';
import { startUpstash } from './upstash.mjs';

const port = Number(process.argv[2]);
const [redisPort, appPort] = [port + 1, port + 2];
startUpstash(redisPort);

const app = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(appPort)], {
  stdio: 'inherit',
  // Real variables from .env.local never win over these.
  env: {
    ...process.env, VERCEL_ENV: '', DAVID_PIN: '1111', IOANA_PIN: '2222', SESSION_SECRET: 'test-only-'.repeat(4),
    KV_REST_API_URL: `http://127.0.0.1:${redisPort}`, KV_REST_API_TOKEN: 'test',
  },
});
for (const signal of ['SIGINT', 'SIGTERM', 'exit']) process.on(signal, () => { app.kill(); if (signal !== 'exit') process.exit(); });

// The production cookie is Secure, and WebKit does not accept those over plain http, not even on
// localhost. This proxy takes the flag off for the tests. The app itself stays exactly as deployed.
http.createServer((request, response) => {
  const forward = http.request(
    { host: '127.0.0.1', port: appPort, path: request.url, method: request.method, headers: request.headers },
    (reply) => {
      const headers = { ...reply.headers };
      if (headers['set-cookie']) headers['set-cookie'] = headers['set-cookie'].map((c) => c.replace(/; Secure/i, ''));
      response.writeHead(reply.statusCode, headers);
      reply.pipe(response);
    },
  );
  forward.on('error', () => response.writeHead(502).end());
  request.pipe(forward);
}).listen(port, 'localhost');
