# 7. Testy

[← Spis treści](README.md)

## 7.1. Strategia testowania

System jest weryfikowany na czterech poziomach — od pojedynczych funkcji do pełnych scenariuszy
użytkownika w przeglądarce.

```mermaid
flowchart TB
    E2E["Testy E2E w przeglądarce<br/>12 scenariuszy (Playwright / ręcznie)"]
    COMP["Testy komponentów frontendu<br/>Vitest + Testing Library — 29 testów"]
    API["Testy integracyjne API na prawdziwej bazie<br/>Jest + Supertest + PostgreSQL — 68 testów"]
    UNIT["Testy jednostkowe reguł czasowych<br/>Jest — 12 testów"]
    E2E --- COMP --- API --- UNIT
```

| Poziom | Narzędzia | Co sprawdza | Liczba |
|---|---|---|---:|
| Jednostkowe (backend) | Jest | Sloty, tydzień kalendarzowy do limitu, wyliczanie przetrzymań | 12 |
| Integracyjne API | Jest, Supertest, PostgreSQL | Każdy endpoint REST: reguły biznesowe WF-01…WF-12, role, błędy, transakcje równoległe, serwowanie SPA | 68 |
| Komponenty frontendu | Vitest, Testing Library, jsdom | Ekran logowania, klient API, widoki mieszkańca i portiera, role w interfejsie, wyszukiwanie (WF-13) | 29 |
| End-to-end | Przeglądarka Chromium (Playwright) | Pełne scenariusze obu ról na działającym monolicie | 12 scenariuszy |
| **Razem (automatyczne)** | | | **109** |

### Zasady
* **Prawdziwa baza danych.** Testy API nie podmieniają bazy — działają na PostgreSQL, dzięki czemu
  sprawdzają też transakcje, ograniczenia i zapytania Prisma.
* **Osobna baza testowa** `dormshare_test`. Konfiguracja odmawia uruchomienia testów, jeśli nazwa
  bazy nie zawiera słowa „test” — dane aplikacji nie mogą zostać nadpisane.
* **Izolacja.** Przed każdym testem baza jest odtwarzana z tych samych danych startowych co aplikacja
  (`seedDatabase(..., { reset: true })`), więc testy są od siebie niezależne.
* **Powtarzalność w czasie.** Daty rezerwacji są liczone względem dnia uruchomienia (jutro, przyszły
  poniedziałek), a reguły zależne od godziny (30 minut, 3 godziny) ustawiane są bezpośrednio w danych —
  wynik nie zależy od godziny uruchomienia testów.
* **Nazewnictwo.** Każdy test ma identyfikator w nazwie (`[TC-L-13] …`), który odpowiada katalogowi
  poniżej i macierzy wymagań w [04-wymagania.md](04-wymagania.md).

| Prefiks | Obszar | Plik |
|---|---|---|
| `TC-U-` | Jednostkowe — reguły czasowe | `backend/tests/unit/time.test.js` |
| `TC-A-` | Uwierzytelnianie, role, błędy | `backend/tests/api/auth.test.js` |
| `TC-L-` | Pralnia | `backend/tests/api/laundry.test.js` |
| `TC-P-` | Portiernia | `backend/tests/api/porter.test.js` |
| `TC-M-` | Monolit (API + SPA) | `backend/tests/api/monolith.test.js` |
| `TC-F-` | Frontend | `frontend/src/__tests__/*.test.js(x)` |
| `E2E-` | Scenariusze w przeglądarce | sekcja 7.5 |

## 7.2. Uruchamianie testów

### Najprościej — Docker (bez instalowania Node.js)
```bash
docker compose --profile test run --rm --build tests
```
lub na macOS dwuklik w **`DormShare - testy.command`** — skrypt uruchamia Docker, wykonuje wszystkie
testy i zapisuje raport w katalogu `test-results/raport-testow-<data>.txt`.

Testy korzystają z bazy `dormshare_test` w tym samym kontenerze PostgreSQL — dane aplikacji
(`dormshare`) pozostają nietknięte.

### Lokalnie (Node.js 18+)
```bash
# Backend — wymaga PostgreSQL (np. docker compose up -d postgres)
cd backend
npm install
npm test                 # wszystkie testy backendu (tworzy bazę dormshare_test)
npm run test:unit        # tylko testy jednostkowe — bez bazy

# Frontend
cd frontend
npm install
npm test                 # Vitest, jednorazowo
npm run test:watch       # tryb obserwacji podczas programowania
```

Inny adres bazy testowej: `TEST_DATABASE_URL=postgresql://user:pass@host:5432/moja_baza_test npm test`.

## 7.3. Dane testowe

Testy używają danych startowych z `backend/prisma/seed.js` (opis: [02-baza-danych.md](02-baza-danych.md#24-dane-startowe-prismaseedjs)):
4 mieszkańców (pokoje 105, 214, 312, 408), portier, 3 pralki (jedna w naprawie), 4 przedmioty
(jeden przetrzymany o 45 min, jeden wypożyczony w terminie). Hasło wszystkich kont: `demo123`.
Testy frontendu korzystają z odpowiedników tych danych w `frontend/src/__tests__/fixtures.js`.

## 7.4. Katalog przypadków testowych (automatycznych)

Kolumna **Wynik** — ostatnie wykonanie, patrz [7.6](#76-raport-z-wykonania-testów).

#### Backend — testy jednostkowe (`backend/tests/unit/time.test.js`)

| ID | Przypadek testowy | Wymaganie | Wynik |
|---|---|---|:---:|
| TC-U-01 | dzień ma 4 sloty po 2 godziny w godz. 14:00–22:00 | WF-03 | ✅ |
| TC-U-02 | getSlotBounds zwraca początek i koniec w czasie lokalnym | WF-03 | ✅ |
| TC-U-03 | getTodayDateString zwraca datę w formacie YYYY-MM-DD | WF-03 | ✅ |
| TC-U-04 | tydzień kalendarzowy (pon.–niedz.) dla daty: poniedziałek, środa, niedziela, kolejny poniedziałek, przełom roku *(×5 wariantów)* | WF-06 | ✅ |
| TC-U-05 | wypożyczenie w terminie nie jest przetrzymane | WF-11 | ✅ |
| TC-U-06 | po terminie zwrotu → OVERDUE z liczbą minut opóźnienia | WF-11 | ✅ |
| TC-U-07 | zwrócony sprzęt nigdy nie jest oznaczany jako przetrzymany | WF-11 | ✅ |
| TC-U-08 | brak wypożyczenia → null | WF-11 | ✅ |

#### Backend — uwierzytelnianie i role (`backend/tests/api/auth.test.js`)

| ID | Przypadek testowy | Wymaganie | Wynik |
|---|---|---|:---:|
| TC-A-01 | poprawne dane → 200, token JWT i dane użytkownika bez hasła | WF-01 | ✅ |
| TC-A-02 | e-mail jest nieczuły na wielkość liter i spacje | WF-01 | ✅ |
| TC-A-03 | błędne hasło → 401 z komunikatem | WF-01 | ✅ |
| TC-A-04 | nieistniejące konto → 401 (ten sam komunikat, bez ujawniania kont) | WF-01 | ✅ |
| TC-A-05 | niekompletne dane (brak e-maila/hasła) lub zły format e-maila → 400 z komunikatem *(×3 warianty)* | WF-01 | ✅ |
| TC-A-06 | hasła są przechowywane jako skrót bcrypt, nie jawnym tekstem | WF-01 | ✅ |
| TC-A-07 | GET /api/auth/me z tokenem zwraca zalogowanego użytkownika | WF-01 | ✅ |
| TC-A-08 | brak nagłówka, zły schemat lub sfałszowany token → 401 *(×3 warianty)* | WF-01 | ✅ |
| TC-A-09 | token usuniętego konta przestaje działać → 401 | WF-01 | ✅ |
| TC-A-10 | mieszkaniec nie ma dostępu do panelu portierni → 403 | WF-02 | ✅ |
| TC-A-11 | nagłówek x-user-role nie pozwala podszyć się pod portiera | WF-02 | ✅ |
| TC-A-12 | portier nie może rezerwować ani anulować rezerwacji pralni → 403 | WF-02 | ✅ |
| TC-A-13 | bez logowania żadna trasa danych nie jest dostępna → 401 | WF-02 | ✅ |
| TC-A-14 | GET /api/health sprawdza połączenie z bazą | — | ✅ |
| TC-A-15 | nieprawidłowy JSON → 400, nieznana trasa API → 404 | — | ✅ |

#### Backend — pralnia (`backend/tests/api/laundry.test.js`)

| ID | Przypadek testowy | Wymaganie | Wynik |
|---|---|---|:---:|
| TC-L-01 | grafik na wybrany dzień: 3 pralki, 4 sloty, brak zajętych terminów w danych startowych | WF-03 | ✅ |
| TC-L-02 | nieprawidłowa data w zapytaniu → grafik na dziś | WF-03 | ✅ |
| TC-L-03 | rezerwacja innego mieszkańca jest widoczna w grafiku jako zajęta | WF-03 | ✅ |
| TC-L-04 | mieszkaniec rezerwuje wolny slot → 201 i zapis w bazie | WF-04 | ✅ |
| TC-L-05 | rezerwacja zawsze trafia na zalogowanego użytkownika (pole userId jest ignorowane) | WF-04 | ✅ |
| TC-L-06 | walidacja danych: brak pralki, zły format daty, slot spoza grafiku → 400 *(×3 warianty)* | WF-04 | ✅ |
| TC-L-07 | nie można zarezerwować terminu w przeszłości → 422 | WF-04 | ✅ |
| TC-L-08 | nieistniejąca pralka lub zasób niebędący pralką → 404 | WF-04 | ✅ |
| TC-L-09 | slot zajęty przez innego mieszkańca → 409 | WF-05 | ✅ |
| TC-L-10 | dwie równoczesne próby rezerwacji tego samego slotu → dokładnie jedna udana | WF-05 | ✅ |
| TC-L-11 | pralka w naprawie nie może zostać zarezerwowana → 422 | WF-05 | ✅ |
| TC-L-12 | slot zwolniony przez anulowanie można zarezerwować ponownie | WF-05 | ✅ |
| TC-L-13 | trzecia rezerwacja w tym samym tygodniu → 422 | WF-06 | ✅ |
| TC-L-14 | limit liczy się osobno dla każdego tygodnia | WF-06 | ✅ |
| TC-L-15 | limit jest indywidualny — inny mieszkaniec może rezerwować | WF-06 | ✅ |
| TC-L-16 | anulowane i zakończone rezerwacje nie wliczają się do limitu | WF-06 | ✅ |
| TC-L-17 | licznik userActiveBookingsCount w grafiku pokazuje rezerwacje bieżącego tygodnia | WF-06 | ✅ |
| TC-L-18 | anulowanie własnej rezerwacji z wyprzedzeniem → 200, status CANCELLED | WF-07 | ✅ |
| TC-L-19 | mniej niż 30 min przed startem (lub po starcie) → 422 | WF-07 | ✅ |
| TC-L-20 | nie można anulować cudzej rezerwacji → 403 | WF-07 | ✅ |
| TC-L-21 | ponowne anulowanie → 400, nieistniejąca rezerwacja → 404, zły identyfikator → 400 | WF-07 | ✅ |
| TC-L-22 | portier wyłącza pralkę → rezerwacja 422; po naprawie → 201 | WF-10 | ✅ |
| TC-L-23 | grafik zwraca nadchodzące i zakończone rezerwacje oraz wypożyczenia (aktywne i zwrócone) | WF-12 | ✅ |
| TC-L-24 | anulowane rezerwacje nie pojawiają się w historii | WF-12 | ✅ |
| TC-L-25 | minione rezerwacje są automatycznie zamykane (ACTIVE → COMPLETED) | WF-12 | ✅ |
| TC-L-26 | mieszkaniec widzi tylko własną historię | WF-12 | ✅ |

#### Backend — portiernia (`backend/tests/api/porter.test.js`)

| ID | Przypadek testowy | Wymaganie | Wynik |
|---|---|---|:---:|
| TC-P-01 | panel portierni zwraca sprzęt z aktualnym statusem i wypożyczającym | WF-08 | ✅ |
| TC-P-02 | mieszkaniec widzi katalog sprzętu (bez danych kontaktowych innych osób) | WF-08 | ✅ |
| TC-P-03 | wydanie sprzętu mieszkańcowi → 201, termin zwrotu = wydanie + 3 h, portier z tokenu | WF-09 | ✅ |
| TC-P-04 | sprzętu już wypożyczonego nie można wydać ponownie → 422 | WF-09 | ✅ |
| TC-P-05 | dwa równoczesne wydania tego samego sprzętu → tylko jedno udane | WF-09 | ✅ |
| TC-P-06 | walidacja: brak danych → 400, portier jako odbiorca / pralka jako sprzęt → 404 | WF-09 | ✅ |
| TC-P-07 | rejestracja zwrotu → sprzęt znów dostępny, wypożyczenie RETURNED z datą zwrotu | WF-09 | ✅ |
| TC-P-08 | zwrot przetrzymanego sprzętu działa tak samo | WF-09 | ✅ |
| TC-P-09 | ponowny zwrot → 400, nieistniejące wypożyczenie → 404 | WF-09 | ✅ |
| TC-P-10 | „Cofnij” po wydaniu usuwa wypożyczenie i zwalnia sprzęt | WF-09 | ✅ |
| TC-P-11 | „Cofnij” po zwrocie przywraca wypożyczenie | WF-09 | ✅ |
| TC-P-12 | „Cofnij” działa tylko przez 60 s od operacji → potem 422 | WF-09 | ✅ |
| TC-P-13 | przełączenie pralki: AVAILABLE ↔ MAINTENANCE | WF-10 | ✅ |
| TC-P-14 | niedozwolony status → 400; wypożyczony sprzęt nie może trafić do naprawy → 422 | WF-10 | ✅ |
| TC-P-15 | sprzęt w naprawie nie może zostać wydany → 422 | WF-10 | ✅ |
| TC-P-16 | wypożyczenie po terminie trafia do listy alertów z czasem opóźnienia | WF-11 | ✅ |
| TC-P-17 | wypożyczenie staje się przetrzymane automatycznie po upływie terminu | WF-11 | ✅ |
| TC-P-18 | po zwrocie alert znika | WF-11 | ✅ |

#### Backend — monolit: API + SPA (`backend/tests/api/monolith.test.js`)

| ID | Przypadek testowy | Wymaganie | Wynik |
|---|---|---|:---:|
| TC-M-01 | strona główna i dowolna ścieżka SPA zwracają index.html | — | ✅ |
| TC-M-02 | pliki statyczne frontendu są serwowane | — | ✅ |
| TC-M-03 | trasy /api nie są przechwytywane przez SPA (404 w JSON) | — | ✅ |

#### Frontend — `frontend/src/__tests__/slots.test.js`

| ID | Przypadek testowy | Wymaganie | Wynik |
|---|---|---|:---:|
| TC-F-01 | slot w przyszłości: nie minął, nie trwa, można anulować | WF-03 | ✅ |
| TC-F-02 | trwający slot ma etykietę „Teraz” i nie można go anulować | WF-03, WF-07 | ✅ |
| TC-F-03 | zakończony slot jest oznaczony jako miniony | WF-03 | ✅ |
| TC-F-04 | granica 30 minut przed startem | WF-07 | ✅ |
| TC-F-05 | slot z innego dnia oceniany jest względem pełnej daty | WF-03 | ✅ |

#### Frontend — `frontend/src/__tests__/api.test.js`

| ID | Przypadek testowy | Wymaganie | Wynik |
|---|---|---|:---:|
| TC-F-06 | logowanie zapisuje token i dołącza go do kolejnych zapytań | WF-01 | ✅ |
| TC-F-07 | komunikat błędu i kod HTTP z serwera trafiają do wyjątku | WF-04 – WF-06 | ✅ |
| TC-F-08 | odpowiedź 401 czyści token i wywołuje obsługę wygaśnięcia sesji | WF-01 | ✅ |
| TC-F-09 | błędne hasło przy logowaniu nie uruchamia obsługi wygaśnięcia sesji | WF-01 | ✅ |
| TC-F-10 | brak połączenia z serwerem → czytelny komunikat | — | ✅ |

#### Frontend — `frontend/src/__tests__/LoginPage.test.jsx`

| ID | Przypadek testowy | Wymaganie | Wynik |
|---|---|---|:---:|
| TC-F-11 | puste pola → komunikaty walidacji, brak zapytania do serwera | WF-01 | ✅ |
| TC-F-12 | niepoprawny e-mail i za krótkie hasło | WF-01 | ✅ |
| TC-F-13 | poprawne dane → logowanie przez API i przekazanie użytkownika | WF-01 | ✅ |
| TC-F-14 | błąd z serwera jest wyświetlany użytkownikowi | WF-01 | ✅ |
| TC-F-15 | przycisk konta testowego wypełnia formularz | WF-01 | ✅ |

#### Frontend — `frontend/src/__tests__/App.test.jsx`

| ID | Przypadek testowy | Wymaganie | Wynik |
|---|---|---|:---:|
| TC-F-16 | mieszkaniec po zalogowaniu widzi grafik swojego pokoju, bez przełącznika ról | WF-02 | ✅ |
| TC-F-17 | portier po zalogowaniu widzi wyłącznie panel portierni | WF-02 | ✅ |
| TC-F-18 | „Wyloguj” wraca do ekranu logowania | WF-01 | ✅ |

#### Frontend — `frontend/src/__tests__/StudentView.test.jsx`

| ID | Przypadek testowy | Wymaganie | Wynik |
|---|---|---|:---:|
| TC-F-24 | grafik: pralka w naprawie jest wyłączona, sprawne mają przyciski „Rezerwuj” | WF-03, WF-05 | ✅ |
| TC-F-25 | cudza rezerwacja jest pokazana jako „Zajęte” | WF-05 | ✅ |
| TC-F-26 | rezerwacja: modal potwierdzenia → POST do API → komunikat sukcesu | WF-04 | ✅ |
| TC-F-27 | błąd z serwera (np. limit) jest pokazany użytkownikowi | WF-06 | ✅ |
| TC-F-28 | licznik limitu tygodniowego i ostrzeżenie po osiągnięciu limitu | WF-06 | ✅ |
| TC-F-29 | sekcja „Moje rezerwacje i wypożyczenia” pokazuje historię | WF-12 | ✅ |

#### Frontend — `frontend/src/__tests__/PorterView.test.jsx`

| ID | Przypadek testowy | Wymaganie | Wynik |
|---|---|---|:---:|
| TC-F-19 | alert przetrzymania pokazuje sprzęt, pokój i opóźnienie | WF-11 | ✅ |
| TC-F-20 | wyszukiwanie po numerze pokoju filtruje tabelę sprzętu | WF-13 | ✅ |
| TC-F-21 | wyszukiwanie po nazwisku | WF-13 | ✅ |
| TC-F-22 | brak wyników → komunikat | WF-13 | ✅ |
| TC-F-23 | wydanie sprzętu wysyła wybrany pokój do API | WF-09 | ✅ |

## 7.5. Scenariusze end-to-end (w przeglądarce)

Scenariusze wykonywane na uruchomionym monolicie (backend + frontend + PostgreSQL) w przeglądarce
Chromium sterowanej przez Playwright, w rozdzielczości 1280×900 oraz 390×844 (telefon).
Można je też wykonać ręcznie według kroków poniżej — wszystkie wymagają świeżych danych
(`DormShare - reset danych.command`).

| ID | Scenariusz | Kroki | Oczekiwany wynik | WF | Wynik |
|---|---|---|---|---|:---:|
| E2E-01 | Logowanie błędnym hasłem | `student214@dorm.pl` / `zlehaslo` → „Zaloguj” | Komunikat „Nieprawidłowy e-mail lub hasło.”, brak wejścia do systemu | WF-01 | ✅ |
| E2E-02 | Logowanie mieszkańca | Konto testowe „Mieszkaniec — pokój 214” → „Zaloguj” | Grafik „Grafik Pralni — Pokój 214”, brak przełącznika ról, w historii „Żelazko #1 — Wypożyczony” i „Blacha — Zwrócony” | WF-01, WF-02, WF-12 | ✅ |
| E2E-03 | Rezerwacja na dziś | „Rezerwuj” przy Pralka #1, 20:00–22:00 → „Potwierdź rezerwację” | Komunikat „Rezerwacja została pomyślnie zapisana” | WF-03, WF-04 | ✅ |
| E2E-04 | Limit tygodniowy | Pasek tygodnia → jutro → rezerwacja Pralka #2 14:00–16:00; następnie trzecia rezerwacja | Licznik 2/2 i ostrzeżenie; trzecia rezerwacja → „Przekroczono limit 2 rezerwacji w tygodniu” | WF-06 | ✅ |
| E2E-05 | Anulowanie | „Anuluj” przy jutrzejszej rezerwacji | Komunikat „Rezerwacja została anulowana. Termin jest ponownie wolny.” | WF-07 | ✅ |
| E2E-06 | Trwałość sesji i danych | Odświeżenie strony (F5) | Użytkownik nadal zalogowany, grafik pokoju 214 wczytany z serwera | WF-01 | ✅ |
| E2E-07 | Katalog sprzętu mieszkańca | Zakładka „Sprzęt na portierni” | Katalog ze statusami „Dostępny” i „Wypożyczony” | WF-08 | ✅ |
| E2E-08 | Widok innego mieszkańca | „Wyloguj” → pokój 105 | Slot z E2E-03 widoczny jako „Zajęte” | WF-05 | ✅ |
| E2E-09 | Panel portierni i alert | Logowanie „Portiernia” | Tylko panel portierni; baner „Alerty przetrzymań” dla Odkurzacz #2 — pokój 408 | WF-02, WF-11 | ✅ |
| E2E-10 | Zwrot i „Cofnij” | „Odbierz zwrot” przy Żelazko #1 → „Cofnij” w powiadomieniu | „Odebrano zwrot: Żelazko #1 (Pokój 214)”, po „Cofnij” — „Przywrócono wypożyczenie sprzętu” | WF-09 | ✅ |
| E2E-11 | Wydanie i wyszukiwanie | Odkurzacz #1 → lista pokoi → pokój 105 → „Wydaj”; wpisanie „408” w wyszukiwarkę | „Wydano: Odkurzacz #1 → Pokój 105”; tabela pokazuje tylko Odkurzacz #2 | WF-09, WF-13 | ✅ |
| E2E-12 | Pralka w naprawie i bezpieczeństwo sesji | Portier wyłącza Pralka #1 → logowanie mieszkańca; podmiana tokenu w `sessionStorage` na nieprawidłowy i odświeżenie | Pralka #1 „W naprawie — wyłączona z użytku”; z nieprawidłowym tokenem — powrót do ekranu logowania; brak błędów JavaScript | WF-10, WF-01 | ✅ |

Dodatkowo sprawdzono układ na telefonie (390×844): zakładki pralek, przewijany pasek tygodnia,
karty historii — zrzut w [instrukcji użytkownika](05-instrukcja-uzytkownika.md#telefon).

## 7.6. Raport z wykonania testów

| Parametr | Wartość |
|---|---|
| Data wykonania | 02.12.2026 |
| Wersja kodu | gałąź `main` (monolit z REST API, JWT i Dockerem) |
| Środowisko | Linux, Node.js 22, PostgreSQL 16, strefa Europe/Warsaw |
| Wykonujący | Ihor Komanov |

| Zestaw | Testy | Zaliczone | Niezaliczone | Czas |
|---|---:|---:|---:|---:|
| Backend — jednostkowe | 12 | 12 | 0 | |
| Backend — integracyjne API | 68 | 68 | 0 | |
| **Backend razem** (`npm test`) | **80** | **80** | **0** | ≈ 17 s |
| **Frontend** (`npm test`) | **29** | **29** | **0** | ≈ 6 s |
| End-to-end (scenariusze) | 12 | 12 | 0 | |
| **Łącznie** | **121** | **121** | **0** | |

Stabilność: pełny zestaw backendu uruchomiono trzykrotnie pod rząd — za każdym razem 80/80,
w tym testy równoczesnych operacji (TC-L-10, TC-P-05).

**Kontrola skuteczności testów.** Aby upewnić się, że testy wykrywają błędy, celowo zmieniono w kodzie
limit tygodniowy z 2 na 3 rezerwacje. Testy TC-L-01 i TC-L-13 natychmiast zakończyły się
niepowodzeniem; po przywróceniu poprawnej wartości wszystkie testy ponownie przechodzą.

**Wykryte i usunięte usterki** podczas testów:
* podwójny przycisk czyszczenia (×) w polu wyszukiwania portierni — natywny przycisk przeglądarki
  ukryty w `index.css`;
* błędne mapowanie komunikatów: każdy błąd `422` był wyświetlany jako „Przekroczono limit” —
  frontend pokazuje teraz dokładny komunikat z serwera (np. „Wybrana pralka jest w naprawie”).

Aktualny raport można wygenerować w dowolnym momencie: `DormShare - testy.command`
(plik w `test-results/`) lub `docker compose --profile test run --rm --build tests`.

## 7.7. Dodawanie nowych testów

* **Backend:** nowy plik `backend/tests/api/<obszar>.test.js`; pomocnicze funkcje w
  `backend/tests/helpers.js` — `resetDb()`, `authHeader(email)`, `daysFromToday(n)`,
  `mondayInWeeks(n)`, `resourceId(nazwa)`, `userId(email)`.
  ```js
  const { request, app, prisma, resetDb, authHeader, daysFromToday, resourceId } = require('../helpers');
  beforeEach(resetDb);
  afterAll(() => prisma.$disconnect());

  test('[TC-L-27] opis przypadku → oczekiwany wynik', async () => {
    const headers = await authHeader('student214@dorm.pl');
    const res = await request(app)
      .post('/api/laundry/bookings')
      .set(headers)
      .send({ resourceId: await resourceId('Pralka #1'), bookingDate: daysFromToday(1), timeSlot: '14:00 - 16:00' });
    expect(res.status).toBe(201);
  });
  ```
* **Frontend:** plik `frontend/src/__tests__/<Komponent>.test.jsx`; zapytania do API podmieniane przez
  `vi.spyOn(api, 'metoda')`, dane w `fixtures.js`.
* Każdy nowy test powinien mieć kolejny identyfikator `TC-…` i zostać dopisany do katalogu (7.4)
  oraz macierzy wymagań ([04-wymagania.md](04-wymagania.md)).
