# Supabase setup (Phase 5)

Phase 5 adds login, saved conversation history, and per-user rate limiting.
The app uses a Supabase project for **Auth** and **Postgres**. Until the
Supabase environment variables below are set, the app shows a "Connect
Supabase" screen instead of the chat.

## 1. Create the project

1. Go to <https://supabase.com> and create a free project.
2. Wait for the database to finish provisioning (about a minute).

## 2. Create the tables, RLS policies, and rate-limit functions

Open **SQL Editor → New query**, paste the contents of
[`migrations/0001_phase5_auth_history.sql`](./migrations/0001_phase5_auth_history.sql),
and click **Run**. Then do the same for
[`migrations/0002_phase6_server_only_quota.sql`](./migrations/0002_phase6_server_only_quota.sql).

Together the scripts create:

- `conversations` — one row per saved conversation (shown in the sidebar).
- `messages` — the question/answer pairs inside each conversation.
- `research_requests` — one row per accepted question, used for rate limiting.
- Row Level Security policies so users can only read/write their own rows.
- `consume_research_quota` / `release_research_quota` functions used by the API.
  0002 locks them down to `service_role` (`authenticated` users can no longer
  call them directly, and cannot read the usage table).

Both scripts are safe to run again if you update them later — for example,
re-run them after pulling a newer version of the migrations so the table
grants stay in sync.

## 3. Add the environment variables

In **Project Settings → API** (or **Connect**), copy:

- **Project URL**
- **anon / publishable key** (safe in the browser)
- **`service_role` / secret key** (server-only — required for the rate limiter)

Add them to `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

Never prefix the service-role key with `NEXT_PUBLIC_`. It is read only by
`lib/supabase/admin.js`, which is imported only by the server-side rate limiter.
Restart the dev server (`npm.cmd run dev`) after editing `.env.local`.

## 4. Auth settings

In **Authentication → Sign In / Providers → Email**:

- **Allow new users to sign up**: turn this **on** so the "Create one" form on
  `/login` works. Turn it off if you want an invite-only app (sign-ups will
  then show "New sign-ups are turned off right now.").
- **Confirm email**: turn this **on** for production so addresses are verified
  before first sign-in. Turn it **off** only while testing locally without
  SMTP — sign-up then logs the user straight in.
- **Minimum password length**: 8 (the forms ask for at least 8).

The app's email flows use PKCE codes, so the links point at server routes that
exchange the code for a session cookie:

- `/auth/callback` — sign-up confirmation → opens `/`
- `/auth/reset` — password reset → opens `/reset-password`

A failed or expired link redirects to `/login?error=link_failed`, which the
form displays. Reset links only work in the browser that requested them (the
PKCE verifier lives in that browser's cookies).

### Custom SMTP

Supabase's built-in email sender is heavily rate limited and only meant for
testing. For real confirmation and password-reset emails, configure SMTP under
**Authentication → Emails → SMTP Settings** (or **Project Settings → Auth →
SMTP Settings**, depending on dashboard version) and enable **Custom SMTP**.

Two common free options:

**Resend** (recommended if you have a domain)

- Verify your domain in Resend (add the DNS records it shows).
- Host: `smtp.resend.com`
- Port: `465`
- Username: `resend`
- Password: your Resend API key (`re_…`)
- Sender email: an address on the verified domain, e.g. `mira@yourdomain.com`
- Sender name: `Mira`

**Brevo** (works with a single verified sender email, no domain required)

- Verify a sender email under Senders in Brevo.
- Host: `smtp-relay.brevo.com`
- Port: `587`
- Username / password: the SMTP login and SMTP key shown in Brevo's SMTP &
  API settings
- Sender email: the verified sender address
- Sender name: `Mira`

After saving, send a test email from the Supabase dashboard if offered, then
check **Authentication → Emails → Templates** so the "Confirm signup" and
"Reset password" templates match the app (sender name `Mira`).

In **Authentication → URL Configuration**, set:

- **Site URL**: your production URL once deployed, e.g.
  `https://your-app.vercel.app` (keep `http://localhost:3000` for local work).
- **Redirect URLs**: add `http://localhost:3000/auth/callback` and
  `http://localhost:3000/auth/reset` while developing, plus
  `https://your-app.vercel.app/auth/callback` and
  `https://your-app.vercel.app/auth/reset` for production.

### Public sign-up abuse

Because anyone can register, per-account research limits do not stop someone
from creating multiple accounts to spend your OpenRouter/Tavily credits.
Consider turning on **CAPTCHA** (Cloudflare Turnstile or hCaptcha) under
**Authentication → Attack Protection** (the app would also need to pass a
`captchaToken` — see the Supabase Auth docs), and watch your provider usage.

## 5. Limits

The app-level rate limits live in `lib/server/rate-limit.js`:

```js
export const HOUR_LIMIT = 10;
export const DAY_LIMIT = 50;
```

Change those numbers and restart — no database migration is needed. They are
passed into `consume_research_quota` at call time by the server-side
service-role client; the browser cannot call the function directly.

## 6. Deploying to Vercel

1. Push the repository to GitHub and import it at <https://vercel.com/new>.
2. In **Project Settings → Environment Variables**, add:
   - `TAVILY_API_KEY`
   - `OPENROUTER_API_KEY`
   - `OPENROUTER_MODEL` (optional; defaults to the free chain in `llm.js`)
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only — do not prefix with `NEXT_PUBLIC_`)
3. Deploy. Vercel detects Next.js automatically — no `vercel.json` needed.
4. Copy the deployment URL and add it as the Site URL for production in
   Supabase (Authentication → URL Configuration), and add both
   `<deployment-url>/auth/callback` and `<deployment-url>/auth/reset` as
   Redirect URLs. Configure custom SMTP (see section 4) so confirmation and
   reset emails deliver.

## Security notes

- The browser only ever holds the **anon** key; Row Level Security is what
  stops one user from reading another user's conversations.
- The **service-role** key is used only on the server for the rate-limit
  functions (`lib/supabase/admin.js`). Those functions are revoked from the
  `authenticated` role, so a signed-in browser cannot call or bypass them.
- The API route checks the session on every request (`401` when signed out)
  and returns `429` with `Retry-After` when a user is over a limit.
- The proxy (`proxy.js`) only handles session refresh and friendly redirects;
  it is not the security boundary.
- Security headers (CSP, frame blocking, nosniff, referrer and permissions
  policies) and private/no-store caching for per-user pages and API responses
  are configured in `next.config.mjs`.
- Email links exchange their one-time code for a session only at our fixed
  routes (`/auth/callback`, `/auth/reset`); the destination path is fixed by
  the route, so the link parameters cannot cause an open redirect.
