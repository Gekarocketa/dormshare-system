# 6. Uruchomienie, konfiguracja i utrzymanie

[← Spis treści](README.md)

## 6.1. Uruchomienie w Dockerze (zalecane)

Wymagany jest tylko **Docker Desktop** (macOS / Windows / Linux).

```bash
git clone https://github.com/Gekarocketa/dormshare-system.git
cd dormshare-system
docker compose up --build
```

Pierwsze uruchomienie trwa kilka minut (pobranie obrazów, build frontendu). Aplikacja jest gotowa,
gdy w logach pojawi się:

```text
dormshare-app  | [seed] Gotowe. Konta (hasło: demo123):
dormshare-app  | [DormShare Backend] Serwer nasłuchuje na http://localhost:4000
```

Adres aplikacji: **http://localhost:4000**.

### Co dzieje się przy starcie

```mermaid
flowchart LR
    A[docker compose up] --> B[postgres<br/>healthcheck pg_isready]
    B -->|healthy| C[app: prisma db push<br/>synchronizacja schematu]
    C --> D[app: node prisma/seed.js<br/>dane tylko do pustej bazy]
    D --> E[app: node src/index.js<br/>port 4000]
```

### Usługi Docker Compose

| Usługa | Obraz | Port | Opis |
|---|---|---|---|
| `postgres` | `postgres:15-alpine` | 5432 | Baza danych; dane w wolumenie `postgres_data` |
| `app` | budowany z `Dockerfile` | 4000 | Monolit: REST API + frontend |
| `tests` | `Dockerfile`, etap `test` | — | Testy automatyczne (profil `test`, uruchamiane na żądanie) |

### Dockerfile — etapy budowania

| Etap | Bazowy obraz | Zadanie |
|---|---|---|
| `frontend` | `node:20-bookworm-slim` | `npm ci` + `npm run build` → `frontend/dist` |
| `test` | `node:20-bookworm-slim` | Pełne zależności backendu i frontendu, uruchamia testy |
| (końcowy) | `node:20-bookworm-slim` | Zależności produkcyjne backendu, `prisma generate`, kopia `dist` do `/app/public` |

## 6.2. Skrypty macOS (dwuklik w Finderze)

| Plik | Działanie |
|---|---|
| `DormShare - start.command` | Uruchamia Docker Desktop (jeśli trzeba), aplikację w tle i otwiera przeglądarkę |
| `DormShare - stop.command` | Zatrzymuje aplikację (dane zostają) |
| `DormShare - reset danych.command` | Przywraca dane startowe (po potwierdzeniu) |
| `DormShare - testy.command` | Uruchamia wszystkie testy i zapisuje raport w `test-results/` |

Przy pierwszym uruchomieniu macOS może zablokować skrypt — wtedy prawy przycisk → **Otwórz** → **Otwórz**.

## 6.3. Najczęstsze polecenia

```bash
docker compose up -d                                   # start w tle
docker compose logs -f app                             # podgląd logów aplikacji
docker compose stop                                    # zatrzymanie (dane zostają)
docker compose exec app node prisma/seed.js --reset    # przywrócenie danych startowych
docker compose down -v                                 # usunięcie kontenerów RAZEM z danymi
docker compose up --build -d                           # przebudowa po zmianach w kodzie
docker compose --profile test run --rm tests           # testy automatyczne
```

## 6.4. Zmienne środowiskowe

| Zmienna | Domyślnie | Opis |
|---|---|---|
| `DATABASE_URL` | `postgresql://postgres:postgres@postgres:5432/dormshare` | Połączenie z bazą |
| `JWT_SECRET` | `zmien-mnie-na-dlugi-losowy-klucz` (compose) | Klucz podpisu tokenów — **w produkcji obowiązkowo własny** |
| `JWT_EXPIRES_IN` | `8h` | Ważność sesji |
| `PORT` | `4000` | Port serwera |
| `TZ` | `Europe/Warsaw` | Strefa czasowa reguł (sloty, tydzień, 30 min, 3 h) |
| `STATIC_DIR` | `frontend/dist` (lokalnie), `/app/public` (Docker) | Katalog zbudowanego frontendu |
| `CORS_ORIGIN` | brak (wszystkie) | Lista dozwolonych domen, gdy frontend działa pod innym adresem |
| `SEED_PASSWORD` | `demo123` | Hasło kont z danych startowych |
| `TEST_DATABASE_URL` | `…/dormshare_test` | Baza testowa (musi zawierać „test” w nazwie) |
| `VITE_SHOW_TEST_ACCOUNTS` | `true` | `false` ukrywa podpowiedzi kont testowych na ekranie logowania (przy buildzie) |

Przykład uruchomienia z własnym kluczem:
```bash
JWT_SECRET="$(openssl rand -hex 32)" docker compose up --build -d
```

## 6.5. Uruchomienie bez Dockera (programowanie)

Wymagane: **Node.js 18+** i **PostgreSQL 15+** (można użyć `docker compose up -d postgres`).

```bash
# Backend
cd backend
cp .env.example .env
npm install
npm run db:setup        # prisma db push + dane startowe
npm run dev             # http://localhost:4000/api, restart po zmianach

# Frontend (drugi terminal)
cd frontend
npm install
npm run dev             # http://localhost:5173, /api przekierowane na port 4000
```

Skrypty backendu (`backend/package.json`):

| Skrypt | Działanie |
|---|---|
| `npm run dev` / `npm start` | Serwer z automatycznym restartem / produkcyjnie |
| `npm run db:setup` | Schemat + dane startowe (tylko do pustej bazy) |
| `npm run db:reset` | Schemat + dane startowe od nowa |
| `npm test` | Wszystkie testy backendu (wymaga PostgreSQL) |
| `npm run test:unit` | Tylko testy jednostkowe (bez bazy) |

Skrypty frontendu: `npm run dev`, `npm run build`, `npm test` (Vitest), `npm run test:watch`.

## 6.6. Rozwiązywanie problemów

| Objaw | Rozwiązanie |
|---|---|
| `Cannot connect to the Docker daemon` | Uruchom Docker Desktop (`open -a Docker`) i poczekaj, aż ikona przestanie się animować |
| `port is already allocated` (4000 lub 5432) | Inny program używa portu — zatrzymaj go lub zmień mapowanie portów w `docker-compose.yml` |
| Strona się ładuje, ale logowanie zwraca błąd | `docker compose logs app` — sprawdź połączenie z bazą; `GET /api/health` powinno zwrócić `database: ok` |
| Po zmianach w kodzie nic się nie zmieniło | `docker compose up --build -d` |
| Chcę zacząć od czystych danych | `docker compose exec app node prisma/seed.js --reset` |
| Po zmianie `schema.prisma` błąd kolumn | Przebuduj aplikację — `prisma db push` przy starcie zaktualizuje schemat |
