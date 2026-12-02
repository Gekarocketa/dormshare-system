const prisma = require('../db');

const TIME_SLOTS = ['14:00 - 16:00', '16:00 - 18:00', '18:00 - 20:00', '20:00 - 22:00'];
const LOAN_DURATION_HOURS = 3;

/** Data "YYYY-MM-DD" w strefie czasowej serwera (TZ, domyślnie Europe/Warsaw w Dockerze). */
function getTodayDateString(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatUtcDateString(date) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Oblicza początek (poniedziałek) i koniec (niedziela) tygodnia kalendarzowego
 * dla podanej daty w formacie "YYYY-MM-DD".
 */
function getWeekRange(dateString) {
  const [year, month, day] = dateString.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1, day));
  const dayOfWeek = target.getUTCDay(); // 0 = niedziela, 1 = poniedziałek, ...
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;

  const monday = new Date(target);
  monday.setUTCDate(target.getUTCDate() + diffToMonday);

  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);

  return {
    weekStart: formatUtcDateString(monday),
    weekEnd: formatUtcDateString(sunday),
  };
}

/** Początek i koniec slotu jako obiekty Date (czas lokalny serwera). */
function getSlotBounds(dateString, timeSlot) {
  const [startTime, endTime] = timeSlot.split(' - ').map((t) => t.trim());
  return {
    start: new Date(`${dateString}T${startTime}:00`),
    end: new Date(`${dateString}T${endTime}:00`),
  };
}

/**
 * Zamyka rezerwacje, których termin już minął (ACTIVE → COMPLETED),
 * aby nie blokowały limitu tygodniowego i trafiały do historii mieszkańca.
 */
async function completePastBookings() {
  const now = new Date();
  const today = getTodayDateString(now);

  await prisma.laundryBooking.updateMany({
    where: { status: 'ACTIVE', booking_date: { lt: today } },
    data: { status: 'COMPLETED' },
  });

  const endedTodaySlots = TIME_SLOTS.filter(
    (slot) => getSlotBounds(today, slot).end.getTime() <= now.getTime()
  );
  if (endedTodaySlots.length > 0) {
    await prisma.laundryBooking.updateMany({
      where: { status: 'ACTIVE', booking_date: today, time_slot: { in: endedTodaySlots } },
      data: { status: 'COMPLETED' },
    });
  }
}

/** Oznacza wypożyczenia po terminie (due_at < teraz) jako OVERDUE (WF-11). */
async function syncOverdueLoans() {
  await prisma.equipmentLoan.updateMany({
    where: { status: 'ACTIVE', due_at: { lt: new Date() } },
    data: { status: 'OVERDUE' },
  });
}

/** Dodaje do wypożyczenia pola isOverdue i delayMinutes wyliczane względem aktualnego czasu. */
function decorateLoan(loan, nowMs = Date.now()) {
  if (!loan) return null;
  const dueMs = new Date(loan.due_at).getTime();
  const isReturned = loan.status === 'RETURNED';
  const isOverdue = !isReturned && (dueMs < nowMs || loan.status === 'OVERDUE');
  return {
    ...loan,
    status: isReturned ? 'RETURNED' : isOverdue ? 'OVERDUE' : 'ACTIVE',
    isOverdue,
    delayMinutes: isOverdue ? Math.max(1, Math.round((nowMs - dueMs) / 60000)) : 0,
  };
}

module.exports = {
  TIME_SLOTS,
  LOAN_DURATION_HOURS,
  getTodayDateString,
  getWeekRange,
  getSlotBounds,
  completePastBookings,
  syncOverdueLoans,
  decorateLoan,
};
