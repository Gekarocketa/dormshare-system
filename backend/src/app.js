const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');

const prisma = require('./db');
const authRoutes = require('./routes/authRoutes');
const laundryRoutes = require('./routes/laundryRoutes');
const porterRoutes = require('./routes/porterRoutes');

/**
 * Aplikacja Express (bez nasłuchiwania na porcie) — używana przez serwer (index.js) oraz testy (Supertest).
 */
const app = express();

// Zbudowany frontend (Vite → frontend/dist). W obrazie Dockera kopiowany do backend/public.
const STATIC_DIR = path.resolve(
  process.env.STATIC_DIR || path.join(__dirname, '..', '..', 'frontend', 'dist')
);

if (process.env.CORS_ORIGIN) {
  app.use(cors({ origin: process.env.CORS_ORIGIN.split(',').map((o) => o.trim()) }));
} else {
  app.use(cors());
}
app.use(express.json());

// Główny punkt kontrolny (healthcheck) — sprawdza również połączenie z bazą danych
app.get('/api/health', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', database: 'ok', service: 'DormShare API', timestamp: new Date().toISOString() });
  } catch {
    res.status(503).json({ status: 'error', database: 'unavailable' });
  }
});

// Trasy modułów
app.use('/api/auth', authRoutes);
app.use('/api/laundry', laundryRoutes);
app.use('/api/porter', porterRoutes);

// Nieznane trasy API → 404 w formacie JSON
app.use('/api', (req, res) => {
  res.status(404).json({ message: 'Nie znaleziono zasobu API.' });
});

// Monolit: ten sam serwer udostępnia zbudowany frontend (SPA)
if (fs.existsSync(path.join(STATIC_DIR, 'index.html'))) {
  app.use(express.static(STATIC_DIR, { index: false, maxAge: '1h' }));
  app.get('*', (req, res) => {
    res.sendFile(path.join(STATIC_DIR, 'index.html'));
  });
  if (process.env.NODE_ENV !== 'test') {
    console.log(`[DormShare Backend] Frontend serwowany z: ${STATIC_DIR}`);
  }
} else if (process.env.NODE_ENV !== 'test') {
  console.warn(
    `[DormShare Backend] Nie znaleziono zbudowanego frontendu w ${STATIC_DIR} — działa tylko REST API. Uruchom "npm run build" w katalogu frontend.`
  );
}

// Globalna obsługa nieprzechwyconych błędów
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Nieprawidłowy format danych (JSON).' });
  }
  console.error('[DormShare Backend] Nieobsłużony błąd:', err);
  return res.status(500).json({ message: 'Wystąpił nieoczekiwany błąd serwera.' });
});

module.exports = app;
