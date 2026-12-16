# Command · 33 osobne zadania po audycie z 13 grudnia 2026

**Cel** — łatwiej zdecydować, co zapisać, odnaleźć informację po temacie i wykorzystać ją w pracy. Plan dotyczy bieżącej aplikacji. Każdy link poniżej otwiera osobne zadanie z zakresem, plikami, próbami odbiorowymi i poleceniem do wklejenia w nowej rozmowie w tym repozytorium.

## Jak zacząć

1. **Wybierz jedną kartę.** 24 można rozpocząć bez innych kart. W pozostałych 9 sprawdź kolumnę „Wymaga”. Wystarczy równoważne działanie w bieżącym kodzie. Nie trzeba realizować całych etapów.
2. **Skopiuj polecenie z końca karty.** Możesz też użyć krótkiej wersji poniżej, zmieniając ID. Jedna rozmowa może zakończyć się jedną zmianą do przeglądu.
3. **Po odbiorze** zaznacz pole w spisie i punkty w karcie, jeśli prowadzisz tu postęp. Dla pracy pominiętej dopisz powód zamiast oznaczać ją jako wdrożoną. Gdy wprowadzisz zmianę w innej gałęzi, dopilnuj, by jej wynik był dostępny przed kolejnym zależnym zadaniem.

```text
Wykonaj tylko S01 z docs/planning/2026-12-13-rozwoj-command/S01.md. Przeczytaj też zasady z README.md w tym katalogu. Zrealizuj i zweryfikuj tę kartę bez wdrożenia na produkcję. Podaj wyniki testów i instrukcję ręcznego odbioru.
```

## Sugerowana kolejność

- **Pierwsza seria** — S01 → W01 → W02 → W04 → W05 → K01. Najpierw wiarygodne dane, potem łatwiejszy zapis, odnajdywanie i użycie. Już po tych sześciu kartach warto ocenić efekt. Jeśli chcesz mieć liczby sprzed zmian, zacznij od P01.
- **Druga seria** — W08 → W03 → W06 → K04 → W07 → K02 → K03 → K05. Tu można wybrać tylko potrzebne funkcje. Dla lektur najkrótsza ścieżka to W08 → W02 → K03. Dla wracania do źródeł W06 → K04 → K05.
- **Trzecia seria** — S02 → D07 → D01 → D02 → D03 → S03 → D04 → D05 → D06. S02 i S03 można naprawić od razu, niezależnie od prac nad Wiedzą. Tryb skupienia warto najpierw sprawdzić w obecnych szczegółach.
- **Opcjonalne** — A01 → A02 → A03 → A04 → A05. Osobna ścieżka W05 → A06 → A07 tylko po udokumentowanym problemie z wyszukiwaniem. A02 działa bez modelu. Po P01 wybierz P02 i P03 niezależnie, zgodnie z pomiarem.

**Rozmiar** — S oznacza ograniczoną zmianę lub badanie, M kilka współpracujących miejsc, L zmianę obejmującą kilka warstw i dodatkowe testy integracyjne. To orientacyjny nakład, bez obietnicy czasu. Przy L można oddzielnie przejrzeć kontrakt i testy, następnie obsługę danych, na końcu interfejs. Karta jest ukończona dopiero po sprawdzeniu całego przepływu.

## Spis i postęp

### 1. Stabilność i spójność

Zachować spójne dane, kolejność i nawigację.

| Odbiór | Karta | Wymaga | Rozmiar |
| --- | --- | --- | --- |
| [x] | [S01 · Powrót z Szybkiego zapisu bez znikających danych](S01.md) | — | M |
| [x] | [S02 · Spójny wysoki priorytet w Projekcie i na Starcie](S02.md) | — | M |
| [x] | [S03 · Wybór właściwej grupy z Podsumowania](S03.md) | — | S |

**Odbiór etapu 1 · 13 grudnia 2026** — ukończono 3/3 karty. Pełna regresja `pnpm test` przeszła 825/825 w 91 plikach. Przeszły też `pnpm lint`, `pnpm typecheck`, `VITE_DATA_BACKEND=demo pnpm build` i `git diff --check`. Środowisko testowe zgłasza brak implementacji `window.scrollTo`. Powrót i fokus sprawdzono również w Chromium na danych demo. Odczyty Supabase sprawdzono z kontrolowanymi odpowiedziami repozytorium. Nie używano rzeczywistej bazy ani fizycznego telefonu. Wyniki prób i procedury wycofania są w kartach S01–S03.

### 2. Zapisywanie i odnajdywanie Wiedzy

Odpowiedzieć na pytania „co zapisuję?” i „gdzie to znajdę?”.

| Odbiór | Karta | Wymaga | Rozmiar |
| --- | --- | --- | --- |
| [x] | [W01 · Rodzaj wpisu i przykład w momencie wyboru](W01.md) | — | S |
| [x] | [W02 · Widoczne zastosowanie Materiału i opcja książki](W02.md) | — | S |
| [x] | [W03 · Podpowiedź rodzaju na podstawie treści bez AI](W03.md) | — | M |
| [x] | [W04 · Czytelny wynik wyszukiwania i szczegóły bez powtórzeń](W04.md) | — | M |
| [x] | [W05 · Widoczne wyszukiwanie i rozpoznawalne dopasowanie](W05.md) | — | M |
| [x] | [W06 · Skróty do Projektów, powrotów i pełnej listy](W06.md) | — | M |
| [x] | [W07 · Ostatnio otwierane wpisy na urządzeniu](W07.md) | — | M |
| [x] | [W08 · Łatwiejszy wybór Czytelni i Nauki](W08.md) | — | S |

**Odbiór etapu 2 · 13 grudnia 2026** — W01–W08 ukończone. Pełna regresja `pnpm test` przeszła 853/853 w 92 plikach. Przeszły też `pnpm lint`, `pnpm typecheck`, `VITE_DATA_BACKEND=demo pnpm build` i `git diff --check`. Każda karta zawiera wynik testów wykonanych w trakcie pracy, próbę ręczną i sposób wycofania. Zmiany dotyczą klienta. Nie dodano migracji ani nie wdrażano aplikacji.

| Próba na danych demo | Wynik |
| --- | --- |
| W01–W02 · Dodaj, zmiana rodzaju, Escape, książka bez URL z zastosowaniem | W Chromium przy 330 × 844, 390 × 844 i 1366 × 850 zapisano książkę. Przy obniżeniu wysokości mobilnego widoku do 460 px dolna krawędź przycisku pozostała na 452 px. |
| W03 · Skrzynka, uporządkowanie URL, ręczny wybór Notatki i anulowanie | Na trzech szerokościach wyświetlono lokalną podpowiedź Materiału i można było wybrać inną opcję. |
| W04–W05 · Długi tytuł zakończony słowem „Książka”, fraza „ksiazka”, Escape, Enter, szczegóły i Wstecz | Jedno widoczne pole. Dopasowanie widoczne w podpowiedzi. W szczegółach widać zastosowanie. Powrót odtworzył q na trzech szerokościach. Sprawdzono także angielski widok Biblioteki i formularz Notatki przy rozmiarze tekstu ustawionym na 200% w elemencie głównym dokumentu. |
| W06–W07 · Projekt, Wszystkie i ostatnie wpisy | Fokus przeszedł do wyboru Projektu. Na telefonie Wszystkie jest w menu Widoki Biblioteki. Po ponownym wejściu na główny ekran można było rozwinąć i wyczyścić historię. |
| W08 · Czytelnia, Dodaj książkę, menu Projektu, zmiana układu i anulowanie | Formularz książki od razu pokazał zaznaczoną opcję. Skrót przeniósł fokus do szablonu. Zapis i powrót do poprzedniego układu sprawdzono w testach aplikacji. |

**Zakres weryfikacji** — Chromium w emulacji, bez fizycznego telefonu i jego klawiatury. Zmniejszenie wysokości widoku symuluje ograniczenie miejsca. Testy migracji w PGlite sprawdzają między innymi książki, paginację i izolację dwóch Workspace. Nowe odczyty adaptera Supabase sprawdzono z kontrolowanymi odpowiedziami. Nie testowano połączenia z działającą usługą PostgREST ani na danych użytkownika. Środowisko testowe zgłasza brak implementacji `window.scrollTo`.

### 3. Od Wiedzy do Działania

Przejść od źródła do wniosku, kroku lub terminu powrotu.

| Odbiór | Karta | Wymaga | Rozmiar |
| --- | --- | --- | --- |
| [x] | [K01 · Utwórz Działanie z Notatki lub Materiału](K01.md) | — | M |
| [x] | [K02 · Połącz wpis z istniejącym Działaniem](K02.md) | — | M |
| [x] | [K03 · Zapisz wniosek przy dowolnym Materiale](K03.md) | — | M |
| [x] | [K04 · Szybkie ustawienie i zakończenie powrotu do wpisu](K04.md) | — | S |
| [x] | [K05 · Krótki przegląd Wiedzy podczas zamykania tygodnia](K05.md) | — | M |

**Odbiór etapu 3 · 14 grudnia 2026** — ukończono K01–K05 i 15 punktów odbioru. Końcowe `pnpm test` przeszło 874/874 w 92 plikach. Przeszły też `pnpm lint`, `pnpm typecheck`, `VITE_DATA_BACKEND=demo pnpm build` i `git diff --check`. Wyniki cząstkowe w kartach dotyczą zestawów uruchomionych po kolejnych zadaniach. Pełny przebieg obejmuje też dodatkowe testy braku jednoznacznego Projektu, zmiany statusu celu spoza pierwszej strony, blokady drugiego źródła i braku odczytu kolejki w Historii.

| Próba na danych demo | Wynik |
| --- | --- |
| K03 → K01 · artykuł PostgreSQL, Wniosek demo, Krok demo | W Chrome przy 330 × 844, 390 × 844 i 1366 × 850 zapisano trzy odrębne rekordy łącznie z istniejącym źródłem. Z Działania otwarto Notatkę, a z niej pierwotny artykuł. |
| K02 · wyszukanie i powiązanie drugiego kroku | Na trzech szerokościach obecny krok był wyłączony. Wyszukanie bez polskich znaków, połączenie, ponowne wczytanie i odłączenie pozostawiły pierwszy krok i źródło. Identyczne tytuły w różnych Projektach sprawdzono w teście widoku. |
| K04 → K05 · własna data, Podsumowanie, Wstecz, Escape, Przełóż i Jutro | Na trzech szerokościach szkic przetrwał powrót z wpisu, a po odłożeniu ostatniego wpisu zniknęła sekcja. Sprawdzono także menu daty z rozmiarem tekstu 200% na głównym elemencie dokumentu i angielską akcję przy artykule. |
| K05 · wolny odczyt i błąd | Na 390 × 844 zasymulowano 10 sekund opóźnienia samej kolejki. Potwierdzenie zapisu tygodnia pojawiło się w trakcie oczekiwania. Osobny test regresji sprawdził zapis po błędzie kolejki. |

**Baza i ograniczenia** — migracje [łączenia z otwartym Działaniem](../../../supabase/migrations/20261213090000_link_open_action.sql) i [źródeł Notatek](../../../supabase/migrations/20261213091000_material_sources.sql) sprawdzono w PGlite. Podczas lokalnego odbioru nie uruchamiano zdalnych migracji ani wdrożenia. Sprawdzono role i izolację przestrzeni w testach SQL oraz kontrolowane odpowiedzi repozytorium. Nie testowano połączenia z działającą usługą PostgREST, fizycznego telefonu ani jego klawiatury. W testach DOM pozostaje ostrzeżenie o braku implementacji `window.scrollTo`. Próby Chrome wykonano w tymczasowych profilach, bez danych użytkownika.

**Wdrożenie bazy · 14 grudnia 2026** — po odbiorze na osobne polecenie wdrożono do projektu Supabase `command` kolejno `20261207072406_action_archive`, `20261213090000_link_open_action` i `20261213091000_material_sources`. W zdalnej bazie potwierdzono historię trzech migracji, funkcję odczytu archiwum, dostęp do `link_open_action` dla roli `authenticated` i brak dostępu dla `anon`, aktywny wyzwalacz `single_note_source` oraz obsługę Materiałów w `triage_inbox_intent`.

### 4. Codzienna praca i planowanie

Zdecydować, co robić teraz, i wrócić do pracy bez ponownego planowania.

| Odbiór | Karta | Wymaga | Rozmiar |
| --- | --- | --- | --- |
| [x] | [D01 · Oddziel Rutyny i pozwól przypinać przy pełnym planie](D01.md) | — | M |
| [x] | [D02 · Najważniejsze teraz bez czekania na AI](D02.md) | [S02](S02.md) | M |
| [x] | [D03 · Materiał do bieżącego zadania na Starcie](D03.md) | [D02](D02.md) | M |
| [x] | [D04 · Kategoria czy Zadanie nadrzędne](D04.md) | — | S |
| [x] | [D05 · Decyzje o następnym kroku bez wychodzenia z tygodnia](D05.md) | [S03](S03.md) | M |
| [x] | [D06 · Opcjonalny tryb skupienia w szczegółach Działania](D06.md) | — | M |
| [x] | [D07 · Filtr wysokiego priorytetu i zapisany widok](D07.md) | — | M |

**Odbiór etapu 4 · 14 grudnia 2026** — ukończono 7/7 kart i 21 punktów odbioru w kolejności D07 → D01 → D02 → D03 → D04 → D05 → D06. Końcowe `pnpm test` przeszło 890/890 w 92 plikach. Przeszły też `pnpm lint`, `pnpm typecheck`, `VITE_DATA_BACKEND=demo pnpm build` i `git diff --check`. Liczby w kartach dotyczą przebiegów cząstkowych. W D02 dołączono productImprovements, a w D05 testy migracji.

| Próba na danych demo | Wynik |
| --- | --- |
| D07 · Działania i Moje widoki | Zapisano filtr wysokiego priorytetu, otwarto go po odświeżeniu i wyczyszczono. Wstecz odtworzyło adres z priority=high. Sprawdzono zamknięcie dialogu klawiszem Escape. |
| D01–D03 · Start | Przy trzech Rutynach przypięto krok bez terminu. W planie znalazł się jeden wyróżniony krok z uzasadnieniem i źródłem. Po otwarciu źródła i powrocie pojawił się skrót Wróć do pracy. Sprawdzono także angielskie wyróżnienie i rozmiar tekstu 200% na głównym elemencie dokumentu. |
| D04 · Grupy i nowe Działanie | Użyto klawiatury w wyborze rodzaju i zamknięto formularz przez Escape. Zapisano Działanie bez grupy z długim tytułem przy wysokości widoku 460 px. |
| D05 · Tydzień | Wskazano gotowy krok w siódmej grupie i utworzono krok w ósmej. Pozostało siedem z dziewięciu spraw i zachował się tekst decyzji. |
| D06 · Projekt i Skupienie | Zaznaczono punkt, otwarto źródło i wrócono. Zachowały się checklista i focus=1. Wyjście ustawiło fokus na przełączniku. Escape zamknął menu, Wstecz przywróciło widok Działań Projektu. |

**Zakres prób** — Chromium w nowych profilach przy 330 × 844, 390 × 844 i 1366 × 850. Zmniejszenie wysokości symulowało ograniczoną przestrzeń. Nie używano fizycznego telefonu ani jego klawiatury. W testach DOM pozostaje ostrzeżenie o braku implementacji `window.scrollTo`. Dodatkowe testy obejmują cofnięcie ukończenia przypiętego wystąpienia, opóźnienie i awarię podpowiedzi, ponowienie zapisu decyzji, archiwalny krok i jeden Rezultat po dwukliku. Nie wywoływano modelu AI.

**Baza i zgodność** — lokalnie sprawdzono w PGlite migracje [filtra priorytetu](../../../supabase/migrations/20261214091805_high_priority_actions.sql) oraz [wyboru kroku tygodnia](../../../supabase/migrations/20261214092507_weekly_next_action.sql), w tym uprawnienia, izolację przestrzeni i ponowienie po utracie odpowiedzi. Przed użyciem nowych funkcji z Supabase zastosuj obie migracje w tej kolejności. Stare widoki v1 bez pola priority pokazują wszystkie priorytety. W przypadku cofnięcia klienta zachowaj obsługę nowego pola w dekoderze widoków. Nie uruchamiano zdalnych migracji, wdrożenia ani prób z działającym PostgREST.

**Wdrożenie bazy · 14 grudnia 2026** — po odbiorze na osobne polecenie zastosowano w projekcie Supabase `command` migracje `20261214091805_high_priority_actions` i `20261214092507_weekly_next_action`. Ponowna kontrola nie wykazała oczekujących migracji. Zdalnie potwierdzono dostęp do obu nowych funkcji dla roli `authenticated` i brak dostępu dla `anon`. Docker nie zapisał lokalnej kopii katalogu pg-delta z powodu ograniczeń montowania katalogu projektu.

### 5. Pomoc AI na żądanie

Wykorzystać obecnego asystenta. Nowe usługi włączać dopiero po sprawdzeniu wartości i kosztu.

| Odbiór | Karta | Wymaga | Rozmiar |
| --- | --- | --- | --- |
| [x] | [A01 · Czytelna podpowiedź asystenta Skrzynki](A01.md) | — | M |
| [x] | [A02 · Znajdź powiązane wpisy i unikaj duplikatów](A02.md) | — | M |
| [x] | [A03 · Zaproponuj zastosowanie wybranego wpisu](A03.md) | [K01](K01.md) | L |
| [x] | [A04 · Podsumowanie Projektu z odnośnikami do źródeł](A04.md) | — | L |
| [x] | [A05 · Wznów pracę po przerwie z krótkim kontekstem](A05.md) | [A04](A04.md) | M |
| [x] | [A06 · Sprawdź sens wyszukiwania znaczeniowego](A06.md) | [W05](W05.md) | S |
| [x] | [A07 · Warunkowy pilotaż szukania po znaczeniu](A07.md) | [A06](A06.md) | L |

**Odbiór etapu 5 · 14 grudnia 2026** — 7/7 kart i 21 punktów odbioru w kolejności A01 → A02 → A03 → A04 → A05 → A06 → A07. Końcowe `pnpm test` przeszło 922/922 w 94 plikach. Przeszły też `pnpm lint`, `pnpm typecheck`, `VITE_DATA_BACKEND=demo pnpm build` i `git diff --check`. Liczby w kartach dotyczą przebiegów cząstkowych. Późniejsze testy obejmują też zamknięcie niepewnej propozycji bez zapisu, koszt obu operacji i walidację skrótu odpowiedzi klienta.

| Próba na danych fikcyjnych | Wynik |
| --- | --- |
| A01 · Skrzynka, link PostgreSQL | Wywołano propozycję i odrzucono ją. W testach sprawdzono również edycję i pozostawienie wpisu w Skrzynce. |
| A02 · Replikacja a dostępność | Otwarto podobną Notatkę w Czytelni. Wstecz przywróciło wpis źródłowy. |
| A03 · Materiał PostgreSQL | Po zgodzie otwarto szkic i zamknięto go przez Escape. W angielskim widoku sprawdzono też propozycję i dostęp do szkicu. |
| A04 · Finanse | Opcje Projektu → Przekaż kontekst do AI → Podsumuj. Otwarto cytowane Działanie „Spisać stałe koszty” i wrócono do Projektu. |
| A05 · Start | Rozwinięto przypomnienie, wybrano Przypomnij z AI i Podsumuj. Sprawdzono otwarte sprawy przy powiększeniu tekstu elementu głównego do 200% oraz Escape. |
| A06–A07 · Biblioteka | [Raport](../../performance/2026-12-14-search.md) uzasadnia pilotaż. Po wpisaniu „replication” włączono i wyłączono sugestie. Opcja dostępna wyłącznie w lokalnym demo po ustawieniu flagi. |

Chrome bez interfejsu w tymczasowych profilach, szerokości 330 × 844, 390 × 844 i 1366 × 850. Próba angielska na komputerze. Nie używano fizycznego telefonu ani klawiatury ekranowej. W DOM pozostaje ostrzeżenie o braku implementacji window.scrollTo. Demo używa lokalnych makiet. Kontrolowane odpowiedzi sprawdzają logikę serwera i klienta, a PGlite sprawdza SQL, uprawnienia, izolację i rezerwacje kosztu. Dodatkowo sprawdzono typy ai-assist z lokalnym SDK i zastępczymi deklaracjami Deno. Nie uruchamiano środowiska Edge, prawdziwego modelu, zdalnej bazy ani wdrożenia.

**Kolejność dla Supabase i wycofanie**. Najpierw [powiązana Wiedza](../../../supabase/migrations/20261214170000_related_knowledge.sql), potem [budżet i odczyt źródła](../../../supabase/migrations/20261214171000_context_assist.sql). Starszy klient zachowuje poprzednie RPC. Następnie funkcje ai-inbox-triage z wersją promptu 2 i [ai-assist](../../../supabase/functions/ai-assist/index.ts). Wymagane są dotychczasowe ustawienia dostawcy i cen. A03 używa konfiguracji modelu Skrzynki, A04–A05 konfiguracji Przeglądu. Nie zmieniają preferencji okresu i pamięci podręcznej Przeglądu. Osobne flagi AI_KNOWLEDGE_ACTION_ENABLED i AI_PROJECT_SUMMARY_ENABLED oraz odpowiadające im VITE_AI_KNOWLEDGE_ACTION i VITE_AI_PROJECT_SUMMARY domyślnie pozostają wyłączone w Supabase. Przed włączeniem sprawdź integrację na danych testowych. Każda operacja wymaga zgody, ma jedną próbę do 20 s, maksymalnie 40 000 znaków wejścia i domyślnie 10 wywołań na użytkownika, przestrzeń i operację dziennie. Obowiązują wspólne limity wydatków. W ai_runs pozostają klucze źródeł i metadane bez treści, z porządkowaniem przy kolejnych żądaniach po domyślnie 30 dniach. Odpowiedzi nie są utrwalane jako Wiedza. Wyłącz najpierw obie flagi serwera, potem klienta. Zachowaj rozszerzony kontrakt budżetu dla historycznych uruchomień. Szczegóły wycofania w kartach.

### 6. Pomiary i wydajność

Sprawdzić koszty przed optymalizacją. P01 może być pierwszą kartą całego planu.

| Odbiór | Karta | Wymaga | Rozmiar |
| --- | --- | --- | --- |
| [x] | [P01 · Pomiar czasu i liczby kroków przed zmianami](P01.md) | — | S |
| [x] | [P02 · Ogranicz powtórne obliczenia listy Projektów](P02.md) | [P01](P01.md) | M |
| [x] | [P03 · Pobieraj wybór książek dopiero wtedy, gdy jest potrzebny](P03.md) | [P01](P01.md) | S |

**Odbiór etapu 6 · 14 grudnia 2026** — ukończono P01 → P02 → P03 i 9/9 kryteriów. [Raport, warunki i instrukcja powtórzenia](../../performance/2026-12-14-projects.md) obejmują 108 prób w trzech pełnych przebiegach. Przy 100 Projektach mediana czasu od kliknięcia do gotowej listy zmieniła się z 68 na 44 ms przy 390 px i z 64 na 37 ms przy 1366 px w końcowym buildzie pomiarowym. Jedno wywołanie projectProjections zamiast dwóch. Przy 10 Projektach brak wyraźnej poprawy czasu listy. Kandydaci do połączenia są pobierani po otwarciu wyboru w aktywnej Czytelni. Dla małego zestawu pierwsza karta w dialogu pojawiła się później o 15 i 7 ms.

Przeszły zestawy cząstkowe (44, 57 i 70 testów), pełne `pnpm test` (935/935 w 95 plikach), `pnpm lint`, `pnpm typecheck`, `VITE_DATA_BACKEND=demo pnpm build`, `pnpm performance:audit-ui`, `pnpm performance:report -- --baseline docs/performance/plan-06-baseline.json` i `git diff --check`. W DOM pozostaje ostrzeżenie o braku implementacji window.scrollTo. Chrome na fikcyjnych danych przy 330 × 844, 390 × 844 i 1366 × 850, bez fizycznego telefonu. Supabase sprawdzono na kontrolowanych odpowiedziach oraz w lokalnych testach migracji. Bez zdalnej bazy, pomiaru sieci produkcyjnej, włączania telemetrii i wdrożeń. Wycofanie w kartach.

<a id="zasady-wspolne"></a>

## Zasady wspólne

### Początek jednej karty

- Przeczytaj [AGENTS.md](../../../AGENTS.md), [CONTEXT.md](../../../CONTEXT.md) i kartę. Sprawdź bieżący stan kodu, `git status --short` i lokalny diff. Bazą audytu był stan roboczy po `4c2edf6`, także lokalne zmiany w szczegółach Wiedzy, testach, tłumaczeniach i CSS. Nie nadpisuj równoległej pracy. Jeżeli fragment planu już działa, wykonaj brakującą część i potwierdź zachowanie testem.
- Użyj danych przykładowych. Nie zmieniaj wpisów użytkownika, wdrożeń ani konfiguracji produkcji. Zależność oznacza wymagany efekt, a nie polecenie wykonania drugiej karty. Jeśli go brakuje, opisz dokładnie brak. Zrealizuj niezależną część w granicach karty.
- Odtwórz stan wejściowy. Dla błędu zacznij od testu reprodukującego objaw. Testy wymienione w karcie to istniejące punkty wejścia, nie deklaracja, że pokrywają nową funkcję.
- Ogranicz zakres. Szczególnie uważaj na równoległe zmiany w QuickAdd (W01, W02, W08, K01, K03), KnowledgePage (W04–W07, K04), KnowledgeDetailPage (W04, K01–K04, A03), StartPage (D01–D03, A05) i ReviewPage (S03, K05, D05). Przejrzyj ponownie te same ścieżki po połączeniu prac.

### Reguły produktu i odbioru

- **UI.** Najpierw sprawdź współdzielone komponenty i rozszerzaj je przez kompozycję. Marginesy, wypełnienia, odstępy i pozycjonowanie według siatki 8 px. Rozpoznawalne ikony w wierszach mają dostępną nazwę, menu ma jednoznaczne czasowniki. Zadbaj o PL i EN, klawiaturę, fokus, czytelność bez koloru i długie tytuły.
- **Sprawdzenie widoku.** Dla zmian interfejsu przejdź główną ścieżkę na wąskim ekranie ok. 330 px, telefonie 390 × 844 i komputerze 1366 × 850. Sprawdź powiększenie, Wstecz, Escape oraz klawiaturę ekranową tam, gdzie jest dostępna. Dołącz wynik lub zrzut na danych testowych. Oddziel test rzeczywistego telefonu od emulacji.
- **Dane.** Sprawdź pusto, ładowanie, sukces, błąd, ponowienie i rekord poza pierwszą stroną, jeśli są istotne. Użyj dotychczasowych mutacji i szkiców. Dla zapisów przetestuj dwuklik, anulowanie, utratę odpowiedzi i równoległą edycję. Nie obiecuj zapisu offline tam, gdzie go nie ma.
- **Baza.** Przy zmianach utrwalania lub odczytu porównaj demo z Supabase. Sprawdź ostatnie definicje funkcji, paginację, uprawnienia dwóch przestrzeni i starsze dane. Nowy SQL dodawaj osobną migracją z kompatybilnością starego klienta. Zaktualizuj typy i testy migracji, jeśli zmienia się kontrakt. Najpierw sprawdź lokalnie. Brak środowiska integracyjnego zapisz jako ograniczenie.
- **AI.** Obowiązuje tylko dla funkcji korzystających z modelu. Sprawdź obecne ustawienia, zgodę na konkretną operację, zakres źródeł, dostęp i budżet po stronie serwera. Korzystaj z istniejących adapterów i ogranicz czas, wielkość wejścia i ponowienia. W logach pomijaj treści. Waliduj odpowiedź i wersje źródeł. Testuj z kontrolowanym dostawcą, również odmowę, limit, timeout i brak sieci. Ręczna ścieżka pozostaje dostępna.
- **Wycofanie.** Dla UI udokumentuj powrót do poprzedniego wariantu bez usuwania wpisów. Dla bazy zachowaj zgodny odczyt i opisz kolejność wyłączenia nowej funkcji oraz ewentualnej migracji naprawczej. Pilotaż AI można wyłączyć bez utraty oryginałów.

### Kontrole techniczne i przekazanie

Po zmianach w aplikacji uruchom polecenie z karty, nowe testy oraz odpowiednie kontrole repozytorium. Przed przekazaniem wspólnej wersji uruchom pełny zestaw. Dla kart badawczych głównym wynikiem jest odtwarzalny raport. Nie uruchamiaj wdrożenia w ramach karty.

```sh
pnpm typecheck
pnpm lint
pnpm test
VITE_DATA_BACKEND=demo pnpm build
```

Dla pomiarów wykorzystaj [instrukcję wydajności](../../performance/plan-06.md). Sam rozmiar paczki nie mierzy czasu odnajdywania wpisu.

**Wzór krótkiego przekazania**

```text
ID i wynik wykonania
Co zmieniło się dla użytkownika
Wynik każdego kryterium odbioru i poleceń testowych
Jak odtworzyć efekt ręcznie
Czego nie sprawdzono i jak wycofać zmianę
```

## Odbiór całości na fikcyjnych danych

| Próba | Oczekiwany wynik | Karty |
| --- | --- | --- |
| Otwórz Szybki zapis i wróć bez edycji. Potem zapisz jeden adres i otwórz Skrzynkę. | Liczniki nie znikają. W Skrzynce jest jeden adres, wybór rodzaju jest odwracalny przed zapisem. | S01, W03 |
| Dodaj książkę z opisem zastosowania, następnie wyszukaj po fragmencie bez polskich znaków. | Można rozpoznać właściwe źródło przed otwarciem. Nie trzeba pamiętać rodzaju. | W01, W02, W04, W05, W08 |
| Zapisz wniosek z artykułu i utwórz z niego Działanie. | Istnieją trzy różne rekordy, nawigacja prowadzi od kroku przez wniosek do źródła. | K03, K01 |
| Zaplanuj powrót, odłóż go w Podsumowaniu i wróć do Biblioteki. | Wpis zostaje, licznik terminu jest aktualny, szkic tygodnia nie znika. | W06, K04, K05 |
| Przy trzech Rutynach wybierz ważny krok i wróć do materiału. | Widać jeden wybrany krok, konkretny powód i dostęp do źródła bez odświeżania AI. | S02, D01–D03 |
| Wskaż krok dla siódmej z dziewięciu grup. | Ubywa dokładnie jedna sprawa, bez dodatkowego Działania i bez wyjścia z tygodnia. | S03, D05 |

Zestawienie powstało na podstawie audytu z 13 grudnia. Zrzuty z prywatnymi wpisami pozostają poza repozytorium. Szczegóły wcześniejszych decyzji opisują plany [Biblioteki](../2026-12-06-knowledge-grouped-library.md), [priorytetów](../2026-12-06-action-priority.md), [krótkich notatek](../2026-09-27-knowledge-short-notes-implementation.md) i [szablonów Projektu](../2026-09-26-project-presets-and-reading-library.md).
