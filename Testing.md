### Manual test plan

Use two browsers (or one normal + one private window) so you can be an **admin** and a
**participant** at the same time. All times are shown and entered in IST (UTC+5:30).

#### 1. Authentication

1. Open `/register`, create a new account. You are redirected to `/dashboard`.
2. Log out (button in the header), then log back in at `/login`.
3. Try logging in with a wrong password — you should see *"Invalid email or password"*.
4. Visit `/dashboard` while logged out — you should be redirected to `/login`.

#### 1a. GitHub sign-in (requires `AUTH_GITHUB_ID` and `AUTH_GITHUB_SECRET`, see README)

1. Open `/login` and click **Sign in with GitHub**. Authorize the app on GitHub.
   You land on `/dashboard` and `/api/me` shows your user with the GitHub name.
2. Sign out and repeat the flow: the same user is signed in and no duplicate
   `User` or `OAuthAccount` row appears (`npm run db:studio` to check).
3. On GitHub, cancel the authorization dialog: you return to `/login` with
   *"GitHub sign-in was cancelled."*
4. Register an email/password account, log out, then sign in with a GitHub
   account whose verified email matches it: the existing account is linked, its
   name and password are unchanged, and password login still works.
5. With the env variables removed, click **Sign in with GitHub**: you get
   *"GitHub sign-in is not configured on this server."*
6. While logged out, visit `/dashboard`, get redirected to `/login?next=/dashboard`,
   and sign in with GitHub: you land back on `/dashboard`.

#### 2. Take a live quiz (participant)

1. Log in as `alice@example.com` / `password123`.
2. On `/dashboard`, under **Live now**, click **Start quiz** on the *Saturday Live Quiz — Demo*.
3. Answer some questions. Each selection is autosaved (refresh the page — your answers persist).
4. Confirm the countdown in the sticky header ticks down.
5. Click **Submit quiz**, confirm, and you land on the results page.
6. **Before the window closes** the results page must say *"Results and correct answers are
   revealed when the quiz window closes."* — no scores are shown.
7. Re-open the same quiz from the dashboard — you should **not** be able to re-take it (it shows
   *"You've already submitted this quiz"*).

#### 3. Results and leaderboard after the window closes

1. Log in as `alice@example.com`.
2. Open the **FOSS Fundamentals — Demo (ended)** quiz from **Past quizzes** → **See results**.
3. Verify you see your score, rank, per-question breakdown
   pick, explanations) and the quiz leaderboard. Results are released because the window ended.
4. Open `/leaderboard` — the global leaderboard lists Alice, Bob and Carol (only the ended quiz
   counts). It refreshes automatically every 10 seconds.

#### 4. Admin console

1. Log in as `admin@example.com` / `admin12345` and open `/admin`.
2. Click **+ New quiz**, set a title and a window, and create it.
3. Add a question (text, explanation, points). You are taken to the question page.
4. Add at least two options, then click **Mark correct** on one. The badge should read
   *"Exactly one correct answer"*.
5. **Reorder:** use the ↑/↓ buttons next to questions (on the quiz page) and next to options (on
   the question page). The first/last item's outer button is disabled. Reload — the new order
   persists.
6. Try **Publish quiz** with a question that has fewer than two options or no correct answer — you
   should get an error banner and be blocked.
7. Publish the quiz and open **Preview** — it renders as participants see it.
8. Open **Live monitor** (or `/admin/quizzes/<id>/live`): participant/submitted/in-progress/active
   counters and the live score table refresh every 4 seconds while someone takes the quiz. The
   indicator dot shows *Live · every 4s*.
9. Use **Archive** on a finished quiz, then check `/dashboard` as a participant — the archived quiz
   still appears under **Past quizzes** with its results accessible.

#### 5. Access control

1. While logged in as a regular user, visit `/admin` — you are redirected to `/dashboard`.
2. While logged out, visit `/admin` or `/dashboard` — you are redirected to `/login`.
3. As a regular user, call the admin API and expect `403`:

   ```bash
   curl -i http://localhost:3000/api/admin/quizzes/<quizId>/live
   # (with a participant's cookie) → HTTP/1.1 403
   ```

### Optional API smoke test (curl)

With the dev server running:

```bash
# Log in and keep the session cookie
curl -s -c cookies.txt -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"alice@example.com","password":"password123"}'

# Who am I?
curl -s -b cookies.txt http://localhost:3000/api/me

# Start (or resume) an attempt — use a LIVE quiz id
curl -s -b cookies.txt -X POST http://localhost:3000/api/attempts \
  -H 'Content-Type: application/json' -d '{"quizId":"<LIVE_QUIZ_ID>"}'

# Submit answers (questionId/optionId pairs)
curl -s -b cookies.txt -X POST http://localhost:3000/api/attempts/<ATTEMPT_ID>/submit \
  -H 'Content-Type: application/json' \
  -d '{"answers":[{"questionId":"<Q_ID>","optionId":"<OPTION_ID>"}]}'

# Global leaderboard
curl -s -b cookies.txt http://localhost:3000/api/leaderboard
```

Find quiz/question/option IDs quickly with `npm run db:studio`.

---

## API overview

| Method | Route                                | Purpose                                             |
| ------ | ------------------------------------ | --------------------------------------------------- |
| POST   | `/api/auth/register`                 | Create an account (first account becomes admin).    |
| POST   | `/api/auth/login`                    | Log in, sets the session cookie.                     |
| POST   | `/api/auth/logout`                   | Clear the session cookie.                            |
| GET    | `/api/auth/github`                   | Start the GitHub OAuth flow (redirects to GitHub).  |
| GET    | `/api/auth/github/callback`          | Finish the OAuth flow, link or create a user.        |
| GET    | `/api/me`                            | Current session payload (or `null`).                 |
| POST   | `/api/attempts`                      | Start or resume an attempt for a quiz.              |
| GET    | `/api/attempts/:id`                  | Attempt + saved answers (owner only).               |
| POST   | `/api/attempts/:id/answer`           | Autosave a single answer.                           |
| POST   | `/api/attempts/:id/submit`           | Grade and submit the attempt.                       |
| GET    | `/api/leaderboard`                   | Global leaderboard, or `?quizId=` for one quiz.     |
| GET    | `/api/admin/quizzes/:id/live`        | Live snapshot for the admin monitor (admins only).  |

## How result gating works

- An attempt is only created while the quiz is `LIVE`, and can be resumed later.
- Answers autosave while taking the quiz but are **not graded** until submit.
- Submitting grades answers, stores the score, and returns only `{ status: "SUBMITTED" }`.
- Scores, ranks, correct answers and the leaderboard are returned **only after `endAt`**, except
  for admins (who can always preview).
- A 5-minute grace period after `endAt` still accepts a submission sent right at the buzzer.

---

## Scripts

| Script              | What it does                                    |
| ------------------- | ----------------------------------------------- |
| `npm run dev`       | Start the dev server.                           |
| `npm run build`     | Production build.                               |
| `npm run start`     | Serve the production build.                     |
| `npm run lint`      | Lint with ESLint.                               |
| `npm run seed`      | Seed demo users and quizzes.                    |
| `npm run db:push`   | Sync the Prisma schema to the database.         |
| `npm run db:migrate`| Create/apply a tracked migration.               |
| `npm run db:studio` | Open Prisma Studio.                             |
| `npm run db:generate` | Regenerate the Prisma client.                 |
