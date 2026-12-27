# Audyt projektu i plan napraw: single player, multiplayer i UI

Data przeglądu: 25.12.2026. Dokument opisuje zastany kod; nie oznacza wdrożenia opisanych napraw.

## 1. Wniosek

Projekt ma zaimplementowane elementy kont, czatu, profilu i lokalnej rozgrywki, ale multiplayer nie jest połączony od UI do serwera. Samo zastąpienie jednego wywołania klienta nie wystarczy: trzeba naprawić symulację serwera, uzgodnić format danych i zarządzanie sesją. Solo wymaga dokończenia warunków zakończenia gry. Uruchomienie całego zestawu kontenerów blokuje obecnie niepoprawny Compose.

Priorytety:

- **P0** — blokuje uruchomienie lub podstawową rozgrywkę.
- **P1** — konieczne dla stabilnego przełączania trybów, reconnectu i wyników.
- **P2** — uzupełnienia produktu, utrzymania i przygotowania do wdrożenia.

Nie można zagwarantować braku wszystkich błędów na podstawie przeglądu. Poniżej są konkretne ustalenia, instrukcje zmian i kryteria odbioru.

## 2. Zakres i wykonane kontrole

Przejrzano frontend Next.js/React, sceny i obiekty Phaser, interfejsy sieciowe, lobby i odzyskiwanie sesji, serwer Colyseus, API kont/profilu/avatarów/czatu, schemat i migracje bazy, Dockerfile, Compose, Nginx, skrypty startowe, testy i dokumentację. Pliki `.diff` i wcześniejsza instrukcja wdrożenia nie są dowodem działania aktualnego kodu. Nie analizowano kodu zależności jako całego osobnego projektu ani zawartości prywatnych danych bazy.

| Kontrola | Wynik |
| --- | --- |
| `cd next.js && ./node_modules/.bin/tsc --noEmit --incremental false` | OK |
| `cd next.js && npm run lint` | 3 błędy, 7 ostrzeżeń |
| `cd next.js && npm run build` | Nie ukończono: brak połączenia z Google Fonts, nie udało się pobrać Geist i Geist Mono z `next/font/google` |
| `cd multiplayer-server && ./node_modules/.bin/tsc -p tsconfig.build.json --noEmit` | OK dla kodu produkcyjnego |
| `cd multiplayer-server && ./node_modules/.bin/tsc -p tsconfig.json --noEmit` | Błąd TS2307: nieistniejący `MyRoomState.js` w teście |
| `cd multiplayer-server && npm test` | 0 przechodzących, 2 błędy hooków; środowisko zabrania otwarcia `0.0.0.0:2568` (`EPERM`), potem timeout i `shutdown` niezainicjalizowanego serwera |
| `docker compose config --quiet` | Błąd YAML: drugi klucz `colyseus` w `services` |

Testy runtime serwera wymagają ponowienia w środowisku pozwalającym otwierać porty. Niezależnie od ograniczenia środowiska ich kod jest nieaktualny. Build wymaga ponowienia z dostępnymi fontami; po usunięciu tej blokady mogą ujawnić się dalsze problemy. Nie potwierdzono sesji dwóch przeglądarek, OAuth z Google, migracji na działającej bazie ani działania kontenerów. Sekretów z `.env` nie umieszczono w raporcie.

## 3. P0 — usunąć blokady

### P0-01. Naprawić Compose

**Miejsce:** `compose.yml:130` i `compose.yml:142`.

Usługa `colyseus` jest zdefiniowana dwukrotnie. Parser Compose odrzuca cały plik, więc nie da się wiarygodnie rozpocząć uruchamiania stosu.

**Instrukcja:** zostawić jedną definicję usługi. Następnie wykonać `docker compose config --quiet`, zbudować obrazy i sprawdzić logi Next.js, Nginx, Colyseus i PostgreSQL. Do walidacji nie używać wypisywania rozwiniętej konfiguracji z sekretami.

**Odbiór:** walidacja kończy się kodem 0; `/game` otwiera się przez HTTPS, a żądania matchmakingu i WebSocket trafiają przez `/colyseus/` do serwera.

### P0-02. Zastąpić atrapę rzeczywistym klientem lobby

**Miejsce:** `next.js/src/game/lobby-client.ts:55`, `next.js/src/app/game/page.tsx:39` i przekazanie `client` do `GameLobby`.

Każda metoda `unavailableLobbyClient` rzuca błąd. Utworzenie pokoju, dołączenie kodem i reconnect nie mogą się udać. `network.ts` zawiera `joinGame()`, ale UI go nie używa; ponadto `joinOrCreate` nie realizuje osobnych operacji Create/Join by code.

**Instrukcja:** dodać np. `next.js/src/game/net/ColyseusLobbyClient.ts`, który implementuje `LobbyClient` i jest używany w stronie gry:

1. Tworzyć klienta SDK w przeglądarce z adresem bieżącego originu i prefiksem `/colyseus/`.
2. `createRoom(name)` tworzy pokój `invaders` z poprawną opcją `players` oraz nazwą gracza.
3. `joinRoom(name, code)` dołącza do konkretnego pokoju. Najprostszy kod to `roomId`; krótkie kody wymagają osobnego mapowania na serwerze. Nie zamieniać arbitralnie wielkości liter identyfikatora SDK.
4. `reconnect(token)` używa mechanizmu reconnect SDK; wygasłą rezerwację odróżnia od chwilowej awarii sieci.
5. Zwracać `LobbySession` obejmującą subskrypcje, stabilny snapshot, identyfikator gracza, token i idempotentne opuszczenie pokoju.
6. Usunąć rozbieżną ścieżkę `joinGame()` albo wykorzystać jej wspólną fabrykę klienta. Parametr `?players=` nie powinien niezależnie sterować regułami poza UI.

W pierwszej wersji przyjąć **2 graczy**, zgodnie z obecnym interfejsem. Obsługę 3 graczy dodać dopiero razem ze zmianą wszystkich typów, statusów i ekranu wyników.

**Odbiór:** gracz A otrzymuje kod; B dołącza tym kodem; pełny/nieistniejący pokój daje czytelny błąd; nie powstaje drugi, przypadkowy pokój.

### P0-03. Dostarczyć połączenie do sceny multiplayer

**Miejsce:** `next.js/src/components/Game.tsx:73`, `next.js/src/game/scenes/MultiplayerScene.ts:24`, `next.js/src/game/net/types.ts`.

`Game` zapisuje prawdziwą sesję jako `registry["room"]`, natomiast scena pobiera `registry["connection"]`. Ta druga wartość powstaje wyłącznie dla `FakeConnection`. Po podłączeniu lobby rzeczywista scena nadal wywoła metody na `undefined`.

**Instrukcja:** dodać adapter np. `ColyseusConnection.ts`, implementujący `Connection` nad **tym samym** pokojem SDK, którego używa lobby. Rozszerzyć kontrakt sesji lub przekazywać oba adaptery z jednej fabryki. `Game` ma zawsze przekazać poprawne `connection` przed uruchomieniem sceny multiplayer. Brak połączenia ma wyświetlać błąd i powrót do lobby zamiast pustego canvasu lub wyjątku. Nie tworzyć drugiego połączenia dla samego renderera.

### P0-04. Ujednolicić kontrakt sieciowy

**Miejsce:** `next.js/src/game/net/types.ts`, `next.js/src/game/lobby-client.ts`, `multiplayer-server/src/rooms/schema/InvadersState.ts`, `InvadersRoom.ts`.

| Element | Obecny frontend | Obecny serwer | Wymagana zmiana |
| --- | --- | --- | --- |
| Strzał gracza | `fire` | `shoot` | Jeden format lub jawne mapowanie w adapterze |
| Przeciwnicy | tablica `invaders` z `id` | mapa `enemies` | Konwersja mapy z zachowaniem identyfikatorów |
| Pociski | tablica `bullets` | mapa `shots`, pole `enemy` | Konwersja; zachować rozróżnienie pocisków gracza i wroga |
| Pozycja gracza | snapshot ma tylko `x`; scena rysuje na `y=570` | gracz ma `x`, `y=550` | Przekazywać i renderować serwerowe `y` |
| Faza gry | `waiting/playing/finished` | `waiting/playing/won/lost/abandoned` | Jeden kontrakt faz i przyczyny zakończenia |
| Faza lobby | `waiting/ready/finished` | brak `ready` | Jawne przełożenie serwerowego stanu na uruchomienie gry |
| Wynik | `winner`, osobno `winnerId` i dokładnie 2 wyniki | brak zwycięzcy i utrwalonego wyniku | Jeden format wyniku, także remis/anulowanie |
| Nazwa gracza | `LobbyPlayer.name` | brak nazwy w schemacie | Walidacja po stronie serwera i synchronizacja nazwy |

**Instrukcja:** wydzielić współdzielone typy/protokół lub jeden adapter normalizujący wszystkie powyższe pola. Nie używać rzutowań `as Connection` jako zamiennika implementacji. Dla lobby używanego przez `useSyncExternalStore` przechowywać snapshot w pamięci: ten sam obiekt do czasu zmiany, nowy obiekt dopiero po zmianie; zwalniać listenerów przez funkcję z `subscribe()`.

Po reconnect do trwającej gry kierować od razu do gry, a po reconnect do zakończonej — do wyniku. Nie polegać wyłącznie na przejściowej fazie `ready`, którą klient może ominąć.

### P0-05. Naprawić symulację pocisków i zakończenia na serwerze

**Miejsce:** `multiplayer-server/src/rooms/InvadersRoom.ts:130–210`.

Potwierdzone problemy:

- `spawnShot()` zapisuje pozycję, ale `tick()` nigdy nie aktualizuje `shot.y`. Pociski pozostają w miejscu i ich liczba może rosnąć przez cały mecz.
- Pętla kolizji, usuwanie pocisków i warunki końca są zagnieżdżone wewnątrz warunku losowego strzału przeciwnika. Zamiast działać w każdym ticku, uruchamiają się przy strzale wroga.
- Jeśli lista przeciwników będzie pusta przed wejściem w ten warunek, sprawdzenie zwycięstwa nie zostanie wykonane.

**Instrukcja:** uporządkować tick w kolejności:

1. Sprawdzenie fazy i pauzy po rozłączeniu.
2. Ruch graczy i ich strzały z cooldownem.
3. Ruch przeciwników.
4. Opcjonalne utworzenie strzału wroga po upływie timera.
5. Ruch **wszystkich** pocisków z prędkością i `dt`, np. gracza `-400 px/s`, wroga `+200 px/s`.
6. Usuwanie pocisków poza planszą i kolizje w każdym ticku.
7. Jednorazowe zakończenie rundy: brak przeciwników / brak żywych graczy / osiągnięcie dolnej granicy.

Po usunięciu trafionego pocisku nie obsługiwać go drugi raz. Dla końca korzystać z aktualnego stanu po kolizjach. Wprowadzić limit liczby aktywnych pocisków i wspólne wymiary/prędkości, aby renderer odpowiadał hitboxom serwera. Funkcja `finishMatch(reason)` ma być idempotentna.

**Odbiór:** pocisk porusza się w prawidłowym kierunku, trafienie nalicza dokładnie 10 punktów, odejmuje najwyżej jedno życie i usuwa pocisk; ostatni przeciwnik kończy mecz niezależnie od timera jego strzału.

### P0-06. Wysyłać trzymane klawisze regularnie

**Miejsce:** `MultiplayerScene.ts:52–61`, `InvadersRoom.ts:139–140`.

Scena wysyła input tylko, gdy zmienił się JSON klawiszy. Serwer po 250 ms bez wiadomości traktuje input jako pusty. Przytrzymana strzałka przestanie działać po około ćwierć sekundy; ciągły strzał również się zatrzyma.

**Instrukcja:** wysyłać input natychmiast po zmianie oraz heartbeat sterowania np. co 50–100 ms podczas aktywnej rozgrywki. Zachować serwerowe wygaszanie inputu. Na `blur`, ukrycie karty, otwarcie czatu, pauzę i zakończenie wysłać stan pusty; wyczyścić lokalne klawisze. Po wznowieniu zresetować deduplikację i wysłać bieżący stan.

**Odbiór:** 3 sekundy trzymania klawisza dają płynny ruch, puszczenie zatrzymuje gracza; utrata fokusu nie powoduje samoczynnego ruchu lub strzałów.

### P0-07. Dokończyć solo

**Miejsce:** `GameScene.ts:146` i `GameScene.ts:161–163`, `GameOverScene.ts`.

Po zniszczeniu ostatniego przeciwnika `update()` tylko wraca — brak wygranej. Po zejściu przeciwników na poziom gracza pozostaje `TODO`, więc nie ma przegranej z tego powodu.

**Instrukcja:** dodać jedną funkcję końca solo z wynikiem i powodem (`won`, `no_lives`, `invasion`). Ma zabezpieczać przed powtórnym zakończeniem, zatrzymać input/timery/kolizje i przekazać wynik do sceny wyniku lub Reacta. Ekran powinien pozwalać na restart solo oraz powrót do wyboru trybu. W `loseLife()` i `update()` uwzględnić `isGameOver`, żeby kilka kolizji w tej samej klatce nie powtarzało przejścia.

`GameOverScene.preload()` ładuje `game-over.png`, którego nie ma w `public/assets`, a następnie go nie używa. Usunąć ładowanie albo dodać faktycznie potrzebny plik. Sprawdzać istnienie animacji przed `anims.create`, ponieważ menedżer animacji przeżywa restart sceny.

## 4. P1 — poprawne sesje, lobby i przełączanie trybów

### P1-01. Ustalić zasady multiplayer i rezultat

Serwer prowadzi wspólną planszę z indywidualnymi punktami i wspólnym `won/lost`, a `MultiplayerResult.tsx` zakłada pojedynczego zwycięzcę. To nie jest ta sama reguła gry.

**Instrukcja:** przed implementacją wyniku zapisać jedną zasadę. Spójny punkt wyjścia to wspólna walka z rankingiem punktów po zakończeniu: wynik zespołu (`won/lost`), wyniki uczestników i opcjonalny zwycięzca punktowy. Remis musi mieć osobny komunikat. Jeśli gra ma być wyłącznie kooperacyjna, usunąć wymuszenie `You won/You lost` dla każdego uczestnika.

Wynik serwerowy powinien zawierać `matchId`, powód końca, uczestników z nazwą i wynikiem, rezultat zespołu, ewentualnego zwycięzcę/remis. Zachować wynik po wyjściu gracza: obecne `onLeave()` usuwa jego stan, więc nie nadaje się jako źródło końcowej tabeli. Wynik oblicza serwer; UI go prezentuje.

### P1-02. Naprawić liczbę i pozycje graczy

**Miejsce:** `InvadersRoom.ts:38–42`, `InvadersRoom.ts:71–78`, `InvadersState.ts:25`.

`options.players` ustawia `maxClients`, lecz nie ustawia `state.targetPlayers`, który zawsze wynosi 2. Pokój zamówiony dla 3 osób rozpocznie grę i zablokuje wejście po dwóch. Tablice `positions` i `occupied` są nieużywane. Po opuszczeniu lobby przez pierwszego gracza nowy uczestnik może dostać tę samą pozycję `540` co pozostający gracz.

**Instrukcja:** dla MVP walidować wyłącznie 2 graczy na serwerze i usunąć wybór 3 z klienta. Jeśli 3 pozostaje wymaganiem, ustawiać `targetPlayers` z opcji i zmienić typ wyniku z dwuelementowej krotki na listę oraz UI `/2`. Pozycje przydzielać według wolnego slotu, nie samej liczby obecnych graczy. Walidować nazwę również na serwerze; HTML `maxLength` nie stanowi walidacji protokołu.

### P1-03. Jeden właściciel sesji i jedno źródło stanu UI

**Miejsce:** `app/game/page.tsx`, `GameLobby.tsx`, `Game.tsx`, `MultiplayerScene.ts`.

Obecnie lobby trzyma sesję lokalnie, strona ma osobne `roomSession` i `recoveredSession`, a scena zamyka połączenie przy `shutdown`. `Game` również wywołuje `conn.close()`. Po dodaniu prawdziwego adaptera może to zamknąć pokój np. przy przejściu z canvasu do ekranu wyników lub podczas cyklu efektów React Strict Mode.

**Instrukcja:** dodać kontroler/hook np. `useGameSession.ts` oparty na reducerze. Strona/kontroler posiada pokój od utworzenia aż do świadomego opuszczenia; lobby i Phaser tylko z niego korzystają. Rozróżnić usunięcie renderera i listenerów od opuszczenia pokoju. `close/leave/dispose` muszą mieć jednoznaczne, idempotentne znaczenie.

Proponowane stany UI i przejścia:

| Stan | Zdarzenie | Następny stan i czynność |
| --- | --- | --- |
| `modes` | wybór solo | `soloPlaying`; jedna instancja Phaser |
| `soloPlaying` | koniec | `soloResult`; zatrzymana symulacja |
| `soloPlaying/soloResult` | wybór trybu | `modes`; zniszczenie Phaser |
| `modes` | multiplayer | `lobbyIdle` |
| `lobbyIdle` | create/join | `connecting`; blokada powtórnego żądania |
| `connecting` | sukces/błąd | `lobbyWaiting` albo `lobbyIdle` z błędem |
| `lobbyWaiting` | start potwierdzony przez serwer | `multiplayerPlaying` |
| `multiplayerPlaying` | utrata sieci | `reconnecting`; pusty input, informacja o pauzie |
| `reconnecting` | odzyskanie | stan zgodny z aktualną fazą serwera |
| `reconnecting` | wygaśnięcie | `disconnected`; opcja powrotu do trybów |
| `multiplayerPlaying` | wynik serwera | `multiplayerResult` |
| `multiplayerResult` | ponowna gra | opuszczenie starego pokoju, `lobbyIdle` |
| dowolny stan z sesją | Leave/zmiana trybu | `leaving`, zwolnienie sesji, `modes` |

Przełączanie może odbywać się przez istniejący schemat „Leave game → wybór trybu”. Dodać tę samą drogę z wyników multiplayer; teraz wynik ma tylko `Play again`, który wraca do lobby. Jeśli mają być widoczne przyciski Solo/Multiplayer podczas gry, muszą wywoływać tę samą procedurę sprzątania przed startem nowego trybu.

**Odbiór:** wielokrotne solo → multiplayer → solo nie zostawia WebSocketów, timerów, inputu ani drugiego canvasu; wynik i błąd zawsze pozwalają wrócić do wyboru trybu.

### P1-04. Zabezpieczyć operacje asynchroniczne

**Miejsce:** `Game.tsx` (asynchroniczny import), `GameLobby.connect()`, `GamePage.attemptReconnect()`.

- Dodać `try/catch` dla importów i inicjalizacji Phaser oraz stan ładowania/błędu widoczny w UI. Obecna asynchroniczna funkcja w efekcie nie ma obsługi odrzuconej obietnicy.
- Dla create/join/reconnect stosować identyfikator operacji i znacznik aktywnego kontrolera. Jeśli odpowiedź przyjdzie po opuszczeniu widoku lub zmianie trybu, zamknąć właśnie uzyskaną sesję, zamiast zapisywać ją w starym komponencie.
- Przed wielokrotnym kliknięciem chronić także blokadą synchroniczną (`ref` lub kontroler), nie tylko stanem renderowanego przycisku. Dodać rozsądny timeout i obsługę spóźnionego wyniku SDK.
- Nie traktować błędu `sessionStorage.removeItem()` jako nieudanego wyjścia z już opuszczonego pokoju. Obecnie `leaveGame()` i `leaveLobby()` obejmują leave i storage jednym `try`, co może zostawić ekran z nieaktywną sesją. Rozdzielić sprzątanie sesji i ostrzeżenie o storage.
- Po powrocie do trybów wyzerować stan panelu reconnectu, token w pamięci i stare błędy. Token zapisywać po każdej jego zmianie, usuwać po świadomym wyjściu/wygaśnięciu.

### P1-05. Dokończyć reconnect i obsługę wyjścia

**Miejsce:** `InvadersRoom.onDrop/onReconnect/onLeave`, `lobby-reconnect-storage.ts`, `GamePage`, `LobbyStatus.tsx`.

Serwer ma już okno `allowReconnection(client, 15)` oraz zatrzymuje symulację, gdy gracz jest odłączony. Brakuje działającego klienta, deadline w danych i spójnego końca po upływie tego czasu. `onLeave()` ustawia `abandoned`, którego UI nie rozumie.

**Instrukcja:** synchronizować serwerowy deadline i powód rozłączenia; po wygaśnięciu ustalać rezultat zgodnie z regułą walkowera/anulowania. Nie wymyślać zwycięzcy w przeglądarce. Po rozłączeniu przed startem zwalniać slot i umożliwiać nowemu graczowi dołączenie. Po rozłączeniu w grze czyścić input wszystkich wymaganych uczestników, aby po wznowieniu nie wróciły stare klawisze.

W `LobbyStatus` zegar zaczyna od `0`, więc pierwszy komunikat z deadline może pokazać ogromną liczbę sekund. Inicjalizować bieżący czas przy rozpoczęciu odliczania i liczyć deadline na podstawie czasu serwera z uwzględnieniem różnicy zegarów.

Nawigacja SPA poza `/game` powinna świadomie zwolnić sesję. Odświeżenie/utrata sieci mają umożliwiać reconnect; nie wysyłać bezwarunkowo świadomego leave na każde `pagehide`, bo zniszczy możliwość odzyskania. Nie polegać na asynchronicznym leave w `beforeunload` — serwer musi posprzątać rezerwację po timeout. Sesja przechowywana w `sessionStorage` dotyczy jednej karty.

### P1-06. Dopracować renderer, sterowanie i wymiary

**Miejsce:** `Player.ts`, `MultiplayerScene.ts`, `Game.tsx`, `app/game/page.tsx`, globalny `Chat`.

- Solo porusza graczem o 4 px na klatkę. Przy różnych FPS prędkość się zmienia. Zastosować prędkość w px/s oraz `delta` albo Arcade velocity, spójną z serwerowymi 240 px/s.
- Granice gracza liczyć od połowy szerokości hitboxu/sprite'a. Obecne ograniczenie środka do 15/785 przy sprite skalowanym 1,5 pozwala częściowo wyjechać poza planszę.
- Multiplayer nie pokazuje żyć i punktów mimo obecności danych w snapshotach. Dodać HUD dla uczestników, status pauzy i wynik; martwego gracza ukryć/oznaczyć i wyłączyć jego input.
- Zachować `enemy` w snapshotach i rysować wrogie pociski odróżnialnie; pozycje i rozmiary muszą odpowiadać serwerowym hitboxom. Parametry `w/h` funkcji `draw()` są dziś nieużywane.
- `Phaser.Scale.FIT` nie nadaje wysokości kontenerowi CSS. Zapewnić mierzalny obszar gry na telefonie i desktopie, proporcję planszy **800:600 (4:3)**, a pasek przycisków umieścić poza obszarem skalowania. Obecny wrapper ma na desktopie `aspect-video` (16:9). To wymaga sprawdzenia wizualnego; nie potwierdzono tu zaniku canvasu.
- Phaser nie powinien przejmować strzałek/spacji podczas pisania w globalnym czacie, inputach i textarea. Sterowanie aktywować tylko przy fokusie gry; po otwarciu panelu czatu wyzerować input. W multiplayer nie zatrzymywać samowolnie serwera tylko dlatego, że użytkownik otworzył czat.
- Jeśli wspierany ma być telefon, dodać przyciski dotykowe lewo/prawo/strzał i obsługę `pointercancel`. W przeciwnym razie jasno wskazać wymóg klawiatury.
- `?fake` działa obecnie także w produkcji i nawet `?fake=0` włącza atrapę przez `.has("fake")`. Ograniczyć tryb diagnostyczny do development/test, sprawdzać dokładną wartość i oznaczać symulację w UI. Test atrapy nie zastępuje testu sieci.

## 5. Pozostałe obszary projektu

### P1 — przywrócić poprawne kontrole jakości

**ESLint:** przenieść czystą funkcję `isChatSummary()` z wnętrza `Chat.tsx` na poziom modułu przed komponentem. Błąd `react-hooks/immutability` jest potwierdzony przez lint; deklaracja funkcji jest hoistowana w JavaScript, więc nie należy opisywać tego automatycznie jako pewnego wyjątku runtime. W `TutorialScene.ts` zastąpić `var` przez `const` i usunąć nieużywaną deklarację globalną, albo usunąć nieużywaną scenę. Posprzątać 7 ostrzeżeń o nieużywanych zmiennych/importach.

**Testy Colyseus:** zastąpić `test/MyRoom.test.ts` testami `InvadersRoom`; usunąć import brakującego `MyRoomState`, używać `invaders` i poprawnych opcji `{ players: 2 }`. Chronić `after()` przed niezainicjalizowanym serwerem, by nie przykrywał błędu startu. Loadtest w `package.json` również wskazuje `my_room`, a `loadtest/example.ts` nie przekazuje wymaganej liczby graczy. Poprawić oba miejsca.

### P1/P2 — wyniki, baza i ranking

`users.points`, profil i tabela liderów istnieją, lecz nie ma ścieżki zapisującej punkty z faktycznie zakończonej gry. Serwer multiplayer nie ma konfiguracji dostępu do bazy ani wewnętrznego API do zapisania wyniku. To brak funkcji, nie błąd samego zapytania `getBestUsers()`.

**Instrukcja:** dodać migrację tabel `matches` i `match_players`, trwały `matchId`, tryb, daty, powód końca i wyniki uczestników. Przypisać gracza multiplayer do zweryfikowanego konta, jeśli ma uczestniczyć w rankingu. Zapis i naliczenie punktów robić transakcyjnie, idempotentnie, z unikalnością zapisu dla meczu i uczestnika. Colyseus może wywoływać uwierzytelnione wewnętrzne API Next.js albo korzystać z osobnego, ograniczonego dostępu do bazy; nie wystawiać endpointu pozwalającego dowolnie podać `userId` i `score` z przeglądarki.

Solo działa w przeglądarce, więc przesłany wynik nie jest wiarygodny dla rankingu rywalizacyjnego. Na początek oddzielić rekord lokalny/rekord treningowy od rankingu opartego na serwerze. Zdefiniować, czy `points` oznacza sumę punktów, najlepszy wynik czy punkty za zwycięstwa. Odświeżać ranking po zapisie i dodać stany pustej listy oraz awarii bazy. Przetestować migracje na pustej bazie i kopii istniejącej bazy; nie kasować danych w celu „naprawienia” migracji.

### P1/P2 — konta i profil

Kontrola sesji, originu, ograniczenia body, Argon2id i wspólny limiter w PostgreSQL są już zaimplementowane. Nie trzeba zastępować ich drugim systemem logowania. Do uzupełnienia:

- Serwer pokoju nie uwierzytelnia konta aplikacji. Jeśli multiplayer jest gościnny, nazwać to w UI i nie traktować nicku jako tożsamości konta. Dla rankingu dodać weryfikowane wejście do pokoju, np. krótko ważny bilet wydawany zalogowanemu użytkownikowi i weryfikowany przez backend.
- Generator nicku Google w `lib/auth/account.ts` daje `google_` + 32 znaki, czyli 39 znaków, podczas gdy profil dopuszcza maksymalnie 30. Ujednolicić regułę i generator, sprawdzić istniejące konta oraz wartości początkowe formularza.
- `lib/auth/register/route.ts` oraz `lib/auth/google/callback/route.ts` to starsze, rozbieżne kopie poza `app/api`; nie są aktywnymi endpointami App Routera. Usunąć je po sprawdzeniu importów lub wydzielić wspólne funkcje, by kolejne poprawki nie trafiały do nieużywanego pliku.
- Wybrać jeden kontrakt dla `/api/me` i `/api/auth/me`, żeby komponenty nie utrzymywały dwóch źródeł informacji o koncie. Samo istnienie obu tras nie jest błędem runtime.
- Dodać okresowe usuwanie wygasłych rekordów sesji, prób OAuth i limiterów oraz testy logowania, wylogowania, wygaśnięcia i konfliktów kont.
- Błędy konfiguracji `APP_ORIGIN` i `PGSSLROOTCERT` raportować jednoznacznie na starcie; `lib/db.ts` czyta plik CA już podczas importu modułu. Środowisko build/CI także musi to uwzględniać. Nie wyłączać walidacji TLS jako poprawki.

### P2 — czat i avatary

API czatu sprawdza sesję i uczestnictwo, zapisuje wiadomości w bazie oraz używa NOTIFY/SSE. Upload avatarów ogranicza rozmiar i liczbę pikseli, konwertuje plik przez Sharp i sprząta poprzedni plik; nazwa pliku jest walidowana przy odczycie. Zachować te mechanizmy.

Do dodania: testy odmowy dostępu do cudzej rozmowy, reconnectu SSE i wygaśnięcia sesji podczas strumienia; limity częstotliwości wiadomości, wyszukiwania, uploadów i jednoczesnych strumieni. Obecne limity logowania nie obejmują tych operacji. Historia pobiera tylko ostatnie wiadomości i frontend ogranicza listę do `CHAT_HISTORY_LIMIT`; jeśli ma istnieć pełna historia, dodać stronicowanie po kursorze, zamiast opisywać bieżący limit jako przypadkowe gubienie danych w bazie. Sprawdzić ciągłe użycie gry z otwartym czatem z uwagi na wspólną klawiaturę.

### P2 — uruchamianie, dokumentacja i produkcja

- Dodać `.env.example` z nazwami zmiennych i pustymi/przykładowymi wartościami. README poleca jego skopiowanie, ale pliku brakuje. Opisać oddzielnie zmienne Compose i lokalnego Next.js oraz wymagany certyfikat CA i migracje.
- Główna reguła `.gitignore` `*.md` ignoruje nowe pliki Markdown. Dla tego raportu dodano konkretny wyjątek; dla kolejnych dokumentów przeznaczonych do repozytorium także zadbać o jawne wyjątki.
- `app/layout.tsx` używa `next/font/google`, przez co build potrzebuje połączenia z Google Fonts. W tym środowisku to rzeczywista blokada buildu. Dla odtwarzalnego buildu offline dołączyć właściwe pliki fontów i użyć `next/font/local` albo zapewnić dostęp sieciowy w CI; potem ponowić pełny build.
- Uporządkować pakiety: root ma własny `package.json`/lockfile bez skryptów i bez workspace, obok dwóch samodzielnych aplikacji. Next zgłasza niejednoznaczny katalog główny. Wybrać workspaces albo jawnie ustawić właściwy `turbopack.root` i utrzymywać zależności aplikacji w ich manifestach. Sprawdzić czystą instalację `npm ci`; nie aktualizować zbiorczo wersji tylko na podstawie tego raportu.
- Obrazy uruchamiają `next dev` i `tsx watch`, a Compose ustawia Colyseus na development. Przygotować osobny wariant produkcyjny: build i start gotowego kodu, bez bind mountów źródeł. Monitor/playground pozostają wtedy wyłączone; obecnie są wystawione przez prefiks Colyseus w konfiguracji developerskiej.
- Dodać healthcheck Next.js/Colyseus i gotowość zależności, kontrolowane logowanie błędów i restart po awarii. `/api/db-test` ograniczyć do właściwego zastosowania healthcheck/diagnostyki i nie logować pełnych błędów bazy z parametrami.
- Zweryfikować w przeglądarce matchmaking HTTP i WebSocket przez `/colyseus/` na lokalnej domenie oraz na adresie LAN. Nginx już ma nagłówki Upgrade i przepisywanie prefiksu; bez testu nie ma podstaw, aby uznać sam blok proxy za zepsuty.
- `APP_ORIGIN` jest pojedynczym originem: wejście przez LAN przy konfiguracji dla localhost spowoduje odmowę mutacji kont/czatu. Dokumentować jeden kanoniczny adres albo świadomie wdrożyć walidowaną listę dozwolonych originów. Sam certyfikat z IP nie aktualizuje polityki origin ani redirect URI Google.
- Zaktualizować README o rzeczywiste komendy, kolejność migracji, wymaganie Node zgodne z obrazami i stan funkcji. Skontrolować deklaracje zgodności modułów z wymaganiami projektu 42 osobno — repozytorium nie zawiera tu podstawy do potwierdzenia spełnienia całego subjectu.

### P2 — brakujące elementy UI

Strony `about`, `how-to-play`, `privacy` i `app-github` są puste. Dodać instrukcję sterowania, reguły multiplayer, zasady reconnectu i informacje o danych. Uzupełnić tytuł/metadane z domyślnych `Create Next App`. Sidebar gry ma tylko nagłówki Highlights/Chat; rzeczywisty czat jest globalnym panelem, a ranking osobną stroną. Zdecydować, czy sidebar ma zawierać działające komponenty, czy zostać usunięty.

W `config/navigation.ts` nieużywane dziś `userNavItems` wskazują `/profile` i `/trophies`, których nie ma; profil jest pod `/account`. Poprawić linki przed ich użyciem i pokazywać profil/logowanie zależnie od sesji. Dodać `error.tsx`/`loading.tsx` tam, gdzie awaria bazy blokuje stronę. Unikać zagnieżdżonych `<main>`: root layout już zawiera ten landmark, a część stron tworzy kolejny.

## 6. Zalecana kolejność implementacji

1. Naprawić YAML, lint, testy szablonowe i ustalić bazowy zestaw przechodzących kontroli.
2. Ustalić MVP dla 2 graczy, semantykę wyniku i jeden kontrakt stanu/inputu.
3. Naprawić tick serwera, limity, sloty, fazy i wynik; pokryć je testami bez renderera.
4. Zaimplementować rzeczywiste lobby i adapter `Connection`; uruchomić 2 klientów SDK bez Phaser.
5. Podłączyć Phaser, heartbeat sterowania, poprawny snapshot i HUD.
6. Dokończyć wynik solo, ruch niezależny od FPS i restart.
7. Wprowadzić wspólnego właściciela sesji, komplet przejść UI, cleanup i reconnect.
8. Przeprowadzić testy dwóch przeglądarek, przełączania trybów, sieci i czatu; poprawić wymiary canvasu.
9. Dodać trwały zapis wyników/ranking i uzupełnienia produktu.
10. Przygotować odtwarzalne uruchomienie i osobny profil produkcyjny.

## 7. Testy odbiorowe — wymagane przed uznaniem gry za gotową

### Automatyczne

- Serwer: 1 gracz czeka, 2 uruchamiają mecz, 3. nie wchodzi; walidacja liczby graczy/nazwy/inputu.
- Serwer: ruch z `dt`, granice, powtarzany input, timeout inputu, cooldown, ruch i czyszczenie pocisków, kolizje i dokładnie jedno naliczenie trafienia.
- Serwer: zwycięstwo po ostatnim przeciwniku, porażka po utracie żyć i inwazji, brak zmian po finale.
- Serwer: wyjście z lobby i ponowne zajęcie wolnego slotu; disconnect/reconnect w limicie; wygaśnięcie i świadome wyjście podczas meczu; wynik zachowany po wyjściu uczestnika.
- Adapter: format `fire/shoot`, mapy → tablice, fazy, serwerowe `y`, nazwy, wynik/remis, stabilność snapshotu i zwalnianie listenerów.
- Kontroler UI: każdy stan ma powrót, spóźnione connect/reconnect są sprzątane, błędy storage nie blokują wyjścia, Strict Mode nie tworzy dwóch sesji.
- Persistencja: ten sam `matchId` zapisany dwukrotnie nie daje podwójnych punktów, klient nie może dopisać sobie wyniku.
- API: sesja wygasła, cudzy czat, błędny origin/body, nieprawidłowy upload; migracje na pustej i istniejącej bazie.

### Ręczne / E2E w przeglądarkach

| Scenariusz | Oczekiwany rezultat |
| --- | --- |
| Otwórz `/game`, wybierz solo | Gra startuje, brak połączenia do pokoju multiplayer |
| Solo: wyczyść falę / strać życia / dopuść inwazję | Poprawny wynik i restart/powrót do trybów |
| A tworzy pokój, B dołącza kodem | Wspólna plansza, widoczne nazwy, ruch i wyniki obu graczy |
| Trzymaj strzałkę i spację przez 3 s | Ruch i strzały nie urywają się po 250 ms |
| B wpisuje zły kod / próbuje pełny pokój | Zrozumiały błąd; A i jego pokój nadal działają |
| A opuszcza lobby, B tworzy nowe | Brak osieroconego połączenia i zajętego starego slotu |
| Powtórz solo → multiplayer → solo 10 razy | Jeden canvas, brak starych inputów i narastającej liczby socketów |
| Koniec multiplayer → wybór trybu → solo | Powrót dostępny bez odświeżania strony |
| Odłącz sieć B na kilka sekund | Pauza/status reconnect, po powrocie ta sama sesja i wynik |
| Odłącz B na ponad 15 s | Ustalony wynik/anulowanie i droga wyjścia dla A oraz B |
| Odśwież w lobby i w trakcie meczu | Odzyskanie właściwej fazy; wygasły token nie blokuje solo |
| Wyłącz storage / błąd zapisu tokenu | Ostrzeżenie, ale działający mecz i możliwość wyjścia |
| Wyjdź ze strony podczas connect/reconnect | Spóźniona sesja zamknięta; nie uruchamia gry po nawigacji |
| Otwórz czat, wpisz tekst ze spacjami | Brak ruchu/strzałów od pisania; po zamknięciu sterowanie działa |
| Zminimalizuj kartę z wciśniętym klawiszem | Pusty input i brak „zablokowanych” klawiszy po powrocie |
| Szerokości 375, 768, 1440 px; obrót urządzenia | Canvas widoczny, poprawnie skaluje się, przyciski dostępne |
| Dwie przeglądarki przez HTTPS na adresie LAN | Matchmaking i WebSocket działają z tym samym proxy i originem |
| Zrestartuj Colyseus podczas meczu | Komunikat błędu i powrót do trybów; brak nieskończonego oczekiwania |

## 8. Komendy weryfikacyjne po poprawkach

Z katalogu głównego:

```bash
docker compose config --quiet
```

Z `next.js/`:

```bash
npm ci
./node_modules/.bin/tsc --noEmit --incremental false
npm run lint
npm run build
```

Z `multiplayer-server/`:

```bash
npm ci
./node_modules/.bin/tsc -p tsconfig.json --noEmit
npm run build
npm test
```

Potem uruchomić stos w skonfigurowanym środowisku, wykonać migracje i scenariusze E2E. Zielony TypeScript nie wykrywa niezgodnych nazw pól protokołu za rzutowaniem, braku aktualizacji pozycji pocisków ani błędnego przebiegu UI — dlatego testy faktycznej rozgrywki są warunkiem odbioru.
