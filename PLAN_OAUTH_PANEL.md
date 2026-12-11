# OAuth, logowanie i panel użytkownika — instrukcja dla tego repozytorium

Stan analizy: 6 grudnia 2026. Ścieżki podaję względem katalogu głównego repozytorium. Kroki wykonuj kolejno. Ten dokument jest instrukcją: kod aplikacji nie został automatycznie podmieniony.

## 1. Co już masz i co wymaga poprawy

Projekt używa Next.js App Router, React, TypeScript, PostgreSQL, Drizzle oraz `openid-client` 6. W Dockerze działa Node 24, a HTTPS zapewnia Nginx z katalogu `ngnix` (taka jest rzeczywista pisownia). Główna aplikacja i jej zależności są w `next.js`, nie w katalogu głównym.

| Miejsce | Stan i decyzja |
| --- | --- |
| `src/lib/auth/google.ts` | Discovery Google i walidacja callback URL już istnieją. Zachowaj. |
| `src/lib/auth/attempt.ts` | PKCE, state, nonce, 10 minut ważności i jednorazowe zużycie próby w DB. Zachowaj. |
| `src/lib/auth/session.ts` | Losowy token w cookie, hash w DB, sesja na 7 dni. Zachowaj. |
| `src/lib/auth/account.ts` | Tworzenie użytkownika i powiązania Google w transakcji; blokada równoległego tworzenia tego samego konta. Zachowaj. |
| `src/lib/auth/google/callback/route.ts` | Duplikat `account.ts`; katalog `lib` nie rejestruje endpointu. Usuń ten duplikat. |
| `src/app/api/auth/google/route.ts` i `google/callback/route.ts` | Właściwe endpointy startu i zakończenia OAuth już istnieją. |
| `src/app/api/auth/me/route.ts` | Już odczytuje zalogowanego użytkownika; zwraca 401 bez sesji. |
| `src/app/api/auth/logout/route.ts` | POST, kontrola Origin, usunięcie sesji w DB i cookie. Zachowaj. |
| `src/app/sign-in/page.tsx`, `src/app/profilePage/page.tsx` | Puste widoki; profil nie sprawdza sesji. Wymień. |
| `src/components/LoginPage.tsx`, `src/components/ProfilePage.tsx` | Pliki mają 0 bajtów. Wypełnij kodem poniżej. |
| `src/config/navigation.ts` | `/profile` nie odpowiada istniejącej trasie `/profilePage`. Popraw. |
| `.env.example` | Brak przykładu zmiennych Google i pgAdmin, jest tekst niebędący przypisaniem zmiennej. Popraw. |
| `next.js/drizzle/0003...sql`, `0004...sql` | Migracje OAuth i pól opcjonalnych już są. Najpierw zastosuj istniejące migracje. |
| `src/components/Chat.tsx`, gra | To obecnie głównie szkielet UI. Nie przedstawiaj w panelu fikcyjnych statystyk meczów. |

Powyższe ścieżki `src/...` są wewnątrz `next.js/`. Aktualne mechanizmy backendu wyglądają sensownie w analizie statycznej, ale to nie jest potwierdzenie udanego logowania z Google.

Zakres poniżej: rejestracja przy pierwszym logowaniu Google, kolejne logowanie, sesja, chroniony panel, edycja nicku i wylogowanie. Logowanie hasłem to osobny mechanizm, którego obecnie nie ma. Samo pole `password_hash` nie oznacza działającego logowania hasłem. Nie trzeba dodawać Auth.js ani drugiego systemu sesji.

Przepływ: `/sign-in` → `/api/auth/google` → Google → `/api/auth/google/callback` → sesja w DB i cookie → `/profilePage`.

## 2. Skonfiguruj Google i środowisko

W Google Cloud skonfiguruj ekran zgody, dodaj użytkowników testowych, jeżeli aplikacja pozostaje w trybie testowym, i utwórz klienta OAuth typu **Web application**. Ustaw dokładny Authorized redirect URI:

```text
https://localhost:8443/api/auth/google/callback
```

W tym wariancie używaj konsekwentnie `https://localhost:8443`, również przy wejściu na stronę. `localhost`, `127.0.0.1` i IP w LAN to różne hosty; mieszanie ich powoduje utratę cookie próby logowania. Zaufaj lokalnemu certyfikatowi w przeglądarce. Nie wyłączaj `secure` na cookies i nie wyłączaj sprawdzania TLS PostgreSQL.

Dla tego serwerowego przepływu podstawowe znaczenie ma redirect URI; nie dodajemy SDK Google w przeglądarce. Identyfikację konta opieramy na `sub`, nie na adresie e-mail. Źródło: [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect).

**Plik `.env.example`: zastąp całość przykładem bez prawdziwych sekretów:**

```dotenv
DB_USER=db_admin
DB_PASSWORD=CHANGE_ME_LOCAL_DB_PASSWORD
DB_NAME=transcendence_db
PGADMIN_EMAIL=admin@example.com
PGADMIN_PASSWORD=CHANGE_ME_LOCAL_ADMIN_PASSWORD
GOOGLE_CLIENT_ID=YOUR_CLIENT_ID.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=YOUR_CLIENT_SECRET
GOOGLE_REDIRECT_URI=https://localhost:8443/api/auth/google/callback
TLS_IPS=
```

W istniejącym `.env` uzupełnij odpowiednie wartości. Nie nadpisuj go przez `cp`, jeżeli masz już skonfigurowaną bazę. Zmiana `DB_PASSWORD` w `.env` nie zmieni hasła roli w istniejącej bazie; aktualizację istniejących danych dostępowych wykonuj świadomie. Nie publikuj sekretów i nie dodawaj im prefiksu `NEXT_PUBLIC_`.

`compose.yml` już przekazuje trzy zmienne Google do `nextjs`. Po zmianach środowiska odtwórz kontener:

```bash
docker compose up -d --build nextjs
docker compose exec nextjs npm run db:migrate
docker compose up -d nginx
```

Wykonuj te polecenia w katalogu głównym. Nie używaj `down -v` ani usuwania `storage/postgres` do naprawy migracji. Sprawdź log migracji przed przejściem dalej. Wdrożenie panelu poniżej nie zmienia schematu DB, więc nie wymaga generowania nowej migracji.

## 3. Usuń duplikat i uporządkuj podstawy

Usuń tylko `next.js/src/lib/auth/google/callback/route.ts`. Zachowaj `next.js/src/lib/auth/account.ts` oraz prawdziwy callback `next.js/src/app/api/auth/google/callback/route.ts`. Aktualny callback importuje funkcję z `account.ts`, więc nie wymaga przepinania importu.

W `next.js/src/db/queries/users.ts` usuń nieużywany import `use` z React. W `next.js/src/app/game/page.tsx` usuń nieużywany import `Game`, dopóki rzeczywiście go nie renderujesz.

Zachowaj w callbacku `pkceCodeVerifier`, `expectedState`, `expectedNonce`, `idTokenExpected: true`, sprawdzenie `email_verified` oraz rotację poprzedniej sesji. Nie kopiuj przykładów dla starego `openid-client` 5: projekt używa API wersji 6. [Dokumentacja biblioteki](https://github.com/panva/openid-client).

Nie łącz automatycznie kont po takim samym e-mailu. Obecny błąd `email_in_use` jest bezpieczniejszy niż przypisanie Google do obcego istniejącego konta. Łączenie kont wymaga osobnego procesu potwierdzenia po zalogowaniu do istniejącego konta.

## 4. Dodaj ekran logowania

**Zastąp całość `next.js/src/components/LoginPage.tsx`:**

```tsx
const errors: Record<string, string> = {
  expired: "Your sign-in attempt has expired. Please try again.",
  identity: "Could not verify your Google account.",
  email_in_use: "This email is already in use. Please use your existing sign-in method.",
  oauth: "Sign-in failed or was canceled. Please try again.",
};

export default function LoginPage({ error }: { error?: string }) {
  return (
    <section className="mx-auto w-full max-w-md space-y-6 p-6">
      <h1 className="text-3xl font-bold">Sign in</h1>
      <p>Signing in with Google for the first time will create your player account.</p>
      {error && <p role="alert">{errors[error] ?? errors.oauth}</p>}
      <a
        href="/api/auth/google"
        className="inline-block rounded bg-blue-700 px-5 py-3 text-white"
      >
        Continue with Google
      </a>
    </section>
  );
}
```

Użyj zwykłego `<a>`, aby przejść do endpointu logowania pełną nawigacją, bez prefetchu. Nie pobieraj URL Google przez `fetch` i nie zapisuj tokenu w localStorage.

**Zastąp całość `next.js/src/app/sign-in/page.tsx`:**

```tsx
import { redirect } from "next/navigation";
import LoginPage from "@/components/LoginPage";
import { getCurrentUser } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  if (await getCurrentUser()) redirect("/profilePage");
  const params = await searchParams;
  const error = typeof params.error === "string" ? params.error : undefined;
  return <LoginPage error={error} />;
}
```

## 5. Dodaj chroniony endpoint zmiany nicku

Panel pozwala zmieniać tylko nick. E-mail, punkty i ID są tylko do odczytu. Nick normalizujemy do małych liter przy zapisie; istniejących nicków w bazie automatycznie nie zmieniamy. Obecna unikalność PostgreSQL rozróżnia wielkość liter, więc np. istniejący `Alice` i nowy `alice` mogą współistnieć. Jeżeli chcesz globalną unikalność bez rozróżniania liter, najpierw rozwiąż kolizje w danych i dodaj osobną migrację z indeksem `lower(nickname)`.

**Utwórz `next.js/src/app/api/profile/route.ts`:**

```ts
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { usersTable } from "@/db/schema";
import { appUrl } from "@/lib/auth/google";
import { getCurrentUser } from "@/lib/auth/session";

export const runtime = "nodejs";

function reply(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  if ("code" in error && error.code === "23505") return true;
  // Drizzle może opakować błąd pg w cause.
  return "cause" in error && error.cause !== error
    ? isUniqueViolation(error.cause)
    : false;
}

export async function PATCH(request: NextRequest) {
  if (request.headers.get("origin") !== appUrl("/").origin) {
    return reply({ error: "Request origin is not allowed." }, 403);
  }
  const user = await getCurrentUser();
  if (!user) return reply({ error: "Please sign in again." }, 401);

  const contentType = request.headers.get("content-type")?.split(";")[0].trim();
  if (contentType !== "application/json") {
    return reply({ error: "JSON is required." }, 415);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return reply({ error: "Invalid JSON." }, 400);
  }
  if (
    !body || typeof body !== "object" || Array.isArray(body) ||
    !("nickname" in body) || typeof body.nickname !== "string" ||
    Object.keys(body).some((key) => key !== "nickname")
  ) {
    return reply({ error: "Provide only the nickname field." }, 400);
  }

  const nickname = body.nickname.trim().toLowerCase();
  if (!/^[a-z0-9_]{3,30}$/.test(nickname)) {
    return reply({ error: "Nickname must contain 3–30 characters: letters a-z, digits, or underscores." }, 400);
  }

  try {
    const [updated] = await db.update(usersTable)
      .set({ nickname })
      .where(eq(usersTable.id, user.id))
      .returning({ nickname: usersTable.nickname });
    if (!updated) return reply({ error: "Account does not exist." }, 401);
    return reply({ user: updated });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return reply({ error: "This nickname is already taken." }, 409);
    }
    console.error("Profile update failed", {
      name: error instanceof Error ? error.name : "UnknownError",
    });
    return reply({ error: "Could not save your profile." }, 500);
  }
}
```

ID użytkownika pochodzi wyłącznie z sesji, nigdy z body. Kontrola Origin i sprawdzenie sesji są obowiązkowe również wtedy, gdy UI jest ukryte. Zabezpieczaj każdy przyszły endpoint czatu/gry w analogiczny sposób; ochrona samej strony nie zabezpiecza API. [Next.js: authentication i autoryzacja przy dostępie do danych](https://nextjs.org/docs/app/guides/authentication).

## 6. Dodaj panel i formularz

**Zastąp całość `next.js/src/components/ProfilePage.tsx`:**

```tsx
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type ProfileUser = {
  id: number;
  nickname: string;
  email: string;
  avatarURL: string;
  points: number;
};

export default function ProfilePage({ user }: { user: ProfileUser }) {
  const router = useRouter();
  const [nickname, setNickname] = useState(user.nickname);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nickname }),
      });
      if (response.status === 401) {
        window.location.assign("/sign-in");
        return;
      }
      const data = await response.json();
      if (!response.ok) {
        setMessage(data.error ?? "Could not save changes.");
        return;
      }
      setNickname(data.user.nickname);
      setMessage("Nickname saved.");
      router.refresh();
    } catch {
      setMessage("Connection error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto w-full max-w-xl space-y-6 p-6">
      <h1 className="text-3xl font-bold">User dashboard</h1>
      <dl className="space-y-2">
        <div><dt>Nickname</dt><dd>{user.nickname}</dd></div>
        <div><dt>Email</dt><dd>{user.email}</dd></div>
        <div><dt>Points</dt><dd>{user.points}</dd></div>
      </dl>
      <form onSubmit={save} className="space-y-3">
        <label htmlFor="nickname" className="block">New nickname</label>
        <input
          id="nickname"
          name="nickname"
          value={nickname}
          onChange={(event) => setNickname(event.target.value)}
          required
          minLength={3}
          maxLength={50}
          aria-describedby="nickname-help"
          disabled={busy}
          className="w-full rounded border p-3"
        />
        <p id="nickname-help">Use 3–30 characters: letters a-z, digits, or underscores. Letters will be converted to lowercase.</p>
        <button disabled={busy} className="rounded bg-blue-700 px-4 py-2 text-white">
          {busy ? "Saving…" : "Save nickname"}
        </button>
        <p role="status" aria-live="polite">{message}</p>
      </form>
      <form action="/api/auth/logout" method="post">
        <button className="rounded border px-4 py-2">Sign out</button>
      </form>
    </section>
  );
}
```

`maxLength={50}` pozwala wyświetlić i poprawić istniejący nick, w tym generowany `google_...` o długości 39 znaków. Backend wymaga dla nowo zapisywanego nicku 3–30 znaków. Avatar jest dostępny w danych, ale ten minimalny panel go nie renderuje; upload i walidację obrazów dodaj jako osobny etap.

**Zastąp całość `next.js/src/app/profilePage/page.tsx`:**

```tsx
import { redirect } from "next/navigation";
import ProfilePage from "@/components/ProfilePage";
import { getCurrentUser } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function ProfileRoute() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  return <ProfilePage user={user} />;
}
```

Nie dodawaj `"use client"` do tego pliku strony. To serwer ma sprawdzić sesję przed przekazaniem danych do komponentu. Nie pobieraj całego rekordu `users` do przeglądarki: `getCurrentUser()` już wybiera tylko potrzebne pola, bez `password_hash`.

## 7. Podepnij nawigację

W `next.js/src/config/navigation.ts` zmień wpis w `navItems`:

```ts
{ label: "Sign in/sign out", href: "/sign-in" },
```

na dwa wpisy:

```ts
{ label: "Sign in", href: "/sign-in" },
{ label: "My profile", href: "/profilePage" },
```

W `userNavItems` popraw `/profile` na `/profilePage`. Nie dodawaj odnośnika do trofeów do widocznego menu, dopóki nie powstanie odpowiadająca mu strona. `Navbar` już renderuje `navItems` w obu wersjach: desktopowej i mobilnej, więc nie trzeba przepisywać całego komponentu.

To minimalna wersja: oba linki są zawsze widoczne. Zalogowany użytkownik po kliknięciu „Sign in” trafi do panelu, a niezalogowany po kliknięciu „My profile” do logowania. Faktyczne wylogowanie jest formularzem POST w panelu, nie linkiem GET. Dynamiczne menu zależne od sesji możesz dodać później.

## 8. Ogranicz żądania przed wystawieniem aplikacji publicznie

W `ngnix/ngnix.conf`, przed pierwszym blokiem `server`, dodaj:

```nginx
limit_req_zone $binary_remote_addr zone=oauth_start:10m rate=10r/m;
limit_req_zone $binary_remote_addr zone=profile_write:10m rate=30r/m;
```

W bloku HTTPS `server` dodaj poniższe lokalizacje **obok** istniejącego `location /`, nie wewnątrz niego:

```nginx
location = /api/auth/google {
    limit_req zone=oauth_start burst=5 nodelay;
    limit_req_status 429;
    proxy_pass http://nextjs:3000;
    proxy_set_header Host $http_host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}

location = /api/profile {
    client_max_body_size 4k;
    limit_req zone=profile_write burst=10 nodelay;
    limit_req_status 429;
    proxy_pass http://nextjs:3000;
    proxy_set_header Host $http_host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}
```

Po edycji:

```bash
docker compose exec nginx nginx -t
docker compose exec nginx nginx -s reload
```

Limit jest per IP, więc współdzielone sieci mogą go odczuwać. Jeżeli później dodasz zewnętrzny reverse proxy, skonfiguruj zaufane adresy proxy; nie ufaj dowolnemu nagłówkowi klienta. Powyższy limit rozmiaru chroni wejście przez Nginx; nie wystawiaj bezpośrednio portu Next.js do Internetu. [Nginx: limit_req](https://nginx.org/en/docs/http/ngx_http_limit_req_module.html).

## 9. Sprzątaj wygasłe rekordy

Wygasłe sesje i próby są odrzucane podczas logowania, ale nie są automatycznie wszystkie usuwane z tabel. Regularnie wykonuj w bazie, np. zadaniem administracyjnym raz na godzinę:

```sql
DELETE FROM oauth_login_attempts WHERE expires_at <= now();
DELETE FROM sessions WHERE expires_at <= now();
```

W pgAdmin wybierz bazę projektu i Query Tool. Nie dodawaj publicznego endpointu do czyszczenia tabel. Przy większej skali dodaj indeksy na `expires_at` przez osobną migrację Drizzle; na tym etapie nie są potrzebne do uruchomienia logowania.

## 10. Weryfikuj w tej kolejności

Kontrole kodu uruchom w kontenerze (pracuje w katalogu aplikacji):

```bash
docker compose exec nextjs npx tsc --noEmit --incremental false
docker compose exec nextjs npm run lint
docker compose exec nextjs npm run db:check
```

`db:check` kontroluje migracje, ale nie dowodzi, że zastosowano je do działającej bazy. Potwierdź to wynikiem `db:migrate` i sprawdzeniem tabel. Build sprawdź w osobnym środowisku testowym/CI z wymaganymi zmiennymi i dostępem do CA/bazy, aby nie nadpisywać `.next` działającego serwera dev. `next/font/google` może dodatkowo wymagać dostępu do sieci przy buildzie.

| Test | Oczekiwany wynik |
| --- | --- |
| Bez cookie: wejście na `/profilePage` | Przekierowanie do `/sign-in`, brak danych konta. |
| Bez cookie: GET `/api/auth/me` | 401, `{ "user": null }`, `Cache-Control: no-store`. |
| Pierwsze logowanie Google | Jeden użytkownik, jedno powiązanie `google/sub`, sesja, panel. |
| Drugie logowanie tym samym kontem | Ten sam użytkownik i punkty; brak nowego konta. |
| Cookies po logowaniu | `__Host-session`: HttpOnly, Secure, SameSite=Lax, Path=/, bez Domain; cookie próby usunięte. |
| Kontrola DB | `sessions.token_hash` zawiera hash, nie wartość cookie; brak potrzeby zapisu tokenów Google. |
| Poprawny nick | Zapis, odświeżenie pokazuje nowy nick; punkty i e-mail bez zmian. |
| Zajęty nick | 409 i komunikat w formularzu; konto nie jest zmienione. |
| Nick `x`, za długi albo HTML | 400, nic nie zapisano. |
| PATCH bez sesji, z poprawnym Origin | 401. |
| PATCH z obcym/brakującym Origin | 403. |
| PATCH z `userId`, `points` lub `email` w JSON | 400; nie da się zmienić cudzego konta ani punktów. |
| Anulowanie zgody Google | Powrót do logowania z komunikatem; brak nowej sesji. |
| Callback bez cookie próby | Błąd `expired`; brak utworzenia sesji. |
| Zmieniony state/nonce lub zużyty callback | Brak nowej sesji; callback kończy się błędem. |
| Wygaśnięcie sesji | `/api/auth/me` zwraca 401, profil kieruje do logowania. |
| Wylogowanie POST | Rekord tej sesji usunięty, cookie usunięte, powrót do logowania. |
| Ponowne użycie starego tokenu po logout | 401. |
| Telefon / wąski ekran | Link do panelu dostępny w menu mobilnym; formularz mieści się na ekranie. |

Do testu wygaśnięcia ustaw `expires_at` konkretnej sesji testowej na czas przeszły. Nie usuwaj sesji innych użytkowników. Wylogowanie usuwa bieżącą sesję, a nie wszystkie urządzenia. Równoczesne rozpoczynanie logowania w kilku kartach nadpisuje wspólne cookie próby; starsza karta może wymagać ponownego logowania — obecny model obsługuje jedną aktywną próbę na przeglądarkę.

## 11. Co dalej, po działającym minimum

1. Zabezpiecz każdy endpoint zapisu wyniku i czatu; punkty obliczaj na serwerze. Samo ukrycie przycisku w UI nie jest autoryzacją.
2. Dodaj edycję avatara dopiero z ograniczeniem rozmiaru, typu pliku i miejsca przechowywania. Nie pobieraj dowolnych URL podanych przez użytkownika na backendzie.
3. Jeśli potrzebujesz logowania hasłem: dodaj osobno rejestrację, hashowanie Argon2id, walidację, limity prób, weryfikację e-maila, reset hasła i bezpieczne łączenie kont. Nie ustawiaj fikcyjnego hasła dla kont Google.
4. Przygotuj osobne wdrożenie produkcyjne: obecny Dockerfile uruchamia `next dev` i Compose montuje kod źródłowy. W produkcji potrzebujesz `next build` / `next start`, publicznego HTTPS i callback URL domeny produkcyjnej.
5. Uporządkuj zależności: root ma osobne `package.json` z Ant Design i śledzone `node_modules`. Dodanie wpisu `/node_modules/` do głównego `.gitignore` nie usunie już śledzonych plików; po sprawdzeniu zależności usuń je z indeksu osobnym porządkowym commitem. Nie mieszaj tego z debugowaniem OAuth.
6. Przenieś `/api/db-test` za kontrolę dostępu lub wyłącz publiczny endpoint w produkcji. Zastąp przykładowe metadane w `src/app/layout.tsx` i dopracuj dokumentację uruchamiania.

## 12. Kryterium ukończenia i ograniczenia analizy

Minimum jest gotowe dopiero po przejściu wszystkich scenariuszy z punktu 10: użytkownik loguje się przez Google, dostaje trwałą sesję, widzi prawdziwe dane, może zmienić tylko własny nick i wylogować się, a nieautoryzowane żądania są odrzucane.

Dokument powstał na podstawie kodu repozytorium i dokumentacji producentów. Nie odczytywano sekretów `.env`. W środowisku analizy dostęp do socketu Dockera był niedostępny, więc nie potwierdzono stanu uruchomionych usług, zastosowania migracji ani pełnego przepływu z kontem Google. Kod z dokumentu należy zweryfikować po wklejeniu; nie został wdrożony do aplikacji.

Kontrole obecnego kodu podczas analizy: `tsc --noEmit --incremental false` zakończył się bez diagnostyki; ESLint: 0 błędów i 5 ostrzeżeń o nieużywanych elementach (`Game`, `Navbar`, `Image`, `use`, `password_hash`). Dotyczą odpowiednio `src/app/game/page.tsx`, `src/app/page.tsx`, `src/db/queries/users.ts` i `src/db/seed.mjs`. To wynik dla kodu przed wdrożeniem instrukcji, nie dla proponowanych fragmentów. `git diff --check` przeszedł, a `git check-ignore -v PLAN_OAUTH_PANEL.md` potwierdził ignorowanie dokumentu.
