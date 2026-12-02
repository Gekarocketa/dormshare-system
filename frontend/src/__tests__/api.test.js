/**
 * Testy klienta REST API (frontend/src/api.js) z podmienionym fetch.
 */
import { describe, test, expect, vi, beforeEach } from 'vitest';

let apiModule;

function mockFetch(...responses) {
  const fetchMock = vi.fn();
  responses.forEach(({ status = 200, body }) => {
    fetchMock.mockResolvedValueOnce({
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

beforeEach(async () => {
  vi.unstubAllGlobals();
  vi.resetModules();
  window.sessionStorage.clear();
  apiModule = await import('../api');
});

describe('api.js', () => {
  test('[TC-F-06] logowanie zapisuje token i dołącza go do kolejnych zapytań', async () => {
    const fetchMock = mockFetch(
      { body: { token: 'abc.def.ghi', user: { id: 2, role: 'STUDENT' } } },
      { body: { date: '2026-12-03' } }
    );
    const user = await apiModule.api.login('student214@dorm.pl', 'demo123');
    expect(user.role).toBe('STUDENT');
    expect(window.sessionStorage.getItem('dormshare.token')).toBe('abc.def.ghi');

    await apiModule.api.getLaundrySlots('2026-12-03');
    const [url, options] = fetchMock.mock.calls[1];
    expect(url).toBe('/api/laundry/slots?date=2026-12-03');
    expect(options.headers.Authorization).toBe('Bearer abc.def.ghi');
  });

  test('[TC-F-07] komunikat błędu i kod HTTP z serwera trafiają do wyjątku', async () => {
    mockFetch({ status: 422, body: { message: 'Przekroczono limit 2 rezerwacji w tygodniu' } });
    await expect(
      apiModule.api.createBooking({ resourceId: 1, bookingDate: '2026-12-03', timeSlot: '14:00 - 16:00' })
    ).rejects.toMatchObject({ status: 422, message: 'Przekroczono limit 2 rezerwacji w tygodniu' });
  });

  test('[TC-F-08] odpowiedź 401 czyści token i wywołuje obsługę wygaśnięcia sesji', async () => {
    apiModule.setAuthToken('stary.token.x');
    const handler = vi.fn();
    apiModule.onUnauthorized(handler);
    mockFetch({ status: 401, body: { message: 'Sesja wygasła. Zaloguj się ponownie.' } });

    await expect(apiModule.api.getPorterDashboard()).rejects.toMatchObject({ status: 401 });
    expect(handler).toHaveBeenCalledWith('Sesja wygasła. Zaloguj się ponownie.');
    expect(apiModule.hasAuthToken()).toBe(false);
  });

  test('[TC-F-09] błędne hasło przy logowaniu nie uruchamia obsługi wygaśnięcia sesji', async () => {
    const handler = vi.fn();
    apiModule.onUnauthorized(handler);
    mockFetch({ status: 401, body: { message: 'Nieprawidłowy e-mail lub hasło.' } });

    await expect(apiModule.api.login('a@b.pl', 'zle')).rejects.toThrow('Nieprawidłowy e-mail lub hasło.');
    expect(handler).not.toHaveBeenCalled();
  });

  test('[TC-F-10] brak połączenia z serwerem → czytelny komunikat', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(apiModule.api.getLaundrySlots()).rejects.toMatchObject({
      status: 0,
      message: 'Brak połączenia z serwerem DormShare.',
    });
  });
});
