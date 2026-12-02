/**
 * Testy panelu portierni: alert przetrzymania (WF-11) i szybkie wyszukiwanie (WF-13).
 */
import React from 'react';
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PorterView from '../components/PorterView';
import { api } from '../api';
import { dashboardResponse } from './fixtures';

beforeEach(() => {
  vi.spyOn(api, 'getPorterDashboard').mockResolvedValue(dashboardResponse());
});

function getTable() {
  return screen.getAllByRole('table')[0];
}

describe('PorterView', () => {
  test('[TC-F-19] alert przetrzymania pokazuje sprzęt, pokój i opóźnienie (WF-11)', async () => {
    render(<PorterView showToast={vi.fn()} />);
    const banner = await screen.findByText(/ALERTY PRZETRZYMAŃ/i);
    const alertBox = banner.closest('div').parentElement;
    expect(alertBox).toHaveTextContent('Odkurzacz #2');
    expect(alertBox).toHaveTextContent('Pokój 408');
    expect(alertBox).toHaveTextContent('45 min');
  });

  test('[TC-F-20] wyszukiwanie po numerze pokoju filtruje tabelę sprzętu (WF-13)', async () => {
    const user = userEvent.setup();
    render(<PorterView showToast={vi.fn()} />);
    await screen.findByText(/ALERTY PRZETRZYMAŃ/i);

    await user.type(screen.getByPlaceholderText('Szukaj pokoju lub sprzętu…'), '408');
    const table = getTable();
    expect(within(table).getByText('Odkurzacz #2')).toBeInTheDocument();
    expect(within(table).queryByText('Żelazko #1')).not.toBeInTheDocument();
    expect(within(table).queryByText('Odkurzacz #1')).not.toBeInTheDocument();
  });

  test('[TC-F-21] wyszukiwanie po nazwisku (WF-13)', async () => {
    const user = userEvent.setup();
    render(<PorterView showToast={vi.fn()} />);
    await screen.findByText(/ALERTY PRZETRZYMAŃ/i);

    await user.type(screen.getByPlaceholderText('Szukaj pokoju lub sprzętu…'), 'zaimenko');
    const table = getTable();
    expect(within(table).getByText('Żelazko #1')).toBeInTheDocument();
    expect(within(table).queryByText('Odkurzacz #2')).not.toBeInTheDocument();
  });

  test('[TC-F-22] brak wyników → komunikat', async () => {
    const user = userEvent.setup();
    render(<PorterView showToast={vi.fn()} />);
    await screen.findByText(/ALERTY PRZETRZYMAŃ/i);
    await user.type(screen.getByPlaceholderText('Szukaj pokoju lub sprzętu…'), 'xyz');
    expect(screen.getByText(/Brak sprzętu pasującego do frazy/)).toBeInTheDocument();
  });

  test('[TC-F-23] wydanie sprzętu wysyła wybrany pokój do API (WF-09)', async () => {
    const borrowSpy = vi
      .spyOn(api, 'borrowEquipment')
      .mockResolvedValue({ message: 'Wydano: Odkurzacz #1 → Pokój 105', loan: { id: 99 } });
    const showToast = vi.fn();
    const user = userEvent.setup();
    render(<PorterView showToast={showToast} />);
    await screen.findByText(/ALERTY PRZETRZYMAŃ/i);

    await user.click(screen.getByRole('button', { name: /Wydaj sprzęt Odkurzacz #1/ }));
    expect(borrowSpy).toHaveBeenCalledWith({ resourceId: 4, userId: 1 });
    expect(showToast).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Wydano: Odkurzacz #1 → Pokój 105', undoLabel: 'Cofnij' })
    );
  });
});
