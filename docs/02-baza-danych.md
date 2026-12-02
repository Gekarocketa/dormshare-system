# 2. Baza danych

[← Spis treści](README.md)

Baza **PostgreSQL 15**, schemat definiowany w `backend/prisma/schema.prisma` i synchronizowany
poleceniem `prisma db push` (automatycznie przy starcie kontenera).

## 2.1. Diagram ERD

```mermaid
erDiagram
    User ||--o{ LaundryBooking : "rezerwuje"
    User ||--o{ EquipmentLoan : "wypożycza (StudentLoans)"
    User ||--o{ EquipmentLoan : "wydaje (PorterLoans)"
    Resource ||--o{ LaundryBooking : "dotyczy"
    Resource ||--o{ EquipmentLoan : "dotyczy"

    User {
        int id PK
        string email UK
        string password_hash
        string full_name
        string room_number
        string phone "opcjonalny"
        string role "STUDENT | PORTER"
        datetime created_at
    }
    Resource {
        int id PK
        string name
        string category "WASHING_MACHINE | EQUIPMENT"
        string status "AVAILABLE | BORROWED | MAINTENANCE"
        string description
    }
    LaundryBooking {
        int id PK
        int user_id FK
        int resource_id FK
        string booking_date "YYYY-MM-DD"
        string time_slot "np. 18:00 - 20:00"
        string status "ACTIVE | CANCELLED | COMPLETED"
        datetime created_at
    }
    EquipmentLoan {
        int id PK
        int user_id FK "mieszkaniec"
        int resource_id FK
        int porter_id FK "portier"
        datetime borrowed_at
        datetime due_at "borrowed_at + 3 h"
        datetime returned_at "null do zwrotu"
        string status "ACTIVE | OVERDUE | RETURNED"
    }
```

## 2.2. Tabele

### `User` — użytkownicy systemu
| Kolumna | Typ | Opis |
|---|---|---|
| `id` | `SERIAL` PK | Identyfikator |
| `email` | `TEXT` UNIQUE | Login (zapisywany małymi literami) |
| `password_hash` | `TEXT` | Skrót bcrypt hasła |
| `full_name` | `TEXT` | Imię i nazwisko |
| `room_number` | `TEXT` | Numer pokoju; dla portiera „Portiernia” |
| `phone` | `TEXT` NULL | Telefon kontaktowy (widoczny tylko dla portiera) |
| `role` | `TEXT` | `STUDENT` lub `PORTER` |
| `created_at` | `TIMESTAMP` | Data utworzenia konta |

### `Resource` — zasoby wspólne (pralki i sprzęt)
| Kolumna | Typ | Opis |
|---|---|---|
| `category` | `TEXT` | `WASHING_MACHINE` (pralka) lub `EQUIPMENT` (sprzęt na portierni) |
| `status` | `TEXT` | `AVAILABLE` — dostępny/sprawny, `BORROWED` — wypożyczony (tylko sprzęt), `MAINTENANCE` — w naprawie |

### `LaundryBooking` — rezerwacje pralek
| Kolumna | Opis |
|---|---|
| `booking_date`, `time_slot` | Dzień i 2-godzinny przedział (`14:00 - 16:00`, `16:00 - 18:00`, `18:00 - 20:00`, `20:00 - 22:00`) |
| `status` | `ACTIVE` — aktywna, `CANCELLED` — anulowana przez mieszkańca, `COMPLETED` — termin minął |

Indeksy: `(booking_date, resource_id, time_slot)` — sprawdzanie zajętości slotu;
`(user_id, status, booking_date)` — liczenie limitu tygodniowego.

### `EquipmentLoan` — wypożyczenia sprzętu
| Kolumna | Opis |
|---|---|
| `user_id` / `porter_id` | Mieszkaniec, który wypożyczył / portier, który wydał |
| `due_at` | Termin zwrotu = `borrowed_at + 3 h` |
| `status` | `ACTIVE` — w terminie, `OVERDUE` — po terminie (alert WF-11), `RETURNED` — zwrócony |

Indeksy: `(resource_id, status)`, `(user_id, status)`.

Wszystkie klucze obce mają `ON DELETE CASCADE`.

## 2.3. Cykle życia statusów

```mermaid
stateDiagram-v2
    direction LR
    state "Rezerwacja (LaundryBooking)" as B {
        [*] --> ACTIVE : POST /bookings
        ACTIVE --> CANCELLED : DELETE ≥ 30 min przed startem
        ACTIVE --> COMPLETED : koniec slotu (automatycznie)
    }
```

```mermaid
stateDiagram-v2
    direction LR
    state "Wypożyczenie (EquipmentLoan)" as L {
        [*] --> ACTIVE : wydanie (portier)
        ACTIVE --> OVERDUE : minął due_at (automatycznie)
        ACTIVE --> RETURNED : zwrot
        OVERDUE --> RETURNED : zwrot
        RETURNED --> ACTIVE : „Cofnij” (≤ 60 s)
        ACTIVE --> [*] : „Cofnij” wydania (≤ 60 s, rekord usuwany)
    }
```

Status zasobu (`Resource.status`) zmienia się razem z wypożyczeniem:
`AVAILABLE → BORROWED` przy wydaniu, `BORROWED → AVAILABLE` przy zwrocie. Portier może przełączać
`AVAILABLE ↔ MAINTENANCE` (WF-10), ale nie dla sprzętu, który jest właśnie wypożyczony.

## 2.4. Dane startowe (`prisma/seed.js`)

Przy pierwszym uruchomieniu (pusta baza) wgrywane są:

| Rodzaj | Dane |
|---|---|
| Mieszkańcy | 105 — Marek Nowak, 214 — Yevhen Zaimenko, 312 — Anna Wiśniewska, 408 — Piotr Zieliński (`studentNNN@dorm.pl`) |
| Portier | Jan Kowalski (`portier@dorm.pl`) |
| Hasło | `demo123` dla wszystkich kont (zmienna `SEED_PASSWORD`) |
| Pralki | Pralka #1, Pralka #2 — sprawne; Pralka #3 — w naprawie |
| Sprzęt | Odkurzacz #1, Odkurzacz #2, Żelazko #1, Blacha do pieczenia #1 |
| Wypożyczenia | Odkurzacz #2 → pokój 408, **po terminie** o 45 min (prezentacja alertu WF-11); Żelazko #1 → pokój 214, w terminie; Blacha → pokój 214, zwrócona wczoraj (historia WF-12) |
| Rezerwacje | Jedna zakończona rezerwacja pokoju 214 z wczoraj; grafik na dziś i kolejne dni jest wolny |

Polecenia:
```bash
node prisma/seed.js           # wgrywa dane tylko do pustej bazy (bezpieczne przy każdym starcie)
node prisma/seed.js --reset   # czyści bazę i wgrywa dane od nowa
```
