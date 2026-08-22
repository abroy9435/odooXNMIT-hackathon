# 04 — API Contract

Base URL: `/api`
All responses are JSON. All timestamps are ISO-8601 UTC. All money is a string
with two decimals to avoid float drift.

---

## Conventions

### Authentication

Every route except `POST /auth/register-company` and `POST /auth/login` requires:

```
Authorization: Bearer <jwt>
```

The JWT payload carries `{ userId, employeeId, companyId, role }`. The server
never trusts a `companyId` from the request body — it always comes from the
token.

### Error shape

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request body is invalid",
    "details": [{ "path": "email", "message": "Invalid email" }]
  }
}
```

| Code | HTTP | Meaning |
| ---- | ---- | ------- |
| `VALIDATION_ERROR` | 400 | Body or query failed schema validation |
| `UNAUTHENTICATED` | 401 | Missing, malformed or expired token |
| `FORBIDDEN` | 403 | Authenticated but role or ownership check failed |
| `NOT_FOUND` | 404 | Resource absent, or in another company |
| `CONFLICT` | 409 | Duplicate or state conflict (e.g. already checked in) |
| `BUSINESS_RULE` | 422 | Well-formed but violates a rule (e.g. balance exceeded) |
| `INTERNAL` | 500 | Unhandled |

A resource in another company returns **404, not 403** — 403 would confirm the
resource exists.

### Pagination

List endpoints accept `?page=1&limit=20` and return:

```json
{ "data": [...], "meta": { "page": 1, "limit": 20, "total": 57, "totalPages": 3 } }
```

---

## Auth

### `POST /auth/register-company`

Public. Creates the company, its Admin user and employee record, seeds the three
leave types and the Admin's leave allocations.

```json
{
  "companyName": "Odoo India",
  "logoUrl": "https://…",
  "name": "Jane Sharma",
  "email": "jane@odooindia.com",
  "phone": "+91…",
  "password": "…",
  "confirmPassword": "…"
}
```

**201** → `{ "token": "…", "user": {…}, "company": {…} }`

Password rules: minimum 8 characters, at least one letter and one digit.

### `POST /auth/login`

```json
{ "identifier": "OIJODO20220001", "password": "…" }
```

`identifier` accepts either the Login ID or the email.

**200** → `{ "token": "…", "user": { …, "mustChangePassword": false } }`

When `mustChangePassword` is `true` the client must route to the change-password
screen and block everything else.

**401** → `INVALID_CREDENTIALS` — deliberately identical whether the identifier
is unknown or the password is wrong.

### `POST /auth/change-password`

```json
{ "currentPassword": "…", "newPassword": "…" }
```

**200** → `{ "ok": true }`. Clears `mustChangePassword`.

### `GET /auth/me`

**200** → the current user with their employee profile and company.

---

## Company

### `GET /company`

Any role. Returns company profile and payroll defaults.

### `PATCH /company`

**Admin only.** Accepts `name`, `logoUrl`, `phone`, `workingDaysPerWeek`,
`standardWorkMinutes`, `breakMinutes`, `pfRatePercent`, `professionalTax`.

`code` is immutable — Login IDs already embed it.

---

## Employees

### `GET /employees`

Any role. Backs the dashboard card grid.

Query: `?search=&departmentId=&page=&limit=`

`search` matches first name, last name, Login ID and job position.

**200** → each item:

```json
{
  "id": "…",
  "firstName": "John", "lastName": "Doe",
  "avatarUrl": "…", "jobPosition": "Backend Engineer",
  "department": { "id": "…", "name": "Engineering" },
  "loginId": "OIJODO20220001",
  "todayStatus": "PRESENT"
}
```

`todayStatus` is one of `PRESENT` | `ON_LEAVE` | `ABSENT` and drives the card's
status indicator. It is resolved server-side so every client shows the same dot.

### `POST /employees`

**Admin or HR.** Generates the Login ID and a random first-time password.

```json
{
  "firstName": "John", "lastName": "Doe",
  "email": "john@odooindia.com",
  "role": "EMPLOYEE",
  "jobPosition": "Backend Engineer",
  "departmentId": "…", "managerId": "…",
  "workLocation": "Bengaluru",
  "dateOfJoining": "2022-04-01",
  "mobile": "+91…",
  "monthlyWage": "50000.00"
}
```

`monthlyWage` is **Admin-only** — supplying it as HR returns 403. When omitted,
no salary structure is created and an Admin sets it later.

**201** →

```json
{
  "employee": {…},
  "credentials": { "loginId": "OIJODO20220001", "temporaryPassword": "Xk7#pQ2m" }
}
```

`temporaryPassword` is returned **exactly once**, at creation, for the Admin to
hand over. It is never retrievable again.

### `GET /employees/:id`

Any role. Full profile. The `salary` block is present only when the caller is an
Admin, or is the employee themselves.

### `PATCH /employees/:id`

Field-level authorisation:

- **Admin** — every field
- **Self** — `mobile`, `residingAddress`, `avatarUrl`, `aboutJob`, `aboutHobbies`
- **Anyone else** — 403

`dateOfJoining` is immutable after creation because the Login ID encodes it.

### `DELETE /employees/:id`

**Admin only.** Deactivates (`isActive = false`); never hard-deletes, so
attendance and leave history survive.

### `GET /employees/me`

Shorthand for the caller's own profile.

### Skills

- `POST /employees/:id/skills` — `{ "name": "TypeScript", "kind": "SKILL" }`
- `DELETE /employees/:id/skills/:skillId`

Self or Admin.

---

## Departments

- `GET /departments` — any role
- `POST /departments` — Admin or HR — `{ "name": "Engineering" }`

---

## Attendance

### `POST /attendance/check-in`

**200** → the day's record.
**409** `ALREADY_CHECKED_IN` if a session is already open.

### `POST /attendance/check-out`

**200** → the record with `workedMinutes` and `extraMinutes`.
**409** `NOT_CHECKED_IN` if no open session exists.

### `GET /attendance/me`

Query: `?month=2025-10` (defaults to the current month).

```json
{
  "data": [
    { "date": "2025-10-28", "checkIn": "…T10:00:00Z", "checkOut": "…T19:00:00Z",
      "workedMinutes": 540, "extraMinutes": 60, "status": "PRESENT" }
  ],
  "summary": {
    "daysPresent": 18, "leavesCount": 2,
    "totalWorkingDays": 22, "payableDays": 21
  }
}
```

### `GET /attendance`

**Admin or HR.** All employees for one date.

Query: `?date=2025-10-22&search=&page=&limit=`

Each row carries the employee alongside their times.

### `GET /attendance/summary`

**Admin or HR.** Query: `?month=2025-10&employeeId=`
Returns payable-day computation per employee, the input to payslip generation.

---

## Time Off

### `GET /leave-types`

The company's three types with `defaultAllocationDays` and `requiresAttachment`.

### `GET /leave/balances`

Query: `?employeeId=` (Admin or HR only; defaults to self).

```json
[
  { "leaveType": { "code": "PAID", "name": "Paid Time Off" },
    "allocatedDays": "24.0", "usedDays": "3.0", "availableDays": "21.0" }
]
```

### `GET /leave/requests`

Employees see only their own — the server forces the filter regardless of query
parameters. Admin and HR see all.

Query: `?status=&employeeId=&from=&to=&page=&limit=`

### `POST /leave/requests`

```json
{
  "leaveTypeId": "…",
  "startDate": "2025-05-13",
  "endDate": "2025-05-14",
  "reason": "…",
  "attachmentUrl": "…"
}
```

**201** → the request with computed `days` and `status: "PENDING"`.

**422** cases: `INSUFFICIENT_BALANCE`, `OVERLAPPING_REQUEST`,
`ATTACHMENT_REQUIRED`, `INVALID_DATE_RANGE`.

### `PATCH /leave/requests/:id/approve`

**Admin or HR.** `{ "comment": "…" }` (optional).

Transactionally sets the status, increments `usedDays`, and writes `LEAVE`
attendance rows for the covered working days.

**409** if the request is not `PENDING`.

### `PATCH /leave/requests/:id/reject`

**Admin or HR.** `{ "comment": "…" }`.

### `PATCH /leave/requests/:id/cancel`

Owner only, and only while `PENDING`.

---

## Payroll

### `GET /employees/:id/salary`

**Admin**, or the employee themselves (read-only).
HR receives **403** — this is the one place HR is deliberately blind.

```json
{
  "monthlyWage": "50000.00", "yearlyWage": "600000.00",
  "workingDaysPerWeek": 5, "breakMinutes": 60,
  "components": [
    { "type": "BASIC", "computationType": "PERCENT_OF_WAGE",
      "value": "50.00", "amount": "25000.00" }
  ],
  "deductions": {
    "employeePf": "3000.00", "employerPf": "3000.00",
    "professionalTax": "200.00"
  },
  "gross": "50000.00", "net": "46800.00"
}
```

### `PUT /employees/:id/salary`

**Admin only.**

```json
{
  "monthlyWage": "50000.00",
  "workingDaysPerWeek": 5, "breakMinutes": 60,
  "pfRatePercent": "12.00", "professionalTax": "200.00"
}
```

Recomputes and rewrites all six components in one transaction, then returns the
same shape as `GET`.

### `POST /salary/preview`

**Admin only.** Computes a breakdown **without persisting** — this is what powers
live recalculation as the Admin types a wage into the form.

```json
{ "monthlyWage": "50000.00", "pfRatePercent": "12.00", "professionalTax": "200.00" }
```

Returns the same `components` / `deductions` / `gross` / `net` shape.
