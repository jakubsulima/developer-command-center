# Szybki zapis w Skrzynce z iPhone’a

Ta konfiguracja wymaga konta w Command i wdrożonej funkcji `shortcut-capture`. Tryb demo przechowuje wpisy w przeglądarce. Poniższe kroki opisują ręczne zbudowanie skrótów na urządzeniu. Nie instalują automatycznie skrótów.

## Połączenie

W Command otwórz **Ustawienia → Szybki zapis → Skróty iOS**. Wygeneruj klucz i skopiuj go do nagłówka w skrócie wysyłającym. Jeden klucz obsługuje oba skróty w tej przestrzeni. Ponowne wygenerowanie lub unieważnienie klucza wyłącza poprzedni. Nie udostępniaj skonfigurowanego skrótu. Nigdy nie wstawiaj do niego klucza administratora Supabase.

## Kolejka na urządzeniu

Utwórz w Plikach lokalny folder **Na moim iPhonie → Command → Kolejka**. Używaj osobnego folderu dla każdej przestrzeni. Utwórz pomocniczy skrót **Wyślij do Command** przyjmujący tekst.

1. Jeżeli otrzymał treść, zapisz ją w folderze jako nowy plik tekstowy. W nazwie użyj formatu daty i czasu `yyyyMMddHHmmssSSS`, myślnika, ośmiocyfrowej liczby losowej i rozszerzenia `.txt`. Zachowaj oryginalną treść oraz podziały wierszy. Dopiero po zapisie rozpocznij wysyłkę.
2. Pobierz zawartość folderu i [powtórz czynności dla każdego pliku](https://support.apple.com/guide/shortcuts/use-repeat-actions-apdc11deb2c1/ios). Odczytaj nazwę pliku jako stały identyfikator oraz tekst jako treść. Nie zmieniaj nazwy przy ponawianiu.
3. Dodaj [Pobierz zawartość URL](https://support.apple.com/pl-pl/guide/shortcuts/apd58d46713f/ios). Użyj adresu API z ustawień, metody POST i nagłówka `X-Capture-Key`. Wybierz JSON i dodaj pola tekstowe `id` z nazwą pliku oraz `content` z jego zawartością. Nie wstawiaj klucza do adresu ani pliku.
4. Usuń z kolejki wyłącznie bieżący plik, gdy odpowiedź zawiera `saved` równe `true` i to samo `id`. W razie braku internetu skrót może zakończyć się błędem. Plik zostanie do następnego uruchomienia. Skrót można też uruchomić bez danych, aby ponowić wysyłkę.
5. Przetestuj na krótkiej myśli w trybie samolotowym. Sprawdź, czy plik istnieje. Po odzyskaniu połączenia uruchom skrót ponownie. W Skrzynce powinien pojawić się pojedynczy wpis.

## Dwa skróty w menu udostępniania

W obu skrótach włącz [pokazywanie w arkuszu udostępniania](https://support.apple.com/pl-pl/guide/shortcuts/apd163eb9f95/ios) dla adresów URL i tekstu.

- **Dodaj do Inboxa** przekazuje udostępnioną treść do „Wyślij do Command”. Gdy uruchomisz go bez danych, pokaż wybór między wpisaniem tekstu i dyktowaniem. Przekaż wynik tej czynności do tego samego skrótu.
- **Dodaj z komentarzem** pyta o komentarz. W czynności „Tekst” wstaw udostępniony URL w pierwszej linii, a komentarz w drugiej. Przekaż całość do „Wyślij do Command”.

Wysłanie wpisu nie uruchamia AI. Treść jednego wpisu może mieć do 16 000 znaków. Po zmianie konta lub przestrzeni sprawdź, czy kolejka poprzedniej przestrzeni jest pusta, zanim użyjesz nowego klucza.
