# East Africa Cargo Network Load Board: MVP plan (v1)

## Context

The "East Africa Cargo Network" WhatsApp group (Rwanda, Tanzania, Kenya, Uganda, DRC) is how truck owners and cargo owners find each other. Posts get buried and reposted, and nobody can tell who is reliable. V1 is a small, fast, mobile-first load board with phone sign-in, structured posts, a filtered board, a WhatsApp Contact button, and reviews that can only follow a job both sides confirm. WhatsApp stays the place where people talk. The site is the place where posts are findable, one copy each, and where reputation accumulates.

**Not in v1:** payments, maps, GPS tracking, a mobile app.

**Stack:** Next.js (App Router, TypeScript), Supabase (Postgres, Auth, RLS), Tailwind, Vitest, Playwright.
Note: the NS-E Logistics repo is not on this machine and `cargo/` is empty, so the stack habits above come from your description. See question 1.

---

## 1. Pages

Locale is a URL prefix: `/rw` (default), `/sw`, `/en`. A language switcher is always in the header. All text lives in message files (next-intl).

| Route | Who | What |
|---|---|---|
| `/` Board | public* | Two tabs: **Trucks available** / **Trucks needed**. Filters: from, to, shipping line, size, date. Cards show route, line, size, empty/loaded, trucks, date, poster name and rating, age. Cursor pagination (20 per page), no images. |
| `/p/[id]` Post | public* | Full post, **Contact** (WhatsApp), **Share to WhatsApp**, **Report**. Has Open Graph tags so the link previews nicely in the group. Owner sees **Found, thank you** and **Edit**. |
| `/post/new?type=truck\|load` | member | One-screen form with dropdowns. Under one minute. Defaults: my last location, today's date. |
| `/signin`, `/signin/verify` | anyone | Phone number, then 6-digit code. |
| `/welcome` | new member | Profile: name, company (optional), role, WhatsApp number (pre-filled from the sign-in phone), language. |
| `/me` | member | My posts (active, found, expired), pending job confirmations, my reviews and replies. |
| `/jobs/[id]` | the two parties | Confirm "we worked together", then leave a review. |
| `/u/[id]` Profile | member | Name, company, role, average rating, completed jobs, member since, reviews with replies. **No phone number shown here.** |
| `/settings` | member | Edit profile, language, delete account. |
| `/admin/reports` | admin | Report queue: hide post, hide review, suspend member. Every action is logged. |
| `/privacy`, `/terms`, `/about` | public | Plain-language, in all three languages. |

*Public viewing is a recommendation (question 3). Anonymous visitors see posts and poster names, never phone numbers.

**Light on data:** server components, no client-side data libraries, system fonts, no images except one small logo, filters as URL params (works without JS), 20 cards per page. Target is under about 100 KB of JS and under 150 KB per page on 3G. PWA manifest only (installable, no offline mode in v1).

---

## 2. Database (Postgres on Supabase)

All tables have RLS **on**. The browser never writes counters or ratings. Aggregates are computed by SQL views and triggers.

- **profiles**: `id` (= `auth.users.id`), `full_name`, `company`, `role` (truck_owner | cargo_owner | broker), `language`, `status` (active | suspended | deleted), `created_at`. Readable by any signed-in member. The post and profile pages also need name and rating for anonymous viewers, so there is a `public_profiles` view exposing only name, company, role, rating, job count, `created_at`.
- **profile_contacts**: `user_id`, `whatsapp_e164`. **No SELECT policy at all.** The only way to get a number is the `reveal_contact(post_id)` function (see section 4).
- **places**: `id`, `country`, `name`, `kind` (city | port | border), `sort`. Seed list of corridor points (Dar es Salaam, Kigali, Gisenyi/Rubavu, Goma, Kampala, Mombasa, Nairobi, Rusumo, Kagitumba, Lubumbashi, Bukavu and so on). Includes **Other** with a country picker.
- **posts**: `id`, `owner_id`, `kind` (truck | load), `from_place`, `to_place`, `shipping_lines` (array, from CMA CGM | PIL | MAERSK | MSC | other | none), `sizes` (array of 20ft | 40ft), `container_state` (empty | loaded), `trucks_count` (1–50), `available_on` (date), `note` (max 140 chars), `status` (active | found | hidden), `created_at`, `expires_at` (= `created_at + 7 days`).
  - RLS select: `status='active' AND expires_at > now()`. Owners also see their own.
  - Insert/update: owner only, and only while the account is active.
  - `shipping_lines` and `sizes` are arrays because real posts say "CMA or PIL, 20/40ft" (question 6).
- **post_contacts**: `post_id`, `member_id`, `created_at`. One row per member per post, written by `reveal_contact`. This is the evidence that two people actually got in touch.
- **jobs**: `id`, `post_id`, `owner_id`, `partner_id`, `owner_confirmed_at`, `partner_confirmed_at`, `completed_at`. Constraints: `owner_id <> partner_id`; `partner_id` must exist in `post_contacts` for that post; unique `(post_id, partner_id)`.
- **reviews**: `id`, `job_id`, `reviewer_id`, `reviewee_id`, `stars` (1–5), `comment` (max 280), `reply` (max 280, nullable), `replied_at`, `created_at`, `status`. Unique `(job_id, reviewer_id)`. Insert is allowed only through a function that checks the job is completed.
- **reports**: `id`, `reporter_id`, `target_type` (post | profile | review), `target_id`, `reason` (scam | spam | fake_job | abusive | other), `detail`, `status`, `handled_by`, `created_at`. Unique `(reporter_id, target_type, target_id)`.
- **rate_events**: `key`, `action`, `created_at`. Backs the rate limits (see section 5). Old rows are purged daily.
- **admin_roles**, **audit_log**: who is an admin; every moderation action with who, what and when.
- **Views**: `member_stats` (average rating, review count, completed jobs per member). `board_posts` (active posts joined with `public_profiles`).
- **Scheduled job (pg_cron)**: set expired posts to `expired`, delete rate events older than 24 hours.

---

## 3. How reviews stay honest

The rule is simple: **no confirmed job, no review.**

1. **Contact is logged.** Tapping Contact calls `reveal_contact`, which records a `post_contacts` row. That row proves two members connected over that post.
2. **The owner picks the partner.** When the owner taps "Found, thank you", they choose "I found them through this site" and pick from the members who tapped Contact on that post (or "found elsewhere", which creates no job and so no review). No free-typed names.
3. **The partner confirms.** The partner gets an in-app prompt, and a WhatsApp link the owner can send, saying "Did you work with X on this post?" Both confirmations (`owner_confirmed_at` and `partner_confirmed_at`) set `completed_at`. A job exists only once both have confirmed.
4. **One review each, per job.** Unique `(job_id, reviewer_id)`. Stars 1–5 plus a short comment. Self-review is blocked by constraint.
5. **Blind reveal.** Both reviews appear at the same moment: when the second one is posted, or 7 days after the job completes. This stops retaliation ("you gave me 1 star so I'll give you 1").
6. **One reply.** The reviewed person can reply once, 280 characters. They cannot delete or edit the review.
7. **No edits, no self-service deletion.** A review changes only through an admin after a report, and the action is written to `audit_log`.

**Resisting fake jobs (two accounts praising each other):**
- One phone number = one account. Phone verification is the identity.
- A new account must be at least 24 hours old, and the post at least 1 hour old, before a job can be confirmed.
- Repeat pairs count once: the same two members count at most once per 90 days towards average rating and job count.
- Cap of 3 job confirmations per member per day.
- Profiles always show the **number of jobs next to the stars** ("4.8 · 2 jobs"), so a thin record looks thin.
- Reviews show a "Confirmed job" label with the route (not the date of the post only).
- Reported reviews are hidden pending admin review.
- Admin can see pair patterns (same two members repeatedly, reviews all from accounts under 7 days old).

Honest limit: this stops casual abuse and drive-by fake reviews. A determined group with several real SIM cards can still collude. The pair rule, the age rules and admin review make it expensive and visible, not impossible.

---

## 4. Personal data we keep, and why

| Data | Why | Who sees it |
|---|---|---|
| Phone number (sign-in) | Identity, one account per person, anti-spam | Nobody except the auth system and admin |
| WhatsApp number | The Contact button | Signed-in members, **only one at a time** via `reveal_contact`, limited to 30 reveals per day per member, every reveal logged. There is no bulk read, so a scraper can't harvest the list. |
| Name | Trust | Public |
| Company (optional) | Trust | Public |
| Role | Context | Public |
| Language | Show the site in it | Self |
| Contact taps (`post_contacts`) | Proves two members connected, so reviews can be verified | The two parties and admin |
| Reviews, replies, jobs | Reputation | Reviews public once revealed; jobs to the two parties |
| Reports | Moderation | Admin |
| Rate-limit keys (hashed IP, phone) | Stop spam and SMS fraud | System only, deleted after 24 hours |

**We do not collect:** email, ID documents, GPS or location history, photos, payment data, contacts lists. No third-party ad or tracking scripts. Analytics, if any, are cookie-less and aggregate.

**Retention and deletion:** expired posts are deleted after 90 days. Deleting an account removes name, company, WhatsApp and phone, and open posts. Reviews and replies are kept but shown as "Former member" (so reputation of others isn't rewritten), and this is stated in the privacy page. Logs of contact taps are deleted with the account.

**Law:** data-protection laws apply in all five countries (for example Rwanda 058/2021, Kenya DPA 2019, Uganda 2019, Tanzania 2022). Plan: a plain-language privacy page, a consent checkbox at sign-up, a delete-my-data button. A local lawyer should check the wording before public launch.

---

## 5. Phone sign-in, and what it costs

**Flow:** enter number (country-code picker limited to +250, +255, +254, +256, +243) → Supabase Auth sends a 6-digit code (`signInWithOtp`) → enter code (`verifyOtp`) → first time goes to `/welcome`. Sessions last a long time (refresh tokens), so most people sign in once per phone.

**The provider is the cost.** Supabase doesn't send SMS itself. Phone sign-in needs an SMS provider (Twilio, MessageBird, Vonage, or a custom provider through Supabase's Send SMS hook, for example Africa's Talking, which is built for these countries). Because everyone is on WhatsApp, Supabase can also send the code **over WhatsApp** (Twilio WhatsApp channel), which is often cheaper than SMS in this region and more reliably delivered.

Rough, **unverified** figures. I will check current price sheets before we commit:

| Item | Estimate |
|---|---|
| SMS code, East Africa and DRC | about US$0.03–0.15 per code, depending on country and provider. DRC is usually the most expensive. Twilio Verify adds about US$0.05 per successful verification on top. |
| WhatsApp code (authentication template) | about US$0.02–0.05 per code |
| 1,000 new members, one code each | about US$30–150 one-off |
| Re-sign-ins (new phone, expired session) | roughly 20% extra per month |
| Supabase | Free tier works for building. Pro is about US$25/month and is recommended at launch (daily backups, no auto-pause). |
| Hosting (Vercel Pro or similar) | about US$20/month. The free tier forbids commercial use. |

**Biggest risk is SMS pumping fraud** (bots requesting thousands of codes to numbers they own, and you pay for each). Defences, all in v1:
- Cloudflare Turnstile on the "send code" button.
- Allow-list of country codes only.
- Per phone: 3 codes per hour. Per IP: 10 codes per hour. Daily global cap with an alert at 80% of budget.
- Short code lifetime (5 minutes), 5 attempts per code.
- Optional reduce-cost step: WhatsApp channel first, SMS as fallback.

---

## 6. Spam and abuse protection (same habits as NS-E)

- **Rate limits** (enforced in Postgres functions and server actions, using `rate_events`): 5 new posts per day, 3 active posts per member, 30 contact reveals per day, 10 reports per day, 3 job confirmations per day, 10 code requests per IP per hour.
- **Duplicate guard:** same member, same route, same size within 24 hours shows "You already have this post. Renew it instead?"
- **Note field:** URLs and phone numbers are rejected. This stops people routing around the Contact button.
- **Honeypot field** and Turnstile on sign-in.
- **Reports:** 3 reports from different members auto-hide a post until an admin looks.
- **Suspended members:** posts hidden, cannot sign in, cannot contact.
- **Security headers and CSP**, input validation with Zod on every server action, no service-role key in the browser.

---

## 7. WhatsApp: Contact and Share

- **Contact:** `reveal_contact(post_id)` (signed-in only, rate-limited, logs `post_contacts`) returns the number. The browser opens `https://wa.me/<number>?text=<localized message>`. Example (Kinyarwanda, English shown): "Hello, I saw your post on the Cargo Network: 2 trucks, Dar es Salaam → Kigali, 40ft MAERSK, 12 Dec. <link>". The post link makes the chat traceable.
- **Share:** `https://wa.me/?text=<localized summary + /p/[id]>`. The post page has Open Graph tags (route, size, date) so the preview looks good in the group. No number appears in the shared text.

---

## 8. Languages

Kinyarwanda first (default), Kiswahili, English. next-intl with `/rw`, `/sw`, `/en`. First visit picks language from the browser, then remembers a cookie. Dropdown values (lines, sizes, places) are stored as codes and translated at display time. A test fails the build if any key is missing in any language. **Translations need review by native speakers** before launch: I will draft, you or someone you trust must check the Kinyarwanda and Kiswahili.

---

## 9. Tests

- **Database (pgTAP via `supabase test db`):** RLS for every table. Anonymous cannot read `profile_contacts`; member cannot read others' numbers except through `reveal_contact`; expired and found posts invisible; cannot insert a review without a completed job; cannot review twice; cannot review self; reply only once and only by the reviewee; aggregates correct.
- **Unit (Vitest):** validators (Zod), expiry maths, WhatsApp link builder (encoding, locale), rate-limit helper, rating aggregation rules (pair rule).
- **End-to-end (Playwright, mobile viewport, throttled network):** sign-in with a test OTP, post in under a minute, filter the board, Contact opens `wa.me`, mark Found, two-party confirmation, blind-reveal review, report.
- **i18n parity test**, accessibility checks (axe) on the main pages, page-weight budget check in CI.
- CI on every push (lint, typecheck, unit, database tests, e2e).

---

## 10. Build order

1. Scaffold: Next.js, Tailwind, Supabase local, i18n, CI, test harness.
2. Auth: phone OTP, Turnstile, rate limits, profile onboarding.
3. Posts and board: form, filters, expiry, Found.
4. WhatsApp: Contact (`reveal_contact`) and Share, Open Graph.
5. Jobs and reviews: confirmation flow, blind reveal, reply, aggregates.
6. Reports and admin queue, audit log.
7. Translations review, privacy and terms pages, performance pass, security review.
8. Soft launch: invite 20–30 members from the WhatsApp group, watch costs and abuse for two weeks, then open to the whole group.

---

## 11. Questions for you

1. **NS-E Logistics:** I can't find it on this machine. Where is it, or can you confirm: Next.js App Router with TypeScript, Vercel hosting, Vitest and Playwright, and which rate-limit tool (Postgres-based, as planned here, or Upstash)?
2. **Code delivery:** SMS, WhatsApp, or WhatsApp first with SMS fallback? What monthly budget for codes should I design the daily cap around?
3. **Public or members-only board?** I recommend public viewing (names and posts, no numbers), so shared links open and preview in WhatsApp. Members-only is safer for privacy but weaker for growth.
4. **Moderation:** who are the admins and who reads reports? Is it you alone at first?
5. **Translations:** who will check the Kinyarwanda and Kiswahili?
6. **Multi-select:** examples say "CMA or PIL" and "20/40ft". OK to let a post list several lines and both sizes? (Planned: yes.)
7. **Places:** is a fixed place list plus "Other" right? Please send the towns and borders that matter most, or accept my draft.
8. **Roles:** can a broker, or anyone, post both kinds (Truck and Load)? (Planned: yes, role is only a label.)
9. **Renew:** may an owner renew a post for another 7 days? (Not asked for. I'd allow it once, to cut repost clutter.)
10. **Name and domain:** what should the site be called, and do you have a domain?
11. **Group admins:** do the group's admins know and agree? Their endorsement drives adoption.
12. **Legal:** will you get a local lawyer to check the terms and privacy pages before launch?

---

## Verification (once built)

`supabase test db` (RLS suite), `npm test` (unit), `npm run e2e` (Playwright mobile), `npm run build` (check page-weight budget), then a manual pass on a low-end Android phone on mobile data in all three languages.

## On approval

Save this document as `docs/plans/mvp.md` in the repository. No code is written until you say so.
