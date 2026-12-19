# AI Research Assistant

A web research assistant that turns a question into a short, cited answer.
It searches the web with [Tavily](https://tavily.com), writes the answer from
those sources with an AI model via [OpenRouter](https://openrouter.ai), shows
the numbered citations and source list, and saves your conversation history
per account using [Supabase](https://supabase.com).

**Live app:** <https://ai-research-assistant-blond-nine.vercel.app>

> **Accounts:** self-serve email + password sign-up with email confirmation,
> sign-in, and password reset. Production email delivery needs custom SMTP in
> Supabase - see [Getting started](#getting-started) step 4 and
> [`supabase/README.md`](./supabase/README.md).

## Features

- **Cited answers** — each answer is written only from the retrieved pages and
  links inline `[1]`, `[2]` citations to the source panel.
- **Automatic web search** — Tavily finds relevant pages and their text; only
  a short snippet (not the full page) is sent back to the browser.
- **Saved history** — every question/answer pair is saved in Postgres, listed
  in the sidebar, and reloads from the server on refresh or after signing in
  on another device.
- **Follow-up questions** — asking while a conversation is open adds another
  exchange to it, with the earlier exchanges passed along so follow-ups like
  "Show the skeptics' case" keep their subject in both the search and the
  answer. **New question** starts a fresh conversation.
- **Email + password accounts** — self-serve sign-up with email confirmation,
  sign-in, resend-confirmation, and a password-reset flow, all through Supabase
  Auth with cookie sessions; the home page and every API route require a
  signed-in user.
- **Per-user rate limits** — 10 questions per rolling hour and 50 per rolling
  24 hours. A question that fails to research releases its slot. Quota
  functions run only through the server's service-role client, so signed-in
  browsers cannot call them directly to reset their limits.
- **Fallback model chain** — if one OpenRouter model is rate limited, times out,
  or returns an empty response, the next configured model is tried. Hidden
  reasoning is switched off where an endpoint allows it, and kept at low effort
  with a larger token cap where an endpoint requires reasoning. The chain
  shares one time budget so it finishes inside the route's 60s limit.
- **Responsive workspace** — dark three-column theme (sidebar, conversation,
  sources) that collapses cleanly on mobile, with sources moving below the
  thread on narrower screens.

Suggestion chips are live: they submit their question as a follow-up.

## How it works

```
Browser
  ├─ /login  (app/login/LoginForm.jsx) ──► Supabase Auth (email + password)
  │                                          sets the session cookie
  └─ /  (ResearchAssistant.jsx, client)
        │
        ├─ POST /api/research ───────────► app/api/research/route.js
        │      1. getCurrentUser() ──────► 401 if signed out
        │      2. validate question ─────► 400 if invalid
        │      3. consume_research_quota ─► Postgres (SECURITY DEFINER)  ──► 429 + Retry-After
        │      4. runResearch() ─────────► lib/server/research.js
        │            ├─ tavily.js ───────► Tavily web search (5 sources)
        │            ├─ prompt.js ───────► prompt with numbered sources
        │            └─ llm.js ──────────► OpenRouter model fallback chain
        │      5. saveExchange() ────────► Postgres (RLS) — best effort
        │      6. release_research_quota ► if step 4 failed, free the slot
        │
        ├─ GET /api/conversations ───────► sidebar history list
        └─ GET /api/conversations/[id] ──► reopen a saved conversation
```

### Request lifecycle details

1. A signed-out visitor hitting `/` is redirected to `/login` by `proxy.js`
   and also by the server page (`app/page.js`). The API routes return JSON
   `401` instead of redirecting.
2. `POST /api/research` checks the session, then validates the body: the
   question must be 3–300 characters and `conversationId`, if present, must be
   a UUID.
3. A quota slot is reserved in Postgres before calling any external API, so
   concurrent requests cannot both use the last slot.
4. Research runs: Tavily returns up to 5 pages with extracted text, the prompt
   includes each source's text with `[n]` labels, and the model is asked for a
   short answer with citations. Full page text never leaves the server.
5. The question, answer, and source metadata are saved in one conversation.
   If saving fails, the answer is still returned and the error is logged.
6. If research fails, the reserved quota slot is released.

## Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16.5.1 (App Router, Cache Components enabled) |
| UI | React 19.3.1, plain CSS split by section in `app/styles/` |
| Auth + database | Supabase Auth and Postgres via `@supabase/ssr` and `@supabase/supabase-js` |
| Web search | Tavily Search API |
| Answer model | OpenRouter chat completions with a configurable model fallback chain |
| Hosting | Vercel (production), `next dev` locally |

There is no UI kit, state library, or ORM: components use React state and
`fetch`, and the database schema lives in SQL migration files.

## Project structure

```
app/
  page.js                              Home (server): checks session, loads history, renders workspace
  layout.js                            Root layout, fonts, metadata, CSS imports
  login/page.js                        Login (server): redirects signed-in users to /
  login/LoginForm.jsx                  Sign-in / sign-up / password-reset request form
  reset-password/page.js               Choose-new-password page (opened by a reset email link)
  reset-password/ResetPasswordForm.jsx New password + confirm form
  auth/callback/route.js               Exchanges a sign-up confirmation code for a session cookie
  auth/reset/route.js                  Exchanges a password-reset code for a session cookie
  api/research/route.js                POST /api/research — auth, validation, quota, research, save
  api/conversations/route.js           GET /api/conversations — sidebar history list
  api/conversations/[id]/route.js      GET /api/conversations/[id] — one saved conversation
  styles/*.css                         base, layout, sidebar, chat, composer, sources, auth, utilities

components/
  ResearchAssistant.jsx                Client container: thread state, active conversation, history
  Sidebar.jsx                          History list, dismissible tip, account card, sign-out
  ChatThread.jsx                       Renders exchanges, loading and error states
  Composer.jsx                         Question input and submit button
  SourcesPanel.jsx                     Right rail: numbered sources for the latest answer
  SignOutButton.jsx                    Ends the Supabase session and returns to /login
  SetupNotice.jsx                      Friendly setup screen shown when Supabase env vars are missing

lib/
  client/api.js                        Browser fetch wrappers for the API routes
  server/research.js                   Orchestrates search -> prompt -> answer
  server/tavily.js                     Tavily search client (server only)
  server/prompt.js                     Builds the grounded-answer system/user messages
  server/llm.js                        OpenRouter client with model fallback chain
  server/history.js                    Conversation list/detail/save helpers (RLS-scoped queries)
  server/rate-limit.js                 HOUR_LIMIT / DAY_LIMIT constants and RPC wrappers
  server/errors.js                     AppError class carrying HTTP status and error code
  supabase/config.js                   Shared env-var reader (isSupabaseConfigured, cookie options)
  supabase/client.js                   Browser Supabase client
  supabase/server.js                   Server Supabase client + getCurrentUser()
  supabase/admin.js                    Service-role client (server only, rate-limit RPCs)
  supabase/proxy.js                    Session refresh and optimistic auth redirects
  supabase/auth-callback.js            Shared code-exchange helper for the email link routes

proxy.js                               Next.js 16 proxy (formerly middleware): runs supabase/proxy
supabase/
  migrations/0001_phase5_auth_history.sql          Tables, indexes, RLS policies, triggers, grants
  migrations/0002_phase6_server_only_quota.sql     Service-role-only quota functions
  README.md                            Detailed Supabase and Vercel setup notes
```

### How the pieces connect

- **Server vs. client:** files under `lib/server/` and `lib/supabase/server.js`
  read secret keys and are imported only by server components or API routes.
  Client components import only `lib/client/api.js` and `lib/supabase/client.js`.
- **Security is layered:** `proxy.js` provides smooth redirects and cookie
  refresh, but it is not the security boundary. Each API route checks the
  session itself, and Postgres Row Level Security is the final gate on data.
- **The Supabase `service_role` key stays on the server.** User-data queries
  use the anon key plus the user's session, so RLS still applies. The
  service-role client (`lib/supabase/admin.js`) is imported only by
  `lib/server/rate-limit.js`, and the quota functions are revoked from the
  browser-facing `authenticated` role.
- **Security headers** are set in `next.config.mjs`: a Content-Security-Policy
  (including `frame-ancestors 'none'`), `X-Frame-Options: DENY`,
  `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and
  `Permissions-Policy`. The home page and API responses are marked
  `Cache-Control: private, no-store` so shared caches never store per-user
  content. Session cookies get `Secure` in production (`SameSite=Lax`).
- **Source links** are filtered to `http:`/`https:` URLs before they reach the
  sources panel.

## Getting started

Requirements: Node.js **20.9 or newer**, npm, a Supabase project, a Tavily API
key, and an OpenRouter API key.

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Create `.env.local`**

   Create `.env.local` in the project root and add the following values:

   | Variable | Required | Purpose |
   |---|---|---|
   | `TAVILY_API_KEY` | Yes | Web search — create a free key at <https://app.tavily.com> |
   | `OPENROUTER_API_KEY` | Yes | AI model access — create a key at <https://openrouter.ai/keys> |
   | `OPENROUTER_MODEL` | No | Comma-separated fallback chain, first = preferred. Defaults to free models in `lib/server/llm.js` |
   | `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL (Project Settings → API) |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase anon / publishable key (safe in the browser) |
   | `SUPABASE_SERVICE_ROLE_KEY` | Yes | Supabase `service_role` / secret key, **server-only** (never prefix with `NEXT_PUBLIC_`). Used only by the rate limiter |

   `.env.local` is gitignored. Restart the dev server after editing it.

3. **Set up the database**

   In the Supabase dashboard, open **SQL Editor → New query**, paste the
   contents of
   [`supabase/migrations/0001_phase5_auth_history.sql`](./supabase/migrations/0001_phase5_auth_history.sql),
   and run it. Then do the same for
   [`supabase/migrations/0002_phase6_server_only_quota.sql`](./supabase/migrations/0002_phase6_server_only_quota.sql).
   Both are safe to run again.

   These create the `conversations`, `messages`, and `research_requests`
   tables, their Row Level Security policies, triggers, table grants, and the
   `consume_research_quota` / `release_research_quota` functions (callable
   only by `service_role` after 0002).

4. **Auth settings (email + password)**

   In **Authentication → Sign In / Providers → Email**:

   - Turn **Allow new users to sign up** *on* so the "Create one" form works.
   - Keep **Confirm email** *on* so addresses are verified before signing in.
     Users get a confirmation link; unconfirmed users can request another from
     the sign-in form.
   - In **Authentication → Emails → SMTP Settings**, turn on **Enable Custom
     SMTP** so confirmation and password-reset emails actually arrive.
     Supabase's built-in sender is heavily rate limited. See
     [`supabase/README.md`](./supabase/README.md#custom-smtp) for Resend and
     Brevo values.
   - In **Authentication → URL Configuration**, set **Site URL** to your app
     URL and add both `<your-app-url>/auth/callback` and
     `<your-app-url>/auth/reset` to **Redirect URLs** (keep the
     `http://localhost:3000` versions for local development).

   For local development without SMTP, you can turn **Confirm email** off; the
   sign-up form then logs the user in immediately.

5. **Run the dev server**

   ```bash
   npm run dev
   ```

   On Windows PowerShell where `npm` may be blocked, use `npm.cmd run dev`.
   Open <http://localhost:3000> — signed out, you land on `/login`. Create an
   account with the "Create one" link, or sign in with an existing one.

> If the Supabase variables are missing, the app shows a "Connect Supabase"
> setup screen instead of the workspace.

## Authentication and data isolation

- **Sessions** are stored in HTTP cookies managed by `@supabase/ssr`.
  `proxy.js` refreshes them on page requests so a long-open tab does not lose
  its session. Cookies are `SameSite=Lax` and `Secure` in production. They are
  readable by JavaScript (required by the `@supabase/ssr` browser client), so
  the CSP and lack of unsafe DOM sinks are what keep scripts trustworthy.
- **API guard:** every API route calls `getCurrentUser()` and returns
  `401 not_authenticated` when no valid session exists.
- **Row Level Security:** every row carries `user_id = auth.uid()`.
  Policies on `conversations` and `messages` only allow owners to read and
  write their rows, and the `messages` policy additionally checks that the
  parent conversation belongs to the same user. `research_requests` is fully
  server-managed: users have no table privileges on it at all.
- **Table grants:** the `authenticated` role gets the minimum privileges it
  needs; `anon` gets none. Users cannot read, insert, or edit usage rows.
- **Quota functions:** `consume_research_quota` and `release_research_quota`
  run as `SECURITY DEFINER` and are executable only by `service_role`. The
  server calls them with the service-role client and passes the signed-in
  user's id explicitly. `consume_research_quota` takes a per-user advisory
  lock, counts recent rows, and inserts a row if under both limits;
  `release_research_quota` deletes only a reservation matching both the user
  id and request id.

## API routes

| Route | Method | Success | Notes |
|---|---|---|---|
| `/api/research` | `POST` | `200 { question, answer, sources, conversationId }` | Body: `{ question, conversationId? }`. Errors: `400` invalid body/question, `401` signed out, `429` rate limited with `Retry-After`, `502`/`504` model or search failure, `503` auth or rate-limit storage unavailable |
| `/api/conversations` | `GET` | `200 { conversations: [{ id, title, updatedAt }] }` | Signed-in user's conversations, newest first (up to 50) |
| `/api/conversations/[id]` | `GET` | `200 { conversation, messages: [{ id, question, answer, sources }] }` | `404 not_found` for invalid ids and conversations that do not belong to the caller |
| `/auth/callback` | `GET` | Redirect to `/` | Exchanges a Supabase sign-up confirmation code for a session; on failure redirects to `/login?error=link_failed` |
| `/auth/reset` | `GET` | Redirect to `/reset-password` | Exchanges a Supabase password-reset code for a session; on failure redirects to `/login?error=link_failed` |

Error responses have the shape `{ error: { message, code } }`. The browser
shows `message` to the user, and `code` is available for debugging.

The route declares `maxDuration = 60` because search plus a free OpenRouter
model can take 20–40 seconds.

## Rate limiting

Limits live in `lib/server/rate-limit.js`:

```js
export const HOUR_LIMIT = 10;
export const DAY_LIMIT = 50;
```

Change those numbers and restart — no database migration is needed, because
the values are passed into the `consume_research_quota` function at call time
(through the server-only service-role client).

- Counting is done in Postgres over a rolling 1 hour and rolling 24 hours, so
  limits are shared across all serverless instances and devices.
- A request over a limit gets `429 { error: { code: "rate_limited" } }` with a
  `Retry-After` header in seconds and a friendly "try again in about N
  minutes" message.
- If the research request fails after reserving a slot, the slot is released
  and does not count against the user.
- `cleanup_old_research_requests()` is an optional housekeeping function; rows
  older than 7 days no longer affect limits and can be removed by a scheduled
  job if desired.

## Deployment (Vercel)

The live app is deployed on Vercel from the `main` branch of
`Micmikhai/ai-research-assistant` at
<https://ai-research-assistant-blond-nine.vercel.app>.

To deploy your own copy:

1. Import the repository at <https://vercel.com/new>. Vercel detects Next.js
   automatically — no `vercel.json` is needed.
2. Add the six environment variables from the table above under **Project
   Settings → Environment Variables** (all can be enabled for Production and
   Preview). Never commit `.env.local`.
3. Deploy. If you already ran the earlier migration on this database, run
   `supabase/migrations/0002_phase6_server_only_quota.sql` before the first
   request after deploying — otherwise the quota functions remain callable by
   signed-in browsers.
4. In Supabase **Authentication → URL Configuration**, set **Site URL** to
   the deployment URL and add both `<deployment-url>/auth/callback` and
   `<deployment-url>/auth/reset` to **Redirect URLs**. Configure custom SMTP
   under **Authentication → Emails → SMTP Settings** so confirmation and reset
   emails deliver.
5. Smoke test the live URL: signed-out `/` should redirect to `/login`,
   signed-out API calls should return `401`, and signing in should load your
   history.

See [`supabase/README.md`](./supabase/README.md) for the same steps from the
Supabase side.

## Notes and limitations

- **Free OpenRouter models are shared and intermittent.** A model may be rate
  limited, slow, or return an empty response; the fallback chain tries the next
  one (and retries reasoning-only endpoints at low effort), but occasionally
  all fail or run out of time and the app returns a friendly error while
  releasing the rate-limit slot. Free-tier OpenRouter accounts also have daily
  request caps that can affect busy production use.
- **Email delivery needs custom SMTP in production.** Supabase's built-in
  email sender is heavily rate limited and only meant for testing. Enable
  custom SMTP (Resend, Brevo, SendGrid, etc.) under **Authentication → Emails
  → SMTP Settings** before relying on confirmation or password-reset emails.
- **Public sign-ups share the per-user quota.** Anyone can create an account,
  so the per-account limits do not stop someone from registering multiple
  accounts to consume OpenRouter/Tavily credits. Enable **CAPTCHA** (Cloudflare
  Turnstile or hCaptcha) in Supabase Auth attack protection, or switch
  sign-ups off if the app should stay invite-only.
- **History saving is best-effort.** If the database write fails after the
  answer is generated, the user still sees the answer; the exchange just is
  not saved.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server at <http://localhost:3000> |
| `npm run build` | Production build |
| `npm run start` | Serve the production build locally |

## License

MIT — see [`LICENSE`](./LICENSE).
