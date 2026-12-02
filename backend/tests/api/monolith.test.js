/**
 * Test monolitu: ten sam serwer udostępnia REST API i zbudowany frontend (SPA).
 * Używa tymczasowego katalogu z plikiem index.html zamiast prawdziwego builda.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');

let app;
let staticDir;

beforeAll(() => {
  staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dormshare-static-'));
  fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><title>DormShare</title>');
  fs.writeFileSync(path.join(staticDir, 'app.js'), 'console.log("ok")');
  process.env.STATIC_DIR = staticDir;
  jest.isolateModules(() => {
    app = require('../../src/app');
  });
});

afterAll(async () => {
  delete process.env.STATIC_DIR;
  fs.rmSync(staticDir, { recursive: true, force: true });
  await require('../../src/db').$disconnect();
});

test('[TC-M-01] strona główna i dowolna ścieżka SPA zwracają index.html', async () => {
  for (const url of ['/', '/panel/portierni']) {
    const res = await request(app).get(url);
    expect(res.status).toBe(200);
    expect(res.text).toContain('<title>DormShare</title>');
  }
});

test('[TC-M-02] pliki statyczne frontendu są serwowane', async () => {
  const res = await request(app).get('/app.js');
  expect(res.status).toBe(200);
  expect(res.text).toContain('console.log');
});

test('[TC-M-03] trasy /api nie są przechwytywane przez SPA (404 w JSON)', async () => {
  const res = await request(app).get('/api/nie-istnieje');
  expect(res.status).toBe(404);
  expect(res.body).toEqual({ message: 'Nie znaleziono zasobu API.' });
});
