# FossPedia Quiz System

A scheduled **live quiz** platform built with Next.js.
Organisers (admins) create quizzes with a start/end window, participants take part while the
window is open, and **results, correct answers and leaderboards are revealed only after the
window closes**.

---

## Features

- **Email/password accounts** with hashed passwords (`bcryptjs`) and signed, HTTP-only session
  cookies (`jose`).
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
| Auth      | `jose` JWT cookies + `bcryptjs`          |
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

---

### Automated checks

Run these first — they must all pass:

```bash
npm run lint           # ESLint (next/core-web-vitals + TypeScript)
npx tsc --noEmit       # TypeScript type check
npm run build          # production build
npm run db:studio      # optional: inspect data at http://localhost:5555
```

Expected: no ESLint warnings/errors, no type errors, and a successful build.

## Project structure

```
prisma/
  schema.prisma        # User, Quiz, Question, Option, Attempt, Answer
  seed.ts              # demo users + quizzes
src/
  app/
    api/               # auth, attempts, leaderboard, admin live routes
    admin/             # admin console + server actions (actions.ts)
    dashboard/         # participant home
    quiz/[id]/         # take quiz + results pages
    leaderboard/       # global leaderboard
  components/          # shared UI (QuizRunner, LiveMonitor, Countdown, …)
  lib/                 # prisma, auth, jwt, quiz phases, validation, leaderboard, live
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
