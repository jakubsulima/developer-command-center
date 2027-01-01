# Ponowna kontrola kart szczegółów

[Plan i galeria](README.md) · [Pierwszy odbiór i pomiary](wdrozenie.md)

Porównano 22 punkty planu z aplikacją webową. Kolumna po prawej rozróżnia kontrolę kodu, testy automatyczne oraz próby w przeglądarce. Odbiór na urządzeniach i serwerze pozostaje częściowy. Wszystkie zapisy testowe wykonano na danych lokalnych.

## Etapy 0–4

W etapie 0 wykorzystano istniejące dane demo i lokalne scenariusze Vitest. Etap 1 obejmuje W1–W2, A1–A2 i K2. Etap 2 obejmuje G1, K4, K7 i A3. Etap 3 obejmuje N1–N3 i G3. Pozostałe zmiany treści i obsługi należą do etapu 4.

| Punkt | Stan po poprawkach | Jak sprawdzono |
| --- | --- | --- |
| A1 | Wspólna reguła dla ukończenia, rozwiązania blokady i wznowienia. Karta pokazuje datę ukończenia, jeśli jest dostępna, oraz informację o braku wyniku. | Testy actionPresentation, NavigationExperience i ActionsPage. Ukończenie i cofnięcie w demo. |
| A2 | Wyszukiwanie i opis rozróżniają pozycje o tym samym tytule. Przed zapisem można sprawdzić wybór, rolę i anulować. | Test selektora rozróżnia identyfikatory. W demo sprawdzono zapis i odświeżenie na 360 px. |
| A3 | Ścieżka zawiera rodziców. Ustawienia serii i zmiana pojedynczego wystąpienia mają odrębne opisy. Data wystąpienia pozostaje dostępna po przesunięciu. | Kontrola ActionDetailPage, ActionSignals i formularza serii. Jeden H1 na karcie w demo. |
| G1 | Nagłówek zawiera typ, stan, termin i wyróżnioną wysoką ważność zadania. Kategoria pomija pola zadania. | NavigationExperience sprawdza liczniki dla 0, 1, 2, 5, 12, 22 i 30 otwartych przy jednym ukończonym. |
| G2 | Plus ustawia fokus w krótkim formularzu. Pełny edytor korzysta z tego samego zapisanego szkicu. Duże grupy mają skróty. Historia i postęp są opisane osobno. | Kontrola InlineGoalAction i GoalDetailPage. Pomiar fokusu w demo. Test 30 działań sprawdza licznik, bez pomiaru przewijania. |
| G3 | Link projektu uwzględnia ścieżkę i powrót. Edycja grupy jest jawna także dla kategorii. | Kontrola warunków w GoalDetailPage i stylów responsywnych. |
| PR1 | W obu układach widać „Następne działanie”, powód wyboru i liczniki. Rekomendacja pochodzi z otwartych działań. | Testy DesktopWorkspace, kontrola projektu Finanse w demo. |
| PR2 | Wspólne skróty Wiedzy, liczebność większych list, dodawanie w kontekście zakładki i powrót do zapisanego widoku. | Testy powrotów NavigationExperience, zmiana szerokości w projekcie w demo. |
| K1 | Zachowano oryginalne tytuły i treść. Dane nie wskazują pochodzenia tytułu, więc usuwany jest powtórzony skrót na liście. | Test knowledgeNote obejmuje skrócony oraz własny tytuł i pełną treść. |
| K2 | Rozwinięcie zastępuje fragment oryginałem. Zwinięcie przywraca widok przy przycisku. | KnowledgeDetailPage sprawdza 520, 600, 601 znaków i 8 oraz 9 wierszy. |
| K3 | Stan książki, pozycja i termin powrotu są przy nagłówku. Notatki i tworzenie grupy pozostają dostępne według uprawnień. | Kontrola komponentu KnowledgeReadingProgress, testy materiałów i książek. |
| K4 | Rezultat wskazuje działanie według roli. Brak źródła ma osobny komunikat. | Test źródła rezultatu w KnowledgeDetailPage. |
| K5 | Potwierdzenia decyzji wyjaśniają różnicę względem kontekstu. Obsługiwane są ładowanie, brak i błąd. | Kontrola sekcji dowodów i obsługi relacji w KnowledgeDetailPage. |
| K6 | Poszukiwanie ma oznaczenie historyczne i edycję. Nowe wpisy nie oferują tego typu. | Kontrola formularza, testy zmiany rodzaju i odłączenia przy zapisie. Nie wykonano pełnej ręcznej konwersji wpisu historycznego. |
| K7 | Źródło lub projekt oraz termin powrotu są nad treścią. Długi tekst ma skrót do relacji. Tworzenie działania dostaje kontekst. | Kontrola wyboru kontekstu i testy przejść między obiektami. |
| R1 | Wiersz wyjaśnia kroki i wskazuje najbliższe dostępne otwarte wystąpienie według rzeczywistego terminu. Wstrzymane serie nie mają takiego linku. | Test przesuniętego wystąpienia z wcześniejszym ukończonym. W demo sprawdzono serię bez wygenerowanego działania. |
| S1 | Długi oryginał można rozwinąć. Pozostawiono link, trzy ścieżki decyzji i wynik przetworzenia. Dodatkowe akcje układają się pionowo. | Kontrola InboxPage i stylów. W demo sprawdzono krótki wpis przy 360 px. |
| N1 | Tytuł jest odnośnikiem, podgląd ma przycisk z nazwą obiektu. Szybkie ukończenie nadal wymaga jednego kliknięcia w wierszu. | Testy wierszy i sprawdzenie obu kontrolek działania przy 1440 px. |
| N2 | Wstecz zamyka podgląd. Esc i zamknięcie przyciskiem respektują wejście bez historii. Po usunięciu wiersza z filtra adres przestaje wskazywać podgląd. | DesktopWorkspace testuje Wstecz na obu listach. ActionsPage sprawdza ukończenie i cofnięcie. W demo sprawdzono zmianę 1440 → 360 z otwartym panelem. |
| N3 | Powroty używają kontekstu i adresów zastępczych. Historia sesji zachowuje tryb odczytu. | NavigationExperience i App.regression obejmują starsze adresy oraz historię. |
| W1 | Nieaktywne projekty, grupy i wpisy mają ograniczone operacje i opis przywrócenia. Checklista nieaktywnej grupy jest zablokowana. | Testy przywracania projektu z Archiwum i Kosza, odczytu historii i blokady kroków. Wyjątki opisano poniżej. |
| W2 | StoreProvider obsługuje start i awarię przestrzeni przed renderowaniem kart. Pozostawiono osobne błędy sekcji i ponowienia oraz ochronę szkiców. | Kontrola app/store.tsx i testy błędów zapisu. Brak próby awarii na zdalnym serwerze. |

## Reguły danych

Archiwalny materiał może być źródłem nowej notatki. Zapis tworzy osobny obiekt i pozostawia materiał bez zmian. Kosz wyklucza tę operację. Dla działań repozytorium odrzuca przywrócenie rekordu lub kontekstu w Koszu. Nie dodano takiego uprawnienia. Przywrócenie z Archiwum usuwa miniony termin. Przy nieaktywnym rodzicu działanie pozostaje ukryte. W projekcie nieaktywnym kontrolki zmiany stanu są zablokowane. W historii samodzielnie zarchiwizowanego działania pozostaje odczyt bez przełącznika.

## Etap 5 · odbiór

W ponownej próbie na danych demo otwarto podgląd, sprawdzono fokus nagłówka i powrót przyciskiem Wstecz, zwężono otwarty panel do okna mobilnego i otwarto pełną kartę. Dokument nie był szerszy od ekranu przy 360, 390, 767, 768, 1023, 1024, 1280, 1439 i 1440 px. Dotyczy to sprawdzonej karty działania. Zakres wcześniejszych prób PL/EN i pomiarów kontrastu opisuje pierwszy raport.

Pozostaje weryfikacja na fizycznym telefonie z klawiaturą ekranową, z czytnikiem ekranu, przy powiększeniu 200%, na testowym Supabase z opóźnieniami i awariami oraz pełna kombinacja przypadków skrajnych, w tym 50 relacji. W ustawieniach demo nie znaleziono przełącznika drugiego motywu. Nie potwierdzono pełnej zgodności dostępnościowej.

### Wynik końcowy

W katalogu `apps/web` wykonano `pnpm exec vitest run --pool=threads --maxWorkers=2 --testTimeout=20000`. W jednym przebiegu przeszło **987 z 987 testów w 96 plikach**. Wcześniejsze błędy dotyczące historii projektu, blokady kontrolek i danych testu Wstecz zostały usunięte. Środowisko testowe zgłasza brak implementacji `window.scrollTo`, więc sam wynik Vitest nie potwierdza położenia widoku po przewinięciu.

Pomyślnie zakończyły się też `pnpm build` (w tym kompilacja TypeScript), `pnpm lint` oraz `git diff --check`.
