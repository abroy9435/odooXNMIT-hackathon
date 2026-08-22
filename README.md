# Dayflow — Human Resource Management System

> Every workday, perfectly aligned.

Dayflow digitises core HR operations: employee onboarding, profile management,
attendance tracking, leave management, payroll visibility and approval workflows.

Built for the Odoo x NMIT Hackathon.

---

## Repository layout

This repository uses a **branch-per-surface** layout. Each branch owns one folder:

| Branch          | Folder      | Contents                                   |
| --------------- | ----------- | ------------------------------------------ |
| `main`          | `docs/`     | Specs — SRS, data model, API contract, UI  |
| `feat/backend`  | `backend/`  | Express + TypeScript + Prisma REST API     |
| `feat/frontend` | `frontend/` | React + Vite + TypeScript SPA              |

Feature branches merge into `main` when a surface is stable.

## Documentation

Read in order — each doc builds on the previous one.

| # | Doc | What it answers |
| - | --- | --------------- |
| 01 | [Software Requirements](docs/01-srs.md) | What the system must do, and for whom |
| 02 | [Data Model](docs/02-data-model.md) | Entities, relationships, enums |
| 03 | [Business Rules](docs/03-business-rules.md) | Login ID format, payroll maths, attendance & leave logic |
| 04 | [API Contract](docs/04-api-contract.md) | Every endpoint, its shape, and who may call it |
| 05 | [App Flow](docs/05-app-flow.md) | Screen-to-screen user journeys per role |
| 06 | [UI Specification](docs/06-ui-spec.md) | Screen-by-screen breakdown from the wireframes |
| 07 | [Deployment](docs/07-deployment.md) | Vercel config, env vars, and why there are two database URLs |

## Tech stack

**Backend** — Node.js, Express, TypeScript, Prisma ORM, PostgreSQL, JWT auth, Zod validation.
**Frontend** — React, Vite, TypeScript, Tailwind CSS, shadcn/ui, TanStack Query, React Router.
**Database** — PostgreSQL (hosted on Neon).

## Getting started

Each surface has its own README with setup instructions:

- Backend — `backend/README.md` on `feat/backend`
- Frontend — `frontend/README.md` on `feat/frontend`

## Source material

Requirements are derived from the project SRS and the Excalidraw wireframes.
Where the two disagree, [docs/01-srs.md](docs/01-srs.md) records the conflict and
the resolution that was implemented.
