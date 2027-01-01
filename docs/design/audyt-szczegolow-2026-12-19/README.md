# Karty szczegółów — audyt i plan zmian

[Wdrożenie](wdrozenie.md) · [Weryfikacja 22 punktów i wyniki testów](weryfikacja.md)

19 grudnia 2026 · aplikacja webowa Command · bieżący stan roboczy · PL, ciemny motyw

**Pierwszy etap powinien rozwiązać trzy problemy.** Użytkownik musi rozpoznać właściwy obiekt przed połączeniem, widzieć stan grupy i wiedzieć, co wolno zmieniać po archiwizacji. Dopiero potem warto ujednolicać układ. Działanie i Wiedza już dzielą nagłówek i układ kolumn. Projekt potrzebuje miejsca na kilka list, a Rutyna mieści się w rozwinięciu wiersza.

## Jak czytać raport

Numery w nawiasach prowadzą do galerii na końcu. **Widok** oznacza obserwację z bieżącej aplikacji. **Kod** oznacza sprawdzenie warunku renderowania lub przepływu. **Test** oznacza ryzyko do weryfikacji. Proponowane reguły produktu są rekomendacjami. P1 oznacza ryzyko złej decyzji albo utrudnienie głównego zadania, P2 dodatkowy wysiłek, P3 dopracowanie. Nie potwierdzono utraty danych ani awarii blokującej pracę.

Sprawdziłem przykładowe obiekty na 390 × 844 i 1280 × 800 oraz podglądy przy 1440 × 900. Część pełnych kart otworzyłem bezpośrednio z adresów odczytanych z linków. To pozwala sprawdzić wejście bez historii, ale nie dowodzi zachowania przy powrocie z konkretnej listy. Zrzuty komputerowe pokazują obszar treści lub sam panel. Zawierają treść lokalnych rekordów, więc przed udostępnieniem poza zespołem należy zastąpić je danymi demonstracyjnymi.

Zakres wyznacza `apps/web/src/app/App.tsx`. Cztery bieżące strony z identyfikatorem to Działanie, Grupa działań, Projekt i Wiedza. Dodatkowo uwzględniłem podglądy list, wystąpienie i definicję rutyny, wpis Skrzynki oraz historyczną sesję skupienia. Archiwum i Kosz to stany obiektów. Start, Tydzień, Przegląd AI i wyszukiwanie są źródłami wejść. Formularze tworzenia i ustawienia nie są osobnymi kartami szczegółów.

## Ustalenia i decyzje do wdrożenia

### 1. Działanie i jego podgląd — P1

**Widok 01, 02, 09, 14.** Status i termin są razem, a pusty opis od razu daje możliwość jego dodania. Warto zachować oba rozwiązania. W podglądzie tego samego działania „W trakcie testowania” widać „Ukończ Działanie”. Po otwarciu pełnej strony samodzielny przycisk znika, pojawia się ogólne „Dodaj”. Zakończenie wciąż jest dostępne przez status. Na komputerze tytuł powtarza się w ścieżce i H1. Przy wystąpieniu rutyny tytuł i odnośnik do serii mogą być identyczne.

- **A1 · P1 · kod.** `components/ActionPreview.tsx` wyklucza blokadę z szybkiego kończenia, a `pages/ActionDetailPage.tsx` w trybie Skupienie włącza „Ukończ” dla `blocked`. Przenieść decyzję do jednej funkcji w warstwie prezentacji statusu. Dla blokady proponuję „Rozwiąż blokadę” otwierające istniejący wybór statusu. Pozostawić możliwość świadomego zakończenia. Dla otwartych bez blokady pokazać „Ukończ” obok statusu lub w następnym wierszu. Dla zakończonych udostępnić właściwe wznowienie zgodnie z regułami domeny. Zachować cofanie i komunikaty błędów.
- **A2 · P1 · widok drzewa dostępności i kod.** W selektorze „Połącz wiedzę” znalazły się dwa rezultaty o identycznej etykiecie. `components/ActionKnowledgeRelations.tsx` wyświetla tylko rodzaj i tytuł. Nie ma podstaw do automatycznego scalenia. Wykorzystać istniejący `KnowledgeRelationPicker` po sprawdzeniu zgodności funkcji, dodać wyszukiwanie, kontekst źródła, datę i fragment treści przy kolizji. Pokazać wybraną pozycję i rolę relacji przed zapisem. Zachować możliwość anulowania. **Odbiór** — dwa identyczne tytuły z różną treścią dają się rozróżnić również klawiaturą, a po odświeżeniu połączony jest właściwy identyfikator.
- **A3 · P2.** W ścieżce pozostawić nadrzędne obiekty, pełny tytuł tylko w H1. Sprawdzić, co dokładnie otwiera „Dodaj” i odpowiednio nazwać akcję lub zostawić ją w globalnym pasku. Na wystąpieniu pokazać datę z dniem i miesiącem przy „Dzisiaj” oraz link „Ustawienia rutyny”. W edycji wyjaśnić zakres zmiany „Tylko to wystąpienie” lub „Cała rutyna”. Sprawdzić dwa wystąpienia tej samej serii po przesunięciu terminu.

### 2. Grupa działań — P1

**Widok 03–04 i kod** w `pages/GoalDetailPage.tsx` w okolicy `goal-menu-context` i `goal-overview-metadata`. „Zadanie nadrzędne” jest prawidłowym podtypem grupy. Drugi to kategoria. Na pierwszym ekranie widzę typ i normalną ważność, ale stan grupy i termin są w menu. Licznik „1 otwartych · 0 ukończonych” opisuje dzieci i ma błędną odmianę. Projekt widać dwukrotnie na komputerze.

- **G1 · P1.** W nagłówku pokazać „Grupa działań · Zadanie nadrzędne” albo „Grupa działań · Kategoria”, stan oraz ustawiony termin zadania. Wysoką ważność wyróżnić, normalną zostawić w edycji. Dla kategorii pominąć kryteria, termin i ważność zadania. Zachować zabezpieczenie konwersji typu i potwierdzenie zamknięcia. **Odbiór** — bez otwierania menu rozróżniam aktywną i zakończoną grupę z tą samą liczbą dzieci. Przetestować 0, 1, 2, 5, 12 i 22, np. przez etykiety „Otwarte (1)” i „Ukończone (0)”.
- **G2 · P2.** „Nowe Działanie”, formularz pod listą i „Więcej szczegółów” konkurują o uwagę. Zostawić jeden krótki formularz. Plus przenosi do niego i ustawia fokus, „Więcej szczegółów” rozwija pełną edycję z zachowaniem tekstu i daty. Na telefonie z wieloma dziećmi udostępnić skrót do kryteriów i postępu. Oddzielić historię działań od wpisów postępu opisem treści. Zachować wyróżnienie następnego działania. Sprawdzić pustą grupę, 30 dzieci i wszystkie ukończone.
- **G3 · P2.** Zachować jeden link projektu w ścieżce, a drugi wyświetlać tylko gdy ścieżka go nie zawiera. Zapewnić jawne „Edytuj grupę” także przy kategorii. Ikona ołówka przy ważności dziś otwiera edytor całej grupy.

### 3. Projekt — P2

**Widok 05–06.** Układ trzech kolumn pozwala porównać obiekty. Na telefonie zakładki ograniczają przewijanie. Wyróżniona czynność nazywa się „Najbliższy ruch” na komputerze i „Co jest teraz najważniejsze” na telefonie. W bocznych kolumnach widać ucięte nazwy i powtórzone początki opisów. Na telefonie widać liczbę otwartych działań, na komputerze trzeba interpretować kilka liczników i wydzieloną rekomendację.

- **PR1 · P2.** Jedna nazwa „Następne działanie”, krótki powód wyboru, wspólne liczby w nagłówkach sekcji i zakładkach. Liczba obejmuje rekomendację dokładnie raz. Filtr „Otwarte” ma jasno określony zakres. Przetestować zmianę statusu rekomendacji, brak działań, same blokady, grupy bez działań i projekt z książkami.
- **PR2 · P2.** W `pages/ProjectDetailPage.tsx` i komponentach sekcji użyć tej samej reguły skrótów co w Wiedzy. Zachować tytuł, usunąć równobrzmiący fragment, pokazać użyteczną różnicę, np. rodzaj lub datę. Przy ograniczonej liście podać liczebność i dostęp do pozostałych. Na telefonie zapewnić dodawanie w kontekście aktualnej zakładki i sprawdzić przypisanie projektu. Po powrocie przywrócić zakładkę, filtr i wiersz. Sprawdzić przejście między układem zakładek a kolumnami.

### 4. Wiedza i jej odmiany — P1

**Widok 07–08, 11–12, 15.** W podglądzie widać nazwę projektu. Na pełnej karcie tej samej notatki trzeba otworzyć „Powiązania (1)”. Kilka wierszy dużego tytułu kończy się wielokropkiem, po czym treść zaczyna się od tych samych słów. To nie jest dowód obcinania przez CSS. `DetailSurface` wyświetla przekazany tytuł. Materiał dobrze eksponuje źródło i zapis wniosku. Rezultat ma mniej opcji, ale nie pokazuje od razu, co zostało wykonane.

| Wariant | Co zmienić | Warunek odbioru |
| --- | --- | --- |
| K1 · Notatka · P2 | Sprawdzić pochodzenie tytułu. Przy tytule wygenerowanym z początku treści użyć krótkiego nagłówka i pełnego tekstu raz. Nie przepisywać istniejących danych. | Własny tytuł pozostaje bez zmian. Brak podwójnego akapitu. Bez informacji o pochodzeniu zachować tytuł i ograniczyć tylko powtarzalne skróty. |
| K2 · Materiał · P1 | W `KnowledgeDetailPage.tsx` przy ponad 600 znakach lub 8 liniach skrót pozostaje nad rozwiniętym pełnym tekstem. Krótka notatka z 9 liniami może dostać wielokropek mimo pokazania całej treści. Zastąpić skrót pełną treścią po rozwinięciu. | Dla 520, 600, 601 znaków i 8/9 linii każdy akapit widoczny raz. „Pokaż mniej” przywraca pozycję. Sprawdzić brak URL i błąd pobrania notatek. |
| K3 · Książka · P2, kod | Zachować autora, status czytania, notatki i możliwość utworzenia grupy. Zebrać status, postęp i datę powrotu w jednym miejscu. | Czytelny stan bez autora, bez notatek, po zakończeniu czytania i po błędzie zmiany statusu. |
| K4 · Rezultat · P1 | Wyświetlić link do działania źródłowego przy typie, jeśli istnieje. Przy wielu relacjach użyć właściwej roli, nie pierwszej relacji. | Wejście do działania jednym kliknięciem. Przy braku źródła czytelny stan bez martwego linku. Zachować zablokowaną zmianę rodzaju. |
| K5 · Decyzja · P2, kod | Zachować wydzielone potwierdzenia. Rozróżnić brak dowodów, ładowanie i błąd. Wyjaśnić różnicę między potwierdzeniem a luźnym powiązaniem. | Dowód nie jest zdublowany w licznikach tego samego typu. Odłączenie nie usuwa dokumentu źródłowego. |
| K6 · Poszukiwanie · P3, kod | Zachować odczyt historycznego typu i jego oznaczenie, sprawdzić edycję i konwersję. | Nie pojawia się w tworzeniu. Konwersja ujawnia relacje do odłączenia, anulowanie zachowuje dane. |

**K7 · P1.** Nad treścią pokazać najważniejszy kontekst, np. „Projekt · …”, źródło notatki lub datę zaplanowanego powrotu. Dalsze relacje schować pod liczbą. Podgląd i szczegóły powinny korzystać z jednej funkcji wyboru kontekstu. Zachować zwijanie dodatkowych informacji. „Utwórz działanie” powinno jednoznacznie otwierać formularz z kontekstem. Dla długiej treści na telefonie dać skrót do powiązań przed tekstem. Sprawdzić 0, 1 i wiele projektów oraz powrót z powiązanej karty.

### 5. Rutyna i Skrzynka — P2

**R1 · widok 09–10.** Zachować rozwinięcie wiersza, kolejne terminy, zakres i zachowanie po przerwie. Obecna „Checklista” w szczegółach jest listą informacyjną. Nazwać ją „Kroki rutyny”, wskazać, gdzie odznacza się kroki, jeśli jest to możliwe. Dodać przejście do najbliższego istniejącego wystąpienia oraz powrót z niego do rozwiniętej rutyny. Przy braku wygenerowanego działania pokazać samą datę. W `RoutinesPage.tsx` powtarzają się nazwy „Wstrzymaj” i „Wznów”. Uzupełnić dostępną nazwę o tytuł rutyny, podobnie jak w edycji ustawień. Sprawdzić również wstrzymaną serię i serię bez następnego terminu.

**S1 · widok 13.** Zachować pytanie i trzy główne ścieżki porządkowania. „Oznacz jako wykonane” zawija się w wąskiej kolumnie obok „Odłóż do jutra”. Przy powiększonym tekście układać je pionowo. Dla długiej treści zapewnić rozwinięcie całego oryginału, dla linku czytelny adres i możliwość otwarcia. Po przetworzeniu pokazać odnośnik do powstałego obiektu. W `InboxPage.tsx` i `InboxRow.tsx` sprawdzić, czy anulowanie zachowuje zaznaczenie, a zamknięcie panelu klawiszem Esc przywraca fokus. Przetestować także wpis odłożony i już uporządkowany. To scenariusze do sprawdzenia, na zrzucie widać krótki wpis przed wyborem akcji.

### 6. Podglądy i nawigacja — P2

**N1 · widok 14–15 i kod.** Przy 1440 px kliknięcie tytułu działania otworzyło panel. W Wiedzy jest link do karty i osobny przycisk podglądu. Proponuję tytuł jako stały link do strony oraz ten sam przycisk ikonowy z nazwą „Podejrzyj …” na obu listach z panelem. Przed zmianą porównać liczbę kliknięć w scenariuszu szybkiego kończenia kilku działań. Zachować menu i możliwość otwarcia strony w nowej karcie. Nie dodawać powtarzalnego tekstu obok ikony.

**N2 · kod.** `PreviewPanel` ustawia fokus na H2 przy szerokości od 1440 px. Potwierdzono aktywny nagłówek podglądu działania. Zachować to zachowanie. Testować zamknięcie przyciskiem, Esc i Wstecz, zmianę szerokości z otwartym panelem, usunięcie wiersza przez filtr po zmianie statusu oraz ponowne otwarcie adresu z parametrem podglądu. Gdy wiersz znika, fokus powinien trafić na kolejny wynik albo nagłówek pustej listy.

**N3 · kod.** Zachować `ContextNavigation`, `NavigationLink` i identyfikatory kart. Oddzielić „Wróć do wyników” od linku nadrzędnego projektu. Bez historii użyć bezpiecznego celu zastępczego. W `LegacyFocusHistoryPage.tsx` zwykły link „Wróć” prowadzi do grupy lub listy grup. Zastąpić go opisowym powrotem z kontekstem i zachować odczyt bez edycji. Sprawdzić sesje bez końca, bez dostępnego działania i bez grupy, a także stary adres grupy z parametrem działania.

### 7. Stany wspólne — P1

**W1 · kod.** `ActionDetailPage` wylicza tryb tylko do odczytu dla archiwum obiektu lub jego kontekstu. W `KnowledgeDetailPage` „Edytuj” jest renderowane również obok „Przywróć”, status książki zależy od trybu edycji, dodanie potwierdzenia i łączenie notatki sprawdzają Kosz, a tworzenie działania sprawdza także archiwum. W grupie sprawdzić dostępność formularza i menu dla nieaktywnego obiektu, jeśli taki rekord dociera do strony. To niespójność warunków UI. Nie wykonywano prób zapisu do archiwum ani Kosza.

Proponowana macierz po potwierdzeniu reguł domeny i istniejących testów:

| Stan | Dostępne czynności | Co musi być widoczne |
| --- | --- | --- |
| Aktywny | Edycja, zmiana stanu, relacje zgodne z typem | Stan, kontekst i jedna najważniejsza czynność |
| Ukończony | Odczyt wyniku, dozwolone wznowienie | Wynik lub jego brak, data jeśli dostępna |
| Zablokowany | Edycja powodu i decyzja o następnym kroku | Powód, data przeglądu jeśli ustawiona |
| Archiwum | Odczyt, przejścia, przywrócenie | Oznaczenie archiwum i skutek przywrócenia |
| Kosz | Odczyt i dozwolone przywrócenie | Oznaczenie Kosza, bez zwykłych akcji edycji |
| Nieaktywny rodzic | Według reguł relacji, bez pozornej możliwości zapisu | Który rodzic ogranicza pracę i gdzie go otworzyć |
| Brak lub błąd | Powrót, przy błędzie ponowienie | Osobne stany wczytywania, braku rekordu i awarii |

Użyć jednej funkcji określającej dozwolone czynności danego typu, stosowanej w pasku, menu, panelu i formularzu. Sprawdzić zgodność z repozytorium danych. Nie rozszerzać samodzielnie praw zapisu. W przypadku dopuszczalnej edycji archiwum opisać ten wyjątek i pokazać go konsekwentnie.

**W2 · test.** Działanie i Wiedza mają osobne zapytania oraz obsługę ponowienia. Grupa i Projekt przy braku obiektu w stanie aplikacji zwracają „Nie znaleziono”. Zweryfikować inicjalizację nadrzędną przy zimnym starcie i wolnym połączeniu, zanim doda się kolejne pobieranie. Przy błędzie samych relacji główna treść zostaje na ekranie. Po błędzie zapisu zachować szkic i możliwość ponowienia bez duplikatów.

## Kolejność realizacji

Każdy wiersz to osobny zakres do przeglądu. Ścieżki odnoszą się do `apps/web/src`. Najpierw test odtwarzający problem, potem zmiana zachowania i porównanie obrazów.

| Etap | Zakres i miejsca zmian | Warunek zamknięcia |
| --- | --- | --- |
| 0. Dane testowe | `data/demo.ts` lub lokalne dane testów. Dwie identyczne nazwy, długi tekst, nieaktywny rodzic, grupa obu typów, każda odmiana Wiedzy. | Powtarzalne scenariusze bez danych prywatnych. Ustalona macierz W1. |
| 1. Bezpieczne operacje | W1–W2, A1–A2, K2. Strony szczegółów, `ActionPreview`, `ActionStatusControls`, `ActionKnowledgeRelations` i istniejący wybór relacji. | Te same reguły statusu we wszystkich wejściach. Da się odróżnić rekordy. Brak podwójnego tekstu i niedozwolonych akcji. |
| 2. Informacje na karcie | G1, K4, K7, A3. Rozszerzyć przez kompozycję `DetailSurface`, `ActionSignals`, `ContextNavigation` i istniejące paski narzędzi. | Stan, termin i główny kontekst dostępne bez rozwijania menu, jeden H1. |
| 3. Nawigacja | N1–N3, G3. `ActionsPage`, `KnowledgePage`, `PreviewPanel`, `NavigationLink` i historia. | Powrót do właściwej zakładki, filtra, wiersza i pozycji także po odświeżeniu, jeśli stan jest w adresie. |
| 4. Praca z treścią | G2, PR1–PR2, K1, K3, K5–K6, R1, S1. Osobne zmiany dla projektu, grupy, Wiedzy oraz paneli. | Każdy wariant spełnia opisane wyżej kryteria. Polskie i angielskie etykiety, bez strat szkiców. |
| 5. Odbiór | Testy komponentów obok stron, scenariusze przeglądarkowe, przegląd zmian względem tej galerii. | Przejście poniższej macierzy, zapis różnic i decyzji dotyczących wyjątków. |

### Zasady układu i dostępności

- Zachować kolejność powrót i narzędzia → H1 → stan, termin i kontekst → główna treść → uzupełnienia. Przy szerokości od 1024 px obecny `detail-surface.css` przenosi uzupełnienia na bok. W projekcie zachować kolumny i zakładki. W grupie zastosować wspólny nagłówek bez wymuszania identycznego układu treści.
- Wykorzystać `Button`, `Badge`, `EmptyState`, `DraftStatus` i istniejące dialogi. Nowy wspólny element wydzielić dopiero przy drugim użyciu. Dla zmienianych odstępów stosować siatkę 8 px, np. 8 między kontrolkami, 16 wewnątrz sekcji, 24 między sekcjami, 32 przy szerokim układzie. Uwzględnić bezpieczny obszar telefonu.
- Na 03, 06 i 10 dolna nawigacja zasłania fragment przewijanej treści na zrzucie. Nie przesądza to o niedostępności ostatniej pozycji. Sprawdzić przewinięcie do końca i fokus nad paskiem z klawiaturą ekranową. Drobne szare teksty na 04–06 i 10 wymagają pomiaru kontrastu w obu motywach. Nie oceniano zgodności na podstawie koloru z JPEG.
- Dla ikon pozostawić dostępną nazwę z obiektem. Długie przytrzymanie statusu ma mieć równoważną ścieżkę z klawiatury i menu. Utrzymać widoczny fokus, obsługę Enter, Spacji i Esc, ogłaszanie błędów i przywracanie fokusu po dialogu. Sprawdzić kolejność H1–H3 i nazwę panelu bocznego z czytnikiem.

### Macierz testów końcowych

1. **Rozmiary.** 360 i 390 px, granice 767/768, 1023/1024, 1439/1440 oraz 1280 px. Powiększenie 200%, PL/EN, oba motywy. Długi URL, tytuł bez spacji, pusta treść i 50 relacji. Bez poziomego przewijania całej strony, zakrytych akcji i obciętych nazw bez drogi do pełnego tekstu.
2. **Nawigacja.** Lista z filtrem → podgląd → karta → relacja → dwa powroty. Projekt → zakładka → grupa → działanie → rezultat. Start, wyszukiwanie i link bez historii. Sprawdzić również nową kartę, odświeżenie i brak rodzica.
3. **Zapis na danych testowych.** Edycja → anulowanie → odzyskanie szkicu. Zmiana statusu → cofnięcie. Łączenie → odłączenie → ponowienie po błędzie. Podwójne kliknięcie nie tworzy duplikatu. Zmiana typu Wiedzy i grupy z zależnościami nie usuwa ich bez świadomej decyzji.
4. **Odporność.** Spowolnione ładowanie, błąd samej sekcji, niedostępny rekord, archiwum i Kosz. Porównać tryb demonstracyjny i środowisko testowe z serwerem. Sprawdzić stan po odświeżeniu.
5. **Odbiór ręczny.** Używając klawiatury i czytnika ekranu, odczytać status, zmienić go, wrócić na listę i ponownie otworzyć kartę. Zweryfikować rzeczywisty kontrast, obszary dotyku oraz komunikaty po sukcesie i błędzie.

**Granice audytu.** To plan, bez zmian kodu aplikacji. Nie przeprowadzałem operacji zapisu, archiwizacji ani usuwania. Otwarcia Wiedzy mogą aktualizować historię ostatnio oglądanych. Książkę, decyzję, poszukiwanie historyczne, dawną sesję skupienia i stany nieaktywne oceniono w kodzie bez osobnej weryfikacji wizualnej. Nie przeprowadzono pełnego testu czytnikiem ani pomiarów kontrastu. Macierz końcowa jest do wykonania podczas wdrożenia.

## Galeria dowodów

### 01 · Działanie w grupie na telefonie

![Działanie w grupie na telefonie](01-dzialanie.jpg)

### 02 · To samo działanie na komputerze

![To samo działanie na komputerze](02-dzialanie.jpg)

### 03 · Grupa z jednym otwartym działaniem

![Grupa z jednym otwartym działaniem](03-grupa.jpg)

### 04 · Grupa i kryteria sukcesu

![Grupa i kryteria sukcesu](04-grupa.jpg)

### 05 · Projekt w trzech kolumnach

![Projekt w trzech kolumnach](05-projekt.jpg)

### 06 · Projekt z zakładkami

![Projekt z zakładkami](06-projekt.jpg)

### 07 · Notatka na telefonie

![Notatka na telefonie](07-wiedza.jpg)

### 08 · Ta sama notatka na komputerze

![Ta sama notatka na komputerze](08-wiedza.jpg)

### 09 · Wystąpienie rutyny

![Wystąpienie rutyny](09-wystapienie.jpg)

### 10 · Rozwinięta rutyna z krokami

![Rozwinięta rutyna z krokami](10-rutyna.jpg)

### 11 · Materiał z adresem źródłowym

![Materiał z adresem źródłowym](11-material.jpg)

### 12 · Rezultat z jednym powiązaniem

![Rezultat z jednym powiązaniem](12-rezultat.jpg)

### 13 · Porządkowanie wpisu Skrzynki

![Porządkowanie wpisu Skrzynki](13-skrzynka.jpg)

### 14 · Panel działania

![Panel działania](14-podglad.jpg)

### 15 · Panel notatki

![Panel notatki](15-podglad.jpg)
