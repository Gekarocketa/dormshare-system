const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/db');
const { seedDatabase, SEED_PASSWORD } = require('../prisma/seed');

/** Odtwarza dane startowe (te same co w aplikacji) — wywoływane przed każdym testem. */
async function resetDb() {
  return seedDatabase(prisma, { reset: true, silent: true });
}

/** Loguje użytkownika i zwraca nagłówek Authorization. */
async function authHeader(email, password = SEED_PASSWORD) {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  if (res.status !== 200) {
    throw new Error(`Logowanie ${email} nie powiodło się: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return { Authorization: `Bearer ${res.body.token}` };
}

function toDateString(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Data przesunięta o n dni względem dziś (YYYY-MM-DD). */
function daysFromToday(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return toDateString(d);
}

/** Poniedziałek tygodnia kalendarzowego za `weeksAhead` tygodni (1 = przyszły tydzień). */
function mondayInWeeks(weeksAhead = 1) {
  const d = new Date();
  const dow = d.getDay(); // 0 = niedziela
  const toMonday = dow === 0 ? 1 : 8 - dow;
  d.setDate(d.getDate() + toMonday + 7 * (weeksAhead - 1));
  return d;
}

function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

async function resourceId(name) {
  const r = await prisma.resource.findFirst({ where: { name } });
  return r.id;
}

async function userId(email) {
  const u = await prisma.user.findUnique({ where: { email } });
  return u.id;
}

module.exports = {
  request,
  app,
  prisma,
  resetDb,
  authHeader,
  toDateString,
  daysFromToday,
  mondayInWeeks,
  addDays,
  resourceId,
  userId,
  SEED_PASSWORD,
};
