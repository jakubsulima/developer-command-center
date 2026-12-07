# Biblioteka Wiedzy według rodzaju i dostęp do Archiwum

Plan 1 z 3 · 6 grudnia 2026 · gotowy do przekazania

## Cel i odbiór przez użytkownika

Zadanie nadrzędne „Uporządkować Bibliotekę” można zamknąć, gdy użytkownik szybko znajdzie na swoich danych ostatnią Notatkę, materiał z wybranego Projektu oraz zarchiwizowany wpis. Przed przekazaniem do odbioru odtwórz te ścieżki na danych testowych.

## Zachowanie widoków

| Stan | Zawartość | Nawigacja |
| --- | --- | --- |
| Aktywna Biblioteka bez frazy i bez filtra rodzaju | Sekcje Notatki, Materiały, Decyzje, Rezultaty i Poszukiwania. Sekcja pokazuje maksymalnie trzy ostatnio **dodane** wpisy oraz liczbę wszystkich pasujących wpisów tego rodzaju. Puste sekcje pomiń. | Link „Pokaż wszystkie” tylko w sekcji zawierającej więcej niż trzy pozycje. Wybrany Projekt zawęża każdą sekcję. |
| Wybrany rodzaj, również po „Pokaż wszystkie” | Jedna paginowana lista wybranego rodzaju. Zachowaj istniejące filtry, sortowanie listy i podgląd. Książki to Materiały z istniejącym filtrem formatu. | Wykorzystaj bieżący parametr rodzaju. Usunięcie filtra lub Wstecz prowadzi do sekcji przy zachowanym Projekcie. |
| Aktywna Biblioteka z frazą | Jedna paginowana lista wszystkich trafień w obrębie wybranych filtrów, bez limitu trzech na rodzaj. Każdy wiersz pokazuje rodzaj. Zachowaj dotychczasowe zasady dopasowania i trafności. | Przy potwierdzonym braku trafień pokaż „Szukaj w Archiwum”. Akcja zachowuje frazę i kompatybilne filtry, w tym Projekt. |
| Archiwum i Kosz | Osobne widoki z istniejącą listą, wyszukiwaniem, podglądem i akcjami widoczności. Archiwum pozwala otworzyć i przywrócić wpis. Kosz jest nadal dostępny przez istniejący wybór widoku. | Widoczne wejście „Archiwum” z Biblioteki przy filtrach oraz czytelny powrót do aktywnych wpisów. |

**Decyzje wykonawcze.** Zostaw bieżące widoki specjalne, np. „Do powrotu”, jako listy. Skrót wyszukiwania w Archiwum usuwa kryteria działające wyłącznie w aktywnej Bibliotece i wartości odnoszące się do poprzedniego wiersza lub podglądu. Przy braku wyników pokaż pusty stan dopiero po zakończonym odczycie. Zmiana istniejącego wpisu nie przesuwa go w kolejności dodania. Pierwsze wdrożenie obejmuje grupowanie, wyszukiwanie i dostęp do pojedynczych wpisów w Archiwum.

## Kroki implementacji

1. **Potwierdź zachowanie wejściowe.** Sprawdź `AGENTS.md`, `CONTEXT.md`, niezapisane zmiany oraz `KnowledgePage.tsx`. Zidentyfikuj obsługę adresu i historii, podgląd, zapis nowego wpisu, zmianę widoczności i powrót do wiersza. Uruchom testy widoku Wiedzy przed zmianą.
2. **Dodaj ograniczony odczyt sekcji.** Zbuduj odpowiedź zawierającą licznik i trzy identyfikatory lub rekordy na rodzaj po zastosowaniu filtrów. Wylicz obie wartości na pełnym zbiorze dopasowań przed paginacją. W Supabase korzystaj z tych samych warunków Projektu i grupy oraz widoczności, których używa aktualny `get_knowledge_page`. W trybie lokalnym zastosuj te same reguły. Kolejność w sekcji to `createdAt DESC, id DESC`, z deterministycznym traktowaniem starszych danych bez daty. Ogranicz liczbę zapytań i zwracanych rekordów. Preferuj addytywny odczyt i zachowanie istniejących kontraktów listy oraz odczytu po ID.
3. **Połącz widok z adresem i wspólnymi wierszami.** Użyj istniejących parametrów, przycisków, filtra i podglądu. Renderuj wspólną treść wiersza w sekcjach i na listach. Zachowaj liczniki po zapisie, archiwizacji, cofnięciu i przywróceniu oraz skupienie klawiatury po zamknięciu podglądu. Obsłuż powrót z detalu, także gdy starszy wpis jest poza podglądem sekcji. Nie zakładaj, że dane z pamięci startowej zawierają komplet pośrednich powiązań Projektu.
4. **Dodaj dwa wejścia do Archiwum.** Widoczne wejście w Bibliotece oraz „Szukaj w Archiwum” w pustych wynikach wyszukiwania. Użyj bieżącego mechanizmu widoczności i powiadomień. Zachowaj link zapisywalny w historii przeglądarki, stan ładowania, ponowienie po błędzie i języki już obsługiwane przez Command.

Zacznij od następujących plików pod repozytorium. `apps/web/src/pages/KnowledgePage.tsx`, `domain/knowledge-kinds.ts`, `domain/knowledgeFilters.ts`, `components/KnowledgePreview.tsx`, `hooks/useWorkspaceInfinitePage.ts`, `data/{workspaceRepository,localWorkspaceRepository,supabaseWorkspaceRepository}.ts` pod `apps/web/src`. W warstwie SQL sprawdź najnowszą definicję `get_knowledge_page` w `supabase/migrations/20261204092447_knowledge_edit_and_preview.sql`. Istniejące `kindCounts` liczy dopasowania przed wybraniem pojedynczego rodzaju i warto sprawdzić jego semantykę przed ponownym użyciem. Bieżące sortowanie płaskiej Biblioteki uwzględnia aktualizację, więc nie wystarcza do wyznaczenia trzech najnowszych wpisów według utworzenia.

## Weryfikacja

- Dane testowe mają więcej wpisów niż jedna strona. Jeden rzadki rodzaj nie występuje na pierwszej stronie płaskiej listy. Jego sekcja nadal ma prawidłowe trzy wpisy i licznik. Edycja starego wpisu nie podnosi go w sekcji.
- Zweryfikuj filtrowanie Projektu również dla wpisu powiązanego pośrednio, np. przez Działanie. „Pokaż wszystkie” zachowuje Projekt, a Wstecz prowadzi do sekcji. Wyszukiwanie przekraczające trzy trafienia na rodzaj jest płaskie i pozwala dotrzeć do kolejnej strony.
- Fraza pasująca tylko do wpisu w Archiwum daje skrót po udanym odczycie. W Archiwum można podejrzeć i przywrócić wpis. Sprawdź cofnięcie, odświeżenie, licznik oraz brak podpowiedzi przy błędzie lub podczas ładowania.
- Dodaj testy do `KnowledgePage.test.tsx` i regresję odczytu w istniejących testach repozytorium i migracji. Sprawdź izolację Workspace i odczyt w demo. Przejdź główną ścieżkę klawiaturą na desktopie i w wąskim widoku.
- Przed przekazaniem uruchom testy dotyczące Wiedzy i migracji, `pnpm typecheck`, `pnpm lint` oraz `git diff --check`. Podaj faktycznie wykonane próby i wyniki.

## Prompt do skopiowania

```text
Zaimplementuj w repozytorium Command (project-learning-app) „Biblioteka Wiedzy według rodzaju i dostęp do Archiwum”. Jeśli masz ten plik w repozytorium, użyj docs/planning/2026-12-06-knowledge-grouped-library.md jako pełnego planu. Zacznij od AGENTS.md, git status i istniejącej ścieżki w KnowledgePage.tsx. Zachowaj inne zmiany w checkoutcie.

Domyślna aktywna Biblioteka bez frazy i filtra rodzaju ma mieć sekcje Notatki, Materiały, Decyzje, Rezultaty i Poszukiwania. Pomiń puste. W każdej pokaż maksymalnie trzy ostatnio dodane wpisy i licznik wszystkich pasujących rekordów. Edycja starszej treści nie zmienia kolejności. Filtr Projektu zawęża wszystkie sekcje. „Pokaż wszystkie” ma uruchomić istniejącą paginowaną listę danego rodzaju i zachować Projekt. Po wpisaniu frazy pokaż jedną paginowaną listę wszystkich trafień z oznaczeniem rodzaju. Jeśli odczyt aktywnych wyników się powiedzie i jest ich zero, pokaż „Szukaj w Archiwum” z zachowaniem frazy i zgodnych filtrów. Daj osobne widoczne wejście „Archiwum”, z istniejącymi akcjami podglądu, przywracania i cofnięcia. Zachowaj Kosz, Skrzynkę, Czytelnię i istniejące filtry.

Zadbaj o parytet demo i Supabase. Oblicz sekcje i liczniki przed paginacją, z bieżącą semantyką relacji Projektu i grupy. Zachowaj kompatybilność odczytów, adresów oraz historii Wstecz, stany ładowania i błędu, nawigację klawiaturą i lokalizację. Korzystaj ze wspólnych komponentów i siatki 8 px. Przy zmianach bazy użyj umiejętności Supabase i istniejących testów migracji. Ogranicz wykonanie do checkoutu i środowiska testowego.

Zweryfikuj dane większe niż jedna strona, edycję starej notatki, filtrowanie Projektu, przejście z pustych wyników do Archiwum i przywrócenie. Na desktopie i w wąskim widoku odszukaj najnowszą Notatkę, materiał Projektu i zarchiwizowany wpis. Uruchom testy obszaru, lint, typecheck oraz git diff --check. Na koniec podaj zmienione pliki, wynik prób i konkretne ograniczenia weryfikacji.
```
