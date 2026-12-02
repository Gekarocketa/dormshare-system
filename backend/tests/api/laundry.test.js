/**
 * Testy integracyjne modułu pralni (WF-03 – WF-07, WF-10, WF-12).
 * Daty rezerwacji są wyliczane względem dnia uruchomienia testów, aby wyniki były powtarzalne.
 */
const {
  request,
  app,
  prisma,
  resetDb,
  authHeader,
  daysFromToday,
  mondayInWeeks,
  addDays,
  toDateString,
  resourceId,
  userId,
} = require('../helpers');

let student214;
let student105;
let porter;
let pralka1;
let pralka2;
let pralka3;

beforeEach(async () => {
  await resetDb();
  student214 = await authHeader('student214@dorm.pl');
  student105 = await authHeader('student105@dorm.pl');
  porter = await authHeader('portier@dorm.pl');
  pralka1 = await resourceId('Pralka #1');
  pralka2 = await resourceId('Pralka #2');
  pralka3 = await resourceId('Pralka #3');
});

afterAll(() => prisma.$disconnect());

const book = (headers, resourceId, bookingDate, timeSlot) =>
  request(app).post('/api/laundry/bookings').set(headers).send({ resourceId, bookingDate, timeSlot });

const slots = (headers, date) =>
  request(app).get(`/api/laundry/slots${date ? `?date=${date}` : ''}`).set(headers);

describe('WF-03 Grafik dostępności pralek', () => {
  test('[TC-L-01] grafik na wybrany dzień: 3 pralki, 4 sloty, brak zajętych terminów w danych startowych', async () => {
    const date = daysFromToday(1);
    const res = await slots(student214, date);

    expect(res.status).toBe(200);
    expect(res.body.date).toBe(date);
    expect(res.body.timeSlots).toHaveLength(4);
    expect(res.body.washingMachines.map((m) => [m.name, m.status])).toEqual([
      ['Pralka #1', 'AVAILABLE'],
      ['Pralka #2', 'AVAILABLE'],
      ['Pralka #3', 'MAINTENANCE'],
    ]);
    expect(res.body.bookings).toEqual([]);
    expect(res.body.currentUser).toMatchObject({ room_number: '214', role: 'STUDENT' });
    expect(res.body.weeklyLimit).toBe(2);
  });

  test('[TC-L-02] nieprawidłowa data w zapytaniu → grafik na dziś', async () => {
    const res = await slots(student214, 'jutro');
    expect(res.status).toBe(200);
    expect(res.body.date).toBe(daysFromToday(0));
  });

  test('[TC-L-03] rezerwacja innego mieszkańca jest widoczna w grafiku jako zajęta', async () => {
    const date = daysFromToday(2);
    await book(student105, pralka1, date, '18:00 - 20:00');

    const res = await slots(student214, date);
    expect(res.body.bookings).toHaveLength(1);
    expect(res.body.bookings[0]).toMatchObject({
      resource_id: pralka1,
      time_slot: '18:00 - 20:00',
      user: { room_number: '105' },
    });
  });
});

describe('WF-04 Rezerwacja wolnego slotu', () => {
  test('[TC-L-04] mieszkaniec rezerwuje wolny slot → 201 i zapis w bazie', async () => {
    const date = daysFromToday(1);
    const res = await book(student214, pralka1, date, '18:00 - 20:00');

    expect(res.status).toBe(201);
    expect(res.body.booking).toMatchObject({
      resource_id: pralka1,
      booking_date: date,
      time_slot: '18:00 - 20:00',
      status: 'ACTIVE',
      user: { room_number: '214' },
    });
    const saved = await prisma.laundryBooking.findUnique({ where: { id: res.body.booking.id } });
    expect(saved.user_id).toBe(await userId('student214@dorm.pl'));
  });

  test('[TC-L-05] rezerwacja zawsze trafia na zalogowanego użytkownika (pole userId jest ignorowane)', async () => {
    const res = await request(app)
      .post('/api/laundry/bookings')
      .set(student214)
      .send({
        resourceId: pralka2,
        bookingDate: daysFromToday(1),
        timeSlot: '14:00 - 16:00',
        userId: await userId('student105@dorm.pl'),
      });
    expect(res.status).toBe(201);
    expect(res.body.booking.user.room_number).toBe('214');
  });

  test.each([
    [{ bookingDate: '2026-01-01', timeSlot: '14:00 - 16:00' }, 400, 'brak pralki'],
    [{ resource: true, bookingDate: 'jutro', timeSlot: '14:00 - 16:00' }, 400, 'zły format daty'],
    [{ resource: true, timeSlot: '10:00 - 12:00' }, 400, 'slot spoza grafiku'],
  ])('[TC-L-06] walidacja danych: %j → %i (%s)', async (input, status) => {
    const body = {
      resourceId: input.resource ? pralka1 : undefined,
      bookingDate: input.bookingDate || daysFromToday(1),
      timeSlot: input.timeSlot,
    };
    const res = await request(app).post('/api/laundry/bookings').set(student214).send(body);
    expect(res.status).toBe(status);
  });

  test('[TC-L-07] nie można zarezerwować terminu w przeszłości → 422', async () => {
    const res = await book(student214, pralka1, daysFromToday(-1), '18:00 - 20:00');
    expect(res.status).toBe(422);
    expect(res.body.message).toBe('Nie można dokonać rezerwacji na termin wsteczny');
  });

  test('[TC-L-08] nieistniejąca pralka lub zasób niebędący pralką → 404', async () => {
    const odkurzacz = await resourceId('Odkurzacz #1');
    expect((await book(student214, 99999, daysFromToday(1), '14:00 - 16:00')).status).toBe(404);
    expect((await book(student214, odkurzacz, daysFromToday(1), '14:00 - 16:00')).status).toBe(404);
  });
});

describe('WF-05 Blokada zajętych i niedostępnych terminów', () => {
  test('[TC-L-09] slot zajęty przez innego mieszkańca → 409', async () => {
    const date = daysFromToday(1);
    expect((await book(student105, pralka2, date, '20:00 - 22:00')).status).toBe(201);

    const res = await book(student214, pralka2, date, '20:00 - 22:00');
    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Wybrany termin został właśnie zajęty przez innego mieszkańca');
  });

  test('[TC-L-10] dwie równoczesne próby rezerwacji tego samego slotu → dokładnie jedna udana', async () => {
    const date = daysFromToday(3);
    const results = await Promise.all([
      book(student214, pralka1, date, '16:00 - 18:00'),
      book(student105, pralka1, date, '16:00 - 18:00'),
    ]);
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 409]);
    const count = await prisma.laundryBooking.count({
      where: { resource_id: pralka1, booking_date: date, time_slot: '16:00 - 18:00', status: 'ACTIVE' },
    });
    expect(count).toBe(1);
  });

  test('[TC-L-11] pralka w naprawie nie może zostać zarezerwowana → 422', async () => {
    const res = await book(student214, pralka3, daysFromToday(1), '14:00 - 16:00');
    expect(res.status).toBe(422);
    expect(res.body.message).toBe('Wybrana pralka jest w naprawie');
  });

  test('[TC-L-12] slot zwolniony przez anulowanie można zarezerwować ponownie', async () => {
    const date = daysFromToday(2);
    const first = await book(student105, pralka1, date, '14:00 - 16:00');
    await request(app).delete(`/api/laundry/bookings/${first.body.booking.id}`).set(student105);
    expect((await book(student214, pralka1, date, '14:00 - 16:00')).status).toBe(201);
  });
});

describe('WF-06 Limit 2 aktywnych rezerwacji w tygodniu kalendarzowym', () => {
  test('[TC-L-13] trzecia rezerwacja w tym samym tygodniu → 422', async () => {
    const monday = mondayInWeeks(1);
    expect((await book(student214, pralka1, toDateString(monday), '14:00 - 16:00')).status).toBe(201);
    expect((await book(student214, pralka1, toDateString(addDays(monday, 2)), '14:00 - 16:00')).status).toBe(201);

    const third = await book(student214, pralka2, toDateString(addDays(monday, 6)), '20:00 - 22:00');
    expect(third.status).toBe(422);
    expect(third.body.message).toBe('Przekroczono limit 2 rezerwacji w tygodniu');
  });

  test('[TC-L-14] limit liczy się osobno dla każdego tygodnia', async () => {
    const monday = mondayInWeeks(1);
    await book(student214, pralka1, toDateString(monday), '14:00 - 16:00');
    await book(student214, pralka1, toDateString(addDays(monday, 1)), '14:00 - 16:00');

    const nextWeek = await book(student214, pralka1, toDateString(addDays(monday, 7)), '14:00 - 16:00');
    expect(nextWeek.status).toBe(201);
  });

  test('[TC-L-15] limit jest indywidualny — inny mieszkaniec może rezerwować', async () => {
    const monday = mondayInWeeks(1);
    await book(student214, pralka1, toDateString(monday), '14:00 - 16:00');
    await book(student214, pralka1, toDateString(monday), '16:00 - 18:00');
    expect((await book(student105, pralka2, toDateString(monday), '14:00 - 16:00')).status).toBe(201);
  });

  test('[TC-L-16] anulowane i zakończone rezerwacje nie wliczają się do limitu', async () => {
    const monday = mondayInWeeks(1);
    const a = await book(student214, pralka1, toDateString(monday), '14:00 - 16:00');
    await book(student214, pralka1, toDateString(monday), '16:00 - 18:00');
    await request(app).delete(`/api/laundry/bookings/${a.body.booking.id}`).set(student214);

    expect((await book(student214, pralka2, toDateString(monday), '18:00 - 20:00')).status).toBe(201);
  });

  test('[TC-L-17] licznik userActiveBookingsCount w grafiku pokazuje rezerwacje bieżącego tygodnia', async () => {
    const res0 = await slots(student214);
    expect(res0.body.userActiveBookingsCount).toBe(0);

    // Rezerwacja na najbliższy dzień w bieżącym tygodniu (jeśli dziś niedziela — test pomija sprawdzenie)
    const today = new Date();
    if (today.getDay() !== 0) {
      await book(student214, pralka1, daysFromToday(1), '20:00 - 22:00');
      const res1 = await slots(student214);
      expect(res1.body.userActiveBookingsCount).toBe(1);
    }
  });
});

describe('WF-07 Anulowanie rezerwacji najpóźniej 30 min przed startem', () => {
  test('[TC-L-18] anulowanie własnej rezerwacji z wyprzedzeniem → 200, status CANCELLED', async () => {
    const created = await book(student214, pralka1, daysFromToday(1), '18:00 - 20:00');
    const res = await request(app)
      .delete(`/api/laundry/bookings/${created.body.booking.id}`)
      .set(student214);

    expect(res.status).toBe(200);
    expect(res.body.booking.status).toBe('CANCELLED');
  });

  test('[TC-L-19] mniej niż 30 min przed startem (lub po starcie) → 422', async () => {
    const booking = await prisma.laundryBooking.create({
      data: {
        user_id: await userId('student214@dorm.pl'),
        resource_id: pralka1,
        booking_date: daysFromToday(0),
        time_slot: '14:00 - 16:00',
        status: 'ACTIVE',
      },
    });
    // Ustawiamy start slotu na "za 10 minut" niezależnie od godziny uruchomienia testu
    const soon = new Date(Date.now() + 10 * 60 * 1000);
    const hh = String(soon.getHours()).padStart(2, '0');
    const mm = String(soon.getMinutes()).padStart(2, '0');
    await prisma.laundryBooking.update({
      where: { id: booking.id },
      data: { booking_date: toDateString(soon), time_slot: `${hh}:${mm} - 23:59` },
    });

    const res = await request(app).delete(`/api/laundry/bookings/${booking.id}`).set(student214);
    expect(res.status).toBe(422);
    expect(res.body.message).toBe(
      'Rezerwację można anulować najpóźniej na 30 minut przed jej rozpoczęciem'
    );
  });

  test('[TC-L-20] nie można anulować cudzej rezerwacji → 403', async () => {
    const created = await book(student105, pralka1, daysFromToday(1), '18:00 - 20:00');
    const res = await request(app)
      .delete(`/api/laundry/bookings/${created.body.booking.id}`)
      .set(student214);
    expect(res.status).toBe(403);
  });

  test('[TC-L-21] ponowne anulowanie → 400, nieistniejąca rezerwacja → 404, zły identyfikator → 400', async () => {
    const created = await book(student214, pralka1, daysFromToday(1), '18:00 - 20:00');
    const url = `/api/laundry/bookings/${created.body.booking.id}`;
    await request(app).delete(url).set(student214);

    expect((await request(app).delete(url).set(student214)).status).toBe(400);
    expect((await request(app).delete('/api/laundry/bookings/999999').set(student214)).status).toBe(404);
    expect((await request(app).delete('/api/laundry/bookings/abc').set(student214)).status).toBe(400);
  });
});

describe('WF-10 Pralka oznaczona jako „W naprawie” jest wyłączona z rezerwacji', () => {
  test('[TC-L-22] portier wyłącza pralkę → rezerwacja 422; po naprawie → 201', async () => {
    const date = daysFromToday(1);
    const off = await request(app)
      .patch(`/api/porter/resources/${pralka1}/status`)
      .set(porter)
      .send({ status: 'MAINTENANCE' });
    expect(off.status).toBe(200);
    expect((await book(student214, pralka1, date, '14:00 - 16:00')).status).toBe(422);

    await request(app).patch(`/api/porter/resources/${pralka1}/status`).set(porter).send({ status: 'AVAILABLE' });
    expect((await book(student214, pralka1, date, '14:00 - 16:00')).status).toBe(201);
  });
});

describe('WF-12 Historia rezerwacji i wypożyczeń mieszkańca', () => {
  test('[TC-L-23] grafik zwraca nadchodzące i zakończone rezerwacje oraz wypożyczenia (aktywne i zwrócone)', async () => {
    const upcoming = await book(student214, pralka2, daysFromToday(1), '20:00 - 22:00');
    const res = await slots(student214);

    const bookings = res.body.userBookings.map((b) => b.status);
    expect(bookings).toContain('ACTIVE');
    expect(bookings).toContain('COMPLETED');
    expect(res.body.userBookings[0].id).toBe(upcoming.body.booking.id); // nadchodzące na początku

    const loans = res.body.userLoans.map((l) => [l.resource.name, l.status]);
    expect(loans).toEqual(
      expect.arrayContaining([
        ['Żelazko #1', 'ACTIVE'],
        ['Blacha do pieczenia #1', 'RETURNED'],
      ])
    );
  });

  test('[TC-L-24] anulowane rezerwacje nie pojawiają się w historii', async () => {
    const created = await book(student214, pralka2, daysFromToday(1), '20:00 - 22:00');
    await request(app).delete(`/api/laundry/bookings/${created.body.booking.id}`).set(student214);
    const res = await slots(student214);
    expect(res.body.userBookings.find((b) => b.id === created.body.booking.id)).toBeUndefined();
  });

  test('[TC-L-25] minione rezerwacje są automatycznie zamykane (ACTIVE → COMPLETED)', async () => {
    const old = await prisma.laundryBooking.create({
      data: {
        user_id: await userId('student214@dorm.pl'),
        resource_id: pralka1,
        booking_date: daysFromToday(-2),
        time_slot: '16:00 - 18:00',
        status: 'ACTIVE',
      },
    });
    await slots(student214);
    const after = await prisma.laundryBooking.findUnique({ where: { id: old.id } });
    expect(after.status).toBe('COMPLETED');
  });

  test('[TC-L-26] mieszkaniec widzi tylko własną historię', async () => {
    const res = await slots(student105);
    expect(res.body.userLoans).toEqual([]);
    expect(res.body.userBookings).toEqual([]);
  });
});
