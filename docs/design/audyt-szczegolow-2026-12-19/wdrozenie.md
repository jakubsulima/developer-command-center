# Karty szczegółów po wdrożeniu

[Ponowna weryfikacja wszystkich punktów i aktualne wyniki](weryfikacja.md)

[Plan i widoki sprzed zmian](README.md) · 19 grudnia 2026 · aplikacja webowa

## Zmiany i sposób ich sprawdzenia

| Obszar | Zmiana | Weryfikacja |
| --- | --- | --- |
| A1–A3 | Podgląd, karta i Skupienie korzystają ze wspólnej reguły ukończenia. Przy blokadzie użytkownik wybiera dalszy status. Tytuł prowadzi do strony. Oddzielny przycisk otwiera podgląd od 1440 px. Ustawienia serii są oddzielone od edycji wystąpienia. | W demo otwarto panel, zamknięto Esc i potwierdzono powrót fokusu. Na karcie ukończono działanie i cofnięto zmianę. Reguła blokady i archiwum ma osobne testy. |
| A2 | Wybór Wiedzy obejmuje wyszukiwanie, stronicowanie serwerowe, opis rozróżniający duplikaty, potwierdzenie wyboru i rolę relacji. | Przy 360 px wyszukano materiał, powiązano, przeładowano, otwarto, wrócono i odłączono. Test komponentu sprawdza dwa jednakowe tytuły oraz docelowy identyfikator. |
| G1–G3 | Nagłówek zawiera typ, stan i ustawiony termin. Zmieniono liczniki, usunięto powtórzenie projektu w ścieżce i dodano skróty dla dłuższych list. Plus skupia pole w grupie. Pełny edytor otwiera się przez „Więcej szczegółów”. | Sprawdzono grupę z trzema działaniami. Po naciśnięciu plusa pole znajdowało się między 400 a 444 px na ekranie o wysokości 844 px. |
| PR1–PR2 | Ujednolicono „Następne działanie”, dodano liczby w zakładkach i sekcjach, ograniczono powtórzenia początku notatki. | Projekt Finanse pokazał trzy działania, jedną grupę i jeden materiał. Po zmianie szerokości zachował zakładkę Wiedza. |
| K1–K7 | Na górze karty widać źródło lub projekt. Rezultat wybiera działanie według roli relacji. Długie notatki rozwijają się w miejscu. Decyzje rozróżniają pobieranie i brak dowodów. Zachowano warianty książek i typ historyczny. | Sprawdzono powrót z materiału do działania. Dodano testy 601 znaków, dziewięciu linii, właściwego źródła i ograniczeń edycji. |
| R1, S1 | Rozwinięcie rutyny opisuje kroki, przyciski zawierają nazwę serii dla czytnika, a link do wystąpienia zależy od dostępności rekordu. Skrzynka układa drugorzędne decyzje pionowo na małej szerokości. | Sprawdzono rozwiniętą serię z dwoma krokami i okno krótkiego wpisu na 360 px. W demo nie było wygenerowanego najbliższego wystąpienia tej serii. |
| N1–N3 | Wspólny panel podglądu przechodzi w okno modalne przy zwężeniu ekranu. Historyczny wpis skupienia korzysta z nawigacji kontekstowej. | Potwierdzono przejście panelu działania z 1440 do 390 px i możliwość zamknięcia. |
| W1–W2 | Karta Wiedzy w archiwum lub Koszu nie udostępnia zwykłej edycji. Nieaktywna grupa ma osobny odczyt. Projekt i grupa rozróżniają ładowanie i brak rekordu. | Sprawdzono warunki UI w testach. Nie zmieniano uprawnień serwera. |

## Ustalenia i ograniczenia

- Testy interaktywne wykonano w przeglądarce przy szerokościach 360, 390, 767, 768, 1023, 1024, 1280, 1439 i 1440 px. Dla przykładowego działania, materiału, grupy i projektu szerokość dokumentu nie przekroczyła szerokości okna. Sprawdzono wybrane widoki po polsku i angielsku w ciemnym motywie. Zmiany danych wykonywano wyłącznie w trybie demo.
- Zarchiwizowany materiał może być źródłem **nowej** notatki. Tę przewidzianą w istniejących testach operację zachowano. Odczyt działania w Koszu lub w usuniętym kontekście nadal podlega dotychczasowym ograniczeniom dostępności.
- Brak znacznika pochodzenia tytułu notatki. Nie zmieniano danych ani nie ukrywano części właściwego tekstu na podstawie podobieństwa tytułu. Powtórzenie automatycznego tytułu w pełnej notatce nadal jest możliwe.
- Poza zakresem potwierdzonych prób pozostały fizyczny telefon z klawiaturą ekranową, czytnik ekranu, pełny audyt kontrastu, drugi motyw, rzeczywiste powiększenie 200%, pełna macierz ekstremalnych rozmiarów danych i prób awarii na testowym serwerze Supabase. Wynik nie stanowi potwierdzenia pełnej zgodności dostępnościowej.


## Pomiary i testy

Przy 1280 px sprawdzono kolory tekstów w widocznych nagłówkach, akapitach, przyciskach, linkach i elementach span na jednolitym tle RGB w głównej części stron. Najniższe uzyskane współczynniki kontrastu w próbce wynosiły 4,86 do 1 dla „Ukończ” i „Zapisz wniosek”, 7,93 do 1 dla grupy i 7,24 do 1 dla projektu. Pomiary nie obejmują tła półprzezroczystego, gradientów ani stanów interakcji.

W aplikacji webowej zakończyły się poprawnie polecenia `pnpm build` i `pnpm lint`. Budowanie obejmuje sprawdzenie typów. Testy obejmują również zmianę widoku po naciśnięciu ikony podglądu, powrót fokusu, edycję i cofanie zmian.

Końcowy przebieg `pnpm exec vitest run --pool=threads --maxWorkers=2 --testTimeout=20000` objął 96 plików i 969 testów. Wspólnie przeszło 968. W `AIGoalReview.test.tsx` jeden test nie odnalazł linku do działania po otwarciu planu tygodnia. Ponowienie całego pliku z jednym procesem roboczym dało 5/5. Nie ustalono jednoznacznej przyczyny niestabilności. Nie zmieniano testu AI ani jego limitów w repozytorium.
