# Command — model produktu

Command pomaga wrócić do pracy nad Projektem, wybrać następne Działanie
i zachować powiązaną Wiedzę. Granicą danych jest Workspace. Klucze obce
i RLS chronią przed łączeniem rekordów różnych Workspace’ów.

## Projekty i grupy Działań

- **Projekt** to trwały kontekst pracy. Można go archiwizować. Ukończeniu
  podlegają zadania i Działania. Projekt łączy grupy, Działania i Wiedzę.
- Projekt ma **szablon** (w danych rodzaj). Domyślnie Standardowy otwiera Przegląd,
  Czytelnia, Nauka i Baza wiedzy otwierają Wiedzę. Kategorie opisują tematy
  i mogą sugerować wbudowany szablon przy tworzeniu. Ręczny wybór ma pierwszeństwo.
- Domyślna akcja dodaje Działanie w Standardowym, książkę w Czytelni, Materiał
  w Nauce i Notatkę w Bazie wiedzy. Na liście aktywnych Projektów można ją
  wykonać bezpośrednio, jeśli nie ma kolejnego Działania. Skrót uwzględnia
  ustawienia własnego szablonu i Projektu.
- Panel „Filtry” łączy kategorię i szablon. „Pokaż wyniki” stosuje oba wybory,
  a zamknięcie panelu je porzuca. Każdy aktywny filtr można usunąć z listy
  bez zmiany widoku, także w Archiwum i Koszu. Własny szablon
  jest oddzielny od bazowego. Nowy Projekt przejmuje filtr aktywnego szablonu
  przed sugestią kategorii. Wznowienie szkicu zachowuje jego wcześniejszy wybór.
- „Ustawienia projektu” → „Dostosuj układ” pozwala zmieniać kolejność i widoczność
  zakładek, główną akcję, skróty dodawania, bloki Przeglądu, obsługę książek,
  grupowanie i typ Wiedzy oraz filtr Działań. Czytelnia domyślnie obsługuje książki.
  Wyłączenie tej funkcji zachowuje status lektury. Akcję książki zastępuje Materiał.
- Projekt dziedziczy ustawienia szablonu poza indywidualnie zmienionymi polami.
  Przywrócenie ustawień usuwa wyjątki. „Zapisz jako szablon” tworzy niezależny
  układ w Workspace bez treści i bez zmiany przypisania. Archiwizacja szablonu
  blokuje nowe przypisania, zachowuje istniejące i jest odwracalna.
- Co najmniej jedna zakładka i jeden blok Przeglądu pozostają wybrane.
  Przy jednej zakładce znika pasek. Ukrycie nie zmienia danych ani dostępu.
  Link z poprawnym `view` otwiera również ukrytą sekcję do czasu powrotu do układu.
- Po linku pierwszeństwo ma widoczna zakładka z „Moich preferencji” urządzenia
  dla konta, Workspace i Projektu, potem start szablonu lub pierwsza widoczna
  zakładka po zmianie kolejności. Samo przełączenie nie zapisuje preferencji.
  Filtr Działań z linku ma pierwszeństwo przed zapamiętanym, następnie domyślnym.
  Na szerokim ekranie wybór wskazuje główną sekcję. Dotychczasowy pulpit
  bez dostosowań pokazuje Działania jako główną sekcję Przeglądu.
- **Grupa Działań** należy do jednego Projektu lub istnieje samodzielnie.
  Ma najwyżej jedno następne Działanie gotowe do pracy.
- **Kategoria** (domyślna w formularzu) to stały temat, np. wydajność.
  Nie ma terminu ani stanu ukończenia. Plan tygodnia i AI akceptują brak
  rezultatu, kryteriów i następnego kroku.
- **Zadanie nadrzędne** zamyka się jawnie. Rezultat i kryteria są opcjonalne.
  Szablon proponuje edytowalne pola i Działania. Użytkownik decyduje o aktywacji.
- Ukończenie ostatniego Działania nie zamyka grupy. **Aktualizacja postępu**
  na osi czasu grupy może wskazywać Działanie i Wiedzę.

## Działania i Rutyny

- **Działanie** to konkretny krok. Może należeć do jednej grupy, bezpośrednio
  do Projektu lub pozostać samodzielne. Przeniesienie między grupami tego
  samego Projektu zachowuje ID i historię oraz czyści poprzednie wskazanie „następne”.
- Działanie można zaplanować, zablokować, ukończyć, pominąć lub anulować
  bez timera. Na liście i w szczegółach przycisk ukończenia pozwala cofnąć zmianę.
  Przytrzymanie otwiera wybór statusu. Priorytet to `normal` (domyślny) lub `high`.
- **Na dziś** na Starcie obejmuje otwarte, niezablokowane Działania zaplanowane
  na dziś lub przypięte. Termin i przypięcie są niezależne. Licznik **Zaległe**
  odpowiada filtrowi listy, także dla blokad. Blokada nie jest gotowym krokiem.
- **Zmień termin** w menu Startu i Działań pozwala przenieść przypięty krok
  na później i odpiąć go jednym zapisem. „Pozostaw na Starcie” zachowuje
  pinezkę. Cofnięcie przywraca oba pola. Pełny edytor, wybór dzisiaj
  i usunięcie daty zachowują przypięcie.
- „Przypnij istniejące” wyszukuje dostępne Działania po tytule, grupie i Projekcie,
  także odziedziczonym z grupy. Pomija wielkość liter i polskie znaki.
  Wybór wyniku przypina od razu z możliwością cofnięcia. Wybrana wcześniej
  podpowiedź wymaga potwierdzenia.
- **Do sprawdzenia dzisiaj** pokazuje blokady z osiągniętą datą kontroli i aktywną
  Wiedzę z terminem powrotu do dziś włącznie, według strefy Workspace.
- **Kontynuuj** wznawia ostatnio otwarte Działanie w toku, niezależnie od
  „Ostatnio otwierane”. Urządzenie zapamiętuje ID i tryb skupienia dla konta
  i Workspace. Bez wyboru Start wskazuje jedyny krok w toku lub listę kilku.
  Skupienie zachowuje edycję i szkic Notatki roboczej. Wyjście wyłącza
  wznowienie w skupieniu. Samo wejście nie zmienia statusu.
- **Rutyna** przechowuje regułę, strefę czasową, checklistę i politykę zaległości.
  Każde wystąpienie jest niezależnym Działaniem. Para
  `(recurring_template_id, occurrence_date)` jest unikalna.
  Domyślnie `skip_missed` pomija zaległości, a `carry_one` tworzy najwyżej jedną.

## Wiedza

- Biblioteka obejmuje Notatki, Materiały, Decyzje, Rezultaty i Poszukiwania.
  Wpis może istnieć samodzielnie lub mieć wiele powiązań z Projektami,
  grupami, Działaniami, seriami i innymi wpisami.
- **Książka** to jeden Materiał w Workspace, ze wspólnym statusem czytania
  we wszystkich Projektach. Status jest niezależny od archiwizacji i powiązań.
- Relacja `source` prowadzi od Notatki do Materiału, np. książki. Potwierdzenie
  Decyzji to osobna relacja. Materiał przekazany do Działania lub grupy
  (`material`) można odłączyć w formularzu niezależnie od pozostałych powiązań.
- **Krótka Notatka** wymaga treści. Zachowaj podziały linii i usuń skrajne
  białe znaki. Brakujący tytuł wyznacz raz z pierwszej niepustej linii,
  normalizując odstępy i ograniczając długość do 100 punktów kodowych.
- „Połącz istniejący wpis” obejmuje pięć typów aktywnej Wiedzy. Można
  połączyć bezpośrednio wpis już widoczny przez grupę, Działanie, Rutynę
  lub Notatkę. Odłączenie usuwa tylko wybraną relację. Pozostałe źródła
  utrzymują widoczność wpisu. Każde ID liczy się raz w danym Projekcie.
- Filtruj przed paginacją. Projekt używa `projectKnowledgeIds` z jednym
  przejściem od Notatki do Materiału. Grupa obejmuje też wpisy powiązane przez Działanie.
- **Archiwum i Kosz** zmieniają widoczność odwracalnie, niezależnie od wyniku
  pracy. Wpisy aktywne, archiwalne i usunięte mają osobne widoki.

## Skrzynka i AI

- Globalne „Dodaj” domyślnie zapisuje tekst lub link w Skrzynce. W Projekcie
  lub grupie proponuje przypisane Działanie. Typ można zmienić przed zapisem.
- W szybkim zapisie Enter zapisuje i czyści pole, Shift+Enter dodaje wiersz,
  Escape zamyka okno. Wklejoną listę można rozdzielić lub zapisać w całości bez AI.
- „Do uporządkowania” grupuje wpisy według daty dodania. Na telefonie gest
  w prawo udostępnia „Uporządkuj wpis”, w lewo „Odrzuć”. Zachowaj obsługę bez gestów.
- „Odłożone” służy powrotom w późniejszym terminie, „Kiedyś / Może” pomysłom
  bez zobowiązania. „Oznacz jako wykonane” tworzy ukończone Działanie.
- Odłożony wpis wraca przy pierwszym odświeżeniu od 09:00 wybranego dnia
  w strefie Workspace. Można zmienić dzień powrotu i cofnąć zmianę.
- Historia zachowuje oryginalną treść i powiązania. Przywrócenie domyślnie
  zachowuje Działanie. Można je odłączyć bez usuwania jego historii.
- Podgląd linku pobiera metadane po synchronizacji, bez AI. Zachowaj URL
  i komentarz także przy błędzie. [Skróty iOS](docs/inbox-ios.md) ponawiają
  wysyłkę offline bez duplikatów i usuwają wpis z kolejki po potwierdzeniu.
- Użytkownik uruchamia analizę Skrzynki i przegląd AI. Podgląd zbiorczy
  i ręczne poprawki pozostają w przeglądarce. Oddzielaj propozycję od wykonania
  ([ADR 0006](docs/adr/0006-ai-approval-is-separate-from-execution.md)).

## Szkice i ponawianie zapisu

- Telefon i desktop stosują te same pola i reguły. Szkice są lokalne dla
  urządzenia, typu i kontekstu. Równoważne wejścia w grupie współdzielą szkic.
  Jego powiązania mają pierwszeństwo przed filtrem i pozostają widoczne.
- Zachowaj konfliktujące wersje do odzyskania. Starszy niewysłany szkic
  przenieś do właściwego zakresu bez zmiany typu otwieranego formularza.
  Nie przenoś prób o nieznanym wyniku ani potwierdzeń.
- Każdy typ ma własny klucz idempotencji. Powrót do szkicu zachowuje klucz.
  Przy migracji szkiców v2 nadaj nowe klucze tylko niewysłanym wersjom.
- Podczas zapisu zablokuj edycję i zamknięcie. Jednoznaczne odrzucenie pierwszej
  próby Działania lub Notatki pozwala poprawić dane i użyć nowego klucza.
  Po utracie odpowiedzi ponów tę samą treść z tym samym kluczem, również po
  wznowieniu. Odrzucenie ponowienia nie rozstrzyga wyniku wcześniejszej próby.
- Po sukcesie pozostań w miejscu pracy, umożliw otwarcie wyniku i usuń tylko
  właściwy szkic. Błąd sprzątania nie wymaga ponownego zapisu. Przy częściowym
  sukcesie Rutyny ponów wyłącznie przygotowanie wystąpień.

## Zgodność ze starszymi danymi

| Nazwa techniczna | Znaczenie |
| --- | --- |
| `Area`, `areas` | Dzisiejszy Projekt. Dawne rekordy Project i Learning Goal przenoszono do `goals` z zachowaniem ID. |
| `Goal`, `goalId`, `goals`, `/goals` | Grupa Działań. `groupType` / `group_type` przyjmuje `category` lub `task`. Brak pola w starszym zapisie oznacza `task`. |
| Focus Session, Context Checkpoint, Work Item, Commitment, Learning Goal, Learning Evidence, Review | Dane historyczne dostępne w eksporcie i do odczytu. Nowe przepływy ich nie tworzą. |

Przy zmianie zadania w kategorię sprawdź widoczność, aktywność, termin,
kryteria i historię wyników zgodnie z [ADR 0010](docs/adr/0010-action-groups.md).
Zachowaj istniejące dane i powiązania. Dawny słownik i przykłady można
odczytać przez `git show db0f4c4c69ad:CONTEXT.md`.
