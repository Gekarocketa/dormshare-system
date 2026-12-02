/**
 * Testy jednostkowe reguł czasowych (backend/src/utils/time.js).
 * Nie wymagają bazy danych.
 */
const {
  TIME_SLOTS,
  getWeekRange,
  getSlotBounds,
  decorateLoan,
  getTodayDateString,
} = require('../../src/utils/time');

const HOUR = 60 * 60 * 1000;

afterAll(async () => {
  await require('../../src/db').$disconnect();
});

describe('Sloty pralni (WF-03)', () => {
  test('[TC-U-01] dzień ma 4 sloty po 2 godziny w godz. 14:00–22:00', () => {
    expect(TIME_SLOTS).toEqual(['14:00 - 16:00', '16:00 - 18:00', '18:00 - 20:00', '20:00 - 22:00']);
    TIME_SLOTS.forEach((slot) => {
      const { start, end } = getSlotBounds('2026-12-03', slot);
      expect(end.getTime() - start.getTime()).toBe(2 * HOUR);
    });
  });

  test('[TC-U-02] getSlotBounds zwraca początek i koniec w czasie lokalnym', () => {
    const { start, end } = getSlotBounds('2026-12-03', '18:00 - 20:00');
    expect(start.getHours()).toBe(18);
    expect(end.getHours()).toBe(20);
    expect(start.getDate()).toBe(3);
  });

  test('[TC-U-03] getTodayDateString zwraca datę w formacie YYYY-MM-DD', () => {
    expect(getTodayDateString(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('Tydzień kalendarzowy do limitu rezerwacji (WF-06)', () => {
  test.each([
    ['2026-11-30', '2026-11-30', '2026-12-06'], // poniedziałek
    ['2026-12-02', '2026-11-30', '2026-12-06'], // środa
    ['2026-12-06', '2026-11-30', '2026-12-06'], // niedziela należy do tego samego tygodnia
    ['2026-12-07', '2026-12-07', '2026-12-13'], // kolejny poniedziałek → nowy tydzień
    ['2026-12-31', '2026-12-28', '2027-01-03'], // przełom roku
  ])('[TC-U-04] %s → tydzień %s … %s', (date, weekStart, weekEnd) => {
    expect(getWeekRange(date)).toEqual({ weekStart, weekEnd });
  });
});

describe('Status wypożyczenia i przetrzymanie > 3 h (WF-11)', () => {
  const now = Date.UTC(2026, 11, 2, 15, 0, 0);

  test('[TC-U-05] wypożyczenie w terminie nie jest przetrzymane', () => {
    const loan = decorateLoan({ status: 'ACTIVE', due_at: new Date(now + HOUR) }, now);
    expect(loan).toMatchObject({ status: 'ACTIVE', isOverdue: false, delayMinutes: 0 });
  });

  test('[TC-U-06] po terminie zwrotu → OVERDUE z liczbą minut opóźnienia', () => {
    const loan = decorateLoan({ status: 'ACTIVE', due_at: new Date(now - 45 * 60 * 1000) }, now);
    expect(loan).toMatchObject({ status: 'OVERDUE', isOverdue: true, delayMinutes: 45 });
  });

  test('[TC-U-07] zwrócony sprzęt nigdy nie jest oznaczany jako przetrzymany', () => {
    const loan = decorateLoan({ status: 'RETURNED', due_at: new Date(now - 5 * HOUR) }, now);
    expect(loan).toMatchObject({ status: 'RETURNED', isOverdue: false, delayMinutes: 0 });
  });

  test('[TC-U-08] brak wypożyczenia → null', () => {
    expect(decorateLoan(null)).toBeNull();
  });
});
