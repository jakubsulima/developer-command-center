# Command · Codzienna praca i planowanie

**Szkic z 26 grudnia 2026** · 5 etapów · 20 zadań · [Wszystkie plany](../README.md)

Celem jest skrócenie drogi od otwarcia aplikacji do podjęcia pracy, ułatwienie zmian w ciągu dnia i przygotowanie następnego poranka. Pierwsze trzy etapy tworzą kompletny przepływ. Kolejne rozszerzenia można wybierać osobno.

## Od czego zacząć

**Pierwsze wydanie** — [S01](S01.md) → [S02](S02.md) → [S03](S03.md) → [S04](S04.md) → [T01](T01.md). Po tych pięciu zadaniach powtórz próby z audytu. Jeśli najpilniejsza jest zmiana daty, T01 można zrobić od razu.

Każda karta zawiera kolejność prac, odnośniki do kodu, kryteria odbioru, polecenie testowe, sposób wycofania i polecenie do osobnej rozmowy. Przykład rozpoczęcia pracy nad pierwszą kartą znajduje się poniżej.

```text
Wykonaj tylko S01 z docs/planning/2026-12-26-codzienna-praca/S01.md według zasad z sąsiedniego README.md. Sprawdź bieżący kod, dodaj testy i zapisz wynik odbioru w karcie. Bez publikacji, wdrożenia i zmian w zdalnej bazie.
```

**Jak czytać tabelę** — „Wymaga” wskazuje potrzebne zachowanie. Jeśli już działa, wystarczy je zweryfikować. S oznacza małą zmianę lokalną, M kilka współpracujących miejsc, L zmianę obejmującą wiele warstw lub zapis wielu rekordów. Rozmiary służą do porządkowania prac. Odbiór zaznacz dopiero po weryfikacji. Przy częściowym wyniku zostaw kartę otwartą i opisz brak.

## Punkt wyjścia i miary poprawy

Audyt dotyczył kodu `1a48271` i lokalnego demo w Chromium przy 390 × 844 i 1366 × 850. Przeszło 181 testów w 10 plikach. Są to wyniki sprzed wdrożenia. Nie obejmują fizycznego telefonu, zdalnej bazy ani rzeczywistych odpowiedzi AI. Wykorzystaj istniejące elementy z [poprzedniego planu](../2026-12-13-rozwoj-command/README.md), zwłaszcza plan tygodnia, tryb skupienia i powroty do Wiedzy.

| Próba na danych demo | Zaobserwowano | Oczekiwany wynik |
| --- | --- | --- |
| Zablokuj „Pobrać historię transakcji” z kontrolą na dziś | Start pokazał 1 zaległość, lista 2 | Identyczna liczba i wynik po kliknięciu. Osobny link do jednej kontroli |
| Otwórz „Zweryfikuj diagram ERD” w toku i skupieniu, potem inną Notatkę | Skrót prowadzi do Notatki, wcześniejszy powrót do Działania gubił skupienie | Wznowienie jednym kliknięciem, odrębny dostęp do Notatki |
| Przełóż „Spisać stałe koszty” na jutro | Cztery kroki do zapisu, po powrocie widać „Na dziś” i „Jutro” | Szybka decyzja w wierszu, widoczny skutek dla pinezki i cofnięcie |
| Odłóż wpis Skrzynki na przyszły tydzień | W menu jest tylko jutro i bezterminowe „Kiedyś / Może” | Jedna decyzja z konkretną datą powrotu |

Powtórz te próby przed i po zmianie na tym samym zestawie danych. Zapisz liczbę kliknięć od tego samego ekranu, błędne otwarcia i stan po odświeżeniu. Nie włączaj telemetrii do tego porównania.

## Proponowane decyzje produktowe

To założenia do sprawdzenia podczas realizacji. Obecne zasady opisuje [CONTEXT.md](../../../CONTEXT.md).

| Temat | Propozycja | Uzasadnienie i koszt |
| --- | --- | --- |
| Dzień | Trzy główne kroki jako sugestia bez twardego limitu. Rutyny osobno | Można zaplanować więcej bez ukrywania obowiązków. Przy długiej liście ważny jest poprawny licznik |
| Termin a pinezka | W szybkim przenoszeniu proponuj jawne odpięcie. W pełnym edytorze domyślnie zachowaj przypięcie i pokaż skutek | Zwykła edycja zachowuje dotychczasową regułę. Szybka operacja wymaga czytelnej nazwy i cofnięcia |
| Zaległości | Licz także zablokowane, ale nie proponuj ich do wykonania. Data kontroli pozostaje niezależna | Liczby zgadzają się z filtrem. Nie sumuj nachodzących na siebie kategorii |
| Wznowienie i pierwszy krok jutra | Na początek zapamiętaj wyróżnienie na urządzeniu. Statusy i daty nadal są wspólne | Bez nowego rekordu planu. Na drugim urządzeniu wyróżnienie może być inne |
| Rozszerzenia | Szacunki są opcjonalne. Próg 14 dni w A03 i zakresy propozycji AI są próbne | Sprawdź na własnym tygodniu pracy, czy zmniejszają liczbę decyzji i fałszywych podpowiedzi |

### Docelowy układ Startu

1. **Kontynuuj** prowadzi do rozpoczętego Działania. Gdy już jest w planie, odpowiednią akcję umieść w jego wierszu.
2. **Na dziś** pokazuje plan, „Zaplanuj dzień” i wyróżnienie jednego kroku. Pierwszeństwo ma świadomy wybór użytkownika, potem dostępny pierwszy krok z D03, dalej obecna rekomendacja. Wznowienie nie zmienia kolejności planu.
3. **Do sprawdzenia dzisiaj** prowadzi do blokad i Wiedzy. Zaległości pozostają przy nagłówku planu.
4. **Rutyny**, **Ostatnio otwierane** i **Plan i podpowiedzi** zachowują własne miejsce. „Zakończ dzień” otwiera się na żądanie. Pomiń puste sekcje, zachowaj Szybki zapis i dodawanie Działania na pustym koncie.

## Etapy i postęp

### Etap 1 · Start i powrót do pracy

Najpierw S01 i S02. Potem S03 korzysta ze spójnych liczników, a S04 z osobnego skrótu wznowienia.

| Odbiór | Zadanie | Wymaga | Zakres |
| --- | --- | --- | --- |
| [x] | [S01 · Zgodne liczby zaległości](S01.md) | — | M |
| [x] | [S02 · Wznowienie rozpoczętego Działania](S02.md) | — | M |
| [x] | [S03 · Widoczne powroty do blokad i Wiedzy](S03.md) | [S01](S01.md) | M |
| [x] | [S04 · Notatka robocza i powrót w trybie skupienia](S04.md) | [S02](S02.md) | M |

**Próba końcowa** — Na jednym koncie zablokuj zaległość, rozpocznij inny krok, zajrzyj do Wiedzy i wróć. Liczby zgadzają się z listami, a jedno kliknięcie przywraca pracę w wybranym trybie.

#### Odbiór lokalny etapu 1

S01–S04 wdrożone lokalnie 28 grudnia 2026. Chromium, demo PL i EN przy 330, 390 i 1366 px. Użyto tymczasowych profili i dodano datę powrotu materiału w danych przeglądarki. Bez zmian w danych użytkownika. Nie sprawdzano fizycznego telefonu ani zdalnego Supabase. Nie wdrażano na produkcję.

Końcowe `pnpm test` przeszło 1013/1013 w 99 plikach. Wcześniejszy przebieg `pnpm test:coverage` objął 1011 testów i 86,95% linii, przed dodaniem dwóch prób odzyskiwania notatki. Przeszły lint, kontrola typów, build demo, audyt UI i raport wydajności. W testach DOM pozostaje ostrzeżenie o braku implementacji window.scrollTo. Pełny skan bezpieczeństwa pozostaje niewykonany.

### Etap 2 · Terminy, przypinanie i Skrzynka

Zacznij od T01, bo jego zasady przydadzą się w planie dnia i tygodnia. T02 i T03 można wykonać osobno.

| Odbiór | Zadanie | Wymaga | Zakres |
| --- | --- | --- | --- |
| [x] | [T01 · Szybkie przełożenie i świadome odpięcie](T01.md) | — | M |
| [x] | [T02 · Wyszukiwanie przy przypinaniu do Startu](T02.md) | — | S |
| [x] | [T03 · Odłożenie wpisu Skrzynki na wybrany dzień](T03.md) | — | M |

**Próba końcowa** — Bez otwierania szczegółów przełóż krok, cofnij zmianę, przypnij inny po nazwie Projektu i odłóż wpis do poniedziałku. Po przeładowaniu dane są zgodne z decyzjami.

### Etap 3 · Od ukończenia kroku do planu na jutro

D01 można wdrożyć wcześniej. D02 wykorzystuje wybór i zapis z pierwszych etapów. D03 dodaje wieczorne decyzje do sprawdzonego planu.

| Odbiór | Zadanie | Wymaga | Zakres |
| --- | --- | --- | --- |
| [ ] | [D01 · Następny krok po ukończeniu](D01.md) | — | M |
| [ ] | [D02 · Zaplanuj dzień na Starcie](D02.md) | [S01](S01.md), [S02](S02.md), [T01](T01.md), [T02](T02.md) | L |
| [ ] | [D03 · Zakończ dzień i wybierz pierwszy krok na jutro](D03.md) | [D02](D02.md) | L |

**Próba końcowa** — Przejdź cały dzień na danych demo. Po zmianie dnia w strefie Workspace pierwszy krok jest widoczny, zaległości nie przeniosły się samoczynnie i nie powstała kopia planu tygodnia.

### Etap 4 · Czas, tydzień i szablony

Poniższe trzy pary można wdrażać niezależnie od siebie. C01 i C02 wybierz przy trudnościach z oceną obciążenia, W01 i W02 przy częstym przekładaniu, Z01 i Z02 przy wielokrotnym kopiowaniu tych samych kroków.

| Odbiór | Zadanie | Wymaga | Zakres |
| --- | --- | --- | --- |
| [ ] | [C01 · Opcjonalny szacunek czasu Działania](C01.md) | — | L |
| [ ] | [C02 · Filtr „Mam 15 minut” i czas planu](C02.md) | [C01](C01.md), [D02](D02.md) | M |
| [ ] | [W01 · Siedem dni na jednym ekranie](W01.md) | — | M |
| [ ] | [W02 · Przenoszenie między dniami tygodnia](W02.md) | [W01](W01.md), [T01](T01.md) | M |
| [ ] | [Z01 · Zapis własnego szablonu Działania](Z01.md) | — | L |
| [ ] | [Z02 · Nowe Działanie z szablonu](Z02.md) | [Z01](Z01.md) | M |

**Próba końcowa** — Dla wybranej pary sprawdź pełną ścieżkę od zapisu do ponownego odczytu. Przy wspólnym wdrożeniu przełóż Działanie utworzone z szablonu i sprawdź jego czas, checklistę oraz materiały.

### Etap 5 · Opcjonalne podpowiedzi i powroty do Projektów

Zacznij od A03 bez AI. Dla każdej operacji modelu sprawdź osobno, czy rozwiązuje problem, który pozostał po wcześniejszych etapach. A01 i A02 nie wymagają A03.

| Odbiór | Zadanie | Wymaga | Zakres |
| --- | --- | --- | --- |
| [ ] | [A01 · Propozycja checklisty do Działania](A01.md) | — | M |
| [ ] | [A02 · Propozycja planu dnia z budżetem czasu](A02.md) | [D02](D02.md), [C02](C02.md) | L |
| [ ] | [A03 · Projekty bez ostatniego postępu](A03.md) | — | M |
| [ ] | [A04 · Propozycja powrotu do wybranego Projektu](A04.md) | [A03](A03.md) | M |

**Próba końcowa** — Przy wyłączonym dostawcy działają zwykłe formularze, plan i A03. W demo propozycję można odrzucić bez zapisu. Porównaj ręczne wykonanie i podpowiedź na tych samych danych, zanotuj liczbę poprawek i koszt przed decyzją o udostępnieniu.

## Zasady odbioru każdej karty

- **Zakres.** Przeczytaj [instrukcje projektu](../../../AGENTS.md), odpowiedni fragment [modelu produktu](../../../CONTEXT.md) i sprawdź bieżące zmiany w Git. Gdy zmienia się reguła, popraw jej dokumentację podczas wdrożenia. Plan korzysta z istniejącego stosu. Wybór lub zmiana technologii wymaga uzasadnienia i zgody.
- **Interfejs.** Użyj [systemu projektowego](../../design/design-system.md) i [listy kontroli](../../../design-qa.md). Sprawdź PL i EN na telefonie oraz komputerze, w tym 390 × 844 i 1366 × 850. Przy formularzach sprawdź także 330 px, otwartą klawiaturę, długi tytuł, Escape, fokus, gesty i obsługę bez gestów. Odróżnij emulację od fizycznego telefonu.
- **Dane.** Sprawdź brak wyników, ładowanie, błąd, ponowienie, pełną liczbę wyników przed paginacją, strefę Workspace i zmianę dnia. Mutacje mają zachowywać wersje, szkice i wynik po odświeżeniu. Nie ogłaszaj sukcesu zapisu offline bez potwierdzenia. Rozróżnij odrzucenie od nieznanego wyniku.
- **Regresja.** Polecenia w kartach wskazują istniejące zestawy. Dodaj nowe testy do właściwych plików lub uruchom także nowy plik. Przed testami sprawdź `node -v` i `pnpm -v` (24.x i 10.x). Przy szerszej zmianie oraz przed odbiorem wydania wykonaj kontrole z [CI](../../../.github/workflows/ci.yml).

```sh
pnpm lint
pnpm typecheck
pnpm test:coverage
VITE_DATA_BACKEND=demo pnpm build
pnpm performance:audit-ui
pnpm performance:report -- --baseline docs/performance/plan-06-baseline.json
git diff --check
```

- **Przegląd zmian.** Stosuj projektowe zasady Codex Security `security-diff-scan`. Raport pozostaw w lokalnym, wykluczonym z Git pliku `.security-review-report.md`. Nie kopiuj go do kart.
- **Wynik.** Dopisz w karcie datę, wersję, wynik każdego kryterium, testy, środowisko, ograniczenia i instrukcję ręcznej próby. Oddziel odbiór lokalny od wdrożenia. Brak zmian w produkcji jest domyślnym zakresem realizacji karty.

## Dane i kolejność wydania

| Obszar | Co sprawdzić przed udostępnieniem |
| --- | --- |
| S01–S04, T01–T03, D02, W01–W02 | Oprzyj się na istniejących odczytach i zapisach. Zweryfikuj zachowanie obu adapterów. Dodaj migrację tylko po wykazaniu braku w kontrakcie |
| D01 i D03 | Zweryfikuj warunkowy wybór kroku oraz pełny odczyt ukończeń. Przy potrzebie nowego RPC zachowaj działanie planu tygodnia |
| C01–C02 oraz Z01–Z02 | Najpierw zgodne wstecz rozszerzenie bazy i odczytu, potem klient. Uzgodnij wspólną ścieżkę tworzenia Działania. Szablony udostępnij po odbiorze obu kart |
| A03 | Najpierw wiarygodne daty z pełnej historii. Dopiero potem ewentualna sugestia A04 |
| A01, A02 i A04 | Najpierw obsługa operacji w bazie i funkcji serwerowej, potem klient z operacją domyślnie wyłączoną. Każdą włączaj oddzielnie po próbach |

Dla zmian SQL dodaj nową migrację, typy i testy PGlite na pustej bazie oraz danych sprzed zmiany. Sprawdź odczyt, zapis, granice dwóch Workspace, eksport i starszego klienta. Potwierdź zgodność zachowania demo i adaptera Supabase. Rzeczywistej usługi nie zastępuje test z kontrolowaną odpowiedzią. Zapisz, które środowisko sprawdzono.

Przy późniejszym, osobno zleconym wdrożeniu najpierw sprawdź wymagane operacje w środowisku testowym, następnie wydaj zgodne warstwy we wskazanej kolejności i powtórz próbę końcową. Jeśli zapis gubi dane, liczby się rozchodzą lub przestaje działać poprzedni klient, wstrzymaj wydanie. Wycofuj od interfejsu do usług, z zachowaniem już zapisanych danych. Nie cofaj hurtowo decyzji użytkowników.

## Wspólne wymagania dla operacji AI

Dotyczą A01, A02 i A04. Każda karta obejmuje własną pełną ścieżkę. A03 działa bez dostawcy. Nie twórz wspólnego modułu wyłącznie na zapas.

1. Wykorzystaj [istniejącą funkcję](../../../supabase/functions/ai-assist/index.ts), [umowę danych](../../../supabase/functions/_shared/ai/assist.ts), [limity kosztów](../../../supabase/functions/_shared/ai/budget.ts) i [zasady zatwierdzania](../../adr/0006-ai-approval-is-separate-from-execution.md). W demo użyj stałej, lokalnej symulacji PL/EN.
2. Dodaj jawny typ operacji, własny walidator odpowiedzi, niezależne włączenie oraz test zgodności dotychczasowych operacji. Sprawdź ograniczenie `ai_runs_capability_check` i listę operacji przy rezerwacji budżetu w [migracji asystenta](../../../supabase/migrations/20261214171000_context_assist.sql). Nie kieruj nowej operacji do domyślnej gałęzi sugestii Wiedzy.
3. Działaj na żądanie i po pokazaniu zakresu. Serwer odczytuje autoryzowane źródła, ogranicza ich rozmiar i ponownie sprawdza aktualność. Zachowaj istniejące limity oraz rozliczenie sukcesu i błędów. Nie loguj treści prywatnych notatek ani odpowiedzi modelu.
4. Odrzuć nieznane ID i nieaktualne propozycje. Wyraźnie oddziel podgląd od wykonania. Jeżeli zapis się nie uda, zachowaj ręczne poprawki, a ponowienie zapisu nie może wywołać kolejnej analizy.
5. Sprawdź odmowę zgody, brak konfiguracji, utratę sieci, limit kosztu, błąd walidacji i zmianę źródła. Testy automatyczne nie wysyłają płatnych zapytań. W razie wycofania wyłącz daną operację i zachowaj ręczny przepływ.
