/** Konfiguracja testów backendu (Jest + Supertest). Szczegóły: docs/07-testy.md */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  setupFiles: ['<rootDir>/tests/env.js'],
  globalSetup: '<rootDir>/tests/globalSetup.js',
  testTimeout: 20000,
  verbose: true,
};
