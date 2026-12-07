# Priorytet pojedynczego Działania

Plan 2 z 3 · 6 grudnia 2026 · gotowy do przekazania

## Cel i zachowanie

Użytkownik może oznaczyć pojedynczy krok jako ważny i zobaczyć go wyżej w obrębie jego bieżącej sekcji. Priorytet zapisuje się po odświeżeniu i działa na innych urządzeniach w tym samym Workspace.

| Przykład | Oczekiwane zachowanie |
| --- | --- |
| Dwa aktywne kroki w tej samej sekcji i z tą samą datą, jeden ma wysoki priorytet | Wysoki jest przed normalnym. Przy równej wartości działa dotychczasowe sortowanie. |
| Wysoki priorytet kroku bez terminu | Krok podnosi się w „Bez terminu”. Na Start nadal trafia zgodnie z obecnymi regułami, np. po osobnym przypięciu. |
| Wysoki priorytet kroku na przyszły dzień i zwykły krok zaległy | Każdy zachowuje datę i swoją sekcję. Zaległości wciąż są widoczne na swoim miejscu. |
| Zmiana z wysokiego na normalny | Wyróżnienie znika, a krok wraca do standardowej kolejności. |

**Decyzje wykonawcze.** Dwie wartości, „Normalny” i „Wysoki”. Zmiana jest dostępna z istniejącego menu Działania na liście oraz w szczegółach. Na Starcie pokaż informację o wysokim priorytecie na istniejącym wierszu. Użyj krótkiego oznaczenia z dostępną nazwą oraz aktualnym stanem widocznym w menu. Dla normalnego priorytetu wystarczy stan w menu. Rekomendowana hierarchia sortowania to istniejąca sekcja i data, następnie priorytet, następnie istniejące rozstrzygnięcie remisu w danym widoku. Zachowaj istniejące znaczenie jawnego przypięcia i wskazania następnego kroku. Pierwsze wdrożenie obejmuje dwa poziomy i widoki bieżących Działań oraz Start. Priorytet wystąpienia Rutyny dotyczy wyłącznie tego Działania.

## Kroki implementacji

1. **Rozpoznaj odczyty i zapis.** Przeczytaj `AGENTS.md`, `CONTEXT.md`, `git status` i lokalny diff. Porównaj `GoalAction` z priorytetem grupy. Sprawdź, skąd Start, globalna lista, podgląd i szczegóły biorą rekord, jak działa `updateAction` oraz które ścieżki korzystają z paginacji serwerowej.
2. **Dodaj pole do Działania.** Preferowany model to `priority` z wartościami `normal` i `high`, domyślnie `normal` w danych trwałych. Stare snapshoty i payloady bez pola interpretuj jako normalne. Dodaj walidację po obu stronach, migrację addytywną i zgodne typy. Zaktualizuj serializację rekordów w odczycie startowym, listach, szczegółach i trybie demo. Nowe zapisy przez standardowe tworzenie, triage i Rutyny powinny korzystać z tej samej wartości domyślnej.
3. **Rozszerz wersjonowany zapis.** Użyj istniejącego `update_action` oraz `update_action_checked`, jeśli jego aktualny kontrakt na to pozwala. Zapis samego priorytetu zachowuje status, termin, blokadę, powiązania, przypięcie i bieżący priorytet grupy. Obsłuż konflikt wersji i niepewną odpowiedź zgodnie z repozytorium. Odśwież spójnie odczyty Startu, stron i szczegółów. Otwarty edytor zapisujący inne pola powinien respektować nowszą wersję i nie resetować priorytetu przez wartość domyślną.
4. **Uporządkuj przed stronicowaniem.** Zachowaj podział na zaległe, dzisiejsze, przypięte, nadchodzące i bez terminu zgodnie z istniejącymi regułami. Jeżeli pozycje danej sekcji są stronicowane, klucz sortowania i kursor muszą odzwierciedlać jej kolejność, z jednoznacznym rozstrzygnięciem po ID. Uwzględnij zwykłą listę, filtr harmonogramu oraz oddzielny odczyt oczekujących, jeżeli renderuje tę samą kolejność i oznaczenia. Przebuduj lub unieważnij wczytane strony po aktualizacji sortowania. Samo przestawienie aktualnie załadowanych wierszy nie spełnia kryterium.
5. **Dodaj akcję i oznaczenie.** Wykorzystaj istniejące menu, wiersz i mechanizm oczekiwania na zapis. Priorytet po błędzie pozostaje przy ostatnio potwierdzonej wartości, z czytelnym komunikatem i możliwością ponowienia. Użyj wzorców i18n oraz odstępów z `AGENTS.md`.

W `apps/web/src` zacznij od następujących plików. `domain/{types,commands,actionsList,actionRecommendation,homeSummary}.ts`, `app/store.tsx`, `pages/{ActionsPage,StartPage,ActionDetailPage}.tsx`, `components/ActionListRow.tsx` i istniejące menu Działania, `data/{supabaseRepository,supabaseWorkspaceRepository,localWorkspaceRepository}.ts`. W SQL sprawdź bieżące definicje `update_action_checked`, `get_workspace_core`, `get_action_item`, `get_actions_page`, `get_actions_filtered_page` i `get_waiting_actions_page`. Warstwa danych ma kilka ścieżek odczytu. Sprawdź, które dzielą kontrakt przed zmianą sygnatur.

## Weryfikacja

- W demo i odczycie SQL dwa kroki tego samego dnia mają kolejność wysoki, normalny. Działania z innych dni zachowują sekcje i kolejność dni. Zgodność porządku sprawdź również dla bezterminowych i przypiętych.
- Dane przekraczają jedną stronę. Wysoki priorytet ustawiony na rekordzie spoza pierwszej strony trafia na oczekiwaną pozycję. Kolejne strony nie mają powtórek ani brakujących rekordów, również przy remisie.
- Priorytet zmienia się z widoku Działań i szczegółów, jest widoczny na Starcie dla kroku, który już do niego należy, i przeżywa odświeżenie. Cofnięcie na „Normalny” usuwa oznaczenie. Bezterminowy krok nie pojawia się na Starcie wyłącznie dzięki zmianie priorytetu.
- Sprawdź stary snapshot i nowe Działanie bez podanej wartości, odrzuconą wartość, dwie równoczesne edycje oraz brak uprawnienia dla innego Workspace. Test serwerowy powinien obejmować zapis i odczyt z paginacją. Włącz istniejące testy Startu, Działań i migracji.
- Przed przekazaniem uruchom testy obszaru, `pnpm typecheck`, `pnpm lint` i `git diff --check`. W raporcie wymień ścieżki odczytu zweryfikowane w demo i SQL.

## Prompt do skopiowania

```text
Zaimplementuj w repozytorium Command (project-learning-app) priorytet pojedynczego Działania. Jeśli dokument jest dostępny, wykonaj zakres z docs/planning/2026-12-06-action-priority.md. Najpierw przeczytaj AGENTS.md i CONTEXT.md, sprawdź git status oraz niezapisane zmiany. Sprawdź istniejący priorytet grupy i osobno prześledź zapis oraz odczyt Działania.

Dodaj „Normalny” i „Wysoki” z domyślną wartością normalną dla nowych i starszych rekordów. Zmiana ma działać z istniejącego menu w widoku Działań i w szczegółach, a wysokie oznaczenie ma być widoczne na listach Działań i Startu. Wysoki podnosi pozycję w bieżącej sekcji przy tym samym terminie lub przy jego braku. Zachowaj reguły kwalifikacji do Startu, widoczność zaległości, jawne przypięcie i dotychczasowe rozstrzygnięcia przy tym samym priorytecie. Priorytet jest niezależny od statusu, terminu, grupy i priorytetu grupy. Ogranicz funkcję do dwóch poziomów oraz bieżących widoków.

Wykorzystaj istniejący wersjonowany zapis Działania i addytywną migrację. Zadbaj o walidację, stare snapshoty, aktualizację odczytów, uprawnienia Workspace oraz parytet demo i Supabase. Sortowanie, które wpływa na kolejność stronicowanych wyników, wykonuj przed kursorem w odpowiednich odczytach. Użyj wspólnych komponentów, lokalizacji aplikacji i zasad UI z AGENTS.md. Do zmian bazy użyj umiejętności Supabase. Pracuj w checkoutcie i środowisku testowym.

Sprawdź kolejność dwóch kroków tego samego dnia oraz kroku z dalszej strony. Zweryfikuj przypadek bez terminu, niezależność przypięcia, powrót do Normalnego, starsze dane, odświeżenie, konflikt wersji i izolację Workspace. Uruchom testy Startu, Działań i migracji, lint, typecheck oraz git diff --check. Podaj zmienione pliki i wyniki weryfikacji.
```
