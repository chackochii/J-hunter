// The API rate limiter, on a small Express app (no database needed).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createLimiter, limits } from '../middleware/rateLimiter.js';

async function serve(...middleware) {
  const app = express();
  app.get('/x', ...middleware, (req, res) => res.json({ success: true }));
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const url = `http://127.0.0.1:${server.address().port}/x`;
  return { get: () => fetch(url), close: () => new Promise((r) => server.close(r)) };
}

test('requests over the limit get 429 in the API envelope, with retry headers', async () => {
  const s = await serve(createLimiter({ windowMs: 60_000, limit: 2, what: 'test calls', enabled: () => true }));
  try {
    assert.equal((await s.get()).status, 200);
    const second = await s.get();
    assert.equal(second.status, 200);
    assert.ok(second.headers.get('ratelimit'), 'RateLimit header');
    const third = await s.get();
    assert.equal(third.status, 429);
    assert.ok(Number(third.headers.get('retry-after')) > 0);
    const body = await third.json();
    assert.equal(body.success, false);
    assert.match(body.message, /^Too many test calls\. Try again in \d+ seconds\.$/);
  } finally {
    await s.close();
  }
});

test('a switched-off limiter lets everything through', async () => {
  const s = await serve(createLimiter({ windowMs: 60_000, limit: 1, what: 'x', enabled: () => false }));
  try {
    for (let i = 0; i < 4; i += 1) assert.equal((await s.get()).status, 200);
  } finally {
    await s.close();
  }
});

test('every costly endpoint has its own limiter', () => {
  for (const key of ['api', 'refresh', 'rescore', 'resume', 'boardCheck', 'jobImport']) assert.equal(typeof limits[key], 'function', key);
});
