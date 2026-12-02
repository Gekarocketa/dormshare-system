const bcrypt = require('bcryptjs');
const prisma = require('../db');
const { signToken } = require('../middlewares/authMiddleware');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function toPublicUser(user) {
  return {
    id: user.id,
    email: user.email,
    full_name: user.full_name,
    room_number: user.room_number,
    role: user.role,
  };
}

/**
 * POST /api/auth/login
 * Body: { email, password }
 * Zwraca token JWT oraz dane zalogowanego użytkownika (WF-01).
 */
async function login(req, res) {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      return res.status(400).json({ message: 'Podaj adres e-mail i hasło.' });
    }
    if (!EMAIL_REGEX.test(email)) {
      return res.status(400).json({ message: 'Niepoprawny format adresu e-mail.' });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    const passwordOk = user ? await bcrypt.compare(password, user.password_hash) : false;

    if (!user || !passwordOk) {
      return res.status(401).json({ message: 'Nieprawidłowy e-mail lub hasło.' });
    }

    return res.json({
      token: signToken(user),
      user: toPublicUser(user),
    });
  } catch (error) {
    console.error('Błąd w POST /api/auth/login:', error);
    return res.status(500).json({ message: 'Wystąpił błąd serwera podczas logowania.' });
  }
}

/**
 * GET /api/auth/me — dane aktualnie zalogowanego użytkownika (weryfikacja sesji).
 */
function me(req, res) {
  return res.json({ user: req.user });
}

module.exports = {
  login,
  me,
};
