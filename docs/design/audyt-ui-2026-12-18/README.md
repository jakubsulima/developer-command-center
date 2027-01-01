# Audyt UI i UX aplikacji Command

[Kontrola po wdrożeniu i zrzuty porównawcze](po/README.md)

18 grudnia 2026 · lokalna wersja robocza · Chromium · dane demonstracyjne

**Największa niespójność dotyczy skutków tej samej czynności.** Zamknięcie filtrów czasem zachowuje zmiany, czasem je porzuca. Dwa identyczne przyciski w Projekcie otwierają różne menu. Na telefonie po wejściu przez „Więcej” można stracić informację, w której sekcji się jest. Najpierw warto naprawić te zachowania i miejsca, w których brakuje przestrzeni na tekst. Granatowe tło, typografię i istniejące komponenty można zachować.

## P1 · pierwsza kolejność

### 1. Escape nie ma jednego znaczenia w filtrach

Na telefonie otworzyłem filtry, wybrałem pierwszą niedomyślną pozycję z listy i nacisnąłem Escape. Wynik powtórzyłem na czterech ekranach.

| Widok | Stopka | Po Escape |
| --- | --- | --- |
| [Działania](filter.png) | Wyczyść filtry / Gotowe | Wybór porzucony |
| [Skrzynka](ifilter.png) | Resetuj / Gotowe | Pozostał filtr „Tekst” |
| [Wiedza](kfilter.png) | Resetuj / Pokaż 6 wpisów | Wybór porzucony |
| [Grupy działań](groupfilter.png) | Wyczyść filtry / Pokaż 5 grup działań | W adresie pozostało groupType=category |

**Zmiana.** Przyjąć zachowanie Wiedzy. Przechowywać wybór w formularzu do użycia „Pokaż wyniki”. Liczbę dopisać, gdy jest znana i aktualna. „Wyczyść” resetuje wybór w formularzu. X, Escape i zamknięcie przez tło porzucają zmiany. Po zatwierdzeniu pokazać aktywne filtry i łatwe usunięcie. Ukryć licznik „(0)”. Użyć wspólnego ActionFilterControl także dla grup, zachowując oddzielne przejścia do Archiwum i Kosza.

**Odbiór.** Dla każdego ekranu sprawdzić zamknięcie z aktywnym filtrem i bez filtra. Anulowanie zachowuje wcześniejszy adres, liczbę wyników i wybór. Ponowne otwarcie pokazuje ostatnie zatwierdzone wartości.

Miejsca w kodzie → [Działania](../../../apps/web/src/pages/ActionsPage.tsx#L464), [Skrzynka](../../../apps/web/src/pages/InboxPage.tsx#L609), [Wiedza](../../../apps/web/src/pages/KnowledgePage.tsx#L368), [Grupy](../../../apps/web/src/pages/GoalsPage.tsx#L114).

### 2. Grupy sugerują tworzenie danych, gdy wystarczy usunąć filtr

[Telefon](empty.png) · [Komputer](emptydesk.png) · [Lista przed filtrowaniem](goals390.png)

W demo jest pięć grup. Po wybraniu „Kategorie” na /goals?groupType=category widzę „Nie ma tu jeszcze grup działań” oraz instrukcję użycia plusa. Na telefonie trzeba ponownie otworzyć filtry, aby zobaczyć przyczynę. Na komputerze reset jest w pasku nad wynikami.

W [GoalsPage](../../../apps/web/src/pages/GoalsPage.tsx#L165) warunek uwzględnia kind, pomija groupType. Dla aktywnych filtrów pokazać „Brak grup spełniających filtry” i przycisk „Wyczyść filtry” bezpośrednio w EmptyState. Wskazówkę tworzenia zostawić dla pustej listy bez filtrów. Sprawdzić, czy jedno kliknięcie przywraca pięć grup.

### 3. Zgoda na analizę AI nie mieści się w przycisku

[320 px](confirm320.png) · [390 px](confirm390.png) · [Wynik symulacji](analyzed.png)

Po wybraniu „Przeanalizuj moje grupy działań” ikona i napis „Rozumiem, uruchom analizę” wychodzą poza niebieskie tło. Przy 390 px treść dochodzi do krawędzi okna. Pomiar szerokości przycisku i przewijanej zawartości w px poniżej.

| Ekran | 320 | 360 | 390 | 430 | 768 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Dostępne | 141 | 157 | 172 | 192 | 241 |
| Zawartość | 175 | 183 | 190 | 200 | 241 |

W [oknie zgody](../../../apps/web/src/components/AIGoalReviewShared.tsx#L12) ustawić na wąskim ekranie pełną szerokość dla głównej akcji, pod nią „Anuluj”, odstęp 8 px. Zezwolić na zawijanie i automatyczną wysokość długich etykiet. Zachować informację o zakresie analizy i świadome potwierdzenie. Sprawdzić także ponowne generowanie, PL i EN oraz powiększony tekst. Cały napis i ikona mają pozostać wewnątrz przycisku.

## P2 · orientacja i obsługa

| Miejsce i dowód | Co przeszkadza | Proponowana zmiana i warunek odbioru |
| --- | --- | --- |
| 4. [Działania 320 px](smallactions.png) i [390 px](actions390.png) | Przy 320 px końcówka „Command” nachodzi na ikonę Archiwum. | W najwęższym wariancie użyć samej ikony archiwum z dostępną nazwą „Archiwum działań” lub przenieść akcję do menu. Zachować pola dotyku wyszukiwarki i plusa. |
| 5. [Tablet 1024 px](tablet.png) | „Podsumowanie” wystaje poza zaznaczoną pozycję bocznego menu. Przy 768 i 1024 px link ma 55 px szerokości. | W [wariancie tabletowym](../../../apps/web/src/polish.css#L46) użyć krótkiej etykiety „Tydzień” z pełną dostępną nazwą lub poszerzyć pasek. Sprawdzić 768, 1024 i granicę 1199/1200 px. |
| 6. [Więcej](more.png), [Grupy](goals390.png), [Ustawienia](settings390.png), [Skrzynka](inbox390.png) | W dwóch pierwszych widokach docelowych zostaje „Command” i zaznaczone „Więcej”. Pierwszą treścią są „Filtry (0)” lub „Język aplikacji”. Skrzynka sama podaje nazwę. | Nadać „Grupy działań” i „Ustawienia” przez mobileTitle w [PageHeading](../../../apps/web/src/components/AppShell.tsx#L448). Na ekranach z widocznym tytułem w treści unikać powtórzeń. |
| 7. [Działanie z adresu](action390.png) i [to samo z listy](fromlist.png) | Przy bezpośrednim wejściu ścieżka skraca projekt „Finanse” do „Fi…”. Link ma 22 × 44 px. Z listy powrót jest czytelny. | W [ContextNavigation](../../../apps/web/src/components/ContextNavigation.tsx) na telefonie pokazać jeden powrót do źródła lub „Wróć do działań”. Projekt i grupę dać pod tytułem jako linki z możliwością zawijania. Sprawdzić wejście z linku, listy i projektu. |
| 8. [Projekt](double.png) i [górne menu](padd.png) | Dwa wielokropki jeden pod drugim. Górny dodaje elementy, dolny zawiera edycję, archiwizację i kosz. Obok jest jeszcze plus. | Połączyć dodawanie w jednym plusie z menu AddMenu, z Działaniem na pierwszej pozycji. Zostawić jeden wielokropek do zarządzania projektem. Na komputerze można zachować podzielony przycisk z rozwijanym chevronem. |
| 9. [Start](start390.png), [Działania](actions390.png), [zmiana statusu](status.png), [cofnięcie](undo.png) | Otwarte zadanie pokazuje haczyk w kółku. Dotknięcie kończy zadanie, przytrzymanie zmienia status. Widoczna instrukcja mówi o ikonie, podpowiedź dostępności o wierszu. W menu są [priorytet i archiwizacja](options.png). | W [ActionStatusControls](../../../apps/web/src/components/ActionStatusControls.tsx#L64) zostawić dla otwartych puste koło, haczyk dla ukończonych. Dodać „Zmień status” do menu wiersza. Zachować szybkie ukończenie, Shift+Enter i „Cofnij”. Podpowiedź gestu pokazywać przy pierwszym użyciu. |
| 10. [Start](start390.png) i [szczegóły](action390.png) | Pod „Spisać stałe koszty” widnieje materiał o PostgreSQL jako „Do tego Działania”. W szczegółach ten sam materiał dopiero można powiązać. | [StartActionSource](../../../apps/web/src/components/StartActionSource.tsx#L35) pokazuje też jedyny materiał projektu. Dla takiej sugestii użyć „Z tego projektu” i przenieść ją niżej. Wyróżniać wyłącznie powiązania bezpośrednie. Poprawić również dobór danych demonstracyjnych. |
| 11. [Wiedza](knowledge390.png), [filtry](kfilter.png), [wyniki globalne](found.png) | Nawigacja mówi „Wiedza”, pole „Szukaj w Bibliotece”, a panel „Filtry Biblioteki”. Pole zajmuje miejsce globalnej lupy. | Użyć „Szukaj w wiedzy” i „Filtry wiedzy”. Zapewnić widoczną możliwość przełączenia zakresu na „Wszędzie”. Zachować lokalne wyszukiwanie jako domyślne na tej stronie. |
| 12. [Skrzynka na komputerze](deskinbox.png), [panel mobilny](triage.png), [menu wiersza](process.png) | „Uporządkuj”, „Przyporządkuj” i „Co chcesz z tym zrobić?” opisują pokrewne czynności. „Wykonane” i „Oznacz jako wykonane” mają ten sam skutek. | Nazwać operację na wielu wpisach „Uporządkuj wiele”, na jednym „Uporządkuj wpis”. W obu miejscach użyć „Oznacz jako wykonane”. Zachować kompaktowe ikony wiersza i widoczny wybór na komputerze. |

## P3 · spójność wizualna i język

| Obszar | Obserwacja i proponowana zmiana |
| --- | --- |
| 13. Listy na komputerze | [Projekty](projects1440.png) mają płaskie wiersze z linią kategorii, [Działania](desk.png) grupy wierszy w ramce, [Grupy](goals1440.png) osobne karty. Ujednolicić pozycję tytułu, metadanych i następnego kroku za pomocą WorkspaceList i wspólnych stylów wierszy. Zachować kolor kategorii i grupowanie terminami. |
| 14. Gęstość na telefonie | [Projekty](projects390.png) mieszczą pięć pozycji, a [Grupy](goals390.png) około trzech pełnych kart. W grupach połączyć typ i projekt w jednej linii, zostawić następny krok niżej. W projektach zamienić „1 Grupy działań” na „1 grupa” albo „Grupy 1”. Zera powiązań pokazywać, gdy pomagają wykryć brak. |
| 15. Szczegóły | [Grupa](goal390.png) powtarza „Finanse” w powrocie i pod tytułem, a wielokropek zajmuje osobny wiersz. [Działanie](fromlist.png) i [materiał](note390.png) mają czytelny pasek edycji. W grupie ustawić menu przy tytule wiersza, zachować jedną widoczną informację o projekcie. Przyjąć wspólny układ paska DetailSurface bez narzucania jednakowych sekcji. |
| 16. Dodawanie i edycja | [Nowe działanie](newaction.png) ma „Kiedy?” i szybkie opcje, [edycja](edit.png) tylko „Termin” z polem daty. Użyć w obu tego samego wyboru terminu. [Start](newstart.png) domyślnie ustawia dziś, lista brak terminu. Zachować widoczne zaznaczenie właściwe dla kontekstu. |
| 17. Pierwsze pole i zamykanie | Przy 390 px [notatka](newnote.png) od razu ustawia fokus w treści. [Projekt](newproject.png), [rutyna](newroutine.png), Działanie i [wpis](newinbox.png) ustawiają go na kontenerze. Wpis ma dodatkowo X i „Zamknij”. Dla krótkich formularzy tekstowych ustalić wspólny fokus i jeden sposób anulowania w stopce. Przed automatycznym otwieraniem klawiatury sprawdzić realny telefon. |
| 18. Rutyny | [Lista](routines390.png) używa „wt., 22 gru”, a [formularz](newroutine.png) pokazuje trzy daty ISO obok lokalnego pola daty. W [QuickAdd](../../../apps/web/src/components/QuickAdd.tsx#L393) użyć tego samego formatowania co w [RecurringActionForm](../../../apps/web/src/components/RecurringActionForm.tsx#L115). Dodać rok przy zmianie roku. |
| 19. Przegląd AI | Menu mówi „Przegląd AI”, [panel](ai390.png) „Podsumowanie AI”, [ustawienia](desksettings.png) „Przegląd z AI”. Przyjąć „Przegląd AI” dla funkcji, „Wynik przeglądu” dla odpowiedzi. Pozostawić „Podsumowanie tygodnia” osobno. |
| 20. Tydzień, plan i historia | [„Przejdź do zapisu”](review390.png) w [EN](engreview.png) to „Go to capture”, choć [przycisk](../../../apps/web/src/pages/ReviewPage.tsx#L346) przenosi do zamknięcia tygodnia. Zmienić na „Przejdź do zamknięcia tygodnia” / „Go to week wrap-up”. Na [planie](plan.png) zachować zakres dat i wybór tygodnia. W [pustej historii](past.png) użyć „Wróć do tygodnia”. |
| 21. Ustawienia i akcje globalne | Na [komputerze](desksettings.png) „Dodaj” jest daleko od paneli i wygląda jak funkcja ustawień. Na [telefonie](settings390.png) podobny problem dotyczy plusa. Ukryć akcję kontekstową w ustawieniach, pozostawić dostęp do szybkiego zapisu przez nawigację. |
| 22. Start | „Na dziś”, „Najważniejsze teraz”, „Następne” i „Przypięte” konkurują przy jednym zadaniu. Zostawić tytuł działania jako najsilniejszy element karty, stan przypięcia jako ikonę z dostępną nazwą, a „Następne” pokazać w kontekście grupy. [Start mobilny](start390.png). |

## Wzorce do zachowania

- [Szybki zapis](quick.png) jest samodzielnym ekranem z widoczną drogą do Skrzynki i Startu. Krótszy formularz w aplikacji ma sens przy dodawaniu bez wychodzenia z listy.
- [Archiwum](archive.png) jasno wyjaśnia pusty stan. W [Skrzynce](triage.png) widać oryginał podczas podejmowania decyzji. Oba rozwiązania warto przenosić do kolejnych widoków.
- [Logowanie](login.png), [rejestracja](signup.png), [odzyskiwanie dostępu](recovery.png) i [nieważny link](reset.png) zachowują ten sam układ i widoczne etykiety. Przy wygasłym linku można skrócić drogę przez bezpośrednią akcję „Poproś o nowy link”, jeśli odzyskiwanie jest włączone.
- Zachować wspólną paletę, wyraźny fokus i przyciski ikonowe z dostępnymi nazwami w powtarzalnych wierszach. Poprawki oprzeć na istniejących PageHeading, ActionFilterControl, Modal, AddMenu i EmptyState. W [dokumencie projektu](../design-system.md) nadal występuje siatka 4 px. Zaktualizować ją zgodnie z [AGENTS.md](../../../AGENTS.md) do 8 px dla odstępów.

## Zakres i ograniczenia

- Pomiary 18 widoków i stanów przy 320, 360, 390, 768, 1024 i 1440 px obejmowały Start, Działania, grupy, projekty, wiedzę, rutyny, Skrzynkę, tydzień, AI, ustawienia, szybki zapis, cztery widoki szczegółowe, nieznaną stronę, niedostępne działanie i brak historycznej sesji. Bez poziomego przepełnienia całego dokumentu w tej próbie. Wewnętrzne przepełnienia opisano wyżej.
- Osobno sprawdzono mobilne menu i wyszukiwanie, formularze, filtry, archiwum, plan, historię, ukończenie działania z komunikatem cofnięcia, Shift+Enter, symulację AI oraz widoki konta na fikcyjnej konfiguracji. Główny język PL. W EN próbka ustawień, działań i tygodnia.
- Zrzuty pełnych stron obejmują treść poniżej pierwszego ekranu. Stały dolny pasek może wypaść w połowie obrazu. Sam taki zrzut nie dowodzi trwałego zasłonięcia treści.
- Zakres nie obejmował danych użytkownika, rzeczywistych wysyłek i logowania, ważnego linku resetującego, zewnętrznego AI, pełnej historii, systemowych powiadomień, fizycznej klawiatury ekranowej, Safari, czytników ekranu ani pełnego audytu WCAG. Priorytety są oceną ekspercką bez badania z użytkownikami.
