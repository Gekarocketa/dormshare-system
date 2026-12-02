# 5. Instrukcja użytkownika

[← Spis treści](README.md)

Aplikacja działa w przeglądarce pod adresem **http://localhost:4000** (sposób uruchomienia:
[06-uruchomienie-i-wdrozenie.md](06-uruchomienie-i-wdrozenie.md)).

## 5.1. Logowanie

![Ekran logowania](img/01-logowanie.png)

1. Wpisz **adres e-mail** i **hasło** i kliknij **„Zaloguj”**.
2. Na czas testów pod formularzem dostępne są **konta testowe** — kliknięcie wypełnia formularz.

| Konto | E-mail | Hasło |
|---|---|---|
| Mieszkaniec, pokój 214 | `student214@dorm.pl` | `demo123` |
| Mieszkaniec, pokój 105 / 312 / 408 | `student105@dorm.pl` / `student312@dorm.pl` / `student408@dorm.pl` | `demo123` |
| Portiernia | `portier@dorm.pl` | `demo123` |

Po zalogowaniu system sam otwiera właściwy panel: **mieszkańca** albo **portierni**.
Sesja trwa do zamknięcia karty przeglądarki (maks. 8 godzin). Przycisk **„Wyloguj”** w prawym
górnym rogu kończy sesję.

---

## 5.2. Panel mieszkańca

### Grafik pralni

![Grafik pralni](img/02-grafik-pralni.png)

* **Pasek tygodnia** — 7 kolejnych dni z liczbą wolnych terminów; kropka oznacza dzień z Twoją rezerwacją.
* Strzałki **← →** i przycisk **„Dziś”** przełączają dzień.
* Każda pralka ma 4 przedziały: 14–16, 16–18, 18–20, 20–22. Oznaczenia:

| Oznaczenie | Znaczenie |
|---|---|
| 🟩 **Rezerwuj** | Termin wolny |
| 🟦 **Twoja rezerwacja** | Twój termin — z przyciskiem „Anuluj” |
| 🔒 **Zajęte** | Termin zarezerwowany przez innego mieszkańca |
| ⏱ **Termin minął** | Przedział już się zakończył |
| **Teraz** | Przedział trwa w tej chwili |
| 🔧 **W naprawie** | Pralka wyłączona z użytku przez portiera |

* **Limit tygodniowy** (prawy górny róg) pokazuje, ile z 2 dozwolonych rezerwacji w bieżącym
  tygodniu (pon.–niedz.) już wykorzystano.

### Rezerwacja

![Potwierdzenie rezerwacji](img/03-potwierdzenie-rezerwacji.png)

1. Kliknij **„Rezerwuj”** przy wybranej pralce i godzinie.
2. Sprawdź dane w oknie i kliknij **„Potwierdź rezerwację”** (Esc lub „Anuluj” zamyka okno).
3. Pojawi się komunikat „Rezerwacja została pomyślnie zapisana”, a termin zmieni się na
   „Twoja rezerwacja”.

Możliwe komunikaty błędów:

| Komunikat | Przyczyna |
|---|---|
| Przekroczono limit 2 rezerwacji w tygodniu | Masz już 2 aktywne rezerwacje w tym tygodniu |
| Wybrany termin został właśnie zajęty przez innego mieszkańca | Ktoś zarezerwował ten termin chwilę wcześniej |
| Wybrana pralka jest w naprawie | Portier wyłączył pralkę |
| Nie można dokonać rezerwacji na termin wsteczny | Termin już minął |

### Anulowanie rezerwacji

Kliknij **„Anuluj”** przy swojej rezerwacji (w grafiku lub w sekcji „Moje rezerwacje”).
Anulować można **najpóźniej 30 minut przed rozpoczęciem** — później przycisk jest nieaktywny.
Zwolniony termin od razu staje się dostępny dla innych.

### Moje rezerwacje i wypożyczenia

![Moje rezerwacje i wypożyczenia](img/04-moje-rezerwacje.png)

Pod grafikiem znajduje się historia: **nadchodzące** i **zakończone** rezerwacje oraz sprzęt
**wypożyczony** (z godziną zwrotu), **po terminie** i ostatnio **zwrócony**.

### Sprzęt na portierni

![Sprzęt na portierni](img/05-sprzet-mieszkaniec.png)

Zakładka **„Sprzęt na portierni”** pokazuje katalog wyposażenia (odkurzacze, żelazko, blachy) ze
statusem **Dostępny / Wypożyczony / W naprawie**. Sprzęt wydaje portier — należy zgłosić się na
portiernię. Standardowy czas wypożyczenia to **3 godziny**.

### Telefon

![Widok na telefonie](img/09-mobile.png)

Na telefonie pralki wybiera się zakładkami nad grafikiem, a pasek tygodnia przewija się w poziomie.

---

## 5.3. Panel portierni

![Panel portierni](img/06-panel-portierni.png)

### Alerty przetrzymań
Na górze strony pojawia się żółty baner, gdy sprzęt jest przetrzymywany **dłużej niż 3 godziny**.
Pokazuje sprzęt, pokój, godzinę wydania i opóźnienie. **„Pokaż kontakt”** otwiera dane kontaktowe
mieszkańca (telefon, e-mail).

### Wydanie sprzętu

![Wydanie sprzętu](img/07-wydanie-sprzetu.png)

1. W wierszu dostępnego sprzętu kliknij listę **„Pokój …”**.
2. Wybierz mieszkańca — wpisz numer pokoju lub nazwisko, aby zawęzić listę.
3. Kliknij **„Wydaj”**. Termin zwrotu ustawia się automatycznie na **+3 godziny**.

### Rejestracja zwrotu
Kliknij **„Odbierz zwrot”** w wierszu wypożyczonego sprzętu. Sprzęt wraca do statusu „Dostępny”.

**„Cofnij”** — każde wydanie i zwrot można cofnąć przyciskiem w powiadomieniu (do 60 sekund),
np. po kliknięciu niewłaściwego wiersza.

### Wyszukiwanie

![Wyszukiwanie](img/08-wyszukiwanie.png)

Pole **„Szukaj pokoju lub sprzętu…”** filtruje tabelę po numerze pokoju, nazwisku mieszkańca lub
nazwie sprzętu. Krzyżyk czyści pole.

### Stan techniczny pralek
W sekcji **„Status techniczny pralek”** przełącznik zmienia stan pralki:
**Sprawna** ↔ **W naprawie**. Pralka w naprawie natychmiast znika z możliwych rezerwacji
w panelu mieszkańców (istniejące rezerwacje pozostają — warto poinformować mieszkańców).
