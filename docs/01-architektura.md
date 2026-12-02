# 1. Architektura systemu

[← Spis treści](README.md)

## 1.1. Przegląd

DormShare jest **monolitem webowym**: jeden proces Node.js (Express) udostępnia jednocześnie
REST API (`/api/*`) oraz zbudowaną aplikację kliencką React (SPA). Dane przechowywane są w bazie
**PostgreSQL**, do której backend łączy się przez **Prisma ORM**.

```mermaid
flowchart LR
    subgraph Klient["Przeglądarka (komputer / telefon)"]
        SPA["Aplikacja React (SPA)<br/>LoginPage · StudentView · PorterView"]
    end

    subgraph Monolit["Kontener dormshare-app (Node.js 20)"]
        STATIC["express.static<br/>frontend/dist"]
        API["REST API /api/*<br/>Express"]
        AUTH["Middleware<br/>authenticate · requireRole"]
        CTRL["Kontrolery<br/>auth · laundry · porter"]
        PRISMA["Prisma Client"]
    end

    DB[("PostgreSQL 15<br/>kontener dormshare-db")]

    SPA -- "GET / (HTML, JS, CSS)" --> STATIC
    SPA -- "fetch /api/... + JWT" --> API
    API --> AUTH --> CTRL --> PRISMA --> DB
```

| Warstwa | Technologia | Odpowiedzialność |
|---|---|---|
| Prezentacja | React 18, Vite 5, Tailwind CSS 3 | Interfejs mieszkańca i portiera, walidacja formularzy, widok responsywny |
| Klient API | `frontend/src/api.js` (fetch) | Wywołania REST, dołączanie tokenu JWT, obsługa błędów i wygaśnięcia sesji |
| Aplikacja | Node.js 20, Express 4 | Routing, uwierzytelnianie, autoryzacja ról, reguły biznesowe |
| Dostęp do danych | Prisma ORM 5 | Mapowanie obiektowo-relacyjne, transakcje, synchronizacja schematu |
| Dane | PostgreSQL 15 | Trwałe przechowywanie użytkowników, zasobów, rezerwacji i wypożyczeń |
| Uruchomienie | Docker, Docker Compose | Kontener aplikacji + kontener bazy, jednolite środowisko |

## 1.2. Struktura repozytorium

```text
dormshare-system/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma          # Model danych
│   │   └── seed.js                # Dane startowe (konta, pralki, sprzęt)
│   ├── src/
│   │   ├── app.js                 # Konfiguracja Express: trasy, SPA, obsługa błędów
│   │   ├── index.js               # Start serwera (port 4000)
│   │   ├── db.js                  # Instancja Prisma Client
│   │   ├── controllers/           # authController, laundryController, porterController
│   │   ├── middlewares/           # authMiddleware (JWT, role), roleMiddleware
│   │   ├── routes/                # authRoutes, laundryRoutes, porterRoutes
│   │   └── utils/time.js          # Reguły czasowe: sloty, tydzień, przetrzymania
│   └── tests/                     # Testy Jest + Supertest (unit + integracyjne)
├── frontend/
│   └── src/
│       ├── App.jsx                # Sesja, wybór widoku wg roli, powiadomienia
│       ├── api.js                 # Klient REST API
│       ├── pages/LoginPage.jsx    # Ekran logowania
│       ├── components/            # Navbar, StudentView, WeekStrip, PorterView
│       ├── utils/slots.js         # Stan czasowy slotu (minął / trwa / można anulować)
│       └── __tests__/             # Testy Vitest + Testing Library
├── docs/                          # Ta dokumentacja
├── Dockerfile                     # Build frontendu + obraz produkcyjny + obraz testowy
├── docker-compose.yml             # Usługi: postgres, app, tests (profil "test")
└── DormShare - *.command          # Skrypty macOS uruchamiane dwuklikiem
```

## 1.3. Przepływ żądania — rezerwacja pralki

```mermaid
sequenceDiagram
    actor M as Mieszkaniec
    participant UI as StudentView (React)
    participant API as Express /api/laundry
    participant MW as authenticate + requireRole
    participant C as laundryController
    participant DB as PostgreSQL

    M->>UI: klik „Rezerwuj” → „Potwierdź rezerwację”
    UI->>API: POST /api/laundry/bookings {resourceId, bookingDate, timeSlot}<br/>Authorization: Bearer JWT
    API->>MW: weryfikacja podpisu i ważności tokenu
    MW->>DB: SELECT użytkownik (id z tokenu)
    MW-->>API: req.user = {id, role: STUDENT}
    API->>C: createLaundryBooking
    C->>C: walidacja: format daty, slot z grafiku, termin nie wsteczny
    C->>DB: BEGIN (SERIALIZABLE)
    C->>DB: pralka istnieje i jest sprawna? (WF-05/10)
    C->>DB: liczba aktywnych rezerwacji w tygodniu < 2? (WF-06)
    C->>DB: slot wolny? (WF-05)
    C->>DB: INSERT LaundryBooking + COMMIT
    C-->>UI: 201 {booking}
    UI->>API: GET /api/laundry/slots?date=…
    UI-->>M: komunikat „Rezerwacja została pomyślnie zapisana”, odświeżony grafik
```

Jeśli którakolwiek reguła nie jest spełniona, kontroler zwraca kod błędu (`409` — slot zajęty,
`422` — limit / pralka w naprawie / termin wsteczny) z komunikatem po polsku, który frontend
wyświetla w powiadomieniu.

## 1.4. Uwierzytelnianie i autoryzacja

```mermaid
sequenceDiagram
    participant UI as LoginPage
    participant A as POST /api/auth/login
    participant DB as PostgreSQL
    UI->>A: {email, password}
    A->>DB: SELECT User WHERE email
    A->>A: bcrypt.compare(password, password_hash)
    A-->>UI: 200 {token (JWT, 8 h), user} lub 401
    Note over UI: token w sessionStorage,<br/>dołączany do każdego zapytania
    UI->>A: GET /api/auth/me (po odświeżeniu strony)
    A-->>UI: 200 {user} lub 401 → ekran logowania
```

* **Hasła** przechowywane są wyłącznie jako skrót **bcrypt** (koszt 10).
* **Token JWT** (HS256) zawiera identyfikator użytkownika i rolę; ważność domyślnie 8 godzin
  (`JWT_EXPIRES_IN`). Klucz podpisu pochodzi ze zmiennej `JWT_SECRET`.
* Middleware `authenticate` przy każdym zapytaniu weryfikuje token **i** sprawdza, czy konto nadal
  istnieje w bazie.
* Middleware `requireRole('PORTER')` / `requireRole('STUDENT')` wymusza uprawnienia (WF-02).
  Rola pochodzi z bazy, a nie z nagłówków wysyłanych przez przeglądarkę — nie da się jej podmienić.
* Rezerwacja zawsze zapisywana jest na **zalogowanego** mieszkańca; anulować można tylko **własną**
  rezerwację; portier wydający sprzęt jest zapisywany z tokenu.
* Odpowiedź `401` z dowolnego zapytania powoduje wylogowanie i powrót do ekranu logowania.

| Trasa | Bez logowania | Mieszkaniec | Portier |
|---|:---:|:---:|:---:|
| `POST /api/auth/login`, `GET /api/health` | ✔ | ✔ | ✔ |
| `GET /api/auth/me`, `GET /api/laundry/slots` | ✘ 401 | ✔ | ✔ |
| `POST/DELETE /api/laundry/bookings` | ✘ 401 | ✔ | ✘ 403 |
| `/api/porter/*` | ✘ 401 | ✘ 403 | ✔ |

## 1.5. Spójność danych i współbieżność

* **Rezerwacja slotu** wykonywana jest w transakcji o poziomie izolacji `SERIALIZABLE`. Gdy dwie
  osoby rezerwują ten sam slot w tej samej chwili, tylko jedna transakcja się powiedzie, a druga
  otrzyma `409` (test TC-L-10).
* **Wydanie sprzętu** zmienia status zasobu warunkowo (`UPDATE … WHERE status = 'AVAILABLE'`),
  co wyklucza podwójne wydanie tego samego przedmiotu (test TC-P-05).
* Przy każdym odczycie grafiku/panelu backend:
  * zamyka minione rezerwacje (`ACTIVE → COMPLETED`), dzięki czemu nie blokują limitu tygodniowego,
  * oznacza wypożyczenia po terminie (`ACTIVE → OVERDUE`) na potrzeby alertów (WF-11).

## 1.6. Czas i strefa czasowa

Wszystkie reguły czasowe (sloty 14:00–22:00, tydzień poniedziałek–niedziela, 30 minut na
anulowanie, 3 godziny wypożyczenia) liczone są w strefie **Europe/Warsaw** — ustawionej w kontenerach
zmienną `TZ`. Frontend liczy stan slotu („Teraz”, „Termin minął”) według zegara przeglądarki i
odświeża go co minutę; ostateczną decyzję zawsze podejmuje backend.

## 1.7. Frontend

| Element | Plik | Rola |
|---|---|---|
| `App` | `App.jsx` | Weryfikacja sesji (`/auth/me`), wybór widoku wyłącznie według roli konta, globalne powiadomienia (toast) z „Cofnij” |
| `LoginPage` | `pages/LoginPage.jsx` | Formularz logowania, walidacja, szybki wybór konta testowego |
| `Navbar` | `components/Navbar.jsx` | Logo, pokój zalogowanego użytkownika, „Wyloguj”, zakładki mieszkańca |
| `StudentView` | `components/StudentView.jsx` | Grafik pralek (tabela na desktopie, zakładki pralek na telefonie), rezerwacja z potwierdzeniem, limit tygodniowy, katalog sprzętu, „Moje rezerwacje i wypożyczenia” |
| `WeekStrip` | `components/WeekStrip.jsx` | Pasek 7 dni z liczbą wolnych terminów i znacznikiem własnej rezerwacji |
| `PorterView` | `components/PorterView.jsx` | Alerty przetrzymań, ewidencja sprzętu z wyszukiwarką, wydanie/zwrot, stan techniczny pralek |
| `api` | `api.js` | Jedyne miejsce komunikacji z backendem |

Interfejs jest responsywny (Tailwind, punkty przełamania `sm`/`md`) i dostosowany do obsługi
klawiaturą (etykiety `aria-*`, zamykanie okien klawiszem Esc).
