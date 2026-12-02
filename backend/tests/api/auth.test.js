/**
 * Testy integracyjne: uwierzytelnianie i role (WF-01, WF-02).
 * Prawdziwy serwer Express + baza PostgreSQL (dormshare_test).
 */
const { request, app, prisma, resetDb, authHeader } = require('../helpers');

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

describe('WF-01 Logowanie i wylogowanie', () => {
  test('[TC-A-01] poprawne dane → 200, token JWT i dane użytkownika bez hasła', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'student214@dorm.pl', password: 'demo123' });

    expect(res.status).toBe(200);
    expect(res.body.token).toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/);
    expect(res.body.user).toMatchObject({
      email: 'student214@dorm.pl',
      room_number: '214',
      role: 'STUDENT',
    });
    expect(res.body.user).not.toHaveProperty('password_hash');
  });

  test('[TC-A-02] e-mail jest nieczuły na wielkość liter i spacje', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: '  Student214@DORM.pl ', password: 'demo123' });
    expect(res.status).toBe(200);
  });

  test('[TC-A-03] błędne hasło → 401 z komunikatem', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'student214@dorm.pl', password: 'zlehaslo' });
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Nieprawidłowy e-mail lub hasło.');
  });

  test('[TC-A-04] nieistniejące konto → 401 (ten sam komunikat, bez ujawniania kont)', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nikt@dorm.pl', password: 'demo123' });
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Nieprawidłowy e-mail lub hasło.');
  });

  test.each([
    [{}, 'Podaj adres e-mail i hasło.'],
    [{ email: 'student214@dorm.pl' }, 'Podaj adres e-mail i hasło.'],
    [{ email: 'to-nie-email', password: 'demo123' }, 'Niepoprawny format adresu e-mail.'],
  ])('[TC-A-05] niekompletne dane %j → 400', async (body, message) => {
    const res = await request(app).post('/api/auth/login').send(body);
    expect(res.status).toBe(400);
    expect(res.body.message).toBe(message);
  });

  test('[TC-A-06] hasła są przechowywane jako skrót bcrypt, nie jawnym tekstem', async () => {
    const user = await prisma.user.findUnique({ where: { email: 'student214@dorm.pl' } });
    expect(user.password_hash).toMatch(/^\$2[aby]\$10\$/);
    expect(user.password_hash).not.toContain('demo123');
  });

  test('[TC-A-07] GET /api/auth/me z tokenem zwraca zalogowanego użytkownika', async () => {
    const res = await request(app).get('/api/auth/me').set(await authHeader('portier@dorm.pl'));
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email: 'portier@dorm.pl', role: 'PORTER' });
  });

  test.each([
    ['brak nagłówka', undefined],
    ['zły schemat', 'Token abc'],
    ['sfałszowany token', 'Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOjF9.zly-podpis'],
  ])('[TC-A-08] %s → 401', async (_name, header) => {
    const req = request(app).get('/api/auth/me');
    if (header) req.set('Authorization', header);
    const res = await req;
    expect(res.status).toBe(401);
  });

  test('[TC-A-09] token usuniętego konta przestaje działać → 401', async () => {
    const headers = await authHeader('student312@dorm.pl');
    await prisma.user.delete({ where: { email: 'student312@dorm.pl' } });
    const res = await request(app).get('/api/laundry/slots').set(headers);
    expect(res.status).toBe(401);
  });
});

describe('WF-02 Uprawnienia na podstawie roli', () => {
  test('[TC-A-10] mieszkaniec nie ma dostępu do panelu portierni → 403', async () => {
    const headers = await authHeader('student214@dorm.pl');
    for (const [method, url] of [
      ['get', '/api/porter/dashboard'],
      ['post', '/api/porter/loans/borrow'],
      ['post', '/api/porter/loans/1/return'],
      ['patch', '/api/porter/resources/1/status'],
    ]) {
      const res = await request(app)[method](url).set(headers).send({});
      expect(res.status).toBe(403);
    }
  });

  test('[TC-A-11] nagłówek x-user-role nie pozwala podszyć się pod portiera', async () => {
    const headers = await authHeader('student214@dorm.pl');
    const res = await request(app)
      .get('/api/porter/dashboard')
      .set({ ...headers, 'x-user-role': 'PORTER' });
    expect(res.status).toBe(403);
  });

  test('[TC-A-12] portier nie może rezerwować ani anulować rezerwacji pralni → 403', async () => {
    const headers = await authHeader('portier@dorm.pl');
    expect((await request(app).post('/api/laundry/bookings').set(headers).send({})).status).toBe(403);
    expect((await request(app).delete('/api/laundry/bookings/1').set(headers)).status).toBe(403);
  });

  test('[TC-A-13] bez logowania żadna trasa danych nie jest dostępna → 401', async () => {
    for (const url of ['/api/laundry/slots', '/api/porter/dashboard']) {
      expect((await request(app).get(url)).status).toBe(401);
    }
  });
});

describe('Obsługa błędów i healthcheck', () => {
  test('[TC-A-14] GET /api/health sprawdza połączenie z bazą', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', database: 'ok' });
  });

  test('[TC-A-15] nieprawidłowy JSON → 400, nieznana trasa API → 404', async () => {
    const bad = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{zly json');
    expect(bad.status).toBe(400);
    expect((await request(app).get('/api/nie-istnieje')).status).toBe(404);
  });
});
