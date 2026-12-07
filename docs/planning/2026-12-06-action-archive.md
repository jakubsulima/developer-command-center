# Archiwum pojedynczych Działań

Plan 3 z 3 · 6 grudnia 2026 · gotowy do przekazania

## Cel i zachowanie

Użytkownik może odłożyć nieaktualny krok bez zmiany jego statusu i później przywrócić go ze szczegółami. Użytkownik wybiera „Archiwizuj” z menu i krok znika z bieżącej pracy. W „Archiwum” może przejrzeć jego szczegóły oraz wybrać „Przywróć”.

| Operacja | Oczekiwane zachowanie |
| --- | --- |
| Archiwizacja | Zachowuje ID, status, opis, checklistę, powiązania, priorytet, pierwotny termin i historię. Krok znika z bieżących list, Startu i edytowalnej agendy. Wykonane Działania i zapisane plany nadal są widoczne w historii, w której już występowały. |
| Odczyt Archiwum | Widoczny widok w module Działania. Pokazuje jawnie zarchiwizowane kroki, z najnowszymi archiwizacjami na początku. Wiersz pozwala otworzyć szczegóły do odczytu i osobno przywrócić. |
| Przywrócenie z minioną datą | Krok wraca bez terminu. Pierwotna data pozostaje w historii archiwizacji lub przywrócenia oraz w zapisanych planach. „Miniona” oznacza datę wcześniejszą niż dzisiaj w strefie Workspace. |
| Przywrócenie z datą dzisiejszą, przyszłą lub bez daty | Zachowaj dotychczasową wartość. Status, treść, relacje i inne dane domenowe pozostają zachowane. |

**Decyzje wykonawcze.** Przy archiwizacji wycofaj przypięcie do Startu i wskazanie następnego kroku. Po przywróceniu użytkownik może ponownie przypiąć krok lub wskazać go jako następny. Ewentualny nowy następny krok grupy zachowuje tę rolę. Zachowaj dotychczasową widoczność wynikającą z Projektu i grupy. Jeśli przywrócony krok pozostaje ukryty przez archiwalny kontekst, pokaż powód. Zarchiwizowanie wystąpienia Rutyny dotyczy tylko danego rekordu. Dodaj stabilny dostęp do Archiwum po odświeżeniu. Pierwsze wdrożenie obejmuje pojedyncze archiwizacje i przywrócenia.

## Kroki implementacji

1. **Zidentyfikuj istniejący mechanizm.** Przeczytaj `AGENTS.md`, `CONTEXT.md`, `git status` i lokalny diff. Tabela `public.actions` już ma `archived_at` oraz `trashed_at`. Różne odczyty mają własne warunki widoczności. Obecny `set_entity_visibility` zapisuje do `public.entities` i nie jest gotowym zapisem stanu Działania. Obecny `get_action_item` odrzuca zarchiwizowane Działania. Użyj istniejącej kolumny jako źródła widoczności Działania.
2. **Zapisz zmianę jako jedną operację.** Dodaj wersjonowaną zmianę widoczności Działania z trwałym zapisem w demo i Supabase, kontrolą dostępu do Workspace oraz kluczem ponowienia. Zmiana archiwizacji, flag roboczych i ewentualne wyczyszczenie daty podczas przywrócenia muszą być atomowe. Po stronie zapisu oblicz lokalne „dzisiaj” w strefie Workspace. Zapisz zdarzenie z oryginalnym `scheduledFor`, datą operacji i docelową widocznością, bez kopiowania treści kroku. Jeśli bieżący UI historii nie pokazuje tego zdarzenia, udostępnij poprzednią datę w widoku szczegółów po przywróceniu. Ponowienie tej samej operacji nie może nadpisać nowszej decyzji. Zachowaj działające zasady wersji, blokad i statusów.
3. **Rozdziel bieżącą pracę, Archiwum i historię.** Dodaj znacznik archiwizacji w modelu, mapperach i odczytach Działania. Stare dane bez znacznika traktuj jako aktywne. Odfiltruj archiwalne kroki z aktywnych list i bieżących liczników, Startu, list w Projektach i grupach, rekomendacji oraz edytowalnej agendy. Dopasuj wyszukiwarkę globalną do reguł aktywnego odczytu. W Archiwum filtruj i stronicuj przed kursorem, z jednoznacznym sortowaniem po dacie archiwizacji i ID. Udostępnij odczyt szczegółów archiwalnego kroku dla uprawnionego użytkownika. Uwzględnij odczyt z bezpośredniego linku, który wcześniej mógł zwracać brak rekordu. Zachowaj ograniczenia dostępu do Workspace i Kosza.
4. **Sprawdź ścieżkę historyczną przed zmianą wspólnych filtrów.** Zachowaj zapisane migawki tygodnia i ich pozycje w postaci z chwili zapisu. W historycznych odczytach zachowaj wykonane kroki i stan wykonania zapisanego planu. Sprawdź zarówno metryki i listę szczegółową, jak i wykonanie planu po ID. Ogranicz nowy warunek bieżącej widoczności do odczytów aktywnej pracy. Jeśli istniejąca funkcja historii odfiltrowuje `archived_at`, sprawdź jej kontrakt przed włączeniem zapisu nowej archiwizacji i dostosuj ją tak, żeby odłożenie pojedynczego kroku nie usuwało wcześniej wykazanej aktywności. Zachowaj dotychczasowe reguły dla kontekstów w Koszu lub poza Workspace.
5. **Połącz widok z normalnymi akcjami użytkownika.** Dodaj „Archiwizuj” w istniejącym menu oraz „Przywróć” w Archiwum i szczegółach archiwalnego kroku. Wykorzystaj istniejące wzorce powiadomień, stan oczekiwania, obsługę błędu i odzyskanie fokusu po zniknięciu wiersza. Jeśli używasz powiadomienia z „Cofnij”, potraktuj cofnięcie jako cofnięcie właśnie wykonanej operacji z kontrolą wersji. Ręczne „Przywróć” z Archiwum stosuje regułę minionej daty. Odśwież strony, liczniki, szczegóły i żywą agendę po potwierdzonym zapisie.

W `apps/web/src` zacznij od następujących plików. `domain/{types,actionsList,activity,weeklyPlan,weeklyReview,projectModule}.ts`, `app/store.tsx`, `components/{ActionListRow,ActionDecisionMenu,WeeklyPlanPanel}.tsx`, `pages/{ActionsPage,ActionDetailPage,StartPage,ProjectDetailPage,GoalDetailPage,ReviewPage}.tsx` oraz repozytoria lokalne i Supabase. W SQL sprawdź aktualne `get_action_item`, `get_actions_page`, `get_actions_filtered_page`, `get_waiting_actions_page`, `get_workspace_core`, `search_workspace` oraz odczyty wykonania planu i historii tygodnia. Plan 2 dodaje priorytet Działania i zmienia część tych samych odczytów. Przy wdrażaniu po planie 2 uwzględnij priorytet w odczytach oraz wspólnych funkcjach.

## Weryfikacja

- Zarchiwizuj otwarty krok w Projekcie i samodzielny krok. Sprawdź zniknięcie z bieżących list i agendy, wejście do Archiwum, odświeżenie, bezpośredni link do szczegółów i przywrócenie. Dane w Archiwum mają przekroczyć jedną stronę.
- Przywróć krok z terminem wczoraj, dziś, w przyszłości i bez terminu. Sprawdź granicę doby w strefie Workspace, poprzednią datę w historii oraz brak niejawnego przypięcia. Przywróć dawny następny krok grupy po wyznaczeniu nowego.
- Zarchiwizuj ukończone Działanie ujęte w historii tygodnia. Licznik historyczny, szczegóły aktywności i zapisana migawka lub wykonanie planu zachowują odnotowaną pracę. Zarchiwizuj pojedyncze wystąpienie Rutyny i potwierdź dostępność innych wystąpień.
- Sprawdź konflikt wersji przy jednoczesnej edycji i archiwizacji, ponowienie po utracie odpowiedzi, starsze dane, parytet demo i Supabase oraz izolację innego Workspace dla listy, szczegółów, mutacji i zdarzeń.
- Uruchom testy Działań, Startu, planera, historii tygodnia oraz migracji. Sprawdź klawiaturę i wąski widok. Przed przekazaniem wykonaj `pnpm typecheck`, `pnpm lint` i `git diff --check`. Podaj, które odczyty bieżące i historyczne zostały zweryfikowane.

## Prompt do skopiowania

```text
Zaimplementuj Archiwum pojedynczych Działań w repozytorium Command (project-learning-app). Użyj docs/planning/2026-12-06-action-archive.md jako pełnego planu, jeśli jest dostępny. Zacznij od AGENTS.md, CONTEXT.md, git status i niezapisanych zmian. Jeżeli jest już wdrożony priorytet Działania, zachowaj go w migracji, odczytach i przywracaniu.

Dodaj akcję „Archiwizuj” i widoczne „Archiwum” w module Działania z paginacją, otwarciem szczegółów oraz osobnym „Przywróć”. Użyj istniejącego actions.archived_at. Archiwizacja usuwa krok z bieżących list, Startu i żywej agendy, zachowując ID, status, treść, checklistę, powiązania, priorytet i historię. Wycofaj przypięcie oraz wskazanie następnego kroku. Ręczne przywrócenie czyści termin wcześniejszy niż dzisiaj w strefie Workspace i zachowuje poprzednią datę w historii. Datę dzisiejszą lub przyszłą zachowaj. Zachowaj status i ogranicz zapis do danego wystąpienia Rutyny. Oddziel historię wykonanego tygodnia od aktywnych projekcji. Zapisane plany, historyczne metryki i szczegóły wykonania nadal pokazują odnotowaną pracę.

Zapewnij wersjonowaną, atomową i bezpieczną do ponowienia operację oraz odczyt szczegółów zarchiwizowanego kroku dla członka właściwego Workspace. Zachowaj reguły kontekstu Projektu i grupy oraz zgodność starszych danych. Sprawdź wszystkie ścieżki odczytu, w tym warianty listy, wyszukiwanie, Start, planer i historię. Wykorzystaj istniejące menu, powiadomienia, tłumaczenia i wzorce UI z AGENTS.md. Do zmian bazy użyj umiejętności Supabase. Pracuj w checkoutcie i środowisku testowym.

Zweryfikuj archiwizację i przywrócenie w demo i SQL, odświeżenie i głęboki link, przeszły i przyszły termin, konflikt wersji, ponowienie, izolację Workspace oraz zachowanie wcześniejszego ukończenia w historii. Uruchom testy obszaru, lint, typecheck i git diff --check. Na koniec podaj zmienione pliki, wyniki prób i to, czego nie udało się potwierdzić.
```
