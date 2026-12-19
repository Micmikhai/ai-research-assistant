# AI Research Assistant

Ask a question, and Mira — the assistant in this app — searches the web, reads
the most relevant pages, and writes a short answer with numbered citations you
can click to check her work. Your questions and answers are saved per account,
so you can come back to them later.

**Live app:** <https://ai-research-assistant-blond-nine.vercel.app>

Mira is built with **Next.js** (the website and its server code), **Supabase**
(accounts and the database), **Tavily** (web search), and **OpenRouter** (the AI
models that write the answer).

> **Accounts:** people can sign up themselves with email and password, confirm
> their email, and reset a forgotten password. If you are running your own copy,
> see [Getting started](#getting-started) for the email settings you need.

---

## What you can do

- **Get cited answers.** Every answer is written *only* from the pages found
  during the search, and inline `[1]`, `[2]` markers match the source list.
- **Ask follow-ups.** While a conversation is open, a new question is added as
  another exchange. Earlier exchanges are passed along, so follow-ups like
  "What about the skeptics?" stay on topic. **New question** starts fresh.
- **Check the sources.** The right-hand panel shows each page's title, site,
  snippet, and a link. Sources are read on the server; only short snippets are
  sent to the browser.
- **Keep your history.** Each question/answer pair is saved in Postgres and
  listed in the sidebar. It reloads after a refresh or when you sign in on
  another device.
- **Stay within limits.** Each account gets 10 questions per rolling hour and
  50 per rolling 24 hours. A failed question does not use up a slot.
- **Use it on a phone.** The three-column layout becomes a focused single-column
  app: history and account slide in from a left drawer, sources open in a bottom
  sheet from a citation chip or the "N sources read" pill, and the composer stays
  pinned at the bottom.

---

## How it works

Here is the whole app in one picture:

```
Browser
  ├─ /login  (sign in, sign up, or reset a password)
  │     └─► Supabase Auth ──► sets a session cookie
  │
  └─ /  (the workspace)
        ├─ POST /api/research ─────────► app/api/research/route.js
        │     1. Is the user signed in?          no  → 401
        │     2. Is the question valid?          no  → 400
        │     3. Reserve a quota slot            full → 429
        │     4. Search + write the answer
        │          ├─ Tavily: find up to 5 pages
        │          ├─ Build a prompt with those pages as [1]…[5]
        │          └─ OpenRouter: write the cited answer
        │     5. Save the exchange (best effort)
        │     6. If step 4 failed, give the slot back
        │
        ├─ GET /api/conversations ──────► sidebar history
        └─ GET /api/conversations/[id] ─► reopen one conversation
```

In plain words:

1. **You sign in.** Supabase checks your email and password and gives the
   browser a cookie. Every later request carries that cookie.
2. **You ask a question.** The browser sends it to `/api/research`.
3. **The server checks you.** Signed out? `401`. Too short or too long? `400`.
   Over your limit? `429` with a "try again later" message.
4. **A slot is reserved first.** This happens in the database *before* any paid
   API is called, so two fast requests cannot both sneak past the limit.
5. **The research runs.** Tavily returns up to five pages with their text. The
   server builds a prompt that numbers each page, and the model is told to use
   only those pages and cite them. If one model is busy, the next one is tried.
6. **The answer is saved and returned.** If saving fails, you still see the
   answer — it just will not appear in history.
7. **If anything fails, the slot is released**, so a bad model day does not
   eat your questions.

---

## Tech stack

| Part | What is used |
|---|---|
| Website + server | Next.js 16.5.1 (App Router) |
| Screens | React 19.3.1 with plain CSS files in `app/styles/` |
| Accounts + database | Supabase Auth and Postgres, accessed with `@supabase/ssr` |
| Web search | Tavily Search API |
| Answer writing | OpenRouter chat completions, with a fallback list of models |
| Hosting | Vercel (production), `next dev` (local) |

There is no UI kit, state library, or ORM. Components use React state and
`fetch`, and the database is defined by SQL files in `supabase/migrations/`.

---

## Getting started

You need **Node.js 20.9 or newer**, npm, and free accounts at Supabase, Tavily,
and OpenRouter.

### 1. Install the code

```bash
git clone https://github.com/Micmikhai/ai-research-assistant.git
cd ai-research-assistant
npm install
```

### 2. Create `.env.local`

Make a file called `.env.local` in the project root (it is gitignored, so it
never goes to GitHub) and add:

| Variable | Needed | What it is |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase's public ("anon") key — safe in a browser |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Supabase's secret key — **server only**, never put `NEXT_PUBLIC_` on it |
| `TAVILY_API_KEY` | Yes | Web search key from <https://app.tavily.com> |
| `OPENROUTER_API_KEY` | Yes | AI key from <https://openrouter.ai/keys> |
| `OPENROUTER_MODEL` | No | Comma-separated model list; defaults to free models in `lib/server/llm.js` |

`NEXT_PUBLIC_` means "this value is visible in the browser". The service-role
key must **not** have that prefix: it can read and write everything, so it is
used only on the server (by the rate limiter) and must never be shared.

Restart the dev server after editing `.env.local`.

### 3. Create the database tables

In Supabase, open **SQL Editor → New query** and run these two files, in order:

1. [`supabase/migrations/0001_phase5_auth_history.sql`](./supabase/migrations/0001_phase5_auth_history.sql)
2. [`supabase/migrations/0002_phase6_server_only_quota.sql`](./supabase/migrations/0002_phase6_server_only_quota.sql)

They create the `conversations`, `messages`, and `research_requests` tables,
their safety rules ("Row Level Security"), triggers, and the quota functions.
Both are safe to run again.

### 4. Set up accounts and email

In the Supabase dashboard, under **Authentication**:

- **Sign In / Providers → Email**
  - Turn **Allow new users to sign up** *on* if you want anyone to register.
    Turn it off to keep the app invite-only.
  - Keep **Confirm email** *on* so addresses are verified before first use.
- **Emails → SMTP Settings**
  - Turn on **Enable Custom SMTP**. Supabase's built-in mailer is only for
    testing and is heavily rate limited, so real users often never get their
    email. The free plans from Brevo or Resend work well; exact values are in
    [`supabase/README.md`](./supabase/README.md#custom-smtp).
- **URL Configuration**
  - **Site URL:** your app's address, e.g.
    `https://ai-research-assistant-blond-nine.vercel.app`
  - **Redirect URLs:** add both `<your-app-url>/auth/callback` and
    `<your-app-url>/auth/reset` (plus the `http://localhost:3000` versions for
    local development).

If you are just testing locally and do not want to set up email yet, turn
**Confirm email** *off*. Sign-up then signs the user in immediately.

### 5. Run it

```bash
npm run dev
```

On Windows PowerShell, if plain `npm` is blocked, use `npm.cmd run dev`.

Open <http://localhost:3000>. Signed out, you land on `/login`: create an
account with **Create one**, or sign in with an existing one.

> If the Supabase variables are missing, the app shows a friendly "Connect
> Supabase" setup screen instead of the workspace.

---

## Accounts and email links

There are three email flows, and they are easy to mix up:

| Flow | Where it starts | What the email opens |
|---|---|---|
| Sign up | `/login` → **Create one** | `/auth/callback`, then `/` |
| Forgot password | `/login` → **Forgot password?** | `/auth/reset`, then `/reset-password` |
| Resend confirmation | `/login` after an "unconfirmed email" error | `/auth/callback`, then `/` |

**Why the links go through the server:** Supabase emails contain a one-time
code. Instead of trusting the URL to say where to go, our server routes
exchange that code for a session and then redirect to a path **fixed in code**
(`/` or `/reset-password`). That means the link cannot be edited to send someone
to another website.

**One small catch:** a reset link only works in the same browser that asked for
it. The browser holds a short-lived secret ("PKCE verifier") that proves the
request came from there. That is a security feature; it also means clicking a
reset link on your phone after requesting it on your laptop will not work.

**Before real users arrive:**

- Configure custom SMTP (see step 4) or confirmation and reset emails may never
  arrive.
- Add the redirect URLs to Supabase, or links may fall back to the wrong site.
- Remember that anyone can create an account. Per-account limits do not stop
  somebody from making several accounts to use your API credits. Enable
  **CAPTCHA** (Cloudflare Turnstile or hCaptcha) under **Authentication →
  Attack Protection** if that concerns you — the forms would also need to pass a
  `captchaToken`, which is a small code change. Or switch sign-ups off.

---

## Project structure

```
app/
  layout.js                          Root layout: fonts, metadata, CSS
  page.js                            Home: checks the session, loads history, shows the workspace
  styles/                            One CSS file per area (base, layout, sidebar, chat, …)

  login/page.js                      Login page (sends signed-in users to /)
  login/LoginForm.jsx                Sign in / sign up / forgot password, with friendly messages

  reset-password/page.js             "Choose a new password" page (opened by a reset email)
  reset-password/ResetPasswordForm.jsx  New password + confirm

  auth/callback/route.js             Turns a sign-up confirmation code into a session, then opens /
  auth/reset/route.js                Turns a password-reset code into a session, then opens /reset-password

  api/research/route.js              POST /api/research: auth → validate → quota → research → save
  api/conversations/route.js         GET /api/conversations: the sidebar list
  api/conversations/[id]/route.js    GET one saved conversation with its messages

components/
  ResearchAssistant.jsx              The workspace: thread state, active conversation, history
                                     (also renders the phone top bar, scrim, and overlay state)
  Sidebar.jsx                        History list, tip, account card, sign-out; slide-in drawer on phones
  ChatThread.jsx                     Draws exchanges, loading state, and errors
  Composer.jsx                       The question box and send button
  SourcesPanel.jsx                   Sources behind the latest answer; right rail on desktop, bottom sheet on phones
  SignOutButton.jsx                  Ends the session and returns to /login
  SetupNotice.jsx                    Shown when Supabase is not configured yet

lib/
  client/api.js                      Browser-side fetch helpers for the API routes
  server/research.js                 Runs search → prompt → answer
  server/tavily.js                   Talks to Tavily (server only)
  server/prompt.js                   Builds the "use only these sources" prompt
  server/llm.js                      Talks to OpenRouter, tries models in order
  server/history.js                  Loads and saves conversations (always scoped to the user)
  server/rate-limit.js               Limit numbers and quota function calls
  server/errors.js                   A small error type carrying an HTTP status and code
  supabase/config.js                 Reads env vars, checks setup, shared cookie settings
  supabase/client.js                 Supabase client for the browser
  supabase/server.js                 Supabase client for the server + getCurrentUser()
  supabase/admin.js                  Secret-key client, used only by the rate limiter
  supabase/proxy.js                  Refreshes sessions and does friendly redirects
  supabase/auth-callback.js          Shared code-exchange logic for the two email routes

proxy.js                             Next.js 16 "proxy" (formerly middleware): runs on each request
supabase/
  migrations/0001_…sql               Tables, indexes, RLS rules, triggers, grants
  migrations/0002_…sql               Server-only quota functions
  README.md                          More detailed Supabase/Vercel setup notes
```

### How the files fit together

- **Two worlds: browser and server.** Files in `lib/server/` and
  `lib/supabase/server.js` can see secrets, so they are imported only by server
  code. Client components import only `lib/client/api.js` and
  `lib/supabase/client.js`. If a secret ever needed to be in a client file, Next
  would expose it — this split is what prevents that.
- **The page fetches history on the server.** `app/page.js` reads the session,
  loads the conversation list, and passes it to `ResearchAssistant.jsx`, which
  then handles everything interactive.
- **Saving a question is the server's job.** The browser never writes to the
  database directly; it calls `/api/research`, and the server saves the result.

---

## API routes

| Route | Method | Success | What it does |
|---|---|---|---|
| `/api/research` | `POST` | `200 { question, answer, sources, conversationId }` | Body: `{ question, conversationId? }`. Answers a question and saves it |
| `/api/conversations` | `GET` | `200 { conversations: [{ id, title, updatedAt }] }` | The signed-in user's conversations, newest first (up to 50) |
| `/api/conversations/[id]` | `GET` | `200 { conversation, messages: [...] }` | One conversation with its question/answer pairs |
| `/auth/callback` | `GET` | Redirect to `/` | Confirms a new account |
| `/auth/reset` | `GET` | Redirect to `/reset-password` | Opens the password-reset form |

`POST /api/research` errors:

| Status | Code | Meaning |
|---|---|---|
| `400` | `invalid_json`, `question_too_short`, `question_too_long` | The body is not JSON, or the question is not 3–300 characters |
| `401` | `not_authenticated` | No valid session |
| `429` | `rate_limited` | Hourly or daily limit reached; `Retry-After` says how long to wait |
| `502` / `504` | `search_failed`, `search_rate_limited`, `llm_failed`, `llm_timeout`, … | Tavily or the models failed |
| `503` | `auth_not_configured`, `rate_limit_unavailable` | A setting or key is missing; nothing was charged |

Errors always look like `{ error: { message, code } }`. The browser shows
`message` to the user; `code` is for debugging.

The research route allows up to **60 seconds** (`maxDuration = 60`), because a
web search plus a free AI model can take 20–40 seconds.

---

## Rate limiting

The limits live in `lib/server/rate-limit.js`:

```js
export const HOUR_LIMIT = 10;
export const DAY_LIMIT = 50;
```

Change the numbers, restart, and you are done — no migration is needed because
the values are passed into the database function on each call.

How it behaves:

- **Rolling windows.** "10 per hour" means the last 60 minutes, not a clock
  hour; the same for 50 per 24 hours.
- **Shared across everything.** Counting happens in Postgres, so all serverless
  copies of the app and all of a user's devices see the same count.
- **Reserve first, release on failure.** A slot is taken before paid APIs run
  and returned if research fails.
- **Server-only.** The functions that count usage are executable only by the
  server's secret key. A signed-in browser cannot call them to reset its own
  limits.
- **Housekeeping is optional.** `cleanup_old_research_requests()` deletes rows
  older than 7 days; those rows no longer affect limits anyway.

---

## Security in plain terms

- **Sign-in is checked twice.** `proxy.js` gives smooth redirects, but each API
  route also calls `getCurrentUser()` itself. Redirects are convenience; the
  route check is the real lock.
- **The database enforces ownership.** Every row has a `user_id`. Postgres "Row
  Level Security" rules mean users can only read and write their own
  conversations and messages, even if they call the database directly.
- **The secret key stays on the server.** Normal queries use the public key plus
  the user's session, so those rules apply. The `service_role` client
  (`lib/supabase/admin.js`) is used by one file only, the rate limiter, and the
  quota functions are revoked from the browser-facing role.
- **Security headers.** `next.config.mjs` sends a Content-Security-Policy
  (blocks unknown scripts, frames, and objects), `X-Frame-Options: DENY`,
  `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`.
- **Private caching.** The home page and API responses are sent with
  `Cache-Control: private, no-store`, so shared caches never keep one user's
  content for another.
- **Cookies.** Session cookies are `SameSite=Lax` and `Secure` in production.
  They are readable by JavaScript because Supabase's browser client needs that;
  the CSP and the lack of unsafe DOM writes are what keep that safe.
- **Links are checked.** Source URLs must start with `http:` or `https:` before
  they reach the sources panel.
- **Email links cannot redirect elsewhere.** The destination is fixed by the
  route, and the reset request always says "if an account exists" so it does not
  reveal which emails are registered.

---

## Deploying to Vercel

The live app deploys from the `main` branch of
`Micmikhai/ai-research-assistant`.

To deploy your own copy:

1. Import the repo at <https://vercel.com/new>. Vercel detects Next.js; no
   `vercel.json` is needed.
2. Add the six variables from the env table under **Project Settings →
   Environment Variables**. Enable them for Production (and Preview if you
   want previews to work; without the service-role key, asking on a preview
   returns `503 rate_limit_unavailable`).
3. Deploy. If the database was set up earlier, make sure migration `0002` has
   been run; otherwise the quota functions are still callable by signed-in
   browsers.
4. In Supabase, set the **Site URL** to the deployment URL, add
   `<deployment-url>/auth/callback` and `<deployment-url>/auth/reset` to
   **Redirect URLs**, and configure custom SMTP.
5. Smoke test: signed-out `/` should redirect to `/login`, signed-out API calls
   should return `401`, and signing in should load history.

More Supabase-specific notes (including Brevo/Resend SMTP values) are in
[`supabase/README.md`](./supabase/README.md).

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Setup screen instead of the app | Supabase env vars missing | Fill `.env.local` and restart |
| Asking returns `503 rate_limit_unavailable` | `SUPABASE_SERVICE_ROLE_KEY` missing | Add it to `.env.local` / Vercel, then redeploy |
| Asking returns `503 auth_unavailable` | Anon key/URL wrong or Supabase down | Check the Supabase variables |
| Confirmation/reset email never arrives | No custom SMTP, or it went to spam | Configure SMTP; check Brevo/Resend logs and spam |
| Email link lands on `localhost` or fails | Redirect URLs not allowed in Supabase | Add `/auth/callback` and `/auth/reset` under URL Configuration |
| Reset link says invalid | Opened in a different browser than requested, or expired | Request a new link in the browser you will use |
| "All models busy or timed out" | Free OpenRouter models are shared | Wait a minute and retry; a failed ask does not use a slot |
| `next dev` refuses to start | Another dev server is already on port 3000 | Stop the old process, then start again |
| `npm` is blocked in PowerShell | Windows execution policy | Use `npm.cmd run dev` / `npm.cmd run build` |

---

## Notes and limitations

- **Free AI models are shared and intermittent.** A model can be rate limited,
  slow, or return nothing. The app tries the next one and retries
  reasoning-only models at low effort, but occasionally all fail; you get a
  friendly error and your quota slot is returned.
- **History saving is best-effort.** If the database write fails after an
  answer, you still see the answer, but it will not be in the sidebar.
- **Email needs real SMTP in production.** Supabase's built-in sender is for
  testing only. Also, mail sent "from" a free Gmail address may land in spam;
  using your own domain later improves deliverability.
- **Public sign-ups share per-account limits.** Multiple accounts mean multiple
  quotas. Use CAPTCHA or invite-only sign-ups if that matters for your usage
  costs.
- **Previews need the key too.** With the service-role key set for Production
  only, asking on a Preview deployment returns `503 rate_limit_unavailable`.

---

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server at <http://localhost:3000> |
| `npm run build` | Create a production build |
| `npm run start` | Serve the production build locally |

---

## License

MIT — see [`LICENSE`](./LICENSE).
