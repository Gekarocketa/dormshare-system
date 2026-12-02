/**
 * Testy integracyjne panelu portierni (WF-08 – WF-11).
 */
const { request, app, prisma, resetDb, authHeader, resourceId, userId } = require('../helpers');

let porter;
let student214;

beforeEach(async () => {
  await resetDb();
  porter = await authHeader('portier@dorm.pl');
  student214 = await authHeader('student214@dorm.pl');
});

afterAll(() => prisma.$disconnect());

const dashboard = () => request(app).get('/api/porter/dashboard').set(porter);
const borrow = (resourceIdValue, userIdValue) =>
  request(app)
    .post('/api/porter/loans/borrow')
    .set(porter)
    .send({ resourceId: resourceIdValue, userId: userIdValue });

describe('WF-08 Katalog wspólnego wyposażenia ze statusem', () => {
  test('[TC-P-01] panel portierni zwraca sprzęt z aktualnym statusem i wypożyczającym', async () => {
    const res = await dashboard();
    expect(res.status).toBe(200);

    const items = Object.fromEntries(res.body.equipment.map((e) => [e.name, e]));
    expect(items['Odkurzacz #1']).toMatchObject({ status: 'AVAILABLE', activeLoan: null });
    expect(items['Odkurzacz #2']).toMatchObject({
      status: 'BORROWED',
      activeLoan: { user: { room_number: '408' } },
    });
    expect(items['Żelazko #1'].activeLoan.user.room_number).toBe('214');
    expect(res.body.students.map((s) => s.room_number)).toEqual(['105', '214', '312', '408']);
    expect(res.body.porter).toMatchObject({ role: 'PORTER' });
  });

  test('[TC-P-02] mieszkaniec widzi katalog sprzętu (bez danych kontaktowych innych osób)', async () => {
    const res = await request(app).get('/api/laundry/slots').set(student214);
    expect(res.body.equipment).toHaveLength(4);
    const borrowed = res.body.equipment.find((e) => e.name === 'Odkurzacz #2');
    expect(borrowed.status).toBe('BORROWED');
    expect(borrowed.activeLoan.user).not.toHaveProperty('email');
    expect(borrowed.activeLoan.user).not.toHaveProperty('phone');
  });
});

describe('WF-09 Wydanie sprzętu na pokój i rejestracja zwrotu', () => {
  test('[TC-P-03] wydanie sprzętu mieszkańcowi → 201, termin zwrotu = wydanie + 3 h, portier z tokenu', async () => {
    const odkurzacz1 = await resourceId('Odkurzacz #1');
    const res = await borrow(odkurzacz1, await userId('student105@dorm.pl'));

    expect(res.status).toBe(201);
    expect(res.body.message).toBe('Wydano: Odkurzacz #1 → Pokój 105');
    const loan = res.body.loan;
    expect(new Date(loan.due_at) - new Date(loan.borrowed_at)).toBe(3 * 60 * 60 * 1000);
    expect(loan.porter_id).toBe(await userId('portier@dorm.pl'));

    const resource = await prisma.resource.findUnique({ where: { id: odkurzacz1 } });
    expect(resource.status).toBe('BORROWED');
  });

  test('[TC-P-04] sprzętu już wypożyczonego nie można wydać ponownie → 422', async () => {
    const res = await borrow(await resourceId('Żelazko #1'), await userId('student105@dorm.pl'));
    expect(res.status).toBe(422);
  });

  test('[TC-P-05] dwa równoczesne wydania tego samego sprzętu → tylko jedno udane', async () => {
    const odkurzacz1 = await resourceId('Odkurzacz #1');
    const [a, b] = await Promise.all([
      borrow(odkurzacz1, await userId('student105@dorm.pl')),
      borrow(odkurzacz1, await userId('student312@dorm.pl')),
    ]);
    expect([a.status, b.status].filter((s) => s === 201)).toHaveLength(1);
    const active = await prisma.equipmentLoan.count({
      where: { resource_id: odkurzacz1, status: { in: ['ACTIVE', 'OVERDUE'] } },
    });
    expect(active).toBe(1);
  });

  test('[TC-P-06] walidacja: brak danych → 400, portier jako odbiorca / pralka jako sprzęt → 404', async () => {
    const odkurzacz1 = await resourceId('Odkurzacz #1');
    expect((await borrow(odkurzacz1, undefined)).status).toBe(400);
    expect((await borrow(odkurzacz1, await userId('portier@dorm.pl'))).status).toBe(404);
    expect((await borrow(await resourceId('Pralka #1'), await userId('student105@dorm.pl'))).status).toBe(404);
  });

  test('[TC-P-07] rejestracja zwrotu → sprzęt znów dostępny, wypożyczenie RETURNED z datą zwrotu', async () => {
    const loan = await prisma.equipmentLoan.findFirst({ where: { status: 'ACTIVE' } });
    const res = await request(app).post(`/api/porter/loans/${loan.id}/return`).set(porter);

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Odebrano zwrot: Żelazko #1 (Pokój 214)');
    expect(res.body.loan.status).toBe('RETURNED');
    expect(res.body.loan.returned_at).toBeTruthy();
    const resource = await prisma.resource.findUnique({ where: { id: loan.resource_id } });
    expect(resource.status).toBe('AVAILABLE');
  });

  test('[TC-P-08] zwrot przetrzymanego sprzętu działa tak samo', async () => {
    const overdue = await prisma.equipmentLoan.findFirst({ where: { status: 'OVERDUE' } });
    const res = await request(app).post(`/api/porter/loans/${overdue.id}/return`).set(porter);
    expect(res.status).toBe(200);
  });

  test('[TC-P-09] ponowny zwrot → 400, nieistniejące wypożyczenie → 404', async () => {
    const loan = await prisma.equipmentLoan.findFirst({ where: { status: 'ACTIVE' } });
    await request(app).post(`/api/porter/loans/${loan.id}/return`).set(porter);
    expect((await request(app).post(`/api/porter/loans/${loan.id}/return`).set(porter)).status).toBe(400);
    expect((await request(app).post('/api/porter/loans/999999/return').set(porter)).status).toBe(404);
  });

  test('[TC-P-10] „Cofnij” po wydaniu usuwa wypożyczenie i zwalnia sprzęt', async () => {
    const odkurzacz1 = await resourceId('Odkurzacz #1');
    const created = await borrow(odkurzacz1, await userId('student105@dorm.pl'));
    const res = await request(app).post(`/api/porter/loans/${created.body.loan.id}/undo`).set(porter);

    expect(res.status).toBe(200);
    expect(await prisma.equipmentLoan.findUnique({ where: { id: created.body.loan.id } })).toBeNull();
    expect((await prisma.resource.findUnique({ where: { id: odkurzacz1 } })).status).toBe('AVAILABLE');
  });

  test('[TC-P-11] „Cofnij” po zwrocie przywraca wypożyczenie', async () => {
    const loan = await prisma.equipmentLoan.findFirst({ where: { status: 'ACTIVE' } });
    await request(app).post(`/api/porter/loans/${loan.id}/return`).set(porter);
    const res = await request(app).post(`/api/porter/loans/${loan.id}/reopen`).set(porter);

    expect(res.status).toBe(200);
    expect(res.body.loan).toMatchObject({ status: 'ACTIVE', returned_at: null });
    expect((await prisma.resource.findUnique({ where: { id: loan.resource_id } })).status).toBe('BORROWED');
  });

  test('[TC-P-12] „Cofnij” działa tylko przez 60 s od operacji → potem 422', async () => {
    const odkurzacz1 = await resourceId('Odkurzacz #1');
    const created = await borrow(odkurzacz1, await userId('student105@dorm.pl'));
    await prisma.equipmentLoan.update({
      where: { id: created.body.loan.id },
      data: { borrowed_at: new Date(Date.now() - 2 * 60 * 1000) },
    });
    const res = await request(app).post(`/api/porter/loans/${created.body.loan.id}/undo`).set(porter);
    expect(res.status).toBe(422);
  });
});

describe('WF-10 Zmiana stanu technicznego zasobu', () => {
  test('[TC-P-13] przełączenie pralki: AVAILABLE ↔ MAINTENANCE', async () => {
    const pralka2 = await resourceId('Pralka #2');
    const off = await request(app)
      .patch(`/api/porter/resources/${pralka2}/status`)
      .set(porter)
      .send({ status: 'MAINTENANCE' });
    expect(off.status).toBe(200);
    expect(off.body.message).toBe('Pralka #2: zmieniono status na „W naprawie”');

    const on = await request(app).patch(`/api/porter/resources/${pralka2}/status`).set(porter).send({});
    expect(on.body.resource.status).toBe('AVAILABLE'); // bez podanego statusu → przełączenie
  });

  test('[TC-P-14] niedozwolony status → 400; wypożyczony sprzęt nie może trafić do naprawy → 422', async () => {
    const pralka2 = await resourceId('Pralka #2');
    const bad = await request(app)
      .patch(`/api/porter/resources/${pralka2}/status`)
      .set(porter)
      .send({ status: 'BORROWED' });
    expect(bad.status).toBe(400);

    const zelazko = await resourceId('Żelazko #1');
    const busy = await request(app)
      .patch(`/api/porter/resources/${zelazko}/status`)
      .set(porter)
      .send({ status: 'MAINTENANCE' });
    expect(busy.status).toBe(422);
  });

  test('[TC-P-15] sprzęt w naprawie nie może zostać wydany → 422', async () => {
    const blacha = await resourceId('Blacha do pieczenia #1');
    await request(app).patch(`/api/porter/resources/${blacha}/status`).set(porter).send({ status: 'MAINTENANCE' });
    const res = await borrow(blacha, await userId('student105@dorm.pl'));
    expect(res.status).toBe(422);
    expect(res.body.message).toBe('Sprzęt jest w naprawie i nie może zostać wydany.');
  });
});

describe('WF-11 Alert przetrzymania sprzętu dłużej niż 3 godziny', () => {
  test('[TC-P-16] wypożyczenie po terminie trafia do listy alertów z czasem opóźnienia', async () => {
    const res = await dashboard();
    expect(res.body.overdueLoans).toHaveLength(1);
    const alert = res.body.overdueLoans[0];
    expect(alert).toMatchObject({
      resource: { name: 'Odkurzacz #2' },
      user: { room_number: '408', phone: '+48 791 440 408' },
      isOverdue: true,
    });
    expect(alert.delayMinutes).toBeGreaterThanOrEqual(44);
    expect(alert.delayMinutes).toBeLessThanOrEqual(46);
  });

  test('[TC-P-17] wypożyczenie staje się przetrzymane automatycznie po upływie terminu', async () => {
    const loan = await prisma.equipmentLoan.findFirst({ where: { status: 'ACTIVE' } });
    await prisma.equipmentLoan.update({
      where: { id: loan.id },
      data: { due_at: new Date(Date.now() - 60 * 1000) },
    });

    const res = await dashboard();
    expect(res.body.overdueLoans.map((l) => l.resource.name)).toEqual(
      expect.arrayContaining(['Odkurzacz #2', 'Żelazko #1'])
    );
    expect((await prisma.equipmentLoan.findUnique({ where: { id: loan.id } })).status).toBe('OVERDUE');
  });

  test('[TC-P-18] po zwrocie alert znika', async () => {
    const overdue = await prisma.equipmentLoan.findFirst({ where: { status: 'OVERDUE' } });
    await request(app).post(`/api/porter/loans/${overdue.id}/return`).set(porter);
    expect((await dashboard()).body.overdueLoans).toHaveLength(0);
  });
});
