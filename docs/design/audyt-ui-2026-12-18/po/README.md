# Kontrola po wdrożeniu zmian w kodzie

19 grudnia 2026 · [Audyt przed zmianami](../README.md)

## Co się zmieniło

| Punkty | Rezultat | Widoki |
| --- | --- | --- |
| 1–2 | Filtry w oknach zatwierdza się przyciskiem „Pokaż wyniki” lub przyciskiem z liczbą wyników. Anulowanie zachowuje ostatni wybór. Przy braku wyników w grupach można usunąć filtry. | [Grupy](filtersgoals.png), [Skrzynka](filtersinbox.png), [brak wyników](chosengoals.png) |
| 3 | Przyciski zgody AI na telefonie mają osobne wiersze. | [320 px](consent320.png), [390 px](consent390.png), [EN](consentEn320.png) |
| 4–7 | Na małym ekranie Archiwum ma ikonę z dostępną nazwą, na tablecie widnieje „Tydzień”. Ekrany dostępne przez „Więcej” podają nazwę. Szczegóły działania oddzielają powrót od powiązań. | [Działania](end-actions320.png), [tablet](end-review1024.png), [szczegóły](end-action390.png) |
| 8–10 | Projekt ma jeden przycisk dodawania i osobne zarządzanie. Otwarte działanie ma puste koło. Zmiana statusu jest też w menu. Sugestie projektu mają odrębną etykietę. W nowym demo usunięto błędne powiązanie PostgreSQL z budżetem. | [Projekt](end-project390.png), [dodawanie](addmenu390.png), [status](options390.png) |
| 11–12 | Lokalna wyszukiwarka Wiedzy ma obok dostęp do wyszukiwania globalnego. Skrzynka odróżnia jedną pozycję od wielu. | [Telefon](global390.png), [komputer](global1440.png), [Skrzynka](end-inbox390.png) |
| 13–15 | Grupy korzystają ze wspólnych stylów listy. Na telefonie typ i projekt są razem. Projekt ma etykiety przed liczbami. W grupie menu działania znajduje się przy tytule. | [Komputer](end-goals1440.png), [telefon](end-goals390.png), [Projekty](end-projects390.png), [grupa](end-goal390.png) |
| 16–18 | Ten sam wybór daty w tworzeniu i edycji, fokus w polu tekstowym przy otwieraniu krótkich formularzy, jedna droga zamknięcia w nagłówku szybkiego wpisu. Podgląd rutyny uwzględnia zmianę roku. | [Termin](tomorrow390.png), [rutyna](routine390.png) |
| 19–22 | Ujednolicono nazwy AI i przejście do zamknięcia tygodnia, usunięto dodawanie z ustawień. Na Starcie uproszczono oznaczenia następnego i przypiętego działania. | [Tydzień](end-review320.png), [Ustawienia](end-settings390.png), [Start](end-start390.png) |

Z nieważnego linku resetującego hasło można przejść do formularza prośby o nowy link. Samo przejście nie wysyła wiadomości.

## Weryfikacja

Chromium na danych demonstracyjnych. Sprawdzono szerokości 320, 360, 390, 768, 1024, 1199, 1200 i 1440 px. Dla trzech najmniejszych użyto emulacji dotyku. Objęto 19 widoków i stanów, w tym Archiwum i trzy stany błędu opisane w audycie. W 152 kombinacjach nie wykryto błędów JavaScript ani poziomego przepełnienia dokumentu. Pomiar widocznych przycisków, linków, nagłówków h1 i h2, etykiet summary i mobilnej marki nie wykazał przekroczeń szerokości większych niż 3 px.

Oddzielnie sprawdzono Escape i zatwierdzenie filtrów w czterech modułach, zapis terminu „Jutro” i odczyt po odświeżeniu na telefonie i komputerze, wybór formularza z menu projektu, otwieranie zmiany statusu i wyszukiwanie globalne. W zgodzie AI przy 320, 360, 390, 430, 768 i 1440 px zawartość głównego przycisku mieściła się w jego szerokości. W EN sprawdzono wybrane widoki i zgodę.

Testy odbyły się lokalnie. Dane istniejących użytkowników i zapisanych wcześniej przestrzeni demo pozostały bez zmian. Nie sprawdzano fizycznego telefonu, Safari, czytników ekranu, wysyłki wiadomości ani zewnętrznej usługi AI.

Przeszło 959 testów w 96 plikach oraz pnpm typecheck, pnpm lint, kompilacja produkcyjna dla demo i git diff --check. Środowisko testowe jsdom wypisywało ostrzeżenia o braku implementacji window.scrollTo. Układ sprawdzono również w Chromium.
