/**
 * Przygotowanie bazy testowej przed uruchomieniem wszystkich testów:
 * tworzy bazę (jeśli nie istnieje) i odtwarza schemat z prisma/schema.prisma.
 */
const { execSync } = require('child_process');
const path = require('path');

module.exports = async () => {
  require('./env');
  const url = process.env.DATABASE_URL;
  const dbName = new URL(url).pathname.replace('/', '');

  if (!/test/i.test(dbName)) {
    throw new Error(
      `Odmowa uruchomienia testów na bazie "${dbName}" — nazwa bazy testowej musi zawierać "test" (TEST_DATABASE_URL).`
    );
  }

  if (process.env.SKIP_DB_PUSH === '1') return;

  execSync('npx prisma db push --force-reset --skip-generate --accept-data-loss', {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'pipe',
  });
};
