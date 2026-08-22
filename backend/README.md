# Dayflow — Backend API

REST API for the Dayflow HRMS. Express + TypeScript + Prisma + PostgreSQL.

Specs live on the `main` branch under `docs/` — the
[API contract](../../docs/04-api-contract.md) and
[business rules](../../docs/03-business-rules.md) are the two worth reading
before changing anything here.

---

## Setup

```bash
npm install
```

Copy the environment template and fill it in:

```bash
cp .env.example .env
```

| Variable | Notes |
| -------- | ----- |
| `DATABASE_URL` | Neon pooled connection string, including `?sslmode=require` |
| `JWT_SECRET` | At least 32 characters |
| `CORS_ORIGIN` | The frontend origin, `http://localhost:5173` in development |

Generate a secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Create the schema and load demo data:

```bash
npm run db:migrate
```

```bash
npm run db:seed
```

Start the server:

```bash
npm run dev
```

The API listens on `http://localhost:4000`. `GET /health` needs no auth.

---

## Connecting to Supabase

Use the **Session pooler** string from the Supabase dashboard
(Connect → Session pooler), not the direct connection:

```
postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres
```

Two traps worth knowing:

**The direct host is IPv6-only.** `db.<project-ref>.supabase.co` resolves to an
AAAA record only. On a network without IPv6 you get `ENETUNREACH` and Prisma
reports `P1001: Can't reach database server`. The pooler host resolves to IPv4
and is the fix. Note the pooler username is `postgres.<project-ref>` — the plain
`postgres` username only works on the direct connection.

**Session mode, not transaction mode.** Port 6543 is transaction pooling, which
cannot run migrations — Prisma needs to issue DDL and prepared statements.
Port 5432 on the same pooler host is session mode and handles both the app and
migrations, so one URL is enough.

If `P1001` persists on a correct string, check the port is not firewalled:

```bash
curl -v telnet://aws-0-<region>.pooler.supabase.com:5432
```

Campus and office networks routinely block 5432 and 6543 outbound. If that host
answers on 443 but hangs on 5432, the network is the problem, not the config —
use a mobile hotspot, or run Postgres locally.

## Demo accounts

`npm run db:seed` creates the company **Odoo India** with eight employees.
Every account uses the password `Dayflow@123`.

| Role | Login ID | Sees |
| ---- | -------- | ---- |
| Admin | `OIJASH20210001` | Everything, including all salaries |
| HR | `OIRAME20220001` | Employees and approvals, **no salary data** |
| Employee | `OIJODO20220002` | Only their own records |

Signing in as all three is the quickest way to check the authorisation rules
are actually holding.

---

## Scripts

| Command | Does |
| ------- | ---- |
| `npm run dev` | Watch mode via tsx |
| `npm run build` | Compile to `dist/` |
| `npm start` | Run the compiled build |
| `npm run typecheck` | Types only, no emit |
| `npm run db:migrate` | Create and apply a migration |
| `npm run db:deploy` | Apply migrations without generating (for deploys) |
| `npm run db:studio` | Prisma Studio, a browser UI over the data |
| `npm run db:seed` | Load demo data (`RESET=true` to rebuild) |

---

## Layout

```
src/
├── config/env.ts          Environment validation — fails fast at boot
├── lib/prisma.ts          Prisma singleton
├── middleware/
│   ├── auth.ts            JWT verification, role guards, password gate
│   ├── validate.ts        Zod validation that replaces the parsed input
│   └── error-handler.ts   The single place an error becomes a response
├── modules/
│   ├── auth/              Company signup, sign in, change password
│   ├── company/           Company profile and payroll defaults
│   ├── department/
│   ├── employee/          Profiles, onboarding, skills
│   ├── attendance/        Check in/out, day and month views, payable days
│   ├── leave/             Requests, balances, approvals
│   └── payroll/           Salary computation and persistence
├── utils/                 Login IDs, dates, money, pagination, errors
├── app.ts                 Express wiring
└── server.ts              Boot and graceful shutdown
```

Each module follows the same shape: `*.schema.ts` for Zod input types,
`*.service.ts` for logic, `*.routes.ts` for HTTP wiring. Services take an
`AuthContext` and enforce their own authorisation rather than trusting the
route guard alone.

---

## Things worth knowing

**Company scoping is manual and mandatory.** Prisma has no row-level security
here, so every query filters on `companyId` from the JWT. A resource in another
company returns 404, not 403 — a 403 would confirm it exists.

**The password gate is global.** `blockUntilPasswordChanged` sits in front of
every route except change-password and `/auth/me`, so an account still on its
system-generated password cannot do anything else.

**Money never becomes a float.** Prisma `Decimal` end to end, serialised as
strings like `"25000.00"`.

**Salary components are replaced, not patched.** They only make sense as a set
that totals the wage, so `PUT /employees/:id/salary` deletes and rewrites all
six in one transaction.

**Minimum supported wage is about ₹24,997.** The Standard Allowance is a flat
₹4,167 while every other component scales with the wage, so below that point
Fixed Allowance would have to go negative. The API rejects it with a clear
message rather than storing a broken structure.
