import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../app.js';

test('API handles requests without configured services', async (t) => {
  delete process.env.GEMINI_API_KEY;
  delete process.env.WEATHER_API_KEY;
  delete process.env.MONGO_URI;
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const chat = (prompt) => fetch(base + '/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt })
  });
  assert.equal((await fetch(base + '/api/health')).status, 200);
  assert.equal((await chat('')).status, 400);
  assert.equal((await chat('Hello')).status, 503);
  assert.equal((await fetch(base + '/api/weather?city=London')).status, 503);
  assert.equal((await fetch(base + '/api/history')).status, 503);
});
