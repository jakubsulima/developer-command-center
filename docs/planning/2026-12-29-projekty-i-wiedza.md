# Command — Projekty i Wiedza

[Szczegółowy plan wdrożenia i odbioru](2026-12-29-wdrozenie-projektow.md)

Szkic z 29 grudnia 2026. Statusy pochodzą z listy działań użytkownika. Poniższe propozycje wymagają weryfikacji przy wdrożeniu. [Obecne reguły produktu](../../CONTEXT.md).

**Cel codziennego użycia** — po otwarciu Projektu można od razu wrócić do pracy albo znaleźć i zapisać Wiedzę. Żadna z tych czynności nie wymaga założenia grupy.

## 1. Kiedy przydaje się grupa Działań? · W toku

Grupa pomaga wracać do jednego wątku pracy. Zbiera kroki, ich historię i powiązaną Wiedzę. Pozwala wskazać najwyżej jeden gotowy krok jako następny. W Projekcie Command zastosuj następujący podział.

| Potrzeba | Gdzie ją zapisać | Kiedy skończyć |
| --- | --- | --- |
| Poprawić literówkę w formularzu | Działanie bezpośrednio w Projekcie | Po poprawce |
| Regularnie usprawniać wyszukiwanie | Grupa typu Kategoria „Wyszukiwanie” | Temat pozostaje otwarty między zmianami |
| Umożliwić łączenie Notatek z poziomu Projektu | Zadanie nadrzędne z krokami „Dodać wybór wpisu” i „Sprawdzić odłączenie” | Po sprawdzeniu wyniku zamknąć ręcznie |
| Zachować wnioski z testów | Notatka w Wiedzy Projektu | Bez zakładania grupy |

**Jak wdrożyć** — w pustym Przeglądzie udostępnić „Dodaj Działanie” bez grupy. Przy tworzeniu grupy zachować obecny wybór typu i przykłady. Kategoria Projektu służy do porządkowania Projektów, a Kategoria w grupach porządkuje pracę wewnątrz jednego tematu.

**Odbiór** — przejść cztery przykłady. Wskazać następny krok, zakończyć oba kroki i sprawdzić, że Zadanie nadrzędne czeka na jawne zamknięcie. Po tygodniu sprawdzić, czy grupa pomogła wybrać krok lub odtworzyć postęp. Jeśli służyła wyłącznie do przechowywania wpisów, wystarczy Wiedza Projektu.

## 2. Łączenie istniejącej Wiedzy · Do zrobienia

**Pierwsza zmiana w kodzie.** Ze szczegółów wpisu można już połączyć kilka Projektów. W Projekcie poza Czytelnią „Połącz materiał” pojawia się tylko przy pustej Wiedzy i ogranicza wybór do Materiałów.

1. W zakładce Wiedza aktywnego Projektu udostępnić „Połącz istniejący wpis” również po dodaniu pierwszego wpisu. W Czytelni zachować szybkie „Połącz książkę”.
2. Rozszerzyć obecne okno wyboru o wyszukiwanie po tytule i filtr typu. Uwzględnić wszystkie pięć typów aktywnej Wiedzy z tego Workspace. Filtrować przed paginacją.
3. Użyć istniejącego zapisu `linkKnowledge` z `areaId` i relacją `reference`. Pominąć wpisy połączone bezpośrednio. Dla wpisu widocznego np. przez Działanie pokazać źródło i umożliwić trwałe połączenie bezpośrednie także ze szczegółów wpisu.
4. Po zapisie odświeżyć listę, licznik i konteksty wpisu. Odłączenie usuwa tylko wybrane powiązanie bezpośrednie. Jeśli wpis nadal jest widoczny, pokazać przez co.

**Odbiór** — połączyć tę samą Notatkę z A i B, edytować raz i sprawdzić oba Projekty po odświeżeniu. W A dodać powiązanie przez Działanie, odłączyć bezpośrednie i potwierdzić jeden wiersz z właściwym źródłem. B pozostaje bez zmian. Sprawdzić też wynik spoza pierwszej strony, ponowienie po błędzie i brak duplikatów.

## 3. Projekt do gromadzenia Wiedzy · W toku

„Baza wiedzy” będzie osobnym rodzajem Projektu. „Nauka” pozostanie do kursów i nauki języka, „Czytelnia” do lektur, a „Standardowy” do bieżącej pracy. Dotychczasowe Projekty zachowają ustawienia.

1. W tworzeniu i edycji opisać zastosowanie na przykładach kursu, dokumentacji i zbioru decyzji. Przy wdrożeniu uzupełnić CONTEXT.md, który obecnie wymienia tylko dwa szablony.
2. W pustym Projekcie pokazać „Dodaj Notatkę” i wybór z punktu 2. Nowy wpis ma od razu wybrany bieżący Projekt. Po zapisie otworzyć listę z nowym wpisem.
3. W `projectSignal` i Przeglądzie zastąpić sugestię założenia grupy liczbą aktywnych wpisów lub zachętą do pierwszego zapisu. Zachować sygnały istniejących Działań, w tym zaległości.

**Odbiór** — utworzyć „Dokumentację Command”, zapisać Notatkę, połączyć Decyzję i wrócić po odświeżeniu. Widoczne są dwa wpisy, bez komunikatu o brakującej grupie. Zmiana szablonu na Standardowy i z powrotem zachowuje oba wpisy.

## 4. Własne rodzaje Projektów · W toku

Rodzaj określa, jak pracujesz w Projekcie. Kategoria opisuje jego temat. Projekt ma jeden rodzaj i może mieć kilka kategorii. Przykładowo „Command” i „Strona portfolio” mogą korzystać z rodzaju „Rozwój aplikacji”, choć dotyczą różnych tematów.

W formularzu Projektu wybierz „Rodzaj projektu” → „Utwórz rodzaj”. Zacznij od pustego formularza lub kopii. Ustaw nazwę, opis, zakładkę startową, kolejność zakładek i główną akcję. Zapisany rodzaj można wykorzystać w kolejnych Projektach.

| Przykładowy własny rodzaj | Zakładka startowa | Główna akcja |
| --- | --- | --- |
| Rozwój aplikacji | Działania | Dodaj Działanie |
| Badania | Wiedza | Dodaj Materiał |
| Dziennik pomysłów | Wiedza | Dodaj Notatkę |
| Obsługa klienta | Grupy działań | Utwórz grupę działań |

**Odbiór** — utworzyć „Badania”, przypisać do dwóch Projektów i zmienić główną akcję w obu jednym zapisem. Utworzyć kopię dla trzeciego Projektu i potwierdzić, że późniejsze zmiany oryginału jej nie dotyczą.

## 5. Personalizacja pojedynczego Projektu · W toku

**Proponowany zakres** — wybór zakładki otwieranej przy zwykłym wejściu. Przydatny np. wtedy, gdy w Command użytkownik chce od razu zobaczyć Działania, a w dokumentacji Wiedzę.

1. W edycji dodać „Otwieraj na” z opcjami „Według rodzaju”, „Przegląd”, „Grupy działań”, „Działania” i „Wiedza”. Zachować kolejność zakładek z szablonu.
2. Zapisać wybór dla użytkownika, Workspace i Projektu w istniejącym mechanizmie preferencji urządzenia. Pierwsza wersja bez synchronizacji między urządzeniami.
3. Pierwszeństwo ma zakładka wskazana w linku, potem wybór użytkownika, potem ustawienie rodzaju. Zwykłe przejście między zakładkami nie zmienia ustawienia. „Według rodzaju” usuwa własny wybór.

**Odbiór** — ustawić różne zakładki dla dwóch Projektów, odświeżyć i otworzyć oba z listy. Sprawdzić link do innej zakładki, zmianę szablonu, reset oraz izolację po zmianie konta.

## Kolejność i sprawdzenie

Najpierw sprawdzić przykłady z punktu 1. W pierwszym wydaniu połączyć punkty 2 i 3, aby dało się zbudować bazę z istniejących wpisów. Poprawkę pustego Przeglądu z punktu 1 można wdrożyć osobno. Następnie wdrożyć edytor rodzajów z punktu 4 i indywidualne ustawienie z punktu 5.

| Zakres | Kod w `apps/web/src` | Testy do rozszerzenia |
| --- | --- | --- |
| Grupy | `components/ActionGroupTypePicker.tsx`, `pages/ProjectDetailPage.tsx` | `domain/actionGroups.test.ts`, `app/NavigationExperience.test.tsx` |
| Relacje | `pages/ProjectDetailPage.tsx`, `pages/KnowledgeDetailPage.tsx`, `hooks/useProjectKnowledgeItems.ts` | `domain/projectModule.test.ts`, `app/NavigationExperience.test.tsx` |
| Szablon i zakładki | `domain/projectPresets.ts`, `domain/projectModule.ts`, `components/ProjectPresetPicker.tsx`, `pages/ProjectDetailPage.tsx` | `domain/projectPresets.test.ts`, `domain/projectModule.test.ts`, `app/NavigationExperience.test.tsx` |

Przed wdrożeniem i po nim porównać liczbę kroków od listy Projektów do otwarcia właściwej zakładki oraz od zakładki Wiedza do połączenia drugiego wpisu. Oczekiwany wynik to wejście bez przełączania zakładki i dodanie kolejnego powiązania bez opuszczania Projektu. Sprawdzić w przeglądarce na telefonie i desktopie po polsku i angielsku.
