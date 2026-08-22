# Dayflow — Frontend

Web client for the Dayflow HRMS. React + Vite + TypeScript + Tailwind.

Specs live on the `main` branch under `docs/` — the
[UI specification](../../docs/06-ui-spec.md) and
[API contract](../../docs/04-api-contract.md) are the two to read before
changing screens.

---

## Setup

```bash
npm install
```

```bash
cp .env.example .env
```

`VITE_API_URL` must point at the running backend — `http://localhost:4000/api`
in development.

```bash
npm run dev
```

The app runs on `http://localhost:5173`. **The backend must be running**, or
every screen shows "Could not reach the Dayflow API".

---

## Signing in

With the backend seeded (`npm run db:seed` there), all demo accounts use the
password `Dayflow@123`:

| Role | Login ID | What changes |
| ---- | -------- | ------------ |
| Admin | `OIJASH20210001` | Sees Salary Info, Settings, and can set wages |
| HR | `OIRAME20220001` | Can onboard and approve leave — **no Salary tab** |
| Employee | `OIJODO20220002` | Own records only, no New button |

Switching between the three is the fastest way to see the role-conditional
rendering working.

---

## Scripts

| Command | Does |
| ------- | ---- |
| `npm run dev` | Vite dev server with HMR |
| `npm run build` | Typecheck and build to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` | Types only |

---

## Layout

```
src/
├── components/
│   ├── ui/           Hand-rolled shadcn-style primitives
│   ├── common/       StatusDot, PageHeader, empty/error/loading states
│   └── layout/       App shell — nav, avatar menu, check-in systray
├── features/
│   ├── auth/         Sign in, company sign up, forced password change
│   ├── employees/    Dashboard, profile tabs, onboarding
│   ├── attendance/   Month view (self) and day view (Admin/HR)
│   ├── timeoff/      Balances, requests, approve and reject
│   ├── payroll/      Salary tab with live recalculation
│   └── company/      Settings and departments
├── lib/              API client and formatting helpers
├── types/api.ts      Response shapes mirroring the API contract
└── App.tsx           Routing and route guards
```

---

## Things worth knowing

**Role rendering is convenience, not security.** The Salary tab is not rendered
for HR and the New button is hidden from employees, but the API independently
rejects both. Never treat a hidden control as a permission check.

**Money stays a string.** Amounts arrive as `"25000.00"` and are formatted for
display only — they are never parsed into a number and re-serialised, which is
how float error creeps back in.

**The salary form previews before it saves.** Typing a wage calls
`POST /salary/preview`, so the breakdown updates live without writing anything.
The same server-side function computes the saved values, so the preview cannot
disagree with the result.

**The password gate is a hard redirect.** A user with `mustChangePassword` is
bounced to `/change-password` from every other route.

**Status is never colour alone.** Every dashboard dot carries a tooltip and a
screen-reader label, and attendance rows pair their tint with a text badge.
