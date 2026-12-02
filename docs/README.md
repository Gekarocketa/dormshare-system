# Dokumentacja techniczna DormShare

System wspomagający rezerwację pralni oraz ewidencję wyposażenia wspólnego w domu studenckim
(Akademik DS-1). Monolit webowy: React + Express + PostgreSQL, uruchamiany w Dockerze.

| Rozdział | Zawartość |
|---|---|
| [1. Architektura systemu](01-architektura.md) | Schemat monolitu, warstwy, struktura repozytorium, przepływ żądania, uwierzytelnianie JWT, role, transakcje, frontend |
| [2. Baza danych](02-baza-danych.md) | Diagram ERD, opis tabel i indeksów, cykle życia statusów, dane startowe |
| [3. Dokumentacja REST API](03-api.md) | Wszystkie endpointy z przykładami żądań i odpowiedzi, kody i komunikaty błędów |
| [4. Realizacja wymagań](04-wymagania.md) | Macierz WF-01 … WF-13 → implementacja → testy, aspekty niefunkcjonalne |
| [5. Instrukcja użytkownika](05-instrukcja-uzytkownika.md) | Obsługa panelu mieszkańca i portierni ze zrzutami ekranu |
| [6. Uruchomienie i utrzymanie](06-uruchomienie-i-wdrozenie.md) | Docker, skrypty macOS, zmienne środowiskowe, tryb deweloperski, rozwiązywanie problemów |
| [7. Testy](07-testy.md) | Strategia, uruchamianie, katalog 109 przypadków testowych, scenariusze E2E, raport z wykonania |

## W skrócie

* **Uruchomienie:** `docker compose up --build` → http://localhost:4000
  (macOS: dwuklik `DormShare - start.command`)
* **Konta:** `student214@dorm.pl`, `student105@dorm.pl`, `portier@dorm.pl` — hasło `demo123`
* **Testy:** `docker compose --profile test run --rm --build tests`
  (macOS: dwuklik `DormShare - testy.command`)

## Zespół

| Osoba | Obszar |
|---|---|
| Yevhen Zaimenko | Backend, architektura REST API, logika biznesowa rezerwacji i autoryzacja |
| Ihor Komanov | Frontend, UI/UX, widok kalendarza i panel mieszkańca, integracja frontend–backend |
| Pavel Dzehilevich | Projekt relacyjnej bazy danych, model Prisma ORM, migracje oraz panel portierni |
| Dzmitry Vodzich — Moduł statusów i raportów, scenariusze testowe, testy API oraz koordynacja dokumentacji. |
> Diagramy w dokumentacji zapisane są w składni [Mermaid](https://mermaid.js.org/) — GitHub
> wyświetla je automatycznie jako grafiki.
