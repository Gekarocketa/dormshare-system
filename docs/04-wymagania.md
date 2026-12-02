# 4. Realizacja wymagań funkcjonalnych (macierz śledzenia)

[← Spis treści](README.md)

Tabela łączy każde wymaganie z dokumentacji projektowej (sekcja 10.3, priorytety MoSCoW) z miejscem
implementacji oraz testami, które je weryfikują. Identyfikatory testów (`TC-…`) odpowiadają nazwom
testów w kodzie — opis w [07-testy.md](07-testy.md).

| ID | Wymaganie | Priorytet | Status |
|---|---|---|---|
| WF-01 | Uwierzytelnienie loginem (e-mail) i hasłem oraz wylogowanie | MUST | ✅ Zrealizowane |
| WF-02 | Uprawnienia na podstawie roli (Mieszkaniec / Portier) | MUST | ✅ Zrealizowane |
| WF-03 | Grafik pralek na wybrany dzień w przedziałach 2-godzinnych | MUST | ✅ Zrealizowane |
| WF-04 | Rezerwacja wolnego przedziału dla wybranej pralki | MUST | ✅ Zrealizowane |
| WF-05 | Blokada terminu zajętego lub niedostępnego | MUST | ✅ Zrealizowane |
| WF-06 | Limit 2 aktywnych rezerwacji w bieżącym tygodniu | MUST | ✅ Zrealizowane |
| WF-07 | Anulowanie własnej rezerwacji najpóźniej 30 min przed startem | SHOULD | ✅ Zrealizowane |
| WF-08 | Katalog wyposażenia ze statusem „Dostępny / Wypożyczony / W naprawie” | MUST | ✅ Zrealizowane |
| WF-09 | Wydanie przedmiotu na pokój/mieszkańca i rejestracja zwrotu | MUST | ✅ Zrealizowane (przedmioty; klucze — patrz uwagi) |
| WF-10 | Zmiana stanu technicznego („W naprawie”) wyklucza z rezerwacji | MUST | ✅ Zrealizowane |
| WF-11 | Alert dla przedmiotów przetrzymanych > 3 h | SHOULD | ✅ Zrealizowane |
| WF-12 | Lista przeszłych i nadchodzących rezerwacji + historia sprzętu | SHOULD | ✅ Zrealizowane |
| WF-13 | Szybkie wyszukiwanie mieszkańca po pokoju lub nazwisku | COULD | ✅ Zrealizowane |

---

### WF-01 — Logowanie i wylogowanie
* **Backend:** `POST /api/auth/login` (bcrypt + JWT), `GET /api/auth/me`; middleware `authenticate`
  (`backend/src/controllers/authController.js`, `backend/src/middlewares/authMiddleware.js`).
* **Frontend:** `LoginPage.jsx` (walidacja, komunikaty, konta testowe), przycisk „Wyloguj” w `Navbar.jsx`,
  automatyczne wylogowanie przy `401` (`api.js`, `App.jsx`).
* **Testy:** TC-A-01 … TC-A-09, TC-F-06, TC-F-08, TC-F-09, TC-F-11 … TC-F-15, TC-F-18.

### WF-02 — Role
* **Backend:** `requireRole('PORTER')` dla `/api/porter/*`, `requireRole('STUDENT')` dla rezerwacji;
  rola z bazy, nie z nagłówków klienta.
* **Frontend:** widok wybierany wyłącznie według roli konta — brak przełącznika ról.
* **Testy:** TC-A-10 … TC-A-13, TC-F-16, TC-F-17.

### WF-03 — Grafik pralek
* **Backend:** `GET /api/laundry/slots?date=` — pralki, sloty `14:00–22:00` co 2 h, zajęte terminy.
* **Frontend:** tabela pralek × slotów (desktop) / zakładki pralek (telefon), nawigacja dzień po dniu,
  pasek tygodniowy `WeekStrip` z liczbą wolnych terminów, oznaczenia „Teraz” i „Termin minął”.
* **Testy:** TC-U-01 … TC-U-03, TC-L-01 … TC-L-03, TC-F-01 … TC-F-05, TC-F-24.

### WF-04 — Rezerwacja
* **Backend:** `POST /api/laundry/bookings` — zapis na zalogowanego mieszkańca.
* **Frontend:** przycisk „Rezerwuj” → okno potwierdzenia → komunikat sukcesu i odświeżenie grafiku.
* **Testy:** TC-L-04 … TC-L-08, TC-F-26.

### WF-05 — Blokada zajętych / niedostępnych terminów
* **Backend:** sprawdzenie konfliktu w transakcji `SERIALIZABLE` (`409`), pralka w naprawie (`422`).
* **Frontend:** cudza rezerwacja jako „Zajęte”, pralka w naprawie wyłączona z siatki.
* **Testy:** TC-L-09 … TC-L-12 (w tym równoczesne rezerwacje), TC-F-24, TC-F-25.

### WF-06 — Limit 2 rezerwacji w tygodniu
* **Backend:** liczenie aktywnych rezerwacji w tygodniu kalendarzowym (pon.–niedz.) daty rezerwacji;
  anulowane i zakończone nie są liczone.
* **Frontend:** licznik „●● 2 / 2 w tygodniu” i ostrzeżenie po osiągnięciu limitu.
* **Testy:** TC-U-04, TC-L-13 … TC-L-17, TC-F-27, TC-F-28.

### WF-07 — Anulowanie (≥ 30 min przed startem)
* **Backend:** `DELETE /api/laundry/bookings/:id` — tylko własna rezerwacja, tylko ≥ 30 min przed startem.
* **Frontend:** przycisk „Anuluj” nieaktywny, gdy do startu zostało mniej niż 30 min.
* **Testy:** TC-L-18 … TC-L-21, TC-F-04.

### WF-08 — Katalog wyposażenia
* **Backend:** `equipment` w `GET /api/laundry/slots` (mieszkaniec) i `GET /api/porter/dashboard` (portier).
* **Frontend:** zakładka „Sprzęt na portierni” (mieszkaniec), tabela ewidencji (portier); statusy
  „Dostępny”, „Wypożyczony”, „W naprawie”, „Po terminie”.
* **Testy:** TC-P-01, TC-P-02.

### WF-09 — Wydanie i zwrot
* **Backend:** `POST /api/porter/loans/borrow` (termin zwrotu +3 h), `POST /api/porter/loans/:id/return`,
  „Cofnij” (`/undo`, `/reopen`), ochrona przed podwójnym wydaniem.
* **Frontend:** lista pokoi z wyszukiwaniem + „Wydaj”, przycisk „Odbierz zwrot”, „Cofnij” w powiadomieniu.
* **Testy:** TC-P-03 … TC-P-12, TC-F-23.
* **Uwagi:** wymaganie wspomina również **klucze**. Model danych obsługuje je bez zmian w kodzie —
  wystarczy dodać zasób kategorii `EQUIPMENT` o nazwie np. „Klucz — sala nauki”; w danych startowych
  znajdują się wyłącznie przedmioty.

### WF-10 — Stan techniczny
* **Backend:** `PATCH /api/porter/resources/:id/status` (`AVAILABLE` ↔ `MAINTENANCE`); rezerwacja
  i wydanie zasobu w naprawie są odrzucane (`422`).
* **Frontend:** przełączniki „Sprawna / W naprawie” w panelu portiera; pralka w naprawie
  wyszarzona w grafiku mieszkańca.
* **Testy:** TC-L-22, TC-P-13 … TC-P-15.

### WF-11 — Alert przetrzymania > 3 h
* **Backend:** automatyczna zmiana `ACTIVE → OVERDUE` po `due_at`, lista `overdueLoans` z minutami opóźnienia.
* **Frontend:** baner „ALERTY PRZETRZYMAŃ (POWYŻEJ 3 GODZ.)” z przyciskiem „Pokaż kontakt”,
  czerwone oznaczenie „Po terminie (+N min)” w tabeli.
* **Testy:** TC-U-05 … TC-U-07, TC-P-16 … TC-P-18, TC-F-19.

### WF-12 — Historia mieszkańca
* **Backend:** `userBookings` (nadchodzące + ostatnie zakończone), `userLoans` (aktywne + ostatnio zwrócone);
  automatyczne zamykanie minionych rezerwacji.
* **Frontend:** sekcja „Moje rezerwacje i wypożyczenia” — etykiety „Nadchodząca”, „Zakończona”,
  „Wypożyczony”, „Po terminie”, „Zwrócony”.
* **Testy:** TC-L-23 … TC-L-26, TC-F-29.

### WF-13 — Wyszukiwanie
* **Frontend:** pole „Szukaj pokoju lub sprzętu…” w panelu portiera (numer pokoju, nazwisko, nazwa
  sprzętu) oraz wyszukiwarka w liście pokoi przy wydawaniu sprzętu.
* **Testy:** TC-F-20 … TC-F-22.

---

## 4.1. Aspekty niefunkcjonalne zrealizowane w implementacji

| Obszar | Realizacja |
|---|---|
| Bezpieczeństwo | Hasła bcrypt, tokeny JWT z terminem ważności, autoryzacja ról po stronie serwera, brak danych kontaktowych innych mieszkańców w widoku mieszkańca, jednakowy komunikat dla złego hasła i nieistniejącego konta |
| Integralność danych | Transakcje (rezerwacja w izolacji `SERIALIZABLE`), warunkowe aktualizacje przy wydawaniu sprzętu, klucze obce |
| Użyteczność | Interfejs po polsku, komunikaty błędów w języku użytkownika, potwierdzenie rezerwacji, „Cofnij” dla operacji portiera |
| Responsywność | Widok tabeli na komputerze, zakładki pralek i karty sprzętu na telefonie (testowane w szerokości 390 px) |
| Dostępność | Etykiety `aria-*`, obsługa klawiatury (Esc zamyka okna), kontrastowe oznaczenia statusów (kolor + ikona + tekst) |
| Przenośność | Uruchomienie jednym poleceniem w Dockerze na macOS / Windows / Linux |
| Testowalność | 109 testów automatycznych (backend + frontend), osobna baza testowa |
