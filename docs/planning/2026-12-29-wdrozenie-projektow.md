# Command — plan wdrożenia Projektów i Wiedzy

Wdrożenie lokalne · 29 grudnia 2026 · [Cel i przykłady użycia](2026-12-29-projekty-i-wiedza.md) · [Reguły produktu](../../CONTEXT.md)

**Pierwszy rezultat dla użytkownika** — otwieram „Dokumentację Command”, dodaję własną Notatkę i wyszukuję istniejącą Decyzję. Po powrocie widzę obie pozycje. Z tej samej Decyzji korzystam w Projekcie „Command” bez kopiowania treści. Nie zakładam grupy ani Działania.

## Wyniki kontroli lokalnej

- W Chrome przy szerokościach 390 i 1366 px, po polsku i angielsku, sprawdzono tworzenie rodzaju z formularza Projektu, przypisanie, wybór zakładki, połączenie wpisu, zapis pierwszej Notatki w Bazie wiedzy oraz odświeżenie. Osobno sprawdzono kopiowanie, archiwizację, przywracanie i edycję. Na wąskim ekranie poprawiono niewidoczny tekst głównego przycisku.
- Pełny przebieg Vitest z pokryciem objął 99 plików i 1025 zaliczonych testów. Po dodaniu dwóch kolejnych prób ponownie przeszły 202 testy widoków, w tym odłączanie bez utraty innych relacji i wyszukanie Decyzji poza pierwszymi 50 wynikami.
- Przeszło 61 testów migracji z lokalnym schematem PGlite. W PostgreSQL 17 osobno sprawdzono migrację na uproszczonym schemacie. Testy Supabase po stronie klienta wykorzystują atrapy odpowiedzi.
- Przed wydaniem na serwerze zastosować migrację `20261229160000_project_types.sql` przed udostępnieniem nowego klienta. Pozostają próby na fizycznym telefonie i dwóch urządzeniach z testowym Supabase. Nie wykonano pomiaru kliknięć sprzed wdrożenia ani tygodniowej oceny grup.

## Kolejność prac

| Karta | Wynik | Wymaga | Jak sprawdzić |
| --- | --- | --- | --- |
| P01 | Powtarzalny przykład i pomiar stanu wyjściowego | — | Próby A–D poniżej |
| W01 | Zgodne źródła powiązań w Projekcie i we wpisie | P01 | Testy domeny |
| W02 | Wyszukanie i połączenie kolejnego wpisu | W01 | Próba B |
| W03 | Odłączenie bez utraty pozostałych relacji | W02 | Próba C |
| B01 | Utworzenie Bazy wiedzy i zapis pierwszej Notatki | W02 | Próba A |
| B02 | Powrót do Bazy bez sugestii utworzenia grupy | B01 | Próby A i D |
| G01 | Wybór między pojedynczym krokiem i grupą | P01 | Próba D |
| R01 | Zapis własnych rodzajów w Workspace | B02 | Testy danych i izolacji |
| R02 | Tworzenie, kopiowanie i wybór rodzaju | R01 | Próba F |
| R03 | Aktualizacja i archiwizacja rodzaju | R02 | Próba G |
| U01 | Wybór zakładki startowej dla Projektu | R03 | Próba E |
| O01 | Odbiór całości i aktualizacja dokumentacji | Wszystkie | Próby A–G |

**Pierwsze wydanie** obejmuje P01, W01–W03 i B01–B02. G01 można wykonać osobno po pomiarze. Drugie wydanie obejmuje R01–R03 i U01. R01 udostępnić użytkownikom razem z edytorem i obsługą archiwum. Przed każdym wydaniem wykonać odpowiednią część O01. Każdą kartę można oddać do weryfikacji osobno.

## P01. Przygotować dane i zmierzyć obecną ścieżkę

Użyć lokalnego demo i danych testowych. Nie modyfikować codziennych Projektów użytkownika. Przygotować A „Dokumentacja Command” z rodzajem Baza wiedzy (przed B01 użyć Nauki jako punktu odniesienia), B „Command” ze Standardowym i C „Lektury” z Czytelnią. W A utworzyć jeden wpis, w B Działanie „Sprawdź wyszukiwanie”. Przygotować też pustą kopię A do próby pierwszego zapisu.

W testach wygenerować ponad 50 aktywnych wpisów. Umieścić szukaną Decyzję poza pierwszą stroną, dwie Notatki o tym samym tytule z różnymi ID, wpis archiwalny i wpis w Koszu. Dodać książkę powiązaną przez źródło Notatki. Do sprawdzenia izolacji wykorzystać osobny testowy Workspace.

| Próba | Od czego zacząć i co zrobić | Warunek odbioru |
| --- | --- | --- |
| A | Utwórz bazę, zapisz Notatkę, wróć przez listę Projektów | Pierwsza zakładka to Wiedza. Zero wymaganych grup i Działań. Notatka zachowuje ID po odświeżeniu |
| B | W niepustej Wiedzy A wyszukaj Decyzję i połącz też z B | Bez wychodzenia z Projektu. Jedna edycja widoczna w obu miejscach |
| C | Połącz Decyzję z Działaniem B i odłącz ją bezpośrednio od B | Jeden wpis w B z opisem „przez Działanie”. W A brak zmian |
| D | W pustym Standardowym dodaj krok bez grupy, następnie wykonaj zadanie z dwoma krokami w grupie | Krok samodzielny należy do Projektu. Grupę zamykasz świadomie |
| E | Ustaw w B Działania, otwórz link do Wiedzy i ponownie wejdź z listy | Link prowadzi do Wiedzy. Lista ponownie otwiera Działania |
| F | Z formularza nowego Projektu utwórz „Badania”, zapisz Projekt i wybierz ten sam rodzaj w drugim | Zachowane dane formularza i identyczny układ na drugim urządzeniu |
| G | Skopiuj „Badania”, zmień oryginał, następnie go zarchiwizuj i przywróć | Kopia niezależna. Istniejące Projekty działają, a podczas archiwizacji oryginał znika z wyboru dla nowych |

Przed zmianami i po nich zapisać dla każdej próby liczbę kliknięć, nieplanowane przejścia, stan po odświeżeniu i wynik. Liczyć od tego samego ekranu, bez wpisywania znaków. Gdy ścieżka jest niedostępna, wskazać miejsce zatrzymania. Nie wpisywać zera jako wyniku. Próba E przed wdrożeniem sprawdza samo zachowanie linku i szablonu.

## W01. Ustalić, dlaczego wpis widać w Projekcie

**Kod** — `domain/projectModule.ts`, `domain/knowledge.ts`, `hooks/useKnowledgeContexts.ts`, `hooks/useProjectKnowledgeItems.ts`. Ścieżki w kartach są względem `apps/web/src`.

1. Dodać testy porównujące `projectKnowledgeIds`, konteksty szczegółów i listę Projektów na tych samych danych. Osobno sprawdzić Działanie, którego Projekt wynika wyłącznie z grupy.
2. Używać `knowledgeLinks` z pasującym `areaId` do rozpoznania połączenia bezpośredniego. Pełny zbiór `projectKnowledgeIds` obejmuje też wpisy pośrednie. Użycie go do wykluczania kandydatów uniemożliwia trwałe przypisanie takiego wpisu.
3. Zachować ścieżki przez grupę, Działanie i Rutynę. Dla źródła Notatki uwzględnić dokładnie jedno przejście od Notatki do Materiału. W szczegółach nazwać tę drogę „przez Notatkę”. Uzupełnić brakujące Działania istniejącym mechanizmem `useKnowledgeActions`.
4. Liczyć unikalne ID aktywnych wpisów. Zachować wszystkie źródła dla pojedynczego wiersza. Wykorzystać bieżące obliczenia zbiorcze listy Projektów, bez osobnego pobrania dla każdego wiersza.

| Stan w Projekcie | Wybór w oknie łączenia | Skutek usunięcia bezpośredniej relacji |
| --- | --- | --- |
| Brak związku | Połącz | Brak relacji do usunięcia |
| Tylko pośrednie | Połącz bezpośrednio, pokaż źródło | Brak relacji do usunięcia |
| Tylko bezpośrednie | Pomiń | Wpis znika z Projektu, zostaje w Bibliotece |
| Oba rodzaje | Pomiń | Wpis zostaje, licznik bez zmian |

**Odbiór** — oba Projekty mają własne źródła. Dwie różne Notatki o tej samej nazwie pozostają osobne. Kolejny poziom źródeł nie rozszerza zbioru. Przy niepełnym odczycie widok nie ogłasza pustej listy.

## W02. Połączyć wpis z poziomu Projektu

**Kod** — `pages/ProjectDetailPage.tsx`, `pages/KnowledgePage.tsx`, `domain/knowledge-kinds.ts`, `data/localWorkspaceRepository.ts`, `data/supabaseWorkspaceRepository.ts`, `app/store.tsx`.

1. Zastąpić warunek zależny od `emptyKnowledge` dostępnością zapisu w aktywnym Projekcie. Użyć obecnego okna wyboru w dwóch trybach. „Połącz istniejący wpis” obejmuje pełną Bibliotekę. „Połącz książkę” w Czytelni otwiera wybór ograniczony do książek.
2. W oknie umieścić pole wyszukiwania, filtr „Wszystkie typy” i wyniki z typem oraz tytułem. Przy jednakowych tytułach pokazać datę lub fragment treści. Skorzystać z `filterableKnowledgeKinds`. Rezultaty i Poszukiwania można wybierać bez dodawania nowych formularzy tworzenia.
3. Pobierać dane przez `useWorkspaceInfinitePage` tylko przy otwartym oknie. Przekazywać `knowledgeVisibility: "active"`, `knowledgeKind`, `searchText` oraz w trybie książek `resourceFormat: "book"`. Wykorzystać wyszukiwanie Biblioteki, w tym po tytule. Nie zawężać zapytania do bieżącego Projektu.
4. Po zmianie frazy lub typu rozpocząć od pierwszej strony. Nie pozwalać na wybór z poprzednich wyników podczas odświeżania. Po odjęciu bezpośrednio powiązanych ID nadal udostępniać kolejną stronę. Jeśli cała strona jest już połączona, pokazać „Wczytaj więcej”. „Brak wyników” dopiero po wyczerpaniu stron.
5. Przy zapisie ponownie sprawdzić bezpośrednie powiązanie. Dla ogólnego wyboru wywołać `linkKnowledge(id, { areaId: project.id }, "reference")`. Dedykowany wybór książki zachowuje `material`. Istniejące bezpośrednie relacje obu rodzajów blokują duplikat. Obecny zapis rozróżnia znaczenie relacji, więc samo ponowienie wywołania z innym znaczeniem nie wystarcza.
6. Zablokować przyciski na czas zapisu. Po powodzeniu zamknąć okno i zwrócić fokus. Po błędzie pozostawić frazę, filtr i możliwość ponowienia. Sprawdzić listę po zmianie klucza zapytania i po odświeżeniu.

**Odbiór** — próba B dla pięciu typów, dodatkowo pierwsza strona w całości połączona, dwuklik, błąd zapisu, ponowienie i książka już przypisana jako Materiał. Brak wyników z Archiwum, Kosza i innego Workspace. Zamknięte okno nie pobiera kandydatów.

## W03. Wyjaśnić i odłączyć relację

**Kod** — `pages/KnowledgeDetailPage.tsx`, `hooks/useKnowledgeContexts.ts`, `app/store.tsx`.

1. W sekcji „Projekty” pokazać każdy Projekt raz z listą źródeł. Dla aktywnego Projektu widocznego wyłącznie pośrednio dodać „Połącz bezpośrednio”. W selektorze nowych Projektów zostawić te bez żadnego związku.
2. Dla relacji bezpośredniej udostępnić „Odłącz od Projektu” z nazwą Projektu w etykiecie dostępnej. Przekazać do `unlinkKnowledge` wyłącznie ID tej relacji. Jeśli stare dane zawierają kilka powiązań bezpośrednich, rozróżnić ich znaczenie i usuwać je pojedynczo.
3. Po zapisie ponownie wyliczyć źródła. Jeśli wpis nadal jest widoczny, podać powód, np. „Odłączono bezpośrednie powiązanie. Wpis nadal należy do projektu przez Działanie”. Błąd ma zachować poprzedni stan i umożliwić ponowienie.

**Odbiór** — próba C, następnie odłączyć ostatnią relację w A. Decyzja zostaje w Bibliotece i B. Po usunięciu związku z Działaniem B znika z B. Powtórzyć dla książki widocznej przez Notatkę i sprawdzić zachowanie statusu czytania.

## B01. Dodać odrębny rodzaj Baza wiedzy

**Kod** — `domain/projectPresets.ts`, `components/ProjectPresetPicker.tsx`, `components/QuickAdd.tsx`, `pages/ProjectDetailPage.tsx`, `i18n/en.ts`.

1. Dodać „Baza wiedzy” / „Knowledge base” jako czwarty wbudowany rodzaj `knowledge`. Ustawić kolejność Wiedza, Przegląd, Działania, Grupy działań. Zachować `study` i nazwę Nauka. W interfejsie używać „Rodzaj projektu” zamiast „Szablon Projektu”.
2. Rozszerzyć `ProjectPreset` i mapę `projectPresets`. W nowej migracji rozszerzyć ograniczenia `areas.preset` i `project_categories.default_preset` z migracji `20261120133947_study_project_preset.sql`. Najpierw sprawdzić odczyt i zapis czterech wartości w demo i testowej bazie. Zachować stare szkice, sugestie kategorii i pierwszeństwo ręcznego wyboru. Nie przepisywać istniejących Projektów.
3. W pustej i wypełnionej Wiedzy pokazać „Dodaj Notatkę” i wybór z W02. Skorzystać z istniejącego żądania szybkiego dodawania z `mode: "library"`, `libraryKind: "note"`, bieżącym `areaId` i kluczem szkicu Wiedzy tego Projektu. Pozostałe typy zostawić w obecnym menu.
4. Po zapisie wrócić do Wiedzy bieżącego Projektu. Rozdzielić ładowanie, błąd odczytu i faktycznie pusty zbiór. Przy błędzie udostępnić ponowienie. Anulowanie nie tworzy wpisu.

**Odbiór** — próba A dla nowej Bazy. Osobno potwierdzić, że istniejący `study` nadal wyświetla „Nauka”. W Bazie zmienić na Standardowy i z powrotem. Porównać ID wpisów, grup, Działań i powiązań. W Czytelni nadal działa dodawanie książek i filtr statusu.

## B02. Dopasować podpowiedzi przy powrocie

**Kod** — `domain/projectModule.ts`, `pages/ProjectsPage.tsx`, `pages/ProjectDetailPage.tsx`, `components/ProjectOverview.tsx`.

| Stan Bazy wiedzy | Oczekiwane zachowanie |
| --- | --- |
| Brak otwartych Działań i wpisów | Zachęta do pierwszej Notatki lub połączenia wpisu |
| Są wpisy, brak otwartych Działań | Wejście do Wiedzy. Liczba wpisów tam, gdzie jest pełny odczyt |
| Trwa odczyt albo wystąpił błąd | Zachować ostatnią poprawną listę dla tego Projektu, umożliwić ponowienie |
| Istnieje sygnał Działania | Zachować priorytet zaległości, blokad i zaplanowanej pracy. Domyślna zakładka nadal wynika z ustawień |

Dodać obsługę `knowledge` w końcowej części `signalForDay`, przed komunikatem „Brak pierwszej grupy”. Nie wyliczać liczby z częściowo załadowanej Biblioteki. Gdy pełna liczba nie jest dostępna, wystarczy „Otwórz Wiedzę”. W szczegółach sprawdzić też `primarySection`, aby pusta Wiedza z istniejącymi Działaniami nadal oferowała zapis Notatki.

**Odbiór** — przejść każdy wiersz tabeli z listy i z Przeglądu. Po archiwizacji ostatniego wpisu pojawia się zachęta do zapisu, po przywróceniu wpis jest widoczny raz.

## G01. Uprościć rozpoczęcie pracy bez grupy

**Kod** — `pages/ProjectDetailPage.tsx`, `components/ActionGroupTypePicker.tsx`, `domain/actionGroups.ts`, `domain/projectModule.ts`.

1. W pustym Przeglądzie Standardowego ustawić „Dodaj Działanie” jako główną akcję. Zachować „Utwórz grupę działań” jako opcję obok lub w istniejącym menu. Użyć `openActionForm` z ID Projektu, bez ID grupy. Usunąć w tym stanie sugestię, że brak grupy jest błędem.
2. W formularzu grupy zachować obecne dwa typy. Kategoria służy powracającemu tematowi, np. wydajności. Zadanie nadrzędne służy konkretnemu wynikowi, np. skróceniu ładowania listy. Nie dodawać obowiązkowego rezultatu ani terminu.
3. Porównać dwa powroty do pracy nad Command. Dla pojedynczej poprawki otworzyć Działanie wprost. Dla większego zadania wskazać następny krok, zapisać postęp i wrócić przez grupę. Sprawdzić, czy wiadomo, co było zrobione i co zrobić dalej.

**Odbiór** — próba D. Po wybraniu innego następnego kroku poprzedni traci oznaczenie. Ukończenie ostatniego kroku nie zamyka grupy. Kategoria bez Działań nie wymaga terminu. Po tygodniu używania ocenić na konkretnym przykładzie, czy grupa pomogła wznowić pracę. To obserwacja po wdrożeniu, bez obowiązkowej telemetrii.

## R01. Zapisać rodzaje tworzone przez użytkownika

**Decyzja projektowa** — cztery wbudowane rodzaje są dostępne od początku. Własne można tworzyć od zera lub kopiować. Każdy Projekt używa jednego rodzaju. Kategorie pozostają niezależnymi tematami. Definicje własne są wspólne w obrębie Workspace, a indywidualny wyjątek z U01 obowiązuje na urządzeniu.

1. W `domain/types.ts` i `domain/projectPresets.ts` oddzielić identyfikator wbudowanego układu od ID własnego rodzaju. Nie dopisywać nazw użytkownika do `ProjectPreset`. Jeden odczyt ustawień powinien obsługiwać szczegóły, listę Projektów i formularze.
2. W nowej migracji utworzyć `project_types` z ID, Workspace, nazwą, opcjonalnym opisem, układem bazowym, widokiem startowym, kolejnością zakładek, główną akcją i datą archiwizacji. W `areas` dodać opcjonalne `project_type_id`. Zachować `preset` jako wbudowany układ awaryjny. Podczas zmiany rodzaju zapisywać oba pola razem. Wybór wbudowanego czyści ID własnego.
3. Układ bazowy ustala dostępne zachowania, np. filtr czytania. Od zera użyć Standardowego. Kopia dziedziczy układ bazowy i ustawienia w chwili kopiowania. Po utworzeniu baza jest stała. Dozwolone są zmiany nazwy, opisu, kolejności, widoku i akcji.
4. Wymusić zgodność Workspace w kluczu obcym, zasady dostępu analogiczne do kategorii i unikalność nazwy po przycięciu i pominięciu wielkości liter. Sprawdzić komplet czterech różnych zakładek oraz dozwolone wartości akcji i widoku. Blokować nowe przypisania zarchiwizowanego rodzaju, zachować edycję Projektów już go używających.
5. Uzupełnić odczyt Workspace, zapis Projektu, stan demo, walidację szkiców i obsługę błędu w `app/store.tsx`, `data/supabaseRepository.ts` i `data/localWorkspaceRepository.ts`. Stare dane bez ID korzystają ze swojego szablonu. Przy błędzie pobierania definicji pokazać układ awaryjny i ponowienie. Edycja nazwy Projektu nie może wtedy wyczyścić ID rodzaju.

**Odbiór** — test migracji ze starymi Projektami i kategoriami, ponowny odczyt po zapisie, próba użycia obcego ID w testowej bazie, powtórzona nazwa, niekompletna kolejność i brak definicji. Dodatkowo sprawdzić, czy starsza ścieżka zapisu nie usuwa przypisania.

## R02. Utworzyć i zastosować własny rodzaj

**Kod** — `components/ProjectPresetPicker.tsx`, `components/QuickAdd.tsx`, `pages/ProjectsPage.tsx`, `pages/ProjectDetailPage.tsx`. Wykorzystać wzorzec zarządzania z `components/ProjectCategoryManager.tsx`.

1. W selektorze pokazać sekcje „Wbudowane” i „Własne” oraz „Utwórz rodzaj”. Na liście Projektów udostępnić „Zarządzaj rodzajami”. Otwierając edytor z tworzenia Projektu, zachować wszystkie dane niezapisanego formularza.
2. Udostępnić „Od zera” lub „Utwórz kopię”. Formularz wymaga nazwy. Przy pustej, zajętej lub kolidującej z wbudowaną nazwie PL/EN pokazać błąd przy polu. Nazwy nadane przez użytkownika pozostają w oryginalnym języku.
3. Pokazać cztery zakładki z przyciskami „W górę” i „W dół”, niezależny wybór zakładki startowej i podgląd kolejności. Zachować dostęp do wszystkich sekcji. Główna akcja do wyboru to Działanie, grupa, Notatka, Materiał lub Decyzja. Dla kopii Czytelni dostępna również książka. Domyślnie od zera wybrać Przegląd i Działanie.
4. „Zapisz i wybierz” zapisuje definicję i wraca do Projektu z ręcznie wybranym rodzajem. Projekt zapisuje się osobno. Anulowanie edytora pozostawia wcześniejszy wybór. Po anulowaniu samego Projektu zapisany rodzaj pozostaje do użycia. Błąd zachowuje formularz.
5. W szczegółach zastosować kolejność także do obsługi klawiaturą. Główny przycisk dodawania ma wywołać istniejący formularz z ID Projektu. Pozostałe akcje zostają w menu. Nie zastępować przycisku kontynuacji bieżącego Działania. Sugestie kategorii w pierwszej wersji obejmują wbudowane rodzaje i nie nadpisują wyboru ręcznego.

**Odbiór** — próba F. Ustawić „Badania” z Wiedzą na początku i akcją „Dodaj Materiał”. Po kliknięciu otwiera się właściwy formularz z Projektem. Zmienić rodzaj jednego Projektu na Standardowy i sprawdzić, że drugi pozostał bez zmian.

## R03. Edytować, kopiować i archiwizować

1. W „Zarządzaj rodzajami” pokazać nazwę, liczbę przypisanych Projektów oraz akcje dla własnych rodzajów. Wbudowane można kopiować. Kopia otrzymuje nowe ID i nie przejmuje Projektów ani ich zawartości.
2. Przed zapisem zmiany pokazać liczbę objętych Projektów, w tym archiwalnych. Zaproponować „Zastosuj do wszystkich” albo „Zapisz jako nowy rodzaj”. W edycji konkretnego Projektu po utworzeniu kopii wybrać ją tylko w tym formularzu. Zmiana układu nie przenosi wpisów, nie zmienia statusów i nie usuwa lokalnych preferencji.
3. Zamiast trwałego usuwania udostępnić archiwizację i przywracanie. Istniejące Projekty zachowują ustawienia i oznaczenie archiwalnego rodzaju. W nowym Projekcie nie można go wybrać. Przy próbie zapisu starego szkicu z takim wyborem zachować pozostałe pola i poprosić o inny rodzaj.
4. Po udanym zapisie odświeżyć definicje i widoki korzystających Projektów. Przy błędzie pozostawić poprzedni układ i umożliwić ponowienie.

**Odbiór** — próba G. Sprawdzić zmianę na drugim urządzeniu po odświeżeniu, lokalny wyjątek z U01 po jego wdrożeniu oraz zgodność ID Działań, Wiedzy i grup przed zmianą i po niej.

## U01. Zapamiętać zakładkę startową

**Kod** — `pages/ProjectDetailPage.tsx`, `domain/projectPresets.ts`, `i18n/en.ts`. Wzorować zapis na istniejącym filtrze Działań Projektu.

1. W edycji dodać wybór „Otwieraj na tym urządzeniu” z opcjami „Według rodzaju”, „Przegląd”, „Grupy działań”, „Działania” i „Wiedza”. Zmiana nie przestawia zakładek. Nie dodawać tego pola do danych wysyłanych przez `updateArea`.
2. Użyć osobnego klucza `command-project-start-view:<userId>:<workspaceId>:<projectId>`. Bez pełnego zakresu nie odczytywać ani nie zapisywać wartości. Demo korzysta z istniejącego oznaczenia Workspace demo. Przechowywać tylko identyfikator zakładki. „Według rodzaju” usuwa klucz.
3. Wybierać widok w kolejności z tabeli. Do `setView` przekazać wyliczony domyślny widok, tak aby usunięcie parametru z adresu nie przełączało na inną zakładkę. Zachować działanie filtrów, klawiatury i powrotu z wpisu.
4. Trzymać niezapisany wybór osobno od szkicu danych Projektu. Anulowanie odrzuca ten wybór. Przy zmianie samej preferencji pominąć zapis zdalny. Gdy zmieniono też Projekt, zapisać preferencję po sukcesie `updateArea`. Jeśli zapis lokalny zawiedzie, poinformować, co zostało zapisane, bez powtarzania zapisu Projektu.

| Adres | Preferencja | Rodzaj | Wyświetlić |
| --- | --- | --- | --- |
| `?view=knowledge` | Działania | Standardowy | Wiedzę |
| Bez parametru | Grupy działań | Baza wiedzy | Grupy działań |
| Nieznana wartość | Działania | Czytelnia | Działania |
| Bez parametru | Brak lub uszkodzona | Baza wiedzy | Wiedzę |
| Bez parametru | Po resecie | Standardowy | Przegląd |

**Odbiór** — próba E dla dwóch Projektów, dwóch kont i dwóch Workspace. Sprawdzić zmianę szablonu z ustawioną preferencją, niedostępny zapis lokalny, błędny zapis zdalny i zwykłe przejście między zakładkami. Po otwarciu na innym urządzeniu obowiązuje tamtejszy wybór lub szablon.

## O01. Sprawdzenie i wydanie

Z katalogu głównego uruchomić testy odpowiednie do karty. Przed połączeniem całości wykonać kontrole CI.

```sh
node -v
pnpm -v
pnpm test src/domain/projectModule.test.ts src/pages/KnowledgeDetailPage.test.tsx
pnpm test src/data/localWorkspaceRepository.test.ts src/data/supabaseWorkspaceRepository.test.ts
pnpm test src/domain/actionGroups.test.ts src/domain/projectPresets.test.ts src/app/NavigationExperience.test.tsx
pnpm lint
pnpm typecheck
pnpm test:coverage
pnpm build
```

- [ ] Node 24 i pnpm 10. Dodać przypadki z kart przed zmianą zachowania. Zapisać, które testy wcześniej ujawniały problem.
- [ ] Wykonać A–G w przeglądarce przy 390 × 844 i 1366 × 850, po polsku i angielsku. Sprawdzić też na telefonie. Odnotować osobno symulację i urządzenie.
- [ ] Sprawdzić obsługę klawiaturą, powrót fokusu z okna, dostępną nazwę przy odłączaniu, długie tytuły i brak poziomego przewijania. Użyć [systemu projektowego](../design/design-system.md) oraz [listy QA](../../design-qa.md).
- [ ] Porównać demo i testowe Supabase na identycznych przypadkach W01–W03. Testy z atrapą repozytorium opisać osobno od próby na bazie. Sprawdzić utrzymanie zmian po ponownym otwarciu sesji.
- [x] Wraz z kodem zaktualizować CONTEXT.md o cztery wbudowane rodzaje, tworzenie i archiwizację własnych rodzajów, zasady widoczności, odłączanie oraz pierwszeństwo zakładek. Sprawdzić osobne tłumaczenia Nauki i Bazy wiedzy.
- [ ] Zapisać wyniki prób, błędy i pominięte kontrole. Wstrzymać wydanie przy utracie powiązań, duplikacji danych, mieszaniu Workspace lub błędnym potwierdzeniu zapisu.

**Wycofanie** — cofać zmiany widoków w odwrotnej kolejności zależności. Przy problemie z U01 przywrócić odczyt z adresu i szablonu, pozostawiając inne ustawienia urządzenia. Przy problemie z R01–R03 wstrzymać tworzenie i edycję rodzajów, zachować odczyt przypisań i układ awaryjny. Przy problemie z B01 wyłączyć wybór nowej Bazy, zachowując obsługę już zapisanych wartości. Nie przywracać starego ograniczenia bazy, gdy są rekordy z `knowledge`. Przy problemie z W02–W03 przywrócić poprzedni wybór Materiałów i obsługę szczegółów. Zachować wpisy, definicje oraz relacje.
