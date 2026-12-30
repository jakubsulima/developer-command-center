# Ustawienia i układ Projektu

Wdrożenie lokalne · 29 grudnia 2026 · Kontynuacja [R01–R03 i U01](2026-12-29-wdrozenie-projektow.md). [Reguły produktu](../../CONTEXT.md).

**Pierwszy rezultat** — w Projekcie „Dokumentacja” wybieram tylko Wiedzę i przycisk „Dodaj Notatkę”. Po zapisaniu znika pasek zakładek. Drugi Projekt tego samego rodzaju pozostaje bez zmian. Mogę przywrócić cały układ bez utraty treści.

## Stan wdrożenia lokalnego

K01–K10 są dostępne w kodzie. Zamiast wielu opcjonalnych kolumn migracja
`20261229170000_project_layout.sql` dodaje walidowane pole `project_layout`
w obu tabelach. Stare rekordy zachowują ustawienia, a brak pola na serwerze
wyłącza dostosowanie układu. Migrację zastosować po `20261229160000_project_types.sql`
przed wydaniem klienta. Starszy klient nie rozpoznaje książek poza Czytelnią.
Przed włączeniem tej kombinacji na serwerze sprawdzić aktualizację klientów PWA.

K11 w Chrome w demo przy 390 i 1366 px w PL i EN objął zapis samej Wiedzy,
odświeżenie, link do ukrytych Działań, powrót i reset szablonu. Brakuje pomiaru
kliknięć sprzed zmiany oraz próby synchronizacji na dwóch urządzeniach z Supabase.

## Zakres wydań

| Wydanie | Zadania | Warunek wydania |
| --- | --- | --- |
| 1. Dostosowanie Projektu | K01–K05 | Powyższy scenariusz działa na telefonie i desktopie, również po ponownym zalogowaniu |
| 2. Ponowne użycie układu | K06–K07 | Można zapisać układ jako szablon i świadomie zmienić go dla kilku Projektów |
| 3. Ustawienia pracy | K08–K10 | Każdą funkcję można wydać osobno po sprawdzeniu jej na konkretnym przykładzie |

Przed każdym wydaniem wykonać odpowiednie próby z K11. Nie uzależniać pierwszego wydania od konfiguracji Przeglądu ani filtrów.

## Zasady konfiguracji

| Poziom | Co zapisujemy | Kogo dotyczy |
| --- | --- | --- |
| Szablon | Wbudowany lub własny rodzaj Projektu. Wyznacza domyślny układ i główną akcję | Projektów korzystających z tego szablonu w Workspace |
| Projekt | Wyłącznie pola zmienione względem szablonu | Wszystkich korzystających z tego Projektu |
| Moje preferencje | Zakładka startowa i zapamiętane filtry | Użytkownika na danym urządzeniu, osobno dla Workspace i Projektu |

- W interfejsie używać nazwy „Szablon projektu”. Zachować identyfikatory rodzajów i odrębne kategorie tematyczne. Sugestia kategorii działa przy tworzeniu do chwili ręcznego wyboru.
- Kolejność i widoczność zapisywać oddzielnie. Zmiana kolejności nie blokuje dziedziczenia widoczności. Przywrócenie pola usuwa jego lokalną zmianę. „Przywróć ustawienia szablonu” usuwa wszystkie zmiany układu Projektu, zachowując preferencje osobiste.
- Przy wyborze innego szablonu pokazać wynik przed zapisem. Domyślnie zachować dostosowania, z możliwością ich wyzerowania. Wskazać niezgodne akcje i pozwolić wybrać zamiennik. Anulowanie zachowuje poprzedni stan.
- Nowy układ otwiera pierwszą widoczną zakładkę. Zachować osobny start starszych szablonów do świadomej zmiany kolejności. Pierwszeństwo ma poprawny link, następnie widoczna preferencja urządzenia, potem start układu. Ukrytą preferencję pomijać bez kasowania.
- Link do ukrytej sekcji otwiera ją jednorazowo z możliwością powrotu do układu. Ukrywanie zmienia nawigację. Dane, uprawnienia, wyniki wyszukiwania, plan tygodnia i eksport AI pozostają bez zmian.

## Wydanie 1. Dostosowanie Projektu

Ścieżki kodu poniżej są względem `apps/web/src`, migracje są w `supabase/migrations`.

### K01. Utrwalić obecne zachowanie

Przygotować w demo dwa Projekty wspólnego rodzaju, Czytelnię z książką oraz Projekt z Działaniem, grupą i powiązaną Notatką. Uwzględnić szablon z inną zakładką startową niż pierwsza. Zapisać liczbę kroków od menu do zmiany głównej akcji i stan po odświeżeniu.

**Odbiór** — testy w `domain/projectPresets.test.ts` i testach aplikacji obejmują cztery wbudowane rodzaje, własny rodzaj, archiwum, link i osobisty start. Dla niedostępnej dziś ścieżki zanotować przeszkodę.

### K02. Obliczać układ w jednym miejscu · po K01

W `domain/types.ts`, `domain/projectPresets.ts` i `domain/commands.ts` ustalić wspólne reguły dla edytora, podglądu i strony Projektu. Zachować pełną kolejność czterech sekcji i osobno zbiór ukrytych. Wymagać co najmniej jednej widocznej sekcji. Odrzucać nieznane wartości i duplikaty.

Zastąpić niewykorzystywane `mainActionLabel` identyfikatorem akcji z istniejącego słownika. Proponowane wartości domyślne to Działanie dla Standardowego i Nauki, książka dla Czytelni oraz Notatka dla Bazy wiedzy. Zachować wybór istniejących własnych rodzajów.

**Odbiór** — testy obejmują wszystkie 15 niepustych zestawów sekcji, przestawienie i ponowne pokazanie zakładki, zmianę szablonu i reset jednego pola. Gdy po zmianie szablonu wszystkie sekcje byłyby ukryte, pokazać pierwszą z kolejności i ostrzec w podglądzie.

### K03. Zapisać zmiany Projektu · po K02

Dodać kolejną migrację po `20261229160000_project_types.sql`. Zachować obecne ograniczenie pełnej kolejności w `project_types`. Dodać opcjonalne pola kolejności, ukrytych sekcji i akcji do `areas`, a ukryte sekcje także do własnych rodzajów. Brak wartości oznacza dziedziczenie, pusta lista ukrytych oznacza jawne pokazanie wszystkich. Nie przepisywać istniejących Projektów.

Uzupełnić zapis i odczyt w `app/store.tsx`, `data/projectTypes.ts`, repozytoriach lokalnym i Supabase oraz szkicach w `components/creationDraft.ts`. Zapisywać dane Projektu i układ razem. Rozróżnić pominięcie pola od jego wyczyszczenia. Przy braku migracji zachować dotychczasowy odczyt i wyłączyć niedostępne opcje zapisu. Błąd pobrania szablonu nie może wyzerować ustawień.

**Odbiór** — testy migracji, komend i obu ścieżek odczytu Supabase potwierdzają zgodność starych rekordów, izolację Workspace, odrzucenie błędnego zapisu i zachowanie ustawień po edycji samej nazwy.

### K04. Uprościć formularz · po K02 i K03

W `pages/ProjectDetailPage.tsx` zostawić jedną pozycję „Ustawienia projektu” dostępną z każdej zakładki. Wykorzystać `ProjectPresetPicker` oraz istniejące przyciski zmiany kolejności z `ProjectTypeManager`. W formularzu tworzenia w `QuickAdd` zachować krótki wybór szablonu i opcjonalne „Dostosuj układ”.

1. Pokazać nazwę, kontekst, kategorie i szablon. Zamiast kilku podpowiedzi pokazać kolejność widocznych sekcji, rzeczywisty start i główną akcję.
2. Po rozwinięciu udostępnić widoczność, kolejność i akcję. Zablokować ukrycie ostatniej sekcji z krótkim wyjaśnieniem. Zapewnić obsługę klawiaturą.
3. Oddzielić „Moje preferencje” od ustawień wspólnych. Wskazać, gdy urządzenie zmienia start. Reset pokazać w podglądzie przed zapisem.

**Odbiór** — zmiana jednego Projektu nie wymaga nazwania ani zapisania nowego rodzaju. Anulowanie nie zmienia Projektu ani szablonu. Błąd zapisu pozostawia formularz do poprawy.

### K05. Zastosować układ i główną akcję · po K04

Na telefonie renderować widoczne zakładki w wybranej kolejności. Przy jednej sekcji pominąć pasek oraz zależne od niego atrybuty ARIA. Na desktopie zachować obecny pulpit dla dotychczasowych układów. Przy dostosowaniu wyświetlać wybraną sekcję jako główną, pozostałe w kolejności obok. Jedyna sekcja zajmuje całą szerokość. Dla samodzielnego Przeglądu wykorzystać `ProjectOverview` i kartę następnego kroku, bez wymuszania listy Działań.

Połączyć główną akcję i menu pozostałych akcji w istniejącym mechanizmie „Dodaj”. Usunąć powtórzenia tej samej akcji w nagłówku i sekcjach. Zachować „Połącz istniejący wpis”. Jeśli akcja prowadzi do ukrytej sekcji, po zapisie dać link do utworzonego wpisu. W archiwum i Koszu zachować ograniczenia edycji.

**Odbiór** — przejść pierwszy scenariusz, sprawdzić również same Działania i sam Przegląd. Po odświeżeniu, zmianie szerokości i powrocie z linku układ pozostaje spójny. Nowe wpisy trafiają do właściwego Projektu.

## Wydanie 2. Ponowne użycie układu

### K06. Zapisać układ jako szablon · po K05

W `ProjectTypeManager` zastąpić „Utwórz od zera” rozpoczęciem od wybranego układu. „Zapisz jako szablon” kopiuje wynikową konfigurację pod nowym ID, bez treści, kategorii i preferencji osobistych. Domyślnie pozostawić źródłowy Projekt bez zmian. Przypisanie nowego szablonu wymaga jego wyboru i zapisu Projektu.

**Odbiór** — drugi Projekt utworzony z kopii ma taki sam układ i jest pusty. Duplikat nazwy nie usuwa szkicu. Edycja oryginału nie zmienia kopii.

### K07. Rozdzielić edycję wspólną i indywidualną · po K06

Zarządzanie szablonami pozostawić na liście Projektów. Przed wspólnym zapisem pokazać zmieniane pola i liczbę faktycznie objętych Projektów, w tym archiwalnych. Uwzględnić pola dostosowane indywidualnie. Zachować kopiowanie, archiwizację i przywracanie.

**Odbiór** — w A zmienić tylko przycisk. We wspólnym szablonie A i B zmienić kolejność i przycisk. Oba Projekty otrzymują kolejność, tylko B otrzymuje przycisk. Reset A przywraca dziedziczenie. Archiwizacja blokuje nowe przypisania.

## Wydanie 3. Ustawienia pracy

| Zadanie | Zakres i zależności | Próba odbiorowa |
| --- | --- | --- |
| K08. Przegląd | Po K07. Wybór i kolejność istniejących bloków następnego kroku, grup i ostatniej Wiedzy. Dodać blok blokad z obecnych danych. Wymagać przynajmniej jednego bloku przy widocznym Przeglądzie | W Projekcie „Remont” widać blokady i następny krok. Zmiana kolejności działa na obu ekranach |
| K09. Wiedza i filtry | Po K07. Lista lub grupowanie według typu, domyślny typ Wiedzy i filtr Działań. Wykorzystać zapamiętany filtr Działań. Link ma pierwszeństwo przed preferencją, preferencja przed domyślnym filtrem | „Dziennik decyzji” otwiera Decyzje. Wyczyszczenie filtra pokazuje wszystkie wpisy. Sprawdzić wynik spoza pierwszej strony |
| K10. Książki i skróty | Po K07. Oddzielić obsługę książek od rodzaju Czytelnia w UI, komendach i ograniczeniu SQL akcji `book`. Zachować ją domyślnie w Czytelni. Pozwolić ustawić kolejność i widoczność skrótów z dostępem do pełnego menu | W „Nauce” dodać książkę, ustawić filtr statusu, następnie wyłączyć obsługę książek. Zachować Materiał i status w Czytelni. Przy wyłączeniu wskazać zastępczą akcję |

Ikonę i kolor Projektu odłożyć do oceny czytelności listy obok istniejących kolorów kategorii. Poza zakresem pozostają własne pola, automatyzacje i dowolny edytor układu.

## K11. Odbiór i wycofanie każdego wydania

- Sprawdzić Node.js 24 i pnpm 10. Uruchomić testy zmienionych obszarów, następnie `pnpm lint`, `pnpm typecheck`, `pnpm test:coverage` i `pnpm build`. Przy zmianie schematu uwzględnić `src/test/migrations.test.ts` oraz testowy Supabase.
- W przeglądarce przy 390 i 1366 px w PL i EN powtórzyć próby danego wydania zgodnie z [listą kontroli](../../design-qa.md) i [systemem projektowym](../design/design-system.md). Sprawdzić klawiaturę, fokus po ukryciu sekcji, długie nazwy, pusty Projekt i błąd zapisu. Porównać liczbę kroków z K01.
- Na dwóch urządzeniach sprawdzić wspólny układ i różne osobiste starty. Powtórzyć próby E–G z poprzedniego planu. Po ukryciu i przywróceniu sekcji porównać ID wpisów i powiązań.
- Wdrażać migrację przed klientem. Sprawdzić starszego klienta na rozszerzonym schemacie, szczególnie po zmianie reguły książek. Gdy starszy klient nie odczytuje nowej konfiguracji, wstrzymać jej zapis do zapewnienia zgodności.
- Przy regresji wycofać klienta do ostatniej zgodnej wersji, pozostawiając dane i dodatkowe pola. Sprawdzić odczyt i zwykłą edycję Projektu. Przy każdym wydaniu zaktualizować `CONTEXT.md`, opis UI oraz wyniki prób.
