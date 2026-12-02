/** Dane testowe w formacie odpowiedzi REST API (zgodne z backend/prisma/seed.js). */
export const STUDENT = {
  id: 2,
  email: 'student214@dorm.pl',
  full_name: 'Yevhen Zaimenko',
  room_number: '214',
  role: 'STUDENT',
};
export const PORTER = {
  id: 5,
  email: 'portier@dorm.pl',
  full_name: 'Jan Kowalski',
  room_number: 'Portiernia',
  role: 'PORTER',
};

const inHours = (h) => new Date(Date.now() + h * 60 * 60 * 1000).toISOString();

export const machines = [
  { id: 1, name: 'Pralka #1', category: 'WASHING_MACHINE', status: 'AVAILABLE' },
  { id: 2, name: 'Pralka #2', category: 'WASHING_MACHINE', status: 'AVAILABLE' },
  { id: 3, name: 'Pralka #3', category: 'WASHING_MACHINE', status: 'MAINTENANCE' },
];

export const students = [
  { id: 1, full_name: 'Marek Nowak', room_number: '105', email: 'student105@dorm.pl' },
  STUDENT,
  { id: 3, full_name: 'Anna Wiśniewska', room_number: '312', email: 'student312@dorm.pl' },
  { id: 4, full_name: 'Piotr Zieliński', room_number: '408', email: 'student408@dorm.pl', phone: '+48 791 440 408' },
];

export const equipment = [
  { id: 4, name: 'Odkurzacz #1', status: 'AVAILABLE', description: 'Philips', activeLoan: null },
  {
    id: 5,
    name: 'Odkurzacz #2',
    status: 'BORROWED',
    description: 'Zelmer',
    activeLoan: {
      id: 1,
      status: 'OVERDUE',
      isOverdue: true,
      delayMinutes: 45,
      borrowed_at: inHours(-3.75),
      due_at: inHours(-0.75),
      user: students[3],
    },
  },
  {
    id: 6,
    name: 'Żelazko #1',
    status: 'BORROWED',
    description: 'Tefal',
    activeLoan: {
      id: 2,
      status: 'ACTIVE',
      isOverdue: false,
      delayMinutes: 0,
      borrowed_at: inHours(-1),
      due_at: inHours(2),
      user: STUDENT,
    },
  },
  { id: 7, name: 'Blacha do pieczenia #1', status: 'AVAILABLE', description: 'Blachy', activeLoan: null },
];

export function slotsResponse(date, overrides = {}) {
  return {
    date,
    timeSlots: ['14:00 - 16:00', '16:00 - 18:00', '18:00 - 20:00', '20:00 - 22:00'],
    currentUser: STUDENT,
    userActiveBookingsCount: 0,
    userBookings: [],
    userLoans: [],
    weeklyLimit: 2,
    washingMachines: machines,
    bookings: [],
    equipment,
    ...overrides,
  };
}

export function dashboardResponse() {
  return {
    porter: PORTER,
    equipment,
    overdueLoans: [{ ...equipment[1].activeLoan, resource: { id: 5, name: 'Odkurzacz #2' } }],
    washingMachines: machines,
    students,
  };
}
