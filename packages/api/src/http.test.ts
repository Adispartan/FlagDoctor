import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './crypto.js';
import { createHttpApp } from './http.js';

describe('password hashing', () => {
  it('hashes with PBKDF2 and verifies', async () => {
    const hash = await hashPassword('correct horse');
    expect(hash.startsWith('pbkdf2$sha256$100000$')).toBe(true);
    expect(await verifyPassword(hash, 'correct horse')).toBe(true);
    expect(await verifyPassword(hash, 'wrong')).toBe(false);
  });

  it('rejects malformed and unknown hashes without throwing', async () => {
    expect(await verifyPassword('pbkdf2$sha256$x$$', 'a')).toBe(false);
    expect(await verifyPassword('plain', 'a')).toBe(false);
  });
});

describe('http shim', () => {
  const build = () => {
    const app = createHttpApp({ corsOrigin: 'https://app.example' });
    app.get('/ping/:id', async (request) => ({ id: request.params.id, q: request.query.q }));
    app.post('/echo', { bodyLimit: 20 }, async (request, reply) => {
      reply.code(201);
      return { body: request.body };
    });
    app.get('/go', async (_request, reply) => {
      reply.redirect('https://app.example/done');
    });
    app.get('/cookies', async (_request, reply) => {
      reply.header('Set-Cookie', ['a=1; Path=/', 'b=2; Path=/']);
      return { ok: true };
    });
    app.get('/boom', async () => {
      throw new Error('nope');
    });
    return app;
  };

  it('routes params, query and JSON bodies', async () => {
    const app = build();
    expect((await app.inject({ url: '/ping/7?q=x' })).json()).toEqual({ id: '7', q: 'x' });
    const created = await app.inject({ method: 'POST', url: '/echo', payload: { a: 1 } });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toEqual({ body: { a: 1 } });
  });

  it('enforces the body limit and rejects invalid JSON', async () => {
    const app = build();
    const big = await app.inject({ method: 'POST', url: '/echo', payload: { text: 'x'.repeat(100) } });
    expect(big.statusCode).toBe(500); // default handler; app.ts maps statusCode 413 itself
    const bad = await app.inject({
      method: 'POST',
      url: '/echo',
      payload: '{nope',
      headers: { 'content-type': 'application/json' },
    });
    expect(bad.statusCode).toBe(500);
  });

  it('redirects, sets several cookies and 404s unknown routes', async () => {
    const app = build();
    const redirect = await app.inject({ url: '/go' });
    expect(redirect.statusCode).toBe(302);
    expect(redirect.headers.location).toBe('https://app.example/done');
    expect((await app.inject({ url: '/cookies' })).headers['set-cookie']).toHaveLength(2);
    expect((await app.inject({ url: '/missing' })).statusCode).toBe(404);
  });

  it('allows credentialed CORS only for the configured origin', async () => {
    const app = build();
    const allowed = await app.inject({ url: '/ping/1', headers: { origin: 'https://app.example' } });
    expect(allowed.headers['access-control-allow-origin']).toBe('https://app.example');
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');
    const denied = await app.inject({ url: '/ping/1', headers: { origin: 'https://evil.example' } });
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
    const preflight = await app.inject({
      method: 'OPTIONS',
      url: '/echo',
      headers: { origin: 'https://app.example', 'access-control-request-headers': 'x-csrf-token' },
    });
    expect(preflight.statusCode).toBe(204);
    expect(preflight.headers['access-control-allow-headers']).toBe('x-csrf-token');
  });
});
