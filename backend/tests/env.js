/**
 * Zmienne środowiskowe dla testów — ustawiane PRZED załadowaniem aplikacji.
 * Testy zawsze korzystają z osobnej bazy (domyślnie "dormshare_test"), nigdy z bazy roboczej.
 */
process.env.NODE_ENV = 'test';
process.env.TZ = process.env.TZ || 'Europe/Warsaw';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret';
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5432/dormshare_test?schema=public';
