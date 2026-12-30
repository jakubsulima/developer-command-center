# Command — plan poprawek interfejsu

Wdrożenie lokalne z 30 grudnia 2026 · [Wyniki i ograniczenia prób U01–U27](../../design-qa.md) · [Raport ze zrzutami](../design/analiza-ui-2026-12-29.html) · [Reguły produktu](../../CONTEXT.md) · [System projektowy](../design/design-system.md)

**Cel** — użytkownik rozpoznaje następny krok, dociera do właściwej akcji i wykonuje ją bez zbędnych wyborów. Zachowujemy istniejące dane, skróty, możliwość cofania, zapisane widoki oraz dostęp z linków.

Numery U01–U27 odpowiadają kolejno punktom raportu. Link przy każdym zadaniu prowadzi do jego zrzutów. P1 obejmuje U01–U05, P2 U06–U21, P3 U22–U27. Etapy grupują powiązane zmiany. Zadania P3 można odłożyć niezależnie od wydania P1 i P2.

## Kolejność wdrożenia

| Etap | Kolejność | Warunek zakończenia |
|---|---|---|
| A. Najważniejsze decyzje i dostępność | U01 → U02 → U03 → U04 → U05 | Użytkownik rozróżnia zaległość i następny krok, dodaje wpis bez pomylenia menu i przypina z wyników. |
| B. Start i nawigacja | U06 → U07 → U08 → U25 | Liczniki są zrozumiałe, a wyszukiwanie i archiwum dostępne z właściwego miejsca. |
| C. Projekty i Wiedza | U09 → U10 → U11 → U12 → U17 → U18 | Projekt z własnym układem zachowuje ustawienia. W Czytelni można znaleźć książkę i bezpiecznie odłączyć notatkę. |
| D. Działania i przechwytywanie | U13 → U14 → U15 → U16 → U19 → U20 → U23 | Da się zapisać myśl, uporządkować ją, ukończyć działanie i cofnąć zmianę. |
| E. Tydzień i pozostałe ekrany | U21 → U22 → U24 → U26 → U27 | Linki otwierają właściwy tydzień, puste ekrany pomagają wybrać dalszą akcję. |

Kolejność jest rekomendacją. Faktyczne zależności dotyczą U04 i U07 przed U25, U02 przed U10 i U12, U11 przed U12, U13 przed U16 oraz U21 przed U22. U03 ustala rozmiary kontrolek stosowane dalej. Po etapie A można osobno rozwijać listy, formularze i tydzień. Zmiany wspólnego formularza QuickAdd sprawdzać razem po U12, U18 i U23.

## Przed pierwszą zmianą

1. Na tej samej wersji demo zapisać stan początkowy, datę, język, rozmiar okna i liczbę interakcji. Użyć projektu Finanse z zaległością i innym ręcznie wskazanym krokiem, Czytelni, projektu pustego i projektu z jedną zakładką. Dodać przypadki długich tytułów, identycznych nazw oraz dużej listy. Nie modyfikować danych użytkownika.
2. Odtworzyć każdy problem przed edycją. Jeżeli obecna wersja już spełnia kryterium, zapisać dowód i pominąć zmianę. Wymiary z audytu to punkt odniesienia dla PL 390 × 844 przy obszarze treści 375 px.
3. Liczyć osobno kliknięcia, otwarcia menu i przewinięcia. Wpisanie frazy traktować jako jedną czynność. Porównywać ten sam scenariusz na tym samym zbiorze. Nie skracać drogi kosztem potwierdzeń operacji destrukcyjnych.
4. Pracować na istniejących komponentach. Ścieżki poniżej są względem `apps/web/src`. Dla zmienionych tekstów aktualizować `i18n/en.ts`. Plan nie wymaga nowych zależności, migracji ani zmian API.

## A. Najważniejsze decyzje i dostępność

### [U01](../design/analiza-ui-2026-12-29.html#u1) Rozróżnić pilną decyzję od następnego kroku

- **Zmiana.** W `pages/ProjectDetailPage.tsx` wykorzystać istniejący rodzaj sygnału z `domain/projectModule.ts`. Dla zaległości i blokady pokazać „Do decyzji”, dla terminu dzisiejszego „Na dziś”, dla ręcznego wyboru „Następne działanie”. Pozostałym przypadkom nadać neutralne „Najbliższy krok” lub opis stanu. Usunąć plakietkę powtarzającą nagłówek. Zastosować tę samą zasadę w głównej kolumnie desktopu i w przeglądzie mobilnym.
- **Odbiór.** W Finansach „Pobrać historię transakcji” pozostaje widoczne z terminem. „Spisać stałe koszty” zachowuje oznaczenie w grupie. Gdy oba wskazania dotyczą jednego wpisu, pokazać jeden wiersz. Sprawdzić również brak działań, blokadę i sam przyszły termin. Nie zmieniać kolejności sygnałów ani wartości `isNext`.

### [U02](../design/analiza-ui-2026-12-29.html#u2) Zostawić jedno menu zarządzania projektem

- **Zmiana.** W `pages/ProjectDetailPage.tsx`, `components/AppShell.tsx` i `components/AddMenu.tsx` połączyć główną akcję i strzałkę rozwijania w parę przycisków. Główna część wykonuje akcję z układu, strzałka pokazuje pozostałe rodzaje. Wykluczyć duplikat po identyfikatorze akcji. Jeden wielokropek pozostawić dla ustawień, eksportu kontekstu i operacji na projekcie. Gdy brak alternatyw, schować strzałkę.
- **Odbiór.** Jedno dotknięcie otwiera domyślny formularz, dwa dowolny dostępny skrót. Sprawdzić Standardowy, Czytelnię, własny szablon i projekt zarchiwizowany. Zweryfikować nazwy dostępne, kolejność Tab, Escape, powrót fokusu i brak ucięcia po obrocie ekranu. Pozostałe użycia AddMenu zachowują dotychczasowe działanie.

### [U03](../design/analiza-ui-2026-12-29.html#u3) Powiększyć obszary dotyku

- **Zmiana.** W `components/ProjectCategoryManager.tsx`, `components/ProjectCategories.css` i kontrolce checklisty w `pages/GoalDetailPage.tsx` rozszerzyć interaktywny obszar edycji i kosza z 36 × 44, próbek z 28 × 28 i checklisty z 82 × 32 do minimum 44 × 44 px. Ikony i kolorowe kółka zachowują wielkość. Odstęp 8 px, paleta może się zawijać.
- **Odbiór.** Zmierzyć rzeczywistą powierzchnię przycisków. Kliknięcie krawędzi nie uruchamia sąsiada. Wszystkie kolory dostępne nad stopką po przewinięciu. Długa nazwa kategorii zawija się bez wypychania kosza. Fokus i wybrana próbka rozpoznawalne bez koloru.

### [U04](../design/analiza-ui-2026-12-29.html#u4) Naprawić nazwę licznika Skrzynki

- **Zmiana.** W `components/AppShell.tsx` rozdzielić opisy liczników według ścieżki. Wykorzystać już widoczny opis Skrzynki „Do uporządkowania” z liczbą, bez dodatkowego tekstu o rutynach. Dla grup i rutyn użyć istniejącej odmiany liczebników lub neutralnego sformułowania.
- **Odbiór.** Test dostępnej nazwy linku w PL i EN dla 0, 1, 2 i 5. Przy trzech wpisach i jednej rutynie Skrzynka nie zawiera słowa „rutyn”, a liczby aktualizują się po uporządkowaniu wpisu. Sprawdzić również zachowanie ukrytego zera.

### [U05](../design/analiza-ui-2026-12-29.html#u5) Przypinać bez drugiego pola wyboru

- **Zmiana.** W `pages/StartPage.tsx` zastąpić zamknięty wybór widocznymi wynikami pod polem. Wiersz z tytułem, grupą i projektem przypina przez istniejącą obsługę `components/setStartPinWithUndo.ts`. Przy nagłówku odróżnić dodawanie pinezki od odpinania na karcie. Pokazać brak wyników i blokować powtórne wysłanie podczas zapisu.
- **Odbiór.** Od Startu do przypięcia wystarczą otwarcie, opcjonalne wpisanie frazy i wybór wyniku. Sprawdzić klawiaturę, dwie takie same nazwy, wyszukiwanie bez polskich znaków oraz projekt odziedziczony z grupy. Zostawić warunki kwalifikacji, termin i cofanie. Po błędzie lista i fraza pozostają.

**Testy A** — `domain/projectModule.test.ts`, `components/AddMenu.test.tsx`, `app/NavigationExperience.test.tsx`, `app/App.regression.test.tsx`, `app/GoalExperience.test.tsx`. Dodać przypadki U01–U05 w odpowiednich zestawach. Wymiary zmierzyć w przeglądarce.

## B. Start i nawigacja

### [U06](../design/analiza-ui-2026-12-29.html#u6) Wyjaśnić licznik dnia

- **Zmiana.** W `pages/StartPage.tsx` i `pages/start-workspace.css` pokazać przy zwinięciu rozbicie np. „1 działanie · 1 rutyna”. Wyliczać je z tych samych pozycji co sekcja dnia. Instrukcję gestu skrócić i udostępnić pod pomocą przy nagłówku. Zachować dostępną instrukcję klawiatury.
- **Odbiór.** Sprawdzić samą rutynę, samodzielny krok, oba typy i pusty dzień. Przypięty krok z dzisiejszą datą liczony raz. Zaległości i blokady zachowują własne reguły. Rozwinięcie sekcji nie zmienia sumy.

### [U07](../design/analiza-ui-2026-12-29.html#u7) Zachować frazę przy wyjściu poza Wiedzę

- **Zmiana.** W `components/GlobalSearch.tsx`, `components/AppShell.tsx` i `pages/KnowledgePage.tsx` dodać do lokalnych wyników i stanu pustego „Szukaj wszędzie”. Przekazać aktualną frazę do istniejącej wyszukiwarki ogólnej i ustawić fokus. Zachować lokalne filtry.
- **Odbiór.** Dla „budżet” przejście wymaga jednej akcji bez ponownego pisania. Zamknięcie wraca do Wiedzy z tą samą zakładką. Sprawdzić brak trafień, szybkie pisanie, Escape, wybór klawiaturą i powrót z wyniku.

### [U08](../design/analiza-ui-2026-12-29.html#u8) Ujednolicić dostęp do archiwum

- **Zmiana.** W `pages/ActionsPage.tsx`, `pages/ProjectsPage.tsx` i `pages/GoalsPage.tsx` umieścić wybór aktywnego widoku przy tytule. Pod nim dostęp do archiwum i obsługiwanego kosza. Usunąć stare kopie z filtrów i menu opcji. Na desktopie utrzymać widoczne bezpośrednie przejścia, jeśli mieszczą się w nagłówku.
- **Odbiór.** Na telefonie archiwum osiągalne w najwyżej dwóch dotknięciach z każdej listy. Zachować bezpośredni skrót Działań, jeśli zmiana wydłużałaby dzisiejszą drogę. Sprawdzić powrót do poprzedniego filtra, pusty stan, link bezpośredni oraz dostęp do przywracania.

### [U25](../design/analiza-ui-2026-12-29.html#u25) Skrócić menu „Więcej”

- **Zmiana.** W `components/AppShell.tsx` pokazać najpierw Skrzynkę i grupy. Usunąć wyszukiwanie lub dodawanie z menu tylko gdy nagłówek wykonuje dokładnie tę samą operację. Plus tworzący wyłącznie działanie nie zastępuje globalnego wyboru typu. Na desktopie zaznaczyć przy koncie dostęp do ustawień.
- **Odbiór.** Ze Startu, Wiedzy i szczegółów projektu nadal dostępne są wyszukiwanie globalne, tworzenie różnych typów, konto, eksport i ustawienia. Przy krótkim ekranie przewijanie menu nie przewija tła. Zamknięcie przywraca fokus.

**Testy B** — `components/GlobalSearch.test.tsx`, `app/NavigationExperience.test.tsx`, `app/DesktopWorkspace.test.tsx`, `app/ActionsPage.test.tsx`, `pages/KnowledgePage.test.tsx`.

## C. Projekty i Wiedza

### [U09](../design/analiza-ui-2026-12-29.html#u9) Ułatwić porównywanie projektów

- **Zmiana.** W `pages/ProjectsPage.tsx` i `pages/projects-workspace.css` na telefonie pokazać tylko niezerowe liczniki, a dla całkowicie pustego projektu jeden krótki opis. Na desktopie wyrównać liczniki w stałych kolumnach. Wspólny nagłówek stosować, gdy zachowane są semantyczne powiązania nagłówków z wierszami.
- **Odbiór.** Porównać zero, jedną i trzy niezerowe wartości, projekt przypisany do kilku kategorii i bez kategorii. Zostawić klikalny cały wiersz. Zweryfikować nazwy dostępne oraz kolejność po filtrowaniu.

### [U10](../design/analiza-ui-2026-12-29.html#u10) Zebrać filtry i akcje Czytelni

- **Zmiana.** W `pages/ProjectDetailPage.tsx` umieścić status czytania i typ Wiedzy obok siebie, a na wąskim ekranie w jednym panelu „Filtry” z podsumowaniem. Połączyć wejścia w „Połącz” z wyborem książki lub dowolnego wpisu. Zachować oba tryby istniejącego selektora. Ukryć filtr typu tylko przy pustym zbiorze bez filtrów.
- **Odbiór.** Pierwsza książka zaczyna się wyżej niż 437 px przy identycznej próbce PL 390. Oba rodzaje powiązań dostępne w maksymalnie dwóch akcjach do otwarcia selektora. Po filtrze bez wyników da się wyczyścić wybór. Sprawdzić także Bazę wiedzy i pojedynczą zakładkę.

### [U11](../design/analiza-ui-2026-12-29.html#u11) Oddzielić kopiowanie szablonu od zastosowania

- **Zmiana.** W `components/ProjectTypeManager.tsx` opisać wbudowane pozycje jako bazę do kopii. W `components/ProjectPresetPicker.tsx` pozostawić wybór dla projektu. Podać widok startowy i główną akcję bez powielania całej konfiguracji.
- **Odbiór.** Użytkownik widzi przed kliknięciem, czy utworzy kopię, czy zmieni przypisanie. Kopia otrzymuje własne ID. Anulowanie nie zmienia projektu. Zarchiwizowane szablony zachowują wcześniejsze przypisania.

### [U12](../design/analiza-ui-2026-12-29.html#u12) Uprościć ustawienia i stopki

- **Zmiana.** W `components/ProjectLayoutEditor.tsx`, `components/QuickAdd.tsx`, `components/ProjectTypeManager.tsx` i `pages/ProjectDetailPage.tsx` schować opis kolejności po rozwinięciu edytora. Oznaczyć „Układ projektu” i „Moje preferencje na tym urządzeniu”. Wyrównać główny zapis do prawej. „Wróć” zachować tylko gdy cofa o krok bez odrzucenia danych.
- **Odbiór.** Powtórzyć [próbę K11](2026-12-29-konfiguracja-projektow.md) z jedną widoczną zakładką, odświeżeniem, linkiem do ukrytej sekcji i resetem. Sprawdzić minimalnie jedną zakładkę i jeden blok, niezależność drugiego projektu, priorytet linku przed preferencją oraz dostęp do ostatniego pola nad stopką.

### [U17](../design/analiza-ui-2026-12-29.html#u17) Umieścić odłączanie przy właściwej notatce

- **Zmiana.** W `pages/KnowledgeDetailPage.tsx` i `pages/focus-detail.css` przenieść przycisk do pierwszego wiersza obok tytułu. Użyć ikony rozłączenia, dostępnej nazwy z tytułem i 8 px odstępu. Zachować dotychczasowe zabezpieczenia operacji.
- **Odbiór.** Przy dwóch podobnych notatkach odłącza się tylko wskazane powiązanie. Obie notatki pozostają w Wiedzy. Długi tytuł nie wchodzi pod przycisk 44 × 44 px. Sprawdzić stan po odłączeniu ostatniej notatki.

### [U18](../design/analiza-ui-2026-12-29.html#u18) Ograniczyć powtórzenia rodzaju Wiedzy

- **Zmiana.** W `components/QuickAdd.tsx`, `components/KnowledgeKindPicker.tsx` i `components/KnowledgeNoteFields.tsx` zastosować nagłówek „Dodaj”, wybór rodzaju, etykietę „Treść” i konkretny przycisk zapisu. Zachować podpowiedź w pomocy. W `pages/KnowledgePage.tsx` usunąć tylko opcje filtrów dokładnie odpowiadające zakładkom. Pozostawić podtypy.
- **Odbiór.** Sprawdzić notatkę, materiał, rezultat i wejście z książki. Gdy typ jest zablokowany, nazwać go w nagłówku. Zmiana rodzaju nie gubi szkicu, źródła ani projektu. Odczyt nazwy okna jednoznacznie wskazuje cel.

**Testy C** — `domain/projectPresets.test.ts`, `domain/projectCategories.test.ts`, `components/QuickAdd.test.tsx`, `pages/KnowledgePage.test.tsx`, `pages/KnowledgeDetailPage.test.tsx`, `app/DesktopWorkspace.test.tsx`.

## D. Działania i przechwytywanie

### [U13](../design/analiza-ui-2026-12-29.html#u13) Zagęścić wiersze bez ograniczania dotyku

- **Zmiana.** W `pages/actions-workspace.css` i `components/ActionListRow.tsx` zebrać metadane pod tytułem, zbliżyć termin do kontekstu i usunąć nakładające się pionowe marginesy. Stosować 8 px między grupami informacji. Zmiany gęstości ograniczyć do listy Działań.
- **Odbiór.** Dla dwóch krótkich zaległych pozycji zmniejszyć odległość między początkami wierszy z 131 px o minimum 8 px. Zachować osobne obszary dotykowe tytułu, grupy, pinezki, statusu i menu. Sprawdzić trzywierszowy tytuł, brak grupy, zaznaczanie wielu pozycji oraz ostatni wiersz po przewinięciu.

### [U14](../design/analiza-ui-2026-12-29.html#u14) Uzgodnić filtry i uprościć priorytet

- **Zmiana.** W `pages/ActionsPage.tsx` i `components/ActionFilterControl.tsx` pokazać aktywny szybki zakres także po otwarciu filtrów, rozróżnić status od terminu i zachować „Bez terminu”. W `components/actionPriorityMenu.tsx` pokazać jedną akcję „Ustaw wysoki priorytet” albo „Przywróć normalny priorytet”.
- **Odbiór.** Wybranie „Zaległe”, dodanie projektu i ponowne otwarcie filtrów zachowuje oba wybory. Anulowanie nie zmienia listy. Sprawdzić widok zapisany, link, reset i przejście z licznika Startu. Dwukrotna zmiana priorytetu przywraca stan początkowy.

### [U15](../design/analiza-ui-2026-12-29.html#u15) Umożliwić ukończenie ze szczegółów

- **Zmiana.** W `pages/ActionDetailPage.tsx` użyć istniejącego sterowania z `components/ActionStatusControls.tsx` i mechanizmu `components/completeActionWithUndo.ts`. Kółko przy tytule kończy krok, wybór statusu udostępnia inne przejścia. Rozróżnić edycję całego działania i edycję notatki nazwą oraz położeniem.
- **Odbiór.** Jeden klik lub aktywacja klawiaturą kończy zwykłe gotowe działanie. Cofnięcie przywraca stan na liście, w grupie i na Starcie. Sprawdzić blokadę, rutynę, błąd zapisu, ponowne kliknięcie, tryb skupienia i niezapisany szkic. Ukończenie ostatniego kroku nie zamyka grupy.

### [U16](../design/analiza-ui-2026-12-29.html#u16) Ograniczyć powtórzenia w grupach

- **Zmiana.** W `pages/GoalsPage.tsx` przy identycznej nazwie projektu i grupy ograniczyć drugą etykietę na telefonie, zachowując możliwość przejścia do projektu oraz pełny opis dostępny. W `pages/GoalDetailPage.tsx` zostawić plus w nagłówku i szybkie dopisanie pod listą. Po udanym dodaniu odsłonić nowy wiersz bez utraty fokusu do dalszego wpisywania.
- **Odbiór.** Przy 0, 4 i 20 pozycjach można rozpocząć dodawanie z nagłówka bez przewijania. Błąd pozostawia wpisaną treść. Dwie grupy o tym samym tytule z różnych projektów pozostają rozróżnialne. W grupie bez projektu nie powstaje pusty wiersz.

### [U19](../design/analiza-ui-2026-12-29.html#u19) Pogrupować decyzje w Skrzynce

- **Zmiana.** W `pages/InboxPage.tsx`, `pages/InboxRow.tsx` i `pages/inbox.css` wyodrębnić konwersję na działanie, notatkę lub materiał. W kolejnej grupie zostawić obok siebie „Odłóż do jutra” i wybór daty. Zachować bezpośrednie oznaczenie wykonania i dodatkowe operacje. Na desktopie skrócić kopię wpisu tylko gdy pełny tekst jest widoczny obok. Na telefonie zostawić kontekst nad decyzjami.
- **Odbiór.** Od otwarcia panelu do wyboru rodzaju lub odłożenia do jutra wystarcza jedno kliknięcie. Sprawdzić tekst, URL i załącznik, zmianę zaznaczenia, powrót z formularza i tryb wielu wpisów. AI nadal wymaga świadomego uruchomienia. Nie usuwać oryginału przy błędzie.

### [U20](../design/analiza-ui-2026-12-29.html#u20) Skrócić szybki zapis

- **Zmiana.** W `pages/CapturePage.tsx` i `components/QuickCapture.tsx` zostawić jedno pytanie jako etykietę, przykład w polu oraz „Zapisz w Skrzynce”. Usunąć powtarzający opis i instrukcję iPhone’a z formularza, zachować ją w `pages/SettingsPage.tsx`. Zachować oba wyjścia.
- **Odbiór.** Na 360 px pole oraz przycisk mieszczą się przed przewinięciem przy zamkniętej klawiaturze. Sprawdzić wejście przez adres szybkiego zapisu i skrót klawiaturowy, wklejenie URL, pusty tekst i powrót po błędzie. Ponowienie nie tworzy duplikatu.

### [U23](../design/analiza-ui-2026-12-29.html#u23) Ograniczyć zbędne stany w rutynach i formularzach

- **Zmiana.** W `pages/RoutinesPage.tsx` zostawić stabilną kolejność filtrów. Dla pustej zakładki wyciszyć licznik, utrzymując czytelność i możliwość wejścia. W `components/QuickAdd.tsx` i `components/RecurringActionForm.tsx` ukryć podsumowanie „Bez powiązania”, gdy zaraz pod nim widać pusty wybór projektu.
- **Odbiór.** Przejść przez brak rutyn, jedną aktywną, wstrzymanie i wznowienie. Formularz grupy i rutyny wyjaśnia docelowy projekt przy zwinięciu, nie dubluje pustej informacji przy rozwinięciu. Zachować dziedziczenie projektu z grupy.

**Testy D** — `components/ActionListRow.test.tsx`, `components/ActionStatusControls.test.tsx`, `app/MobileActionCompletion.test.tsx`, `app/ActionsPage.test.tsx`, `app/ActionGroupsExperience.test.tsx`, `pages/InboxPage.test.tsx`, `pages/InboxDesktop.test.tsx`, `components/QuickAdd.test.tsx`, `app/App.regression.test.tsx`.

## E. Tydzień i pozostałe ekrany

### [U21](../design/analiza-ui-2026-12-29.html#u21) Otwierać plan właściwego tygodnia

- **Zmiana.** W `pages/ReviewPage.tsx` i `components/WeeklyPlanPanel.tsx` przypisać okres do intencji wejścia. „Otwórz plan tego tygodnia” otwiera bieżący, „Zaplanuj następny tydzień” kolejny. Ręczne przełączanie zakładek zachowuje ostatni wybór w widoku. Obok przełącznika pokazać zakres dat jeden raz.
- **Odbiór.** Żadna z dwóch akcji nie wymaga korekty okresu. Sprawdzić niedzielę i poniedziałek według strefy Workspace, przełom roku, powrót z historii oraz odrębne szkice obu tygodni. Upewnić się, że zapis trafia do wskazanego tygodnia.

### [U22](../design/analiza-ui-2026-12-29.html#u22) Zwinąć trzy zerowe statystyki

- **Zmiana.** W `pages/ReviewPage.tsx` i `pages/review-workspace.css` po załadowaniu trzech zer wyświetlić jedno zdanie o braku aktywności. Wyeksponować wymagane decyzje i przejście do zamknięcia tygodnia. Przy dowolnej wartości dodatniej przywrócić szczegółowe metryki.
- **Odbiór.** Porównać 0/0/0, 1/0/0 i tydzień z aktywnością każdego typu. Ładowanie i błąd nie pokazują fałszywego zera. Zachować dostęp do szczegółów danych, zapisu podsumowania i historii.

### [U24](../design/analiza-ui-2026-12-29.html#u24) Skrócić komunikaty AI

- **Zmiana.** W `components/AIGoalReview.tsx` przed analizą użyć „Analizuj grupy” i jednego wyjaśnienia. Po analizie pozostawić jeden komunikat o wymaganej uwadze. Nie ukrywać zakresu dat, aktualności, informacji o symulacji i potwierdzenia wysyłki.
- **Odbiór.** Na 360 px przycisk mieści się w jednym wierszu w obu językach. Sprawdzić brak wyniku, ładowanie, odmowę, błąd, wynik aktualny i nieaktualny. Samo wejście nie uruchamia płatnej ani zewnętrznej analizy. Testować na symulacji.

### [U26](../design/analiza-ui-2026-12-29.html#u26) Uprościć wejście do konta

- **Zmiana.** W `auth/AuthLayout.tsx` skrócić boczny opis logowania do jednego zdania. W `auth/AuthPage.tsx` zostawić domyślną nazwę przestrzeni i jawne „Zmień nazwę” przy rejestracji, jeśli wartość domyślna jest prawidłowa. Przy błędzie automatycznie odsłonić pole i ustawić fokus. Zachować pełny formularz przy braku domyślnej nazwy.
- **Odbiór.** Sprawdzić logowanie, zmianę języka, pokazanie hasła, rejestrację z nazwą domyślną i własną oraz odzyskiwanie włączone i wyłączone. Zachować autouzupełnianie, komunikaty walidacyjne i flagi dostępności funkcji. Użyć testów z atrapami bez wysyłania wiadomości.

### [U27](../design/analiza-ui-2026-12-29.html#u27) Zachować pomocne skróty na stronach błędów

- **Decyzja.** W `app/App.tsx` i `pages/LegacyFocusHistoryPage.tsx` zachować tekst „Wyszukaj” obok powrotu do Startu oraz bezpośrednie przejście do historii tygodni. Powtórzenie lupy jest uzasadnione, bo akcja w treści wyjaśnia wyjście z błędu. Zmieniać kod wyłącznie po wykryciu problemu z działaniem lub fokusem.
- **Odbiór.** Z nieznanego adresu „Wyszukaj” aktywuje pole bez dodatkowego kliknięcia. Sprawdzić powrót do Startu, brakujący wpis historyczny, cofnięcie i brak pętli przekierowań. Jeśli próby przechodzą, zamknąć punkt samym dowodem z testu.

**Testy E** — `components/WeeklyPlanPanel.test.tsx`, `domain/weeklyPlan.test.ts`, `domain/weeklyReview.test.ts`, `domain/aiGoalReview.test.ts`, `auth/AuthPage.test.tsx`, `auth/PasswordResetPage.test.tsx`, `app/App.test.tsx`. Reguły domenowe nie zastępują prób widoku. Dopisać brakujące asercje interfejsu.

## Odbiór i bezpieczne wydawanie

1. **Każde zadanie.** Przed zmianą zapisać przypadek odtwarzający problem. Dla zachowania dodać test regresji, dla wyglądu porównać zrzut i pomiary. Z katalogu głównego sprawdzić `node -v` i `pnpm -v` (24 i 10). Uruchomić wskazane testy z prefiksem `src/`, np. `pnpm test src/components/AddMenu.test.tsx src/app/NavigationExperience.test.tsx`.
2. **Każdy etap.** Sprawdzić zmienione widoki w przeglądarce przy 360 × 844, 390 × 844, 768 × 1024 i 1440 × 900 w PL i EN. Zweryfikować długie etykiety, stany puste i błędy, powiększenie 200%, kolejność Tab, Enter, Escape, widoczny fokus, ostatnią pozycję nad nawigacją i brak poziomego przewijania dokumentu. Marginesy, padding, gap i pozycjonowanie według siatki 8 px. Menu oceniać w bieżącym oknie także po zmianie szerokości. Pełny zrzut potrafi zmienić jego położenie.
3. **Przed wydaniem.** Zgodnie z aktualnym CI wykonać `pnpm lint`, `pnpm typecheck`, `pnpm test:coverage`, `pnpm build` oraz `git diff --check`. Dla zmian kodu wykonać projektowy przegląd Codex Security `security-diff-scan`. Raport przechowywać lokalnie poza Git. Zasady produktu zmienione w trakcie wdrożenia opisać w CONTEXT.md, a nowe wzorce w systemie projektowym.
4. **Dowody.** W `design-qa.md` odnotować dla każdego numeru wynik, środowisko, pomiar przed i po, link do zrzutów, wykonane testy oraz ograniczenia. Próby na fizycznym telefonie z klawiaturą ekranową i czytnikiem przeprowadzić szczególnie dla U03–U05, U07, U12 i U20. Wyraźnie oddzielić emulację od urządzenia.
5. **Wycofanie.** Zachować osobne, małe commity z testami dla każdego punktu. Jeśli znika dostęp do danych lub akcji, zapis trafia do innego tygodnia, ginie szkic albo przestaje działać cofanie, wstrzymać wydanie tej zmiany. Wycofać powiązane zadania w odwrotnej kolejności zależności, potem wadliwy commit. Powtórzyć przypadek regresji i próbę całego etapu. Nie resetować danych ani ustawień użytkownika.

**Pierwszy zakres do realizacji** — U01–U05. Po jego odbiorze porównać trzy drogi w demo przed i po zmianach. Odróżnić zaległość od wybranego kroku bez przechodzenia do grupy, otworzyć formularz notatki z projektu w najwyżej dwóch dotknięciach i przypiąć działanie bez dodatkowego selektora.
