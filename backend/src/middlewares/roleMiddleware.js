const { requireRole } = require('./authMiddleware');

/**
 * Middleware sprawdzające rolę portiera na trasach /api/porter/*.
 * Rola pochodzi z zweryfikowanego tokenu JWT (req.user), a nie z nagłówka
 * ustawianego przez klienta — dzięki temu mieszkaniec nie może podszyć się pod portiera.
 */
const requirePorterRole = requireRole('PORTER');

module.exports = {
  requirePorterRole,
};
