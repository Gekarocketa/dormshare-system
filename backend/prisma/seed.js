/**
 * Dane startowe DormShare.
 *
 *   node prisma/seed.js           — wypełnia bazę tylko wtedy, gdy jest pusta (bezpieczne przy każdym starcie)
 *   node prisma/seed.js --reset   — czyści bazę i wgrywa dane od nowa
 *
 * Hasło do wszystkich kont: wartość SEED_PASSWORD (domyślnie "demo123").
 */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const SEED_PASSWORD = process.env.SEED_PASSWORD || 'demo123';

function toDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const HOUR = 60 * 60 * 1000;

/**
 * Wgrywa dane startowe. Eksportowane, aby testy mogły odtwarzać stan bazy przed każdym scenariuszem.
 * @param {PrismaClient} prisma
 * @param {{ reset?: boolean, silent?: boolean }} options
 */
async function seedDatabase(prisma, { reset = false, silent = false } = {}) {
  const log = silent ? () => {} : console.log;
  const existingUsers = await prisma.user.count();
  if (existingUsers > 0 && !reset) {
    log(
      `[seed] Baza zawiera już dane (${existingUsers} użytkowników) — pomijam. Użyj "npm run db:reset", aby wgrać dane od nowa.`
    );
    return;
  }

  log('[seed] Wgrywanie danych startowych DormShare...');

  await prisma.equipmentLoan.deleteMany();
  await prisma.laundryBooking.deleteMany();
  await prisma.resource.deleteMany();
  await prisma.user.deleteMany();

  const password_hash = await bcrypt.hash(SEED_PASSWORD, 10);

  // 1. Użytkownicy: 4 pokoje studenckie + portier
  const users = [];
  for (const data of [
      { email: 'student105@dorm.pl', full_name: 'Marek Nowak', room_number: '105', phone: '+48 604 118 105', role: 'STUDENT' },
      { email: 'student214@dorm.pl', full_name: 'Yevhen Zaimenko', room_number: '214', phone: '+48 512 340 214', role: 'STUDENT' },
      { email: 'student312@dorm.pl', full_name: 'Anna Wiśniewska', room_number: '312', phone: '+48 509 772 312', role: 'STUDENT' },
      { email: 'student408@dorm.pl', full_name: 'Piotr Zieliński', room_number: '408', phone: '+48 791 440 408', role: 'STUDENT' },
      { email: 'portier@dorm.pl', full_name: 'Jan Kowalski', room_number: 'Portiernia', phone: null, role: 'PORTER' },
  ]) {
    // Kolejno, aby identyfikatory były przewidywalne (1–4 mieszkańcy, 5 portier)
    users.push(await prisma.user.create({ data: { ...data, password_hash } }));
  }
  const [student105, student214, student312, student408, porter] = users;

  // 2. Pralki (3 sztuki, jedna w naprawie)
  const pralka1 = await prisma.resource.create({
    data: { name: 'Pralka #1', category: 'WASHING_MACHINE', status: 'AVAILABLE', description: 'Pralka automatyczna Bosch 8 kg — parter, pralnia główna' },
  });
  await prisma.resource.create({
    data: { name: 'Pralka #2', category: 'WASHING_MACHINE', status: 'AVAILABLE', description: 'Pralka automatyczna Bosch 8 kg — parter, pralnia główna' },
  });
  await prisma.resource.create({
    data: { name: 'Pralka #3', category: 'WASHING_MACHINE', status: 'MAINTENANCE', description: 'Awaria pompy odpływowej — zgłoszono serwis techniczny' },
  });

  // 3. Sprzęt na portierni
  await prisma.resource.create({
    data: { name: 'Odkurzacz #1', category: 'EQUIPMENT', status: 'AVAILABLE', description: 'Odkurzacz bezworkowy Philips PowerPro Compact' },
  });
  const odkurzacz2 = await prisma.resource.create({
    data: { name: 'Odkurzacz #2', category: 'EQUIPMENT', status: 'BORROWED', description: 'Odkurzacz workowy Zelmer Odyssey' },
  });
  const zelazko1 = await prisma.resource.create({
    data: { name: 'Żelazko #1', category: 'EQUIPMENT', status: 'BORROWED', description: 'Żelazko parowe Tefal + deska do prasowania' },
  });
  const blacha1 = await prisma.resource.create({
    data: { name: 'Blacha do pieczenia #1', category: 'EQUIPMENT', status: 'AVAILABLE', description: 'Zestaw blach do piekarnika w kuchni wspólnej' },
  });

  const now = new Date();
  const yesterday = new Date(now.getTime() - 24 * HOUR);

  // 4. Historia mieszkańca 214: zakończona rezerwacja pralki z wczoraj (grafik na dziś i kolejne dni jest wolny)
  await prisma.laundryBooking.create({
    data: {
      user_id: student214.id,
      resource_id: pralka1.id,
      booking_date: toDateString(yesterday),
      time_slot: '16:00 - 18:00',
      status: 'COMPLETED',
    },
  });

  // 5. Wypożyczenia sprzętu
  // a) Przetrzymanie: Odkurzacz #2 — Pokój 408 (wydano 3h 45min temu → alert dla portiera, WF-11)
  const borrowed408 = new Date(now.getTime() - 3.75 * HOUR);
  await prisma.equipmentLoan.create({
    data: {
      user_id: student408.id,
      resource_id: odkurzacz2.id,
      porter_id: porter.id,
      borrowed_at: borrowed408,
      due_at: new Date(borrowed408.getTime() + 3 * HOUR),
      status: 'OVERDUE',
    },
  });

  // b) Aktywne wypożyczenie w terminie: Żelazko #1 — Pokój 214 (wydano godzinę temu)
  const borrowed214 = new Date(now.getTime() - 1 * HOUR);
  await prisma.equipmentLoan.create({
    data: {
      user_id: student214.id,
      resource_id: zelazko1.id,
      porter_id: porter.id,
      borrowed_at: borrowed214,
      due_at: new Date(borrowed214.getTime() + 3 * HOUR),
      status: 'ACTIVE',
    },
  });

  // c) Historia: zwrócona blacha (Pokój 214, wczoraj) — widoczna w sekcji „Moje rezerwacje i wypożyczenia”
  const borrowedBlacha = new Date(yesterday.getTime() - 2 * HOUR);
  await prisma.equipmentLoan.create({
    data: {
      user_id: student214.id,
      resource_id: blacha1.id,
      porter_id: porter.id,
      borrowed_at: borrowedBlacha,
      due_at: new Date(borrowedBlacha.getTime() + 3 * HOUR),
      returned_at: new Date(borrowedBlacha.getTime() + 2 * HOUR),
      status: 'RETURNED',
    },
  });

  log('[seed] Gotowe. Konta (hasło: %s):', SEED_PASSWORD);
  [student105, student214, student312, student408, porter].forEach((u) =>
    log(`  - ${u.email} (${u.role === 'PORTER' ? 'Portiernia' : `Pokój ${u.room_number}`})`)
  );

  return { student105, student214, student312, student408, porter };
}

if (require.main === module) {
  const prisma = new PrismaClient();
  seedDatabase(prisma, { reset: process.argv.includes('--reset') })
    .catch((e) => {
      console.error('[seed] Błąd podczas wgrywania danych:', e);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}

module.exports = { seedDatabase, SEED_PASSWORD };
