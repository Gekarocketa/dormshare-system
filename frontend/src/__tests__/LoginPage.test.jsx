/**
 * Testy komponentu ekranu logowania (WF-01).
 */
import React from 'react';
import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LoginPage from '../pages/LoginPage';
import { api } from '../api';

function setup() {
  const onLogin = vi.fn();
  const user = userEvent.setup();
  render(<LoginPage onLogin={onLogin} />);
  return { onLogin, user };
}

describe('LoginPage', () => {
  test('[TC-F-11] puste pola → komunikaty walidacji, brak zapytania do serwera', async () => {
    const loginSpy = vi.spyOn(api, 'login');
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Zaloguj' }));

    expect(screen.getByText('Podaj adres e-mail.')).toBeInTheDocument();
    expect(screen.getByText('Podaj hasło.')).toBeInTheDocument();
    expect(loginSpy).not.toHaveBeenCalled();
  });

  test('[TC-F-12] niepoprawny e-mail i za krótkie hasło', async () => {
    const { user } = setup();
    await user.type(screen.getByLabelText('Adres e-mail'), 'student214');
    await user.type(screen.getByLabelText('Hasło'), '123');
    await user.click(screen.getByRole('button', { name: 'Zaloguj' }));

    expect(screen.getByText('Niepoprawny format adresu e-mail.')).toBeInTheDocument();
    expect(screen.getByText('Hasło musi mieć co najmniej 6 znaków.')).toBeInTheDocument();
  });

  test('[TC-F-13] poprawne dane → logowanie przez API i przekazanie użytkownika', async () => {
    const student = { id: 2, role: 'STUDENT', room_number: '214', full_name: 'Yevhen Zaimenko' };
    const loginSpy = vi.spyOn(api, 'login').mockResolvedValue(student);
    const { user, onLogin } = setup();

    await user.type(screen.getByLabelText('Adres e-mail'), 'Student214@dorm.pl');
    await user.type(screen.getByLabelText('Hasło'), 'demo123');
    await user.click(screen.getByRole('button', { name: 'Zaloguj' }));

    expect(loginSpy).toHaveBeenCalledWith('student214@dorm.pl', 'demo123');
    expect(onLogin).toHaveBeenCalledWith(student);
  });

  test('[TC-F-14] błąd z serwera jest wyświetlany użytkownikowi', async () => {
    vi.spyOn(api, 'login').mockRejectedValue(new Error('Nieprawidłowy e-mail lub hasło.'));
    const { user, onLogin } = setup();

    await user.type(screen.getByLabelText('Adres e-mail'), 'student214@dorm.pl');
    await user.type(screen.getByLabelText('Hasło'), 'zlehaslo');
    await user.click(screen.getByRole('button', { name: 'Zaloguj' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Nieprawidłowy e-mail lub hasło.');
    expect(onLogin).not.toHaveBeenCalled();
  });

  test('[TC-F-15] przycisk konta testowego wypełnia formularz', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: /Portiernia/ }));
    expect(screen.getByLabelText('Adres e-mail')).toHaveValue('portier@dorm.pl');
    expect(screen.getByLabelText('Hasło')).toHaveValue('demo123');
  });
});
