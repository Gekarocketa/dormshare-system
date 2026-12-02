/**
 * Testy panelu mieszkańca: grafik, rezerwacja, limit i historia (WF-03 – WF-06, WF-12).
 */
import React from 'react';
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import StudentView from '../components/StudentView';
import { api, getTodayDateString } from '../api';
import { slotsResponse, STUDENT } from './fixtures';

function futureDate(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

beforeEach(() => {
  vi.spyOn(api, 'getLaundrySlots').mockImplementation((date) => Promise.resolve(slotsResponse(date)));
});

describe('StudentView', () => {
  test('[TC-F-24] grafik: pralka w naprawie jest wyłączona, sprawne mają przyciski „Rezerwuj” (WF-03, WF-05)', async () => {
    render(<StudentView showToast={vi.fn()} />);
    expect(await screen.findByText('Grafik Pralni — Pokój 214')).toBeInTheDocument();
    expect(screen.getAllByText(/W naprawie — wyłączona z użytku/).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Rezerwuj Pralka #3/ })).not.toBeInTheDocument();
  });

  test('[TC-F-25] cudza rezerwacja jest pokazana jako „Zajęte” (WF-05)', async () => {
    const today = getTodayDateString();
    api.getLaundrySlots.mockImplementation((date) =>
      Promise.resolve(
        slotsResponse(date, {
          bookings: [
            {
              id: 10,
              user_id: 1,
              resource_id: 2,
              time_slot: '20:00 - 22:00',
              status: 'ACTIVE',
              booking_date: today,
              user: { id: 1, room_number: '105' },
            },
          ],
        })
      )
    );
    render(<StudentView showToast={vi.fn()} />);
    await screen.findByText('Grafik Pralni — Pokój 214');
    expect(screen.queryByRole('button', { name: 'Rezerwuj Pralka #2 w godzinach 20:00 - 22:00' })).not.toBeInTheDocument();
    expect(screen.getAllByText('Zajęte').length).toBeGreaterThan(1); // legenda + komórka
  });

  test('[TC-F-26] rezerwacja: modal potwierdzenia → POST do API → komunikat sukcesu (WF-04)', async () => {
    const createSpy = vi.spyOn(api, 'createBooking').mockResolvedValue({ booking: { id: 1 } });
    const showToast = vi.fn();
    const user = userEvent.setup();
    render(<StudentView showToast={showToast} />);
    await screen.findByText('Grafik Pralni — Pokój 214');

    // Przejście na jutro (wszystkie sloty w przyszłości, niezależnie od godziny testu)
    await user.click(screen.getByRole('button', { name: /następny dzień|Następny/i }));
    const slotButton = await screen.findByRole('button', { name: 'Rezerwuj Pralka #1 w godzinach 18:00 - 20:00' });
    await user.click(slotButton);
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /Potwierdź rezerwację/ }));

    expect(createSpy).toHaveBeenCalledWith({
      resourceId: 1,
      bookingDate: futureDate(1),
      timeSlot: '18:00 - 20:00',
    });
    expect(showToast).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'success', message: 'Rezerwacja została pomyślnie zapisana' })
    );
  });

  test('[TC-F-27] błąd z serwera (np. limit) jest pokazany użytkownikowi (WF-06)', async () => {
    vi.spyOn(api, 'createBooking').mockRejectedValue(
      Object.assign(new Error('Przekroczono limit 2 rezerwacji w tygodniu'), { status: 422 })
    );
    const showToast = vi.fn();
    const user = userEvent.setup();
    render(<StudentView showToast={showToast} />);
    await screen.findByText('Grafik Pralni — Pokój 214');

    await user.click(screen.getByRole('button', { name: /następny dzień|Następny/i }));
    await user.click(await screen.findByRole('button', { name: 'Rezerwuj Pralka #2 w godzinach 14:00 - 16:00' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Potwierdź rezerwację/ }));

    expect(showToast).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'error', message: 'Przekroczono limit 2 rezerwacji w tygodniu' })
    );
  });

  test('[TC-F-28] licznik limitu tygodniowego i ostrzeżenie po osiągnięciu limitu (WF-06)', async () => {
    api.getLaundrySlots.mockImplementation((date) =>
      Promise.resolve(slotsResponse(date, { userActiveBookingsCount: 2 }))
    );
    render(<StudentView showToast={vi.fn()} />);
    expect(await screen.findByText(/2 \/ 2 w tygodniu/)).toBeInTheDocument();
    expect(screen.getByText(/Osiągnięto tygodniowy limit/)).toBeInTheDocument();
  });

  test('[TC-F-29] sekcja „Moje rezerwacje i wypożyczenia” pokazuje historię (WF-12)', async () => {
    api.getLaundrySlots.mockImplementation((date) =>
      Promise.resolve(
        slotsResponse(date, {
          userBookings: [
            { id: 1, resource_id: 1, booking_date: futureDate(1), time_slot: '18:00 - 20:00', status: 'ACTIVE', resource: { name: 'Pralka #1' } },
            { id: 2, resource_id: 2, booking_date: futureDate(-1), time_slot: '16:00 - 18:00', status: 'COMPLETED', resource: { name: 'Pralka #2' } },
          ],
          userLoans: [
            { id: 5, status: 'RETURNED', returned_at: new Date().toISOString(), due_at: new Date().toISOString(), resource: { name: 'Blacha do pieczenia #1' } },
          ],
        })
      )
    );
    render(<StudentView showToast={vi.fn()} />);
    await screen.findByText(`Moje rezerwacje i wypożyczenia (Pokój ${STUDENT.room_number})`);
    expect(screen.getByText('Nadchodząca')).toBeInTheDocument();
    expect(screen.getByText('Zakończona')).toBeInTheDocument();
    expect(screen.getByText('Zwrócony')).toBeInTheDocument();
  });
});
