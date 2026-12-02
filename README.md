# DormShare — System wspomagający rezerwację pralni oraz ewidencję wyposażenia wspólnego w domu studenckim

Projekt realizowany w ramach przedmiotu **Projekt systemu (PSAM)**.

---

## 1. Opis projektu
**DormShare** to aplikacja webowa działająca w architekturze klient–serwer, zaprojektowana w celu cyfryzacji i usprawnienia codziennego obiegu zasobów wspólnych w domu studenckim. System zastępuje tradycyjne, papierowe zeszyty na portierni i rozwiązuje problem kolejek, nakładających się terminów prania oraz braku kontroli nad wypożyczanym sprzętem gospodarczym (odkurzacze, żelazka, blachy do pieczenia).

Główne funkcjonalności systemu:
* **Moduł Mieszkańca (Studenta):** zdalny podgląd harmonogramu pralni w czasie rzeczywistym, rezerwacja wolnych slotów czasowych (z automatyczną walidacją limitów tygodniowych), anulowanie rezerwacji oraz podgląd dostępności sprzętu na portierni.
* **Moduł Portiera (Administratora):** uproszczony pulpit operacyjny umożliwiający błyskawiczne wydawanie i odbieranie sprzętu (w maksymalnie 3 kliknięciach), podgląd alertów o przetrzymaniach (> 3h) oraz zmianę statusu technicznego urządzeń (np. oznaczenie awarii pralki).

---

## 2. Zastosowane technologie

* **Frontend:** React.js (Vite), Tailwind CSS
* **Backend:** Node.js, Express.js (REST API)
* **Baza danych i ORM:** PostgreSQL, Prisma ORM
* **Uwierzytelnianie i bezpieczeństwo:** JSON Web Token (JWT), bcrypt
* **Testowanie:** Jest, Supertest (backend), Vitest, Testing Library (frontend)
* **Kontrola wersji i środowisko:** Git, Docker / Docker Compose

### Struktura projektu
```text
dormshare/
├── frontend/               # Aplikacja kliencka SPA(React + Vite)
│   ├── src/
│   │   ├── components/     # Komponenty UI (kalendarz, tabele, nawigacja)
│   │   ├── pages/          # Widoki (Panel Studenta, Panel Portiera, Logowanie)
│   │   └── App.jsx
│   └── package.json
├── backend/                # Serwer aplikacyjny REST API (Node.js + Express)
│   ├── src/
│   │   ├── controllers/    # Logika obsługi żądań i walidacja reguł biznesowych
│   │   ├── routes/         # Definicje endpointów API (/api/auth, /api/laundry, /api/porter)
│   │   ├── middlewares/    # Weryfikacja JWT i ról użytkowników
│   │   ├── utils/          # Reguły czasowe (sloty, tydzień, przetrzymania)
│   │   └── index.js        # Punkt wejścia serwera (API + serwowanie frontendu)
│   ├── prisma/
│   │   ├── schema.prisma   # Model danych (User, Resource, LaundryBooking, EquipmentLoan)
│   │   └── seed.js         # Dane początkowe (pralki, sprzęt, konta testowe)
│   ├── tests/              # Testy jednostkowe i integracyjne API (Jest + Supertest)
│   └── package.json
├── docs/                   # Dokumentacja techniczna (architektura, API, baza, testy)
├── Dockerfile              # Obraz monolitu: build frontendu + backend serwujący SPA i API
├── docker-compose.yml      # Aplikacja + baza PostgreSQL (docker compose up --build)
├── .gitignore
└── README.md
```

---

## 3. Szybki start (monolit w Dockerze) — zalecane

Frontend i backend działają jako **jedna aplikacja**: serwer Express udostępnia REST API pod `/api`
oraz zbudowany frontend React pod tym samym adresem. Baza PostgreSQL działa w osobnym kontenerze.

Wymagany jest tylko **Docker Desktop**.

```bash
git clone https://github.com/Gekarocketa/dormshare-system.git
cd dormshare-system
docker compose up --build
```

Po chwili aplikacja jest dostępna pod adresem **http://localhost:4000**.
Przy pierwszym starcie schemat bazy tworzy się automatycznie i wgrywane są dane startowe.
Dane są zachowywane między uruchomieniami (wolumen `postgres_data`).

| Konto | E-mail | Hasło |
|---|---|---|
| Mieszkaniec, pokój 214 | `student214@dorm.pl` | `demo123` |
| Mieszkaniec, pokój 105 / 312 / 408 | `student105@dorm.pl`, `student312@dorm.pl`, `student408@dorm.pl` | `demo123` |
| Portiernia | `portier@dorm.pl` | `demo123` |

Na macOS można też użyć skryptów uruchamianych dwuklikiem: **`DormShare - start.command`**,
`DormShare - stop.command`, `DormShare - reset danych.command`.

Przydatne polecenia:
```bash
docker compose down                                   # zatrzymanie
docker compose exec app node prisma/seed.js --reset   # przywrócenie danych startowych
docker compose down -v                                # usunięcie bazy razem z danymi
```

W środowisku produkcyjnym ustaw własny klucz JWT: `JWT_SECRET=<długi-losowy-ciąg> docker compose up --build -d`.

---

## 4. Uruchomienie bez Dockera (tryb deweloperski)

Wymagane: **Node.js 18+**, **PostgreSQL 15+** (lokalnie lub `docker compose up -d postgres`).

```bash
# Backend
cd backend
cp .env.example .env          # uzupełnij DATABASE_URL i JWT_SECRET
npm install
npm run db:setup              # utworzenie tabel + dane startowe
npm run dev                   # API: http://localhost:4000/api

# Frontend (drugi terminal) — z automatycznym przekierowaniem /api na backend
cd frontend
npm install
npm run dev                   # http://localhost:5173
```

Wersja produkcyjna bez Dockera: `cd frontend && npm run build`, a następnie `cd backend && npm start` —
backend udostępni zbudowany frontend z katalogu `frontend/dist` pod adresem http://localhost:4000.

---

## 5. REST API

Wszystkie trasy poza logowaniem wymagają nagłówka `Authorization: Bearer <token>`.

| Metoda | Trasa | Rola | Opis |
|---|---|---|---|
| POST | `/api/auth/login` | — | Logowanie (bcrypt), zwraca token JWT (WF-01) |
| GET | `/api/auth/me` | każda | Dane zalogowanego użytkownika |
| GET | `/api/laundry/slots?date=YYYY-MM-DD` | każda | Grafik pralek, moje rezerwacje i wypożyczenia (WF-03, WF-12) |
| POST | `/api/laundry/bookings` | mieszkaniec | Rezerwacja slotu: konflikt, naprawa, limit 2/tydzień, brak terminów wstecznych (WF-04–06) |
| DELETE | `/api/laundry/bookings/:id` | mieszkaniec | Anulowanie własnej rezerwacji ≥ 30 min przed startem (WF-07) |
| GET | `/api/porter/dashboard` | portier | Ewidencja sprzętu, alerty przetrzymań > 3 h (WF-08, WF-11) |
| POST | `/api/porter/loans/borrow` | portier | Wydanie sprzętu mieszkańcowi na 3 h (WF-09) |
| POST | `/api/porter/loans/:id/return` | portier | Rejestracja zwrotu (WF-09) |
| POST | `/api/porter/loans/:id/undo`, `/reopen` | portier | „Cofnij” tuż po wydaniu / zwrocie |
| PATCH | `/api/porter/resources/:id/status` | portier | Stan techniczny: `AVAILABLE` / `MAINTENANCE` (WF-10) |
| GET | `/api/health` | — | Stan serwera i połączenia z bazą |

---

## 6. Główna ścieżka użytkownika
W aktualnej wersji projektu zaimplementowano pełny przepływ głównej operacji biznesowej (**Rezerwacja terminu prania**):
1. Użytkownik otwiera aplikację i pobiera aktualny harmonogram dostępności pralek (`GET /api/laundry/slots`).
2. Użytkownik wybiera wolny przedział godzinowy i klika przycisk **„Rezerwuj”**.
3. Frontend wysyła żądanie `POST /api/laundry/bookings` do serwera Backend.
4. Backend weryfikuje dostępność terminu oraz limit użytkownika, po czym zapisuje rezerwację w bazie danych PostgreSQL.
5. Interfejs automatycznie odświeża siatkę godzinową, zmienia status wybranego slotu na zajęty i wyświetla potwierdzenie wykonania operacji.

---

## 7. Testy

109 testów automatycznych: backend (Jest + Supertest na prawdziwej bazie PostgreSQL) oraz frontend
(Vitest + Testing Library). Testy korzystają z osobnej bazy `dormshare_test`.

```bash
docker compose --profile test run --rm --build tests      # wszystkie testy w Dockerze
```
Na macOS: dwuklik **`DormShare - testy.command`** (raport zapisywany w `test-results/`).
Lokalnie: `cd backend && npm test`, `cd frontend && npm test`.

Strategia, katalog przypadków testowych i raport: [docs/07-testy.md](docs/07-testy.md).

---

## 8. Dokumentacja

Pełna dokumentacja techniczna znajduje się w katalogu [`docs/`](docs/README.md):
architektura, baza danych (ERD), REST API, macierz realizacji wymagań WF-01…WF-13,
instrukcja użytkownika ze zrzutami ekranu, uruchomienie i utrzymanie, testy.

---

## 9. Autorzy i podział ról w zespole

* **Yevhen Zaimenko** — Backend, architektura REST API, logika biznesowa rezerwacji i autoryzacja.
* **Ihor Komanov** — Frontend, interfejs użytkownika (UI/UX), responsywny widok kalendarza i panel mieszkańca.
* **Pavel Dzehilevich** — Projekt relacyjnej bazy danych, model Prisma ORM, migracje oraz panel portierni.
* **Dzmitry Vodzich** — Moduł statusów i raportów, scenariusze testowe, testy API oraz koordynacja dokumentacji.