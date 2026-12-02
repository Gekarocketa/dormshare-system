/**
 * Klient REST API DormShare.
 * Frontend i backend działają jako jeden monolit — domyślnie zapytania idą pod ten sam adres (/api).
 * Przy uruchomieniu frontendu osobno (npm run dev) Vite przekierowuje /api na backend (vite.config.js).
 */
const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
const TOKEN_KEY = 'dormshare.token';
const REQUEST_TIMEOUT_MS = 15000;

export function getTodayDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// --- Token sesji -----------------------------------------------------------

let authToken = null;
try {
  authToken = window.sessionStorage.getItem(TOKEN_KEY);
} catch {
  authToken = null;
}

export function setAuthToken(token) {
  authToken = token || null;
  try {
    if (authToken) window.sessionStorage.setItem(TOKEN_KEY, authToken);
    else window.sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // Brak dostępu do sessionStorage — token tylko w pamięci
  }
}

export function hasAuthToken() {
  return Boolean(authToken);
}

// Wywoływane, gdy serwer odrzuci token (401) — App.jsx wraca wtedy do ekranu logowania
let unauthorizedHandler = null;
export function onUnauthorized(handler) {
  unauthorizedHandler = handler;
}

// --- Wspólna obsługa żądań -------------------------------------------------

async function request(endpoint, { method = 'GET', body, skipAuthRedirect = false } = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response;
  try {
    response = await fetch(`${API_BASE}${endpoint}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (error) {
    const err = new Error(
      error.name === 'AbortError'
        ? 'Serwer nie odpowiada. Spróbuj ponownie za chwilę.'
        : 'Brak połączenia z serwerem DormShare.'
    );
    err.status = 0;
    throw err;
  } finally {
    clearTimeout(timeout);
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    if (response.status === 401 && !skipAuthRedirect) {
      setAuthToken(null);
      unauthorizedHandler?.(data?.message);
    }
    const err = new Error(data?.message || `Błąd serwera (${response.status}).`);
    err.status = response.status;
    throw err;
  }

  return data;
}

// --- API ------------------------------------------------------------------

export const api = {
  /** POST /api/auth/login — zwraca { token, user } i zapamiętuje token sesji */
  login: async (email, password) => {
    const data = await request('/auth/login', {
      method: 'POST',
      body: { email, password },
      skipAuthRedirect: true,
    });
    setAuthToken(data.token);
    return data.user;
  },

  /** GET /api/auth/me — weryfikacja zapamiętanej sesji */
  me: async () => {
    const data = await request('/auth/me', { skipAuthRedirect: true });
    return data.user;
  },

  logout: () => {
    setAuthToken(null);
  },

  /** GET /api/laundry/slots?date=YYYY-MM-DD */
  getLaundrySlots: (date) =>
    request(`/laundry/slots?date=${encodeURIComponent(date || getTodayDateString())}`),

  /** POST /api/laundry/bookings — rezerwacja na zalogowanego mieszkańca */
  createBooking: ({ resourceId, bookingDate, timeSlot }) =>
    request('/laundry/bookings', {
      method: 'POST',
      body: { resourceId, bookingDate, timeSlot },
    }),

  /** DELETE /api/laundry/bookings/:id */
  cancelBooking: (bookingId) =>
    request(`/laundry/bookings/${bookingId}`, { method: 'DELETE' }),

  /** GET /api/porter/dashboard */
  getPorterDashboard: () => request('/porter/dashboard'),

  /** POST /api/porter/loans/borrow — wydanie sprzętu na 3 h */
  borrowEquipment: ({ resourceId, userId }) =>
    request('/porter/loans/borrow', {
      method: 'POST',
      body: { resourceId, userId: Number(userId) },
    }),

  /** POST /api/porter/loans/:id/return */
  returnEquipment: (loanId) =>
    request(`/porter/loans/${loanId}/return`, { method: 'POST' }),

  /** POST /api/porter/loans/:id/undo — „Cofnij” po wydaniu */
  undoBorrow: (loanId) => request(`/porter/loans/${loanId}/undo`, { method: 'POST' }),

  /** POST /api/porter/loans/:id/reopen — „Cofnij” po zwrocie */
  reopenLoan: (loanId) => request(`/porter/loans/${loanId}/reopen`, { method: 'POST' }),

  /** PATCH /api/porter/resources/:id/status */
  toggleWashingMachineStatus: (resourceId, status) =>
    request(`/porter/resources/${resourceId}/status`, {
      method: 'PATCH',
      body: { status },
    }),
};
