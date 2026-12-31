# Skrzynka na telefonie — plan naprawy

**Cel** — użytkownik rozpoznaje wpis, podejmuje decyzję i wraca w to samo miejsce na liście. Gdy niczego nie widzi, wie, czy skończył pracę, czy zawęził wyniki.

Punkt odniesienia to polskie demo w Chromium przy 390 × 844 px z emulacją dotyku. Sprawdzony przebieg obejmował otwarcie pierwszego wpisu, zapisanie go jako notatki i ustawienie filtra „Głos (historyczny)”. Zrzuty pokazują stan przed zmianami. Wartości docelowe poniżej są kryteriami do sprawdzenia po wdrożeniu.

| [Lista](inbox-mobile-2026-12-16/inbox-review-390.png) | [Po zapisie](inbox-mobile-2026-12-16/skr-saved.png) | [Po filtrowaniu](inbox-mobile-2026-12-16/skr-empty.png) |
| --- | --- | --- |
| ![Cztery rzędy kontrolek](inbox-mobile-2026-12-16/inbox-review-390.png) | ![Potwierdzenie z czterema akcjami](inbox-mobile-2026-12-16/skr-saved.png) | ![Brak wyników z zachętą do dodania wpisu](inbox-mobile-2026-12-16/skr-empty.png) |

## P0 · Najpierw usunąć przeszkody w pracy z listą

### 1. „Czy moje wpisy zniknęły?”

Po ustawieniu filtra bez dopasowań widzę „Brak elementów w tym widoku” i „Zapisz do Skrzynki”. Nadal widzę też poprzedni wynik zapisu. Reset wymaga ponownego wejścia w filtry.

- Przy aktywnych filtrach wyświetlić „Brak pasujących wpisów”, wybrane warunki i przycisk „Wyczyść filtry”. Jedno dotknięcie przywraca listę w tym samym widoku. Zmiana filtrów lub widoku zamyka poprzednie potwierdzenie.
- Jeżeli pozostały strony do pobrania, napisać „Brak dopasowań we wczytanych wpisach” i zachować „Załaduj starsze”. Błąd pobierania wymaga osobnego komunikatu z ponowieniem.
- Dopiero przy pustej, w pełni załadowanej kolejce bez filtrów zaproponować szybki zapis. Po uporządkowaniu ostatniego wpisu pokazać „Wszystko uporządkowane”. W Odłożonych wyjaśnić, kiedy trafią tam wpisy.
- Ukryć akcje zbiorcze przy braku wyników. Oznaczyć liczbę aktywnych filtrów również w dostępnej nazwie przycisku.

**Odbiór** — odtworzyć przebieg ze zrzutów. Po wyczyszczeniu filtra widoczne są dwa pozostałe wpisy. Nie ma starego potwierdzenia ani zachęty do dodawania treści.

### 2. „Po zapisie tracę miejsce”

Potwierdzenie zajmuje około 154 px, powtarza tytuł notatki i daje cztery opcje. Następny tytuł zaczyna się około 456 px od góry.

- Po pojedynczym zapisie wrócić do listy, zachować filtr i pozycję przewijania. Ustawić fokus na kolejnym wpisie, przy końcu na poprzednim lub na komunikacie o pustej kolejce.
- Wykorzystać wspólny mechanizm powiadomień. Pokazać „Zapisano notatkę” i „Otwórz” nad dolną nawigacją, bez zasłaniania aktywnego wiersza. Jeśli wynik jest niedostępny, pozostawić dostęp do Historii. Potwierdzenie ogłosić czytnikowi raz.
- W ręcznej serii zachować sterowanie w stopce okna. Po zapisie pokazać „Następny wpis · zostały 2” oraz „Zakończ”. Po ostatnim wrócić do listy. Nie otwierać kolejnego wpisu bez decyzji użytkownika. Nie skracać komunikatów o błędach ani dostępności cofnięcia.

**Odbiór** — potwierdzenie nie dodaje wysokości nad listą. Sprawdzić zapis w środku 30 wpisów, ostatni wpis, serię z filtrem i przejście do wyniku. Nie przeskakiwać na początek długiej listy.

### 3. „Żeby zobaczyć treść, muszę ominąć cztery rzędy kontrolek”

Przy 390 px pierwszy tytuł zaczyna się około 340 px od góry. W górnym pasku widnieje nazwa aplikacji, a aktywna pozycja dolnej nawigacji to „Więcej”.

- W istniejącym nagłówku mobilnym pokazać „Skrzynka” obok znaku aplikacji. Zachować wyszukiwanie i plus. Nie dodawać osobnego wiersza z tytułem.
- Zamiast siatki czterech zakładek użyć jednego wiersza z wyborem aktualnego widoku „Do uporządkowania ▾” i przyciskiem „Filtry”. W menu pokazać wszystkie widoki i zaznaczyć aktywny. Zachować dostęp do Odrzuconych z Historii. Przy dużym tekście dopuścić zawijanie.
- W drugim wierszu umieścić nagłówek dnia i po prawej „Uporządkuj ▾”. W menu rozdzielić „Przejrzyj 3 wpisy” od „Analizuj całą Skrzynkę z AI”. Pierwsza opcja dotyczy maksymalnie trzech widocznych wpisów. Przed analizą wyraźnie wskazać, że obejmuje także wpisy poza filtrem. Zachować wczytanie reszty kolejki i ręczne rozpoczęcie analizy.
- Wykorzystać istniejące wzorce menu i filtrów. Na telefonie uniknąć sąsiadujących poziomych gestów do nawigacji i obsługi wpisu.

**Odbiór** — pierwszy tytuł do 240 px od góry przy 390 × 844 px i standardowym tekście. Każdy główny widok dostępny w dwóch dotknięciach. Porównać koszt dodatkowego dotknięcia przy częstym przełączaniu z wariantem jednowierszowych zakładek przed utrwaleniem wyboru.

## P1 · Ułatwić rozpoznawanie i obsługę wpisów

### 4. „Co to za link i gdzie mam dotknąć?”

Adres PostgreSQL łamie się w środku słowa. W kodzie tylko tytuł jest odnośnikiem, a podgląd i data znajdują się poza nim.

- W wierszu pokazać komentarz użytkownika, w jego braku tytuł strony, a bez metadanych czytelną domenę i końcówkę ścieżki, np. „postgresql.org › erd.html”. Pełny adres zachować w szczegółach. Podgląd nie może przesuwać kolejnych wierszy po pobraniu obrazu.
- Cały obszar treści i metadanych otwiera wpis. Oddzielny przycisk „…” ma własną dostępną nazwę i pole dotyku minimum 44 × 44 px. Gest jedynie odsłania akcje. Wszystkie pozostają osiągalne z menu. Pionowe przewijanie niczego nie wykonuje.
- Zachować wspólną siatkę listy, ikonę typu, tytuł 15–16 px do dwóch linii i metadane 13 px. Dzisiaj i wczoraj pokazać godzinę, przy starszych datę, przy odłożonych termin powrotu. Odstępy w wielokrotnościach 8 px.

**Odbiór** — sprawdzić link z komentarzem, sam URL z długimi parametrami, awarię podglądu, tekst wielowierszowy i przywracanie. Przy 360 px strona nie przewija się w poziomie.

### 5. „Chcę podjąć decyzję i szybko zapisać treść”

Na [ekranie decyzji](inbox-mobile-2026-12-16/skr-open.png) sugestia konkretnego kroku jest opisana dwa razy. „Odłóż do jutra” jest schowane w dodatkowych opcjach. W [formularzu notatki](inbox-mobile-2026-12-16/skr-note.png) przed polem treści pojawiają się cztery elementy pomocnicze.

- Pozostawić jeden krótki powód sugestii. Pod trzema typami zapisu pokazać „Wykonane” i „Odłóż do jutra”. W „Więcej” zachować grupę, „Kiedyś / Może”, AI z informacją o udostępnianych danych oraz odrzucenie.
- W edytorze nagłówek „Zapisz notatkę” z powrotem do decyzji, następnie treść. Oryginał, zmianę typu i opcjonalne powiązania przenieść poniżej. Pokazać wybrane miejsce zapisu, gdy istnieje. Zachować status szkicu.
- Zachować widoczną akcję zapisu nad klawiaturą i bezpiecznym obszarem. Po błędzie pozostawić tekst i wskazać sposób ponowienia. Sprawdzić powrót systemowy, zamknięcie i ponowne otwarcie szkicu.

**Odbiór** — zapis gotowej notatki w trzech dotknięciach od listy, odłożenie w dwóch. Na fizycznym telefonie z otwartą klawiaturą widoczne są kursor i przycisk zapisu. Test emulowany tego nie rozstrzyga.

## Kolejność prac i zabezpieczenia

1. **Stany i powrót do listy** — w InboxPage rozdzielić brak dopasowań, pustą kolejkę, koniec serii i błąd. Wykorzystać EmptyState oraz wspólne powiadomienia. Dodać testy odtwarzające przebieg z demo.
2. **Nagłówek i lista** — złożyć widok z AppShell, ActionFilterControl, AddMenu i workspace-list. Oddzielić wyzwalacz InboxPlan od okna analizy. Zachować adresy do wpisów, zachowanie filtrów oraz pełną nazwę dostępną linku.
3. **Decyzje i edycja** — rozszerzyć InboxProcessingSurface i CreationDialog przez kompozycję. Sprawdzić przewijanie, fokus i trwałość szkiców. Bez zmian w modelu danych i regułach AI.
4. **Weryfikacja** — zrzuty przed i po przy 360 × 640, 390 × 844 i 430 × 932. Sprawdzić PL i EN, powiększony tekst, VoiceOver lub TalkBack, Safari na iOS i Chrome na Androidzie. Przetestować 0, 1, 3 i ponad 50 wpisów. Rozszerzyć InboxPage, InboxDesktop i regresję aplikacji.

Desktop pozostaje kontrolą regresji. Przy 768, 1199, 1200 i 1440 px sprawdzić przejście między oknem a panelem, wybór i powrót fokusu. Zmiana proporcji kolumn i przebudowa desktopowego panelu są odłożone do czasu oceny efektów na telefonie.
