# System architecture

A mobile-first truck and load board for the East Africa corridor (RW, TZ, KE, UG, CD).
Members post trucks available or trucks needed, filter the board, and tap Contact to open a
WhatsApp chat. This describes the system as built; `docs/plans/mvp.md` describes the target.

Stack: Next.js 16 (App Router, server components, server actions, cache components), React 19,
next-intl, Tailwind 4, Supabase (Postgres 17, Auth, PostgREST), Zod, Vitest, pgTAP, Playwright.

## 1. System context

Two deployed pieces: the Next.js app and a Supabase project. The browser never talks to
Supabase directly; every read and write goes through the Next.js server, which holds the
session cookies.

```
Phone browser (rw/sw/en, plain HTML forms)
   |  GET filters, POST forms            ^ HTML, cookies, redirects
   v                                     |
Next.js 16 app (Node)
   proxy.ts  -> locale routing + session refresh
   Server Components / Server Actions / lib
   |                      |                        |
   | signInWithOtp        | select / rpc           | siteverify
   v                      v                        v
Supabase Auth ---- PostgREST ---- Postgres    Cloudflare Turnstile
   | send code          (RLS, security-definer functions, views)
   v
SMS / WhatsApp provider (Twilio or similar)

Contact reveal: server action 302 -> wa.me/<number>?text=...  (number never rendered in HTML)
```

## 2. Request path and layers

1. `src/proxy.ts`: next-intl middleware resolves the locale prefix, then a Supabase server
   client over the request cookies calls `auth.getUser()` so refreshed session cookies are
   written to the response. Skipped for `/api`, `/_next` and static files.
2. Routes under `src/app/[locale]/`. The layout validates the locale and wraps the page in
   the translation provider, header and footer.
3. Server actions in each route's `actions.ts`: parse the form with Zod, call Supabase,
   finish with a locale-aware redirect. Errors come back as `?error=...`, never thrown.
4. `src/lib/`: schemas and filter parsing, phone normalisation, WhatsApp URLs, post
   descriptions, cached places, Turnstile verification, three Supabase client factories.

| Route | Access | Reads | Writes (action) |
|---|---|---|---|
| `/` board | public | `board_posts`, `places`, counts per tab | `signOut` |
| `/p/[id]` | public; Contact needs sign-in | `board_posts`, `match_posts()` (both cached), session | `contactPoster`, `markFound`, `mark_matches_seen()` for the owner |
| `/post/new` | member with profile | session, `places` | `createPost` via `create_post()` |
| `/signin`, `/signin/verify` | anyone | Turnstile site key | `sendCode`, `verifyCode` |
| `/welcome` | signed-in, no profile | session, `get_my_whatsapp()` | `saveProfile` + `set_my_whatsapp()` |
| `/me` | member | `my_posts()` with match counts | none |

## 3. Three database clients

| Client | Key | DB role | Used for | Why |
|---|---|---|---|---|
| `createAnonClient()` (`lib/supabase/anon.ts`) | anon | `anon` | board, post detail, places | no cookies, safe inside `"use cache"`; sees only views without numbers |
| `createClient()` (`lib/supabase/server.ts`) | anon + user JWT from cookies | `authenticated` | header, welcome, all member actions | RLS runs as the member; calls `io()` first so it is never prerendered |
| `createAdminClient()` (`lib/supabase/admin.ts`) | service role | `service_role` | `check_rate_limit()` during sign-in only | limits must run before a user exists; `server-only` |

Rule: cacheable data uses the anon client, user-dependent data uses the cookie client, the
admin client has one call site.

## 4. Data model and security boundary

Three migrations (`supabase/migrations/`). Every table has RLS on and default grants revoked;
browsers get only explicit column-level grants. Views give anonymous visitors a safe
projection. Security-definer functions are the only write paths for posts, numbers and
rate limits.

```
auth.users 1:1 profiles 1:1 profile_contacts   (no grants, no policies)
                 |
                 | owner_id 1:n
                 v
places --from, to_places[1..3]--> posts --> post_contacts <-- profiles (member_id)
                                                 rate_events (standalone)

posts.container_state: empty | loaded | none (flatbed / loose cargo: no sizes, line NONE)
posts.matches_seen_at: when the owner last opened the matches

views:     public_profiles (active profiles, no number)
           board_posts     (live posts joined to public_profiles, with to_places)
functions: create_post(), reveal_contact(), set_my_whatsapp(), get_my_whatsapp(),
           mark_matches_seen() [security definer]
           match_posts(), my_posts(), my_new_matches() [security invoker, read views]
           check_rate_limit() [service_role only]
```

| Object | anon | authenticated | Policy |
|---|---|---|---|
| `profiles` | none | select; insert/update name, company, role, language | read active or own; write own while active |
| `public_profiles` view | select | select | active profiles, no number |
| `profile_contacts` | none | none | reachable only via functions |
| `places` | select | select | everyone reads |
| `posts` | none | select; update `status` only | see own or live; owner flips active -> found |
| `board_posts` view | select | select | live posts with poster name |
| `post_contacts` | none | none | written by `reveal_contact` only |
| `rate_events` | none | none | written by `check_rate_limit`, service_role only |

Validation runs twice on purpose: Zod before the round trip, constraints and function
guards in Postgres. pgTAP tests in `supabase/tests/database/` prove the database side holds
when the app layer is bypassed.

## 5. Sign-in flow

Passwordless. `AUTH_METHOD` selects email (default) or phone; `OTP_CHANNEL` selects SMS or
WhatsApp for phone. Identity rides in a 10-minute httpOnly cookie between the two steps.

1. `sendCode`: honeypot check, Turnstile siteverify (skipped without a secret outside
   production), rate limits via service role (3/h per hashed identity, 10/h per hashed IP),
   `signInWithOtp`, set cookie, redirect to `/signin/verify`.
2. `verifyCode`: rate limit (5 per 10 min per identity), `verifyOtp` writes session cookies,
   delete the cookie, redirect to `/` if a profile exists else `/welcome`.
3. `saveProfile`: insert or update the profile row under RLS, store the number with
   `set_my_whatsapp()`, redirect into the chosen language.

## 6. Posting and contact reveal

Create post: Zod validates, `create_post()` takes 1..3 distinct destinations, requires an
active profile, date within -1..+60 days, fewer than 3 live posts, no identical post in 24 h,
and a slot of 5 per day. A `none` container state drops sizes and sets the line to NONE. Error codes
map to reasons (P0001 limit, P0002 duplicate, P0003 slow, 28000 -> `/welcome`). Redirect to
`/p/[id]`, which carries Open Graph tags for WhatsApp previews.

Mark found: plain update of `status`; the RLS update policy is the only guard.

Route matches: `match_posts(post_id)` returns live posts of the other kind with the same
origin, a shared destination and a date within 7 days, closest date first. It reads only
`board_posts`, so the post page caches it with the anon client and shows it to everyone.
The owner also sees how many arrived since they last looked (`matches_seen_at`); opening
the page calls `mark_matches_seen()`. `/me` lists the member's posts with match counts from
`my_posts()`, and the header badge sums `my_new_matches()` over live posts.

Contact reveal: `contactPoster` calls `reveal_contact(post_id)` as the member. Guards: signed
in, active profile, post live, not own post, number exists. First reveal of a post spends one
of 30 per day and inserts `post_contacts`; repeat reveals are free. The action then 302s to
`wa.me/<number>?text=<summary + post URL>`. The number is never rendered in a page or put in
a share link.

## 7. Caching and rendering

`cacheComponents` and `partialPrefetching` are on.

| Data | Where | Strategy |
|---|---|---|
| places | `getPlaces()` | `"use cache"`, `cacheLife("hours")`, anon client |
| post detail | `p/[id]/page.tsx` | `"use cache"`, stale 60 s / revalidate 120 s / expire 600 s |
| board + counts | `page.tsx` Board | per request (`await io()`, ages depend on the clock), Suspense skeleton |
| session user | header, member pages | per request, `createClient()` calls `io()` before cookies |
| locale layouts | `layout.tsx` | `generateStaticParams` for rw, sw, en |

Board pagination is a keyset cursor `created_at|id` in the URL with a matching partial index.
Filters are GET parameters, so the board works without JavaScript.

## 8. Localisation

Locales rw (default), sw, en, prefix always present. Messages in `messages/<locale>.json`,
loaded per request by `src/i18n/request.ts`. A Vitest test enforces identical key sets and no
empty strings. Actions get the locale as a hidden field and redirect with the locale-aware
`redirect`. Dates use Intl with the request locale; default posting day is Africa/Kigali.

## 9. Rate limits and abuse controls

All limits are rows in `rate_events` counted inside `check_rate_limit()` under a per-key
advisory lock.

| Action | Key | Limit | Enforced by |
|---|---|---|---|
| send code | hashed identity | 3 / hour | `sendCode` (service role) |
| send code | hashed IP | 10 / hour | `sendCode` (service role) |
| verify code | hashed identity | 5 / 10 min | `verifyCode` (service role) |
| create post | user id | 5 / 24 h, max 3 live, no duplicate in 24 h | `create_post()` |
| reveal contact | user id | 30 new reveals / 24 h | `reveal_contact()` |

Also: Turnstile and a honeypot on sign-in, check constraints rejecting links and phone
numbers in notes, Supabase Auth send limits in `supabase/config.jsonc`, `RATE_LIMIT_SALT`
so stored keys are not raw identities.

## 10. Tests, CI and local setup

- Vitest: unit tests beside `lib/board.ts`, `phone.ts`, `validators.ts`, `whatsapp.ts`,
  plus `tests/i18n-parity.test.ts`.
- pgTAP: `supabase/tests/database/` runs RLS and function cases as different JWT subjects.
- Playwright: `npm run e2e` is wired; no spec files checked in yet.
- CI (`.github/workflows/ci.yml`): lint, typecheck, unit tests, build on Node 22. Database
  tests are not in CI yet.
- Local: Supabase CLI on ports 54321-54324, three test phones accept code 123456,
  `npm run seed:demo` seeds demo data and refuses non-local URLs, Next.js workers run as
  threads for low-memory Windows machines.

## 11. Configuration

| Variable | Scope | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | both | endpoint and public key |
| `SUPABASE_SERVICE_ROLE_KEY` | server | admin client for pre-auth rate limits |
| `AUTH_METHOD` | server | `email` (default) or `phone` |
| `OTP_CHANNEL` | server | `sms` or `whatsapp` |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | client / server | bot check; empty secret skips outside production |
| `RATE_LIMIT_SALT` | server | salt for hashed keys |
| `NEXT_PUBLIC_SITE_URL` | both | absolute post URLs in messages and OG tags |

Hosting is not pinned; any host that runs Next.js 16 with server actions will do.

## 12. Not built yet (from the MVP plan)

- Jobs and reviews: `jobs`, `reviews`, two-sided confirmation, blind reveal, one reply,
  `member_stats` view. `post_contacts` already records the evidence they need.
- Moderation: `reports`, `admin_roles`, `audit_log`, `/admin/reports`.
- Member pages: `/u/[id]`, `/settings` with deletion; `/privacy`, `/terms`, `/about`.
- Housekeeping: scheduled expiry of posts and purge of `rate_events` older than 24 h.
  Today expiry is only the `expires_at > now()` predicate, and `rate_events` grows unbounded.
- Post editing, Report button, database tests in CI, Playwright specs, PWA manifest,
  a production SMS/WhatsApp provider.
