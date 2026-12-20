# CLAUDE.md: how to work on FRESHLOOP

Instructions for Claude Code (and for people) working in this repository.
Product requirements: [PRD.md](PRD.md) (Hebrew). Infrastructure: [docs/infrastructure.md](docs/infrastructure.md).

## Branches

- `main` = **production**. `dev` = **dev**. Railway deploys each one to its own environment.
- **Never commit directly to `main` or `dev`.**
- **Every new feature or change gets its own new branch, created from `dev`:**
  ```bash
  git checkout dev && git pull
  git checkout -b feature/<short-name>      # e.g. feature/shopping-list
  ```
- When it is done and checked (below), open a **Pull Request into `dev`**.
- Only after it works in the dev environment on Railway, open a **separate Pull Request from `dev` into `main`**.

## After every feature, before the Pull Request

1. **Tests:** add tests for the new behaviour, then run all of them. All must pass:
   - `cd backend && npm test`
   - `cd frontend && npm test`
   - browser tests: serve `frontend/` and open `/tests/`
2. **Check it really works:** run the app (see README) and try the feature by hand, including the error cases.
3. **Security Review:** go over the diff and check that:
   - there are no secrets (keys, passwords, connection strings) in code, commits or logs; secrets go only in Railway variables or a git-ignored `.env`,
   - every input is validated, SQL uses parameters (`$1`), and HTML output is escaped (`esc()`),
   - CORS stays limited to the frontend of the same environment, and error messages don't leak internals,
   - `npm audit` shows no vulnerabilities.
4. **Accessibility:** new UI must keep Israeli Standard 5568 / WCAG AA (labels, keyboard, contrast). Run an axe check on changed screens.
5. **Docs:** update README / `docs/` and the PRD status marks (✅ / 🆕) when a requirement is done.
6. Write the checks you did and their results in the Pull Request description.

## Product rules that must not break (PRD §5)

- Receipt items are added **only after the user confirms** them.
- Dates entered by the user are "verified". `date_source = 'estimated'` must never be shown as a certain date.
- "Use by" (safety) and "Best before" (quality) stay distinct.
- Expired items are **never deleted automatically**. They move to "Needs check".
- Each user chooses whether to get notifications.

## Database

- Schema: `db/schema.sql`. Neon project `freshloop`, branches `production` and `dev`.
- Change the schema on the **dev** branch first. Never test against production data.
- No destructive SQL (`DROP`, `DELETE` without `WHERE`, `TRUNCATE`) without asking first.

## Language

- UI text lives in `frontend/js/i18n.js`. Every key must exist in every language (a test checks this).
- Hebrew is the default (RTL). Arabic is planned (PRD §5.6).
- Project docs for the course are written in Hebrew.
