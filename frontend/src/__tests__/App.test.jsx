/**
 * Testy aplikacji: widok wynika wyłącznie z roli zalogowanego konta (WF-01, WF-02).
 */
import React from 'react';
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { STUDENT, PORTER, slotsResponse, dashboardResponse } from './fixtures';

vi.mock('../api', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    hasAuthToken: () => false,
    onUnauthorized: vi.fn(),
    api: {
      login: vi.fn(),
      me: vi.fn(),
      logout: vi.fn(),
      getLaundrySlots: vi.fn((date) => Promise.resolve(slotsResponse(date))),
      getPorterDashboard: vi.fn(() => Promise.resolve(dashboardResponse())),
    },
  };
});

const { api } = await import('../api');
const { default: App } = await import('../App');

async function loginAs(user, account) {
  api.login.mockResolvedValue(account);
  const ue = userEvent.setup();
  render(<App />);
  await ue.type(screen.getByLabelText('Adres e-mail'), account.email);
  await ue.type(screen.getByLabelText('Hasło'), 'demo123');
  await ue.click(screen.getByRole('button', { name: 'Zaloguj' }));
  return ue;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('App — role', () => {
  test('[TC-F-16] mieszkaniec po zalogowaniu widzi grafik swojego pokoju, bez przełącznika ról', async () => {
    await loginAs('student', STUDENT);
    expect(await screen.findByText('Grafik Pralni — Pokój 214')).toBeInTheDocument();
    expect(screen.queryByText(/Tryb demo/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Ewidencja Sprzętu/)).not.toBeInTheDocument();
    expect(api.getPorterDashboard).not.toHaveBeenCalled();
  });

  test('[TC-F-17] portier po zalogowaniu widzi wyłącznie panel portierni', async () => {
    await loginAs('porter', PORTER);
    expect(await screen.findByText(/Ewidencja Sprzętu i Nadzór Pralek/)).toBeInTheDocument();
    expect(screen.queryByText(/Grafik Pralni/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Tryb demo/)).not.toBeInTheDocument();
  });

  test('[TC-F-18] „Wyloguj” wraca do ekranu logowania', async () => {
    const ue = await loginAs('student', STUDENT);
    await screen.findByText('Grafik Pralni — Pokój 214');
    await ue.click(screen.getByRole('button', { name: /Wyloguj/ }));
    expect(screen.getByText('Zaloguj się')).toBeInTheDocument();
    expect(api.logout).toHaveBeenCalled();
  });
});
