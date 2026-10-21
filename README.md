# FossPedia Quiz System

A scheduled **live quiz** platform built with Next.js.
Organisers (admins) create quizzes with a start/end window, participants take part while the
window is open, and **results, correct answers and leaderboards are revealed only after the
window closes**.

---

## Features

- **Email/password accounts** with hashed passwords (`bcryptjs`) and signed, HTTP-only session
  cookies (`jose`).
- **GitHub sign-in** (optional) on `/login` and `/register`, with automatic linking to an
  existing account when GitHub has verified the same email.
- **Scheduled quizzes** — every quiz has an `opens`/`closes` window shown in **IST** (UTC+5:30).
  Phases: `DRAFT`, `UPCOMING`, `LIVE`, `ENDED`, `ARCHIVED`.
- **Live participant flow** — start/resume an attempt, autosaved answers, countdown timer and
  automatic submit when the timer expires.
- **Gated results** — scores, per-question feedback and correct answers stay hidden until the
  window closes. Admins can preview at any time.
- **Leaderboards** — a per-quiz leaderboard and a global leaderboard that only counts finished
  quizzes. Both auto-refresh live.
- **Admin console** — create/edit quizzes, add/edit questions and options, mark the correct
  option, reorder questions and options, validate before publishing, and a **live monitor** that
  polls participants/scores every 4 seconds.
- **Role-based access** — the first registered account becomes an admin; `/admin` is blocked for
  regular users (also enforced in middleware).

## Tech stack

| Layer     | Choice                                   |
| --------- | ---------------------------------------- |
| Framework | Next.js 15 (App Router, React 19)        |
| Database  | PostgreSQL (Supabase or local Docker)    |
| ORM       | Prisma 6                                 |
| Auth      | `jose` JWT cookies + `bcryptjs`, optional GitHub OAuth |
| Data      | SWR for polling live views               |
| UI        | Tailwind CSS                             |

---

## Prerequisites

- **Node.js 18.18+** (Node 20+ recommended) and npm.
- A **PostgreSQL database**. Pick one:
  - **Supabase** (hosted) — use the *direct* connection string, or
  - **Local Docker** — a `docker-compose.yml` is included (Postgres 18 on port 5432), or
  - Any other reachable PostgreSQL instance.

---

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

```bash
cp .env.example .env
```

Then edit `.env`:

| Variable              | Required | Notes                                                                 |
| --------------------- | -------- | --------------------------------------------------------------------- |
| `DATABASE_URL`        | yes      | PostgreSQL connection string.                                         |
| `AUTH_SECRET`         | yes      | Long random string used to sign session cookies.                      |
| `AUTH_GITHUB_ID`      | no       | GitHub OAuth app client id, enables "Sign in with GitHub".            |
| `AUTH_GITHUB_SECRET`  | no       | GitHub OAuth app client secret.                                      |
| `SEED_ADMIN_EMAIL`    | no       | Admin login created by the seed (default `admin@example.com`).        |
| `SEED_ADMIN_PASSWORD` | no       | Admin password (default `admin12345`).                               |
| `SEED_ADMIN_NAME`     | no       | Admin display name (default `Quiz Admin`).                           |

Generate a secret with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**Supabase:** in the Supabase dashboard go to
*Project Settings → Database → Connection string → "Direct connection"* (port `5432`) and paste it
as `DATABASE_URL`. The direct (non-pooled) URL is the most reliable for `db push`/migrations.

Then set in `.env`:

```env
DATABASE_URL="postgresql://quiz:quiz@localhost:5432/quiz?schema=public"
```


### 3. Create the database schema

```bash
npm run db:push        # quick: sync schema without migration history
# or, for a tracked migration:
npm run db:migrate
```

The repo ships Prisma migrations (`prisma/migrations`). On a brand new database
`npm run db:migrate` applies them in order. On a database that was already created
with `db:push`, keep using `db:push`; it applies the same schema changes
(`OAuthAccount` table, nullable `User.passwordHash`, new `User.image` column).

### 4. Seed demo data

```bash
npm run seed (optional)
```

This creates:

| Account                | Password       | Role          |
| ---------------------- | -------------- | ------------- |
| `admin@example.com`    | `admin12345`   | ADMIN         |
| `alice@example.com`    | `password123`  | USER          |
| `bob@example.com`      | `password123`  | USER          |
| `carol@example.com`    | `password123`  | USER          |

…plus three quizzes:

1. **FOSS Fundamentals — Demo (ended)** — already closed, has scores, so results and the
   leaderboard are populated immediately.
2. **Saturday Live Quiz — Demo (live now)** — open right now (2 hours from seed time).
3. **Upcoming Saturday Quiz — Demo (draft)** — a draft scheduled for the next Saturday, 18:00–21:00 IST.

> The seed is idempotent: re-running it deletes and recreates the demo quizzes by title.

### 5. To check Database
```bash
npx prisma studio
```

### 6. Run the app

```bash
npm run dev            # development server → http://localhost:3000
```

For a production check:

```bash
npm run build
npm run start          # → http://localhost:3000
```

### 7. GitHub sign-in (optional)

Both `/login` and `/register` offer a "Sign in with GitHub" button once the
`AUTH_GITHUB_ID` and `AUTH_GITHUB_SECRET` environment variables are set.

#### Create the GitHub OAuth app

1. Go to <https://github.com/settings/developers> and click **New OAuth App**
   (or **Register a new application**).
2. Fill in:
   - **Application name**: anything, e.g. `FOSSPedia local`
   - **Homepage URL**: your origin, e.g. `http://localhost:3000`
   - **Authorization callback URL**: `<your-origin>/api/auth/github/callback`,
     e.g. `http://localhost:3000/api/auth/github/callback`
3. Register the app, then click **Generate a new client secret**.
4. Put the client id and secret in `.env`:

   ```env
   AUTH_GITHUB_ID="Iv1.xxxxxxxxxxxxxxxx"
   AUTH_GITHUB_SECRET="xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
   ```

5. Restart `npm run dev` and open `/login`. If the button is missing, the
   variables are not loaded; a click then shows a configuration error.

For production, register a second OAuth app with your deployed origin as the
callback URL, or add the production callback URL to the same app.

#### How accounts are linked

- A GitHub identity is stored per provider account (`OAuthAccount` table), so
  repeated sign-ins reuse the same user and never create duplicates.
- A GitHub sign-in whose email is **verified by GitHub** and matches an existing
  local account links that account. GitHub only reports an email as verified
  after confirming inbox ownership, which proves the local account belongs to
  the same person. Existing profile fields and the password are never changed.
- If the GitHub account has no verified email, sign-in fails safely with a clear
  message and nothing is written.
- New GitHub users get a regular account with the GitHub display name (or
  username) and avatar. GitHub sign-ins never create admin accounts; the first
  admin is always the first password-registered (or seeded) account.

#### Test it locally

1. Start the dev server and open `/register`.
2. Click **Sign in with GitHub**, authorize the app, and confirm you land on the
   dashboard with a session (`/api/me` shows your user).
3. Sign out and repeat: the same user is signed in, no duplicate account is
   created (`npm run db:studio` to inspect `User` and `OAuthAccount`).
4. Register a normal account first, then sign in with a GitHub account whose
   verified email matches it: the existing account is linked and kept.

---

### Automated checks

Run these first — they must all pass:

```bash
npm run lint           # ESLint (next/core-web-vitals + TypeScript)
npx tsc --noEmit       # TypeScript type check
npm test               # Vitest unit tests
npm run build          # production build
npm run db:studio      # optional: inspect data at http://localhost:5555
```

Expected: no ESLint warnings/errors, no type errors, passing tests, and a successful build.

## Project structure

```
prisma/
  schema.prisma        # User, OAuthAccount, Quiz, Question, Option, Attempt, Answer
  seed.ts              # demo users + quizzes
src/
  app/
    api/               # auth (password + GitHub OAuth), attempts, leaderboard, admin live routes
    admin/             # admin console + server actions (actions.ts)
    dashboard/         # participant home
    quiz/[id]/         # take quiz + results pages
    leaderboard/       # global leaderboard
  components/          # shared UI (QuizRunner, LiveMonitor, Countdown, …)
  lib/                 # prisma, auth, jwt, github, quiz phases, validation, leaderboard, live
  middleware.ts        # route protection + admin gating
```

## Troubleshooting

- **`AUTH_SECRET environment variable is required in production`** — set `AUTH_SECRET` in `.env`
  (a dev fallback is used only outside production).
- **`Can't reach database server`** — check `DATABASE_URL`. For Supabase use the **direct**
  connection (port `5432`), not the pooler, when running `db push`/migrations.
- **`npm run lint` asks to create a config** — the repo ships `.eslintrc.json`; make sure you ran
  `npm install` so `eslint`/`eslint-config-next` are present.
- **Times look off by a few hours** — all schedule times are shown and entered in **IST**
  (UTC+5:30). Enter schedule times as IST in the admin form.
- **No quizzes on the home page** — only `PUBLISHED` quizzes appear. Publish a quiz from the admin
  console, or run `npm run seed`.
