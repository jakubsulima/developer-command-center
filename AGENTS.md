# Instrukcje dla agentów

## Praca w repozytorium

- Treść komunikatów commitów oraz tytuły i opisy pull requestów pisz po angielsku.
- Zasady produktu sprawdzaj w odpowiedniej sekcji [CONTEXT.md](CONTEXT.md).
  Plany w `docs/planning` mogą opisywać starsze wersje. Przy zmianie reguły zaktualizuj jej opis.
- W `apps/web/src` szukaj logiki w `domain`, zapisu w `data`, widoków w `pages`
  i wspólnych elementów w `components`. Eksport kontekstu AI jest w `packages/ai-context`,
  migracje i funkcje serwerowe w `supabase`.
- Przed testami sprawdź `node -v`. Projekt wymaga Node.js 24 i pnpm 10. Jeśli terminal wybiera Node 20, użyj `nvm use 24` w sesji z NVM.
- Z katalogu głównego uruchamiaj testy zmienionego obszaru, np. `pnpm test src/domain/actionGroups.test.ts`.
  Przy szerszych zmianach sprawdź [CI](.github/workflows/ci.yml) i uruchom odpowiednie kroki
  (`pnpm lint`, `pnpm typecheck`, `pnpm test:coverage`, `pnpm build`).
- Zmiany UI sprawdzaj na telefonie i desktopie, w wersji polskiej i angielskiej.
  Korzystaj z [systemu projektowego](docs/design/design-system.md) i [listy kontroli UI](design-qa.md).

## Odstępy w interfejsie

Stosuj siatkę 8 px w nowym i modyfikowanym kodzie interfejsu. Ustawiaj `margin`, `padding`, `gap` oraz odstępy pozycjonowania na 0 lub wielokrotność 8 px. Typowe wartości to 8, 16, 24 i 32 px.

Rozmiary tekstu i ikon, grubości obramowań, minimalne pola dotyku oraz marginesy bezpiecznego obszaru dobieraj według ich funkcji.

## Etykiety w interfejsie

Dodawaj widoczny tekst, gdy pomaga zrozumieć treść lub wykonać akcję. Przy powtarzalnych akcjach w wierszach list unikaj zbędnych napisów obok rozpoznawalnych ikon, np. „Podgląd”. Zachowuj dostępną nazwę przycisku ikonowego, a w menu nazywaj akcje wprost.

## Komponenty wielokrotnego użytku

Przed dodaniem elementu interfejsu sprawdź wspólne komponenty i istniejące wzorce w aplikacji. Korzystaj z nich wszędzie, gdzie pasują do potrzeb widoku. Gdy brakuje wariantu, w pierwszej kolejności użyj kompozycji lub rozszerz wspólny komponent, zachowując zachowanie dotychczasowych widoków. Wydzielaj nowy wspólny komponent, gdy ten sam wzorzec pojawia się w kilku miejscach.
