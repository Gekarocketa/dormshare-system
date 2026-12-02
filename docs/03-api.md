# 3. Dokumentacja REST API

[← Spis treści](README.md)

* Adres bazowy: `http://localhost:4000/api`
* Format danych: JSON (`Content-Type: application/json`)
* Uwierzytelnianie: nagłówek `Authorization: Bearer <token>` (token z `POST /api/auth/login`)
* Komunikaty błędów zwracane są w polu `message` (po polsku) i wyświetlane w interfejsie bez zmian.

## 3.1. Kody odpowiedzi

| Kod | Znaczenie w DormShare |
|---|---|
| `200` / `201` | Operacja wykonana / zasób utworzony |
| `400` | Niekompletne lub niepoprawne dane (format daty, slot spoza grafiku, zły JSON, niedozwolony status) |
| `401` | Brak tokenu, token nieważny lub wygasły, błędny e-mail lub hasło |
| `403` | Zalogowany, ale bez uprawnień (rola, cudza rezerwacja) |
| `404` | Zasób nie istnieje (rezerwacja, pralka, sprzęt, mieszkaniec, nieznana trasa API) |
| `409` | Konflikt — slot lub sprzęt został właśnie zajęty przez kogoś innego |
| `422` | Naruszona reguła biznesowa (limit tygodniowy, pralka w naprawie, termin wsteczny, 30 minut, okno „Cofnij”) |
| `500` / `503` | Błąd serwera / brak połączenia z bazą (healthcheck) |

## 3.2. Przegląd tras

| Metoda | Trasa | Rola | Wymaganie |
|---|---|---|---|
| POST | [`/auth/login`](#post-apiauthlogin) | — | WF-01 |
| GET | [`/auth/me`](#get-apiauthme) | każda | WF-01 |
| GET | [`/laundry/slots`](#get-apilaundryslotsdateyyyy-mm-dd) | każda | WF-03, WF-08, WF-12 |
| POST | [`/laundry/bookings`](#post-apilaundrybookings) | mieszkaniec | WF-04, WF-05, WF-06, WF-10 |
| DELETE | [`/laundry/bookings/:id`](#delete-apilaundrybookingsid) | mieszkaniec | WF-07 |
| GET | [`/porter/dashboard`](#get-apiporterdashboard) | portier | WF-08, WF-11 |
| POST | [`/porter/loans/borrow`](#post-apiporterloansborrow) | portier | WF-09 |
| POST | [`/porter/loans/:id/return`](#post-apiporterloansidreturn) | portier | WF-09 |
| POST | [`/porter/loans/:id/undo`](#post-apiporterloansidundo-i-reopen) | portier | — („Cofnij”) |
| POST | [`/porter/loans/:id/reopen`](#post-apiporterloansidundo-i-reopen) | portier | — („Cofnij”) |
| PATCH | [`/porter/resources/:id/status`](#patch-apiporterresourcesidstatus) | portier | WF-10 |
| GET | [`/health`](#get-apihealth) | — | — |

---

## 3.3. Uwierzytelnianie

### `POST /api/auth/login`
Logowanie e-mailem i hasłem. E-mail jest nieczuły na wielkość liter.

**Żądanie**
```json
{ "email": "student214@dorm.pl", "password": "demo123" }
```

**Odpowiedź 200**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIs…",
  "user": {
    "id": 2,
    "email": "student214@dorm.pl",
    "full_name": "Yevhen Zaimenko",
    "room_number": "214",
    "role": "STUDENT"
  }
}
```

| Błąd | Kiedy |
|---|---|
| `400` „Podaj adres e-mail i hasło.” | brak pola |
| `400` „Niepoprawny format adresu e-mail.” | e-mail bez `@` / domeny |
| `401` „Nieprawidłowy e-mail lub hasło.” | złe hasło lub nieistniejące konto (ten sam komunikat — nie ujawnia, które konta istnieją) |

### `GET /api/auth/me`
Zwraca zalogowanego użytkownika — używane przez frontend do odtworzenia sesji po odświeżeniu.
```json
{ "user": { "id": 2, "email": "student214@dorm.pl", "full_name": "Yevhen Zaimenko", "room_number": "214", "role": "STUDENT" } }
```

---

## 3.4. Pralnia

### `GET /api/laundry/slots?date=YYYY-MM-DD`
Grafik pralek na wybrany dzień (domyślnie dziś) oraz dane zalogowanego mieszkańca.
Przed odpowiedzią zamyka minione rezerwacje i oznacza przetrzymane wypożyczenia.

**Odpowiedź 200** (skrócona)
```json
{
  "date": "2026-12-04",
  "timeSlots": ["14:00 - 16:00", "16:00 - 18:00", "18:00 - 20:00", "20:00 - 22:00"],
  "currentUser": { "id": 2, "room_number": "214", "role": "STUDENT", "…": "…" },
  "userActiveBookingsCount": 1,
  "weeklyLimit": 2,
  "washingMachines": [
    { "id": 1, "name": "Pralka #1", "category": "WASHING_MACHINE", "status": "AVAILABLE", "description": "…" }
  ],
  "bookings": [
    { "id": 7, "resource_id": 1, "time_slot": "18:00 - 20:00", "status": "ACTIVE",
      "user": { "id": 1, "full_name": "Marek Nowak", "room_number": "105" } }
  ],
  "userBookings": [
    { "id": 3, "booking_date": "2026-12-03", "time_slot": "20:00 - 22:00", "status": "ACTIVE", "resource": { "name": "Pralka #2" } },
    { "id": 1, "booking_date": "2026-12-01", "time_slot": "16:00 - 18:00", "status": "COMPLETED", "resource": { "name": "Pralka #1" } }
  ],
  "userLoans": [
    { "id": 2, "status": "ACTIVE", "due_at": "2026-12-02T19:17:41.504Z", "isOverdue": false, "delayMinutes": 0,
      "resource": { "name": "Żelazko #1" } }
  ],
  "equipment": [
    { "id": 5, "name": "Odkurzacz #2", "status": "BORROWED",
      "activeLoan": { "status": "OVERDUE", "isOverdue": true, "delayMinutes": 47,
                      "user": { "full_name": "Piotr Zieliński", "room_number": "408" } } }
  ]
}
```

| Pole | Opis |
|---|---|
| `bookings` | Aktywne rezerwacje wszystkich mieszkańców na wybrany dzień (zajęte sloty) |
| `userActiveBookingsCount` | Aktywne rezerwacje zalogowanego mieszkańca w **bieżącym** tygodniu kalendarzowym |
| `userBookings` | Nadchodzące (`ACTIVE`, rosnąco) + 3 ostatnie zakończone (`COMPLETED`) — bez anulowanych |
| `userLoans` | Wypożyczenia mieszkańca: aktywne/przetrzymane + 3 ostatnio zwrócone |
| `equipment` | Katalog sprzętu ze statusem; dane wypożyczającego bez e-maila i telefonu |

Nieprawidłowy parametr `date` → grafik na dziś.

### `POST /api/laundry/bookings`
Rezerwacja slotu na **zalogowanego** mieszkańca (pole `userId`, jeśli zostanie wysłane, jest ignorowane).

**Żądanie**
```json
{ "resourceId": 1, "bookingDate": "2026-12-04", "timeSlot": "16:00 - 18:00" }
```

**Odpowiedź 201**
```json
{
  "message": "Rezerwacja została pomyślnie zapisana",
  "booking": {
    "id": 4, "user_id": 2, "resource_id": 1,
    "booking_date": "2026-12-04", "time_slot": "16:00 - 18:00", "status": "ACTIVE",
    "user": { "id": 2, "full_name": "Yevhen Zaimenko", "room_number": "214" },
    "resource": { "id": 1, "name": "Pralka #1" }
  }
}
```

Kolejność walidacji i błędy:

| # | Reguła | Kod | Komunikat |
|---|---|---|---|
| 1 | Komplet danych | 400 | Brakuje wymaganych danych rezerwacji (pralka, data lub przedział godzinowy). |
| 2 | Slot z grafiku | 400 | Nieprawidłowy przedział godzinowy |
| 3 | Format daty | 400 | Nieprawidłowy format daty rezerwacji (wymagany YYYY-MM-DD). |
| 4 | Termin nie minął | 422 | Nie można dokonać rezerwacji na termin wsteczny |
| 5 | Pralka istnieje | 404 | Wybrana pralka nie istnieje. |
| 6 | Pralka sprawna (WF-05, WF-10) | 422 | Wybrana pralka jest w naprawie |
| 7 | Limit 2 / tydzień (WF-06) | 422 | Przekroczono limit 2 rezerwacji w tygodniu |
| 8 | Slot wolny (WF-05) | 409 | Wybrany termin został właśnie zajęty przez innego mieszkańca |

Kroki 5–8 wykonywane są w jednej transakcji `SERIALIZABLE`.

### `DELETE /api/laundry/bookings/:id`
Anulowanie własnej rezerwacji.

**Odpowiedź 200**
```json
{ "message": "Rezerwacja została anulowana", "booking": { "id": 4, "status": "CANCELLED", "…": "…" } }
```

| Kod | Kiedy |
|---|---|
| 400 | Zły identyfikator lub rezerwacja już anulowana / zakończona |
| 403 | Rezerwacja należy do innego mieszkańca |
| 404 | Rezerwacja nie istnieje |
| 422 | Do startu zostało mniej niż 30 minut (WF-07) |

---

## 3.5. Portiernia

### `GET /api/porter/dashboard`
Dane panelu portierni.

**Odpowiedź 200** (skrócona)
```json
{
  "porter": { "id": 5, "full_name": "Jan Kowalski", "role": "PORTER", "…": "…" },
  "equipment": [
    { "id": 4, "name": "Odkurzacz #1", "status": "AVAILABLE", "activeLoan": null }
  ],
  "overdueLoans": [
    {
      "id": 1, "status": "OVERDUE", "isOverdue": true, "delayMinutes": 47,
      "borrowed_at": "2026-12-02T13:32:41.504Z", "due_at": "2026-12-02T16:32:41.504Z",
      "user": { "full_name": "Piotr Zieliński", "room_number": "408", "email": "student408@dorm.pl", "phone": "+48 791 440 408" },
      "porter": { "id": 5, "full_name": "Jan Kowalski" },
      "resource": { "id": 5, "name": "Odkurzacz #2" }
    }
  ],
  "washingMachines": [ { "id": 1, "name": "Pralka #1", "status": "AVAILABLE" } ],
  "students": [ { "id": 1, "full_name": "Marek Nowak", "room_number": "105", "email": "…", "phone": "…" } ]
}
```

`overdueLoans` — wypożyczenia po terminie zwrotu (powyżej 3 godzin od wydania, WF-11),
z liczbą minut opóźnienia i danymi kontaktowymi mieszkańca.

### `POST /api/porter/loans/borrow`
Wydanie sprzętu mieszkańcowi na 3 godziny. Portier zapisywany jest z tokenu.

**Żądanie**
```json
{ "resourceId": 4, "userId": 1 }
```
**Odpowiedź 201**
```json
{
  "message": "Wydano: Odkurzacz #1 → Pokój 105",
  "loan": { "id": 9, "status": "ACTIVE", "borrowed_at": "…", "due_at": "… (+3 h)",
            "user": { "room_number": "105", "…": "…" }, "resource": { "name": "Odkurzacz #1" } }
}
```

| Kod | Kiedy |
|---|---|
| 400 | Brak `resourceId` lub `userId` |
| 404 | Sprzęt nie istnieje / to nie sprzęt (np. pralka) / odbiorca nie jest mieszkańcem |
| 409 | Ten sam sprzęt został wydany w tej samej chwili innej osobie |
| 422 | Sprzęt już wypożyczony lub w naprawie |

### `POST /api/porter/loans/:id/return`
Rejestracja zwrotu (`:id` — identyfikator wypożyczenia). Sprzęt wraca do statusu `AVAILABLE`.
```json
{ "message": "Odebrano zwrot: Żelazko #1 (Pokój 214)", "loan": { "status": "RETURNED", "returned_at": "…" } }
```
Błędy: `400` — zwrot już zarejestrowany, `404` — wypożyczenie nie istnieje.

### `POST /api/porter/loans/:id/undo` i `/reopen`
Obsługa przycisku **„Cofnij”** w powiadomieniu, dostępna przez 60 sekund od operacji:
* `undo` — cofa wydanie (usuwa wypożyczenie, sprzęt znów `AVAILABLE`),
* `reopen` — cofa zwrot (wypożyczenie znów `ACTIVE`/`OVERDUE`, sprzęt `BORROWED`).

Po upływie 60 s → `422`. Jeśli sprzęt został w międzyczasie wydany komuś innemu → `409`.

### `PATCH /api/porter/resources/:id/status`
Zmiana stanu technicznego pralki lub sprzętu (WF-10).

**Żądanie** (`status` opcjonalny — bez niego status jest przełączany)
```json
{ "status": "MAINTENANCE" }
```
**Odpowiedź 200**
```json
{ "message": "Pralka #2: zmieniono status na „W naprawie”", "resource": { "id": 2, "status": "MAINTENANCE", "…": "…" } }
```
Błędy: `400` — status inny niż `AVAILABLE`/`MAINTENANCE`, `404` — zasób nie istnieje,
`422` — sprzęt jest wypożyczony (najpierw zwrot).

---

## 3.6. Diagnostyka

### `GET /api/health`
```json
{ "status": "ok", "database": "ok", "service": "DormShare API", "timestamp": "2026-12-02T17:17:44.598Z" }
```
Gdy baza jest niedostępna → `503 { "status": "error", "database": "unavailable" }`.

## 3.7. Przykład z wiersza poleceń

```bash
TOKEN=$(curl -s -X POST http://localhost:4000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"student214@dorm.pl","password":"demo123"}' | sed 's/.*"token":"\([^"]*\)".*/\1/')

curl -s "http://localhost:4000/api/laundry/slots?date=2026-12-04" -H "Authorization: Bearer $TOKEN"

curl -s -X POST http://localhost:4000/api/laundry/bookings \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"resourceId":1,"bookingDate":"2026-12-04","timeSlot":"16:00 - 18:00"}'
```
