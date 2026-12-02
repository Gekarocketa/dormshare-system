const prisma = require('../db');
const { LOAN_DURATION_HOURS, syncOverdueLoans, decorateLoan } = require('../utils/time');

const UNDO_WINDOW_MS = 60 * 1000; // "Cofnij" działa tylko chwilę po operacji

class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function handleError(res, error, context, fallbackMessage) {
  if (error.statusCode) {
    return res.status(error.statusCode).json({ message: error.message });
  }
  console.error(`Błąd w ${context}:`, error);
  return res.status(500).json({ message: fallbackMessage });
}

function parseId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, 'Nieprawidłowy identyfikator.');
  }
  return id;
}

/**
 * GET /api/porter/dashboard
 * Ewidencja sprzętu, alerty przetrzymań (WF-11), stan pralek i lista mieszkańców.
 */
async function getPorterDashboard(req, res) {
  try {
    await syncOverdueLoans();
    const nowMs = Date.now();

    const [equipmentRaw, washingMachines, students] = await Promise.all([
      prisma.resource.findMany({
        where: { category: 'EQUIPMENT' },
        orderBy: { id: 'asc' },
        include: {
          equipment_loans: {
            where: { status: { in: ['ACTIVE', 'OVERDUE'] } },
            include: {
              user: {
                select: { id: true, full_name: true, room_number: true, email: true, phone: true },
              },
              porter: { select: { id: true, full_name: true } },
            },
            orderBy: { borrowed_at: 'desc' },
            take: 1,
          },
        },
      }),
      prisma.resource.findMany({
        where: { category: 'WASHING_MACHINE' },
        orderBy: { id: 'asc' },
      }),
      prisma.user.findMany({
        where: { role: 'STUDENT' },
        select: { id: true, full_name: true, room_number: true, email: true, phone: true },
        orderBy: { room_number: 'asc' },
      }),
    ]);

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

    const overdueLoans = equipment
      .filter((item) => item.status === 'BORROWED' && item.activeLoan?.isOverdue)
      .map((item) => ({
        ...item.activeLoan,
        resource: { id: item.id, name: item.name },
      }));

    return res.json({
      porter: req.user,
      equipment,
      overdueLoans,
      washingMachines,
      students,
    });
  } catch (error) {
    return handleError(
      res,
      error,
      'GET /api/porter/dashboard',
      'Wystąpił błąd serwera podczas pobierania danych portierni.'
    );
  }
}

/**
 * POST /api/porter/loans/borrow
 * Body: { resourceId, userId } — wydanie sprzętu konkretnemu mieszkańcowi na 3 h (WF-09).
 */
async function borrowEquipment(req, res) {
  try {
    const { resourceId, userId } = req.body || {};

    if (!resourceId || !userId) {
      return res.status(400).json({ message: 'Wskaż sprzęt i mieszkańca, któremu jest wydawany.' });
    }

    const loan = await prisma.$transaction(async (tx) => {
      const resource = await tx.resource.findUnique({ where: { id: Number(resourceId) } });

      if (!resource || resource.category !== 'EQUIPMENT') {
        throw new HttpError(404, 'Nie znaleziono wskazanego sprzętu.');
      }
      if (resource.status === 'MAINTENANCE') {
        throw new HttpError(422, 'Sprzęt jest w naprawie i nie może zostać wydany.');
      }
      if (resource.status !== 'AVAILABLE') {
        throw new HttpError(422, 'Wybrany sprzęt jest już wypożyczony.');
      }

      const student = await tx.user.findUnique({ where: { id: Number(userId) } });
      if (!student || student.role !== 'STUDENT') {
        throw new HttpError(404, 'Nie znaleziono mieszkańca.');
      }

      // Warunkowa zmiana statusu chroni przed podwójnym wydaniem tego samego sprzętu
      const claimed = await tx.resource.updateMany({
        where: { id: resource.id, status: 'AVAILABLE' },
        data: { status: 'BORROWED' },
      });
      if (claimed.count === 0) {
        throw new HttpError(409, 'Sprzęt został właśnie wydany innej osobie.');
      }

      const now = new Date();
      return tx.equipmentLoan.create({
        data: {
          user_id: student.id,
          resource_id: resource.id,
          porter_id: req.user.id,
          borrowed_at: now,
          due_at: new Date(now.getTime() + LOAN_DURATION_HOURS * 60 * 60 * 1000),
          status: 'ACTIVE',
        },
        include: {
          user: { select: { id: true, full_name: true, room_number: true } },
          resource: { select: { id: true, name: true } },
        },
      });
    });

    return res.status(201).json({
      message: `Wydano: ${loan.resource.name} → Pokój ${loan.user.room_number}`,
      loan: decorateLoan(loan),
    });
  } catch (error) {
    return handleError(
      res,
      error,
      'POST /api/porter/loans/borrow',
      'Wystąpił błąd serwera podczas wydawania sprzętu.'
    );
  }
}

/**
 * POST /api/porter/loans/:id/return — rejestracja zwrotu (WF-09).
 */
async function returnEquipment(req, res) {
  try {
    const loanId = parseId(req.params.id);

    const returned = await prisma.$transaction(async (tx) => {
      const loan = await tx.equipmentLoan.findUnique({ where: { id: loanId } });

      if (!loan) {
        throw new HttpError(404, 'Nie znaleziono wypożyczenia.');
      }
      if (loan.status === 'RETURNED') {
        throw new HttpError(400, 'Zwrot tego sprzętu został już zarejestrowany.');
      }

      const updated = await tx.equipmentLoan.update({
        where: { id: loan.id },
        data: { status: 'RETURNED', returned_at: new Date() },
        include: {
          user: { select: { id: true, full_name: true, room_number: true } },
          resource: { select: { id: true, name: true } },
        },
      });

      await tx.resource.update({
        where: { id: loan.resource_id },
        data: { status: 'AVAILABLE' },
      });

      return updated;
    });

    return res.json({
      message: `Odebrano zwrot: ${returned.resource.name} (Pokój ${returned.user.room_number})`,
      loan: decorateLoan(returned),
    });
  } catch (error) {
    return handleError(
      res,
      error,
      'POST /api/porter/loans/:id/return',
      'Wystąpił błąd serwera podczas odbierania zwrotu sprzętu.'
    );
  }
}

/**
 * POST /api/porter/loans/:id/undo — "Cofnij" tuż po wydaniu: usuwa błędnie zarejestrowane wypożyczenie.
 */
async function undoBorrow(req, res) {
  try {
    const loanId = parseId(req.params.id);

    const resource = await prisma.$transaction(async (tx) => {
      const loan = await tx.equipmentLoan.findUnique({
        where: { id: loanId },
        include: { resource: true },
      });

      if (!loan || loan.status === 'RETURNED') {
        throw new HttpError(404, 'Nie znaleziono aktywnego wypożyczenia do cofnięcia.');
      }
      if (Date.now() - new Date(loan.borrowed_at).getTime() > UNDO_WINDOW_MS) {
        throw new HttpError(422, 'Minął czas na cofnięcie wydania. Zarejestruj zwrot.');
      }

      await tx.equipmentLoan.delete({ where: { id: loan.id } });
      return tx.resource.update({
        where: { id: loan.resource_id },
        data: { status: 'AVAILABLE' },
      });
    });

    return res.json({ message: `Cofnięto wydanie sprzętu: ${resource.name}`, resource });
  } catch (error) {
    return handleError(
      res,
      error,
      'POST /api/porter/loans/:id/undo',
      'Wystąpił błąd serwera podczas cofania wydania.'
    );
  }
}

/**
 * POST /api/porter/loans/:id/reopen — "Cofnij" tuż po zwrocie: przywraca wypożyczenie.
 */
async function reopenLoan(req, res) {
  try {
    const loanId = parseId(req.params.id);

    const loan = await prisma.$transaction(async (tx) => {
      const existing = await tx.equipmentLoan.findUnique({ where: { id: loanId } });

      if (!existing || existing.status !== 'RETURNED') {
        throw new HttpError(404, 'Nie znaleziono zwrotu do cofnięcia.');
      }
      if (!existing.returned_at || Date.now() - existing.returned_at.getTime() > UNDO_WINDOW_MS) {
        throw new HttpError(422, 'Minął czas na cofnięcie zwrotu.');
      }

      const claimed = await tx.resource.updateMany({
        where: { id: existing.resource_id, status: 'AVAILABLE' },
        data: { status: 'BORROWED' },
      });
      if (claimed.count === 0) {
        throw new HttpError(409, 'Sprzęt został już ponownie wydany — nie można cofnąć zwrotu.');
      }

      return tx.equipmentLoan.update({
        where: { id: existing.id },
        data: {
          status: existing.due_at.getTime() < Date.now() ? 'OVERDUE' : 'ACTIVE',
          returned_at: null,
        },
        include: { resource: { select: { id: true, name: true } } },
      });
    });

    return res.json({
      message: `Przywrócono wypożyczenie sprzętu: ${loan.resource.name}`,
      loan: decorateLoan(loan),
    });
  } catch (error) {
    return handleError(
      res,
      error,
      'POST /api/porter/loans/:id/reopen',
      'Wystąpił błąd serwera podczas cofania zwrotu.'
    );
  }
}

/**
 * PATCH /api/porter/resources/:id/status
 * Body: { status: "AVAILABLE" | "MAINTENANCE" } — zmiana stanu technicznego (WF-10).
 */
const ALLOWED_RESOURCE_STATUSES = ['AVAILABLE', 'MAINTENANCE'];

async function updateResourceStatus(req, res) {
  try {
    const resourceId = parseId(req.params.id);
    const { status } = req.body || {};

    if (status !== undefined && !ALLOWED_RESOURCE_STATUSES.includes(status)) {
      return res.status(400).json({
        message: 'Nieprawidłowy status urządzenia. Dozwolone: AVAILABLE, MAINTENANCE',
      });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.resource.findUnique({ where: { id: resourceId } });

      if (!existing) {
        throw new HttpError(404, 'Nie znaleziono zasobu o podanym ID.');
      }
      if (existing.status === 'BORROWED') {
        throw new HttpError(422, 'Sprzęt jest wypożyczony — najpierw zarejestruj zwrot.');
      }

      const nextStatus =
        status !== undefined ? status : existing.status === 'MAINTENANCE' ? 'AVAILABLE' : 'MAINTENANCE';

      return tx.resource.update({
        where: { id: resourceId },
        data: { status: nextStatus },
      });
    });

    return res.json({
      message: `${updated.name}: zmieniono status na „${
        updated.status === 'AVAILABLE' ? 'Sprawna' : 'W naprawie'
      }”`,
      resource: updated,
    });
  } catch (error) {
    return handleError(
      res,
      error,
      'PATCH /api/porter/resources/:id/status',
      'Wystąpił błąd serwera podczas zmiany statusu zasobu.'
    );
  }
}

module.exports = {
  getPorterDashboard,
  borrowEquipment,
  returnEquipment,
  undoBorrow,
  reopenLoan,
  updateResourceStatus,
};
