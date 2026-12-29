// A small in-memory stand-in for the Upstash REST API, so that tests never reach a real database.
import http from 'node:http';

/** @param {number} port */
export function startUpstash(port) {
  const db = new Map();
  const expires = new Map();
  const touched = new Set();
  const live = (k) => {
    if (expires.has(k) && expires.get(k) <= Date.now()) { db.delete(k); expires.delete(k); }
    return db.get(k);
  };
  const add = (k, n) => { const v = Number(live(k) ?? 0) + n; db.set(k, String(v)); return v; };
  const commands = {
    GET: (k) => live(k) ?? null,
    INCR: (k) => add(k, 1),
    DECR: (k) => add(k, -1),
    EXPIRE: (k, s) => (live(k) === undefined ? 0 : (expires.set(k, Date.now() + s * 1000), 1)),
    TTL: (k) => (live(k) === undefined ? -2 : expires.has(k) ? Math.ceil((expires.get(k) - Date.now()) / 1000) : -1),
    SET: (k, v, ex, s) => { db.set(k, String(v)); if (ex) expires.set(k, Date.now() + s * 1000); return 'OK'; },
    DEL: (...ks) => ks.filter((k) => { const had = live(k) !== undefined; db.delete(k); expires.delete(k); return had; }).length,
    HSET: (k, ...pairs) => {
      if (!live(k)) db.set(k, new Map());
      for (let i = 0; i < pairs.length; i += 2) db.get(k).set(pairs[i], String(pairs[i + 1]));
      return pairs.length / 2;
    },
    HGET: (k, f) => live(k)?.get(f) ?? null,
    HMGET: (k, ...fs) => fs.map((f) => live(k)?.get(f) ?? null),
    HGETALL: (k) => [...(live(k) ?? [])].flat(),
    HDEL: (k, ...fs) => fs.filter((f) => live(k)?.delete(f)).length,
  };
  const run = ([name, ...args]) => {
    const command = commands[String(name).toUpperCase()];
    if (!command) throw new Error(`Not allowed or not known: ${name}`);
    if (!String(args[0]).startsWith('wol:dev:')) throw new Error(`Key outside the test prefix: ${args[0]}`);
    touched.add(args[0]);
    return command(...args);
  };
  const base64 = (v) => (typeof v === 'string' && v !== 'OK' ? Buffer.from(v).toString('base64') : Array.isArray(v) ? v.map(base64) : v);

  return http.createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      const send = (status, value) => response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value));
      if (request.url === '/reset') { db.clear(); expires.clear(); return send(200, {}); }
      const encode = request.headers['upstash-encoding'] === 'base64' ? base64 : (v) => v;
      try {
        const parsed = JSON.parse(body);
        send(200, request.url === '/' ? { result: encode(run(parsed)) } : parsed.map((c) => ({ result: encode(run(c)) })));
      } catch (e) {
        send(400, { error: e.message });
      }
    });
  }).listen(port, '127.0.0.1');
}
