const jwt = require('jsonwebtoken');
const prisma = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || 'dormshare-dev-secret-change-me';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '8h';

if (!process.env.JWT_SECRET) {
  console.warn(
    '[DormShare Backend] Brak zmiennej JWT_SECRET — używany jest klucz deweloperski. Ustaw JWT_SECRET w środowisku produkcyjnym.'
  );
}

const PUBLIC_USER_FIELDS = {
  id: true,
  email: true,
  full_name: true,
  room_number: true,
  role: true,
};

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN,
  });
}

/**
 * Weryfikuje token JWT z nagłówka "Authorization: Bearer <token>"
 * i dołącza zalogowanego użytkownika do req.user.
 */
async function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ message: 'Wymagane zalogowanie.' });
  }

  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch {
    return res.status(401).json({ message: 'Sesja wygasła. Zaloguj się ponownie.' });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: Number(payload.sub) },
      select: PUBLIC_USER_FIELDS,
    });

    if (!user) {
      return res.status(401).json({ message: 'Konto nie istnieje. Zaloguj się ponownie.' });
    }

    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}

/**
 * Ogranicza dostęp do trasy dla wskazanych ról (WF-02).
 * Użycie: router.use(requireRole('PORTER'))
 */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        message:
          roles.length === 1 && roles[0] === 'PORTER'
            ? 'Brak uprawnień — dostęp tylko dla pracownika portierni'
            : 'Brak uprawnień do wykonania tej operacji.',
      });
    }
    return next();
  };
}

module.exports = {
  authenticate,
  requireRole,
  signToken,
  PUBLIC_USER_FIELDS,
};
