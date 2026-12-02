const prisma = require('../db');
const {
  TIME_SLOTS,
  getTodayDateString,
  getWeekRange,
  getSlotBounds,
  completePastBookings,
  syncOverdueLoans,
  decorateLoan,
} = require('../utils/time');

const WEEKLY_LIMIT = 2;
const CANCEL_MIN_MINUTES_BEFORE_START = 30;

class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

/**
 * GET /api/laundry/slots?date=YYYY-MM-DD
 * Grafik pralek na wybrany dzień + dane zalogowanego mieszkańca (WF-03, WF-12).
 */
async function getLaundrySlots(req, res) {
  try {
    await Promise.all([completePastBookings(), syncOverdueLoans()]);

    const rawDate = typeof req.query.date === 'string' ? req.query.date : '';
    const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : getTodayDateString();
    const { weekStart, weekEnd } = getWeekRange(getTodayDateString());
    const currentUser = req.user;
    const isStudent = currentUser.role === 'STUDENT';

    const [washingMachines, bookings] = await Promise.all([
      prisma.resource.findMany({
        where: { category: 'WASHING_MACHINE' },
        orderBy: { id: 'asc' },
      }),
      prisma.laundryBooking.findMany({
        where: { booking_date: date, status: 'ACTIVE' },
        include: {
          user: { select: { id: true, full_name: true, room_number: true } },
          resource: { select: { id: true, name: true } },
        },
        orderBy: { id: 'asc' },
      }),
    ]);

    // Limit liczony dla bieżącego tygodnia kalendarzowego (WF-06)
    const userActiveBookingsCount = isStudent
      ? await prisma.laundryBooking.count({
          where: {
            user_id: currentUser.id,
            status: 'ACTIVE',
            booking_date: { gte: weekStart, lte: weekEnd },
          },
        })
      : 0;

    // Sekcja "Moje rezerwacje i wypożyczenia": nadchodzące + ostatnie zakończone (WF-12)
    let userBookings = [];
    let userLoans = [];
    if (isStudent) {
      const [upcoming, past, activeLoans, returnedLoans] = await Promise.all([
        prisma.laundryBooking.findMany({
          where: { user_id: currentUser.id, status: 'ACTIVE' },
          include: { resource: { select: { id: true, name: true } } },
          orderBy: [{ booking_date: 'asc' }, { time_slot: 'asc' }],
        }),
        prisma.laundryBooking.findMany({
          where: { user_id: currentUser.id, status: 'COMPLETED' },
          include: { resource: { select: { id: true, name: true } } },
          orderBy: [{ booking_date: 'desc' }, { time_slot: 'desc' }],
          take: 3,
        }),
        prisma.equipmentLoan.findMany({
          where: { user_id: currentUser.id, status: { in: ['ACTIVE', 'OVERDUE'] } },
          include: { resource: { select: { id: true, name: true, description: true } } },
          orderBy: { borrowed_at: 'desc' },
        }),
        prisma.equipmentLoan.findMany({
          where: { user_id: currentUser.id, status: 'RETURNED' },
          include: { resource: { select: { id: true, name: true, description: true } } },
          orderBy: { returned_at: 'desc' },
          take: 3,
        }),
      ]);
      userBookings = [...upcoming, ...past];
      const nowMs = Date.now();
      userLoans = [...activeLoans, ...returnedLoans].map((loan) => decorateLoan(loan, nowMs));
    }

    const equipmentRaw = await prisma.resource.findMany({
      where: { category: 'EQUIPMENT' },
      orderBy: { id: 'asc' },
      include: {
        equipment_loans: {
          where: { status: { in: ['ACTIVE', 'OVERDUE'] } },
          include: { user: { select: { id: true, full_name: true, room_number: true } } },
          orderBy: { borrowed_at: 'desc' },
          take: 1,
        },
      },
    });

    const nowMs = Date.now();
    const equipment = equipmentRaw.map((item) => {
      const rawLoan = item.equipment_loans[0] || null;
      return {
        id: item.id,
        name: item.name,
        category: item.category,
        status: item.status,
        description: item.description,
        activeLoan: rawLoan && item.status === 'BORROWED' ? decorateLoan(rawLoan, nowMs) : null,
      };
    });

    return res.json({
      date,
      timeSlots: TIME_SLOTS,
      currentUser,
      userActiveBookingsCount,
      userBookings,
      userLoans,
      weeklyLimit: WEEKLY_LIMIT,
      washingMachines,
      bookings,
      equipment,
    });
  } catch (error) {
    console.error('Błąd w GET /api/laundry/slots:', error);
    return res.status(500).json({
      message: 'Wystąpił błąd serwera podczas pobierania harmonogramu pralni.',
    });
  }
}

/**
 * POST /api/laundry/bookings
 * Body: { resourceId, bookingDate, timeSlot } — rezerwacja zawsze na zalogowanego mieszkańca (WF-04).
 */
async function createLaundryBooking(req, res) {
  try {
    const { resourceId, bookingDate, timeSlot } = req.body || {};

    if (!resourceId || !bookingDate || !timeSlot) {
      return res.status(400).json({
        message: 'Brakuje wymaganych danych rezerwacji (pralka, data lub przedział godzinowy).',
      });
    }

    const normalizedDate = String(bookingDate);
    const normalizedSlot = String(timeSlot);

    if (!TIME_SLOTS.includes(normalizedSlot)) {
      return res.status(400).json({ message: 'Nieprawidłowy przedział godzinowy' });
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(normalizedDate)) {
      return res.status(400).json({
        message: 'Nieprawidłowy format daty rezerwacji (wymagany YYYY-MM-DD).',
      });
    }

    const { end: slotEnd } = getSlotBounds(normalizedDate, normalizedSlot);
    if (
      normalizedDate < getTodayDateString() ||
      Number.isNaN(slotEnd.getTime()) ||
      slotEnd.getTime() <= Date.now()
    ) {
      return res.status(422).json({ message: 'Nie można dokonać rezerwacji na termin wsteczny' });
    }

    await completePastBookings();
    const { weekStart, weekEnd } = getWeekRange(normalizedDate);
    const userId = req.user.id;

    const result = await prisma.$transaction(async (tx) => {
      const resource = await tx.resource.findUnique({ where: { id: Number(resourceId) } });

      if (!resource || resource.category !== 'WASHING_MACHINE') {
        throw new HttpError(404, 'Wybrana pralka nie istnieje.');
      }

      // WF-05 / WF-10: pralka w naprawie jest wyłączona z rezerwacji
      if (resource.status !== 'AVAILABLE') {
        throw new HttpError(422, 'Wybrana pralka jest w naprawie');
      }

      // WF-06: maks. 2 aktywne rezerwacje w tygodniu kalendarzowym
      const activeBookingsCount = await tx.laundryBooking.count({
        where: {
          user_id: userId,
          status: 'ACTIVE',
          booking_date: { gte: weekStart, lte: weekEnd },
        },
      });

      if (activeBookingsCount >= WEEKLY_LIMIT) {
        throw new HttpError(422, `Przekroczono limit ${WEEKLY_LIMIT} rezerwacji w tygodniu`);
      }

      // WF-05: termin zajęty przez innego użytkownika
      const conflictingBooking = await tx.laundryBooking.findFirst({
        where: {
          resource_id: resource.id,
          booking_date: normalizedDate,
          time_slot: normalizedSlot,
          status: 'ACTIVE',
        },
      });

      if (conflictingBooking) {
        throw new HttpError(409, 'Wybrany termin został właśnie zajęty przez innego mieszkańca');
      }

      return tx.laundryBooking.create({
        data: {
          user_id: userId,
          resource_id: resource.id,
          booking_date: normalizedDate,
          time_slot: normalizedSlot,
          status: 'ACTIVE',
        },
        include: {
          user: { select: { id: true, full_name: true, room_number: true } },
          resource: { select: { id: true, name: true } },
        },
      });
    }, { isolationLevel: 'Serializable' });

    return res.status(201).json({
      message: 'Rezerwacja została pomyślnie zapisana',
      booking: result,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    // Konflikt równoległych transakcji (dwie osoby rezerwują ten sam slot w tej samej chwili)
    if (error.code === 'P2034') {
      return res.status(409).json({
        message: 'Wybrany termin został właśnie zajęty przez innego mieszkańca',
      });
    }
    console.error('Błąd w POST /api/laundry/bookings:', error);
    return res.status(500).json({
      message: 'Wystąpił błąd serwera podczas zapisywania rezerwacji.',
    });
  }
}

/**
 * DELETE /api/laundry/bookings/:id
 * Mieszkaniec może anulować wyłącznie własną rezerwację, najpóźniej 30 min przed startem (WF-07).
 */
async function cancelLaundryBooking(req, res) {
  try {
    const bookingId = Number(req.params.id);
    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      return res.status(400).json({ message: 'Nieprawidłowy identyfikator rezerwacji.' });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.laundryBooking.findUnique({ where: { id: bookingId } });

      if (!existing) {
        throw new HttpError(404, 'Nie znaleziono rezerwacji o podanym ID.');
      }

      if (existing.user_id !== req.user.id) {
        throw new HttpError(403, 'Możesz anulować tylko własne rezerwacje.');
      }

      if (existing.status !== 'ACTIVE') {
        throw new HttpError(400, 'Rezerwacja została już anulowana lub zakończona.');
      }

      const { start } = getSlotBounds(existing.booking_date, existing.time_slot);
      if (start.getTime() - Date.now() < CANCEL_MIN_MINUTES_BEFORE_START * 60 * 1000) {
        throw new HttpError(
          422,
          'Rezerwację można anulować najpóźniej na 30 minut przed jej rozpoczęciem'
        );
      }

      return tx.laundryBooking.update({
        where: { id: bookingId },
        data: { status: 'CANCELLED' },
      });
    });

    return res.json({
      message: 'Rezerwacja została anulowana',
      booking: updated,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    console.error('Błąd w DELETE /api/laundry/bookings/:id:', error);
    return res.status(500).json({
      message: 'Wystąpił błąd serwera podczas anulowania rezerwacji.',
    });
  }
}

module.exports = {
  getLaundrySlots,
  createLaundryBooking,
  cancelLaundryBooking,
};
