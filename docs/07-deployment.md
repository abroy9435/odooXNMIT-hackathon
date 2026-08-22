# 07 — Deployment (Vercel)

Dayflow is one repository holding two services. `vercel.json` at the root tells
Vercel how to build both and how to route between them.

---

## How the routing works

```json
"rewrites": [
  { "source": "/api(/.*)?", "destination": { "type": "service", "service": "backend" } },
  { "source": "/(.*)",      "destination": { "type": "service", "service": "frontend" } }
]
```

Order matters — the first match wins, so the `/api` rule must come before the
catch-all or every API call would be served the React app.

The backend already mounts its routes under `/api`, and the rewrite forwards the
full path, so `/api/auth/login` arrives at the backend as `/api/auth/login`. No
path rewriting is needed on either side.

**Both services share one origin.** That removes CORS from the picture in
production, and it is why the frontend uses a relative API URL there.

---

## Environment variables

Set these in Vercel → Project → Settings → Environment Variables.

### Backend

| Variable | Value |
| -------- | ----- |
| `DATABASE_URL` | Supabase **transaction** pooler, port **6543**, with `?pgbouncer=true&connection_limit=1` |
| `DIRECT_URL` | Supabase **session** pooler, port **5432** |
| `JWT_SECRET` | 32+ random characters. Generate a fresh one — do not reuse the local value |
| `NODE_ENV` | `production` |
| `CORS_ORIGIN` | Your deployed origin, e.g. `https://dayflow.vercel.app` |

### Frontend

| Variable | Value |
| -------- | ----- |
| `VITE_API_URL` | `/api` |

`VITE_API_URL` **must** be the relative `/api` in production. Pointing it at
`http://localhost:4000/api` is the single most common way to ship a build where
every request fails.

Vite inlines `VITE_*` variables at build time, so changing this requires a
redeploy — not just an environment update.

---

## Why two database URLs

This is the part that bites on serverless.

A traditional server holds a small pool of connections for its lifetime.
Serverless functions don't: each concurrent invocation is its own process
opening its own connections, and Postgres has a hard connection ceiling. Under
any real traffic a direct connection runs out.

So:

- **`DATABASE_URL` → transaction pooler (6543).** PgBouncer in transaction mode
  hands a connection back after every statement, so hundreds of invocations
  share a small pool. `connection_limit=1` keeps each function instance to a
  single connection, and `pgbouncer=true` tells Prisma to disable prepared
  statements, which transaction pooling cannot support.

- **`DIRECT_URL` → session pooler (5432).** Migrations issue DDL and rely on
  session state, which transaction pooling breaks. Prisma uses this URL for
  `migrate` and ignores it at runtime.

Locally, where the API is a long-lived process, both can be the 5432 URL.

---

## Build configuration

`backend/package.json` runs `prisma generate` on `postinstall`:

```json
"postinstall": "prisma generate"
```

This is not optional. Vercel restores `node_modules` from cache without
re-running installs, so a build can otherwise start with a stale or missing
Prisma Client and fail at runtime with *"@prisma/client did not initialize
yet"*. The `postinstall` hook guarantees the client matches the schema.

---

## Migrations

Vercel does **not** run migrations. Apply them yourself before or just after a
deploy that changes the schema:

```bash
npx prisma migrate deploy
```

Run it from `backend/` with `DIRECT_URL` pointing at the session pooler. Use
`migrate deploy`, never `migrate dev` — `dev` can prompt, and can reset the
database.

---

## Checklist before the first deploy

1. `vercel.json` is at the repository root, not inside a service folder
2. Both env var sets are configured, for Production **and** Preview
3. `VITE_API_URL` is `/api`, not a localhost URL
4. `DATABASE_URL` uses port 6543, `DIRECT_URL` uses 5432
5. `JWT_SECRET` is freshly generated, not copied from `.env`
6. `npx prisma migrate deploy` has been run against the production database
7. `GET /api/health` returns `{"status":"ok"}` once deployed

---

## Troubleshooting

| Symptom | Cause |
| ------- | ----- |
| Every API call 404s and returns HTML | The `/api` rewrite is missing or ordered after the catch-all |
| *"@prisma/client did not initialize yet"* | `postinstall` hook missing |
| *"Too many connections"* under load | `DATABASE_URL` is not the 6543 transaction pooler |
| *"prepared statement already exists"* | `?pgbouncer=true` missing from `DATABASE_URL` |
| Requests go to `localhost:4000` in production | `VITE_API_URL` was not rebuilt with `/api` |
| Migrations hang or fail on DDL | Running them through 6543 instead of `DIRECT_URL` |
| Backend boots then exits immediately | A required env var is missing — the app validates on boot and exits by design; the reason is in the logs |

### A note on the Prisma version

The project pins Prisma **5.x**, where `url` and `directUrl` belong in the
`datasource` block. **Prisma 7 removed both** — connection URLs move to a
`prisma.config.ts` file instead. So `npx prisma` without a local install
resolves to 7.x and reports the schema as invalid, which is misleading rather
than real.

Always run the project's own binary:

```bash
npm run db:migrate
```

Upgrading to Prisma 7 later means rewriting the datasource block, not just
bumping the dependency.
