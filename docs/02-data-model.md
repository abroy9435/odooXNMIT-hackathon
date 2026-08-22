# 02 — Data Model

PostgreSQL via Prisma. Every table that holds tenant data carries `companyId`, so
a company can never read another company's rows.

---

## Entity relationship diagram

```mermaid
erDiagram
    Company     ||--o{ User            : "has"
    Company     ||--o{ Employee        : "employs"
    Company     ||--o{ Department      : "defines"
    Company     ||--o{ LeaveType       : "defines"

    User        ||--|| Employee        : "profile"

    Department  ||--o{ Employee        : "groups"
    Employee    ||--o{ Employee        : "manages"

    Employee    ||--o{ Skill           : "lists"
    Employee    ||--|| SalaryStructure : "paid by"
    Employee    ||--o{ AttendanceRecord: "logs"
    Employee    ||--o{ LeaveRequest    : "submits"
    Employee    ||--o{ LeaveAllocation : "granted"

    SalaryStructure ||--o{ SalaryComponent : "breaks into"

    LeaveType   ||--o{ LeaveRequest    : "categorises"
    LeaveType   ||--o{ LeaveAllocation : "categorises"
```

---

## Enums

| Enum | Values |
| ---- | ------ |
| `Role` | `ADMIN`, `HR`, `EMPLOYEE` |
| `Gender` | `MALE`, `FEMALE`, `OTHER` |
| `MaritalStatus` | `SINGLE`, `MARRIED`, `DIVORCED`, `WIDOWED` |
| `SkillKind` | `SKILL`, `CERTIFICATION` |
| `AttendanceStatus` | `PRESENT`, `ABSENT`, `HALF_DAY`, `LEAVE` |
| `LeaveStatus` | `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED` |
| `LeaveCode` | `PAID`, `SICK`, `UNPAID` |
| `ComponentType` | `BASIC`, `HRA`, `STANDARD_ALLOWANCE`, `PERFORMANCE_BONUS`, `LTA`, `FIXED_ALLOWANCE` |
| `ComputationType` | `FIXED`, `PERCENT_OF_WAGE`, `PERCENT_OF_BASIC` |

---

## Tables

### Company

The tenant root. Created by public signup.

| Field | Type | Notes |
| ----- | ---- | ----- |
| `id` | uuid PK | |
| `name` | string | e.g. "Odoo India" |
| `code` | string(2) | Derived at signup, used in Login IDs. Unique. |
| `logoUrl` | string? | |
| `email` | string | Company contact |
| `phone` | string? | |
| `workingDaysPerWeek` | int | Default 5 |
| `standardWorkMinutes` | int | Default 480 (8 h) |
| `breakMinutes` | int | Default 60 |
| `pfRatePercent` | decimal(5,2) | Default 12.00 |
| `professionalTax` | decimal(10,2) | Default 200.00 |
| `createdAt` / `updatedAt` | timestamp | |

Company-level payroll and schedule defaults live here so a new employee inherits
sane values without the Admin retyping them.

### User

Authentication identity. One-to-one with `Employee`.

| Field | Type | Notes |
| ----- | ---- | ----- |
| `id` | uuid PK | |
| `companyId` | uuid FK | |
| `loginId` | string | Unique. Format in [Business Rules](03-business-rules.md). |
| `email` | string | Unique per company |
| `passwordHash` | string | bcrypt, cost 10 |
| `role` | `Role` | |
| `mustChangePassword` | boolean | `true` for system-generated passwords |
| `isActive` | boolean | Soft deactivation instead of deletion |
| `lastLoginAt` | timestamp? | |

`@@unique([companyId, email])` and a global unique on `loginId`.

### Employee

The HR profile. Split from `User` so that profile fields can be edited without
touching credentials, and so a company can hold employee records with distinct
permission rules.

| Group | Fields |
| ----- | ------ |
| Identity | `firstName`, `lastName`, `avatarUrl`, `empCode` |
| Job | `jobPosition`, `departmentId`, `managerId`, `workLocation`, `dateOfJoining` |
| Contact | `workEmail`, `personalEmail`, `mobile` |
| Personal | `dateOfBirth`, `gender`, `maritalStatus`, `nationality`, `residingAddress` |
| Bank | `bankName`, `accountNumber`, `ifscCode`, `panNo`, `uanNo` |
| Resume | `aboutJob`, `aboutHobbies` |

`managerId` is a self-referencing FK to another `Employee`.
`dateOfJoining` feeds the Login ID year segment and is therefore immutable after
creation.

### Department

`id`, `companyId`, `name`. Unique on `[companyId, name]`.

### Skill

`id`, `employeeId`, `name`, `kind` (`SKILL` or `CERTIFICATION`).

Backs the "+ Add Skills" and "Certification" sections of the Resume tab.

### SalaryStructure

One current structure per employee.

| Field | Type | Notes |
| ----- | ---- | ----- |
| `id` | uuid PK | |
| `employeeId` | uuid FK unique | |
| `monthlyWage` | decimal(12,2) | The single input everything derives from |
| `yearlyWage` | decimal(12,2) | `monthlyWage * 12`, stored for query convenience |
| `workingDaysPerWeek` | int | Overrides company default |
| `breakMinutes` | int | Overrides company default |
| `pfRatePercent` | decimal(5,2) | Overrides company default |
| `professionalTax` | decimal(10,2) | Overrides company default |
| `effectiveFrom` | date | |

### SalaryComponent

Derived rows, rewritten atomically whenever `monthlyWage` changes.

| Field | Type | Notes |
| ----- | ---- | ----- |
| `id` | uuid PK | |
| `salaryStructureId` | uuid FK | |
| `type` | `ComponentType` | |
| `computationType` | `ComputationType` | |
| `value` | decimal(10,2) | The percentage or fixed rupee input |
| `amount` | decimal(12,2) | The computed monthly rupee result |

Unique on `[salaryStructureId, type]`.

These are persisted rather than computed on read so that a historical structure
stays auditable even if the derivation rules later change.

### AttendanceRecord

One row per employee per date.

| Field | Type | Notes |
| ----- | ---- | ----- |
| `id` | uuid PK | |
| `employeeId` | uuid FK | |
| `date` | date | |
| `checkIn` | timestamp? | |
| `checkOut` | timestamp? | Null while a session is open |
| `workedMinutes` | int | Computed on check-out |
| `extraMinutes` | int | Overtime beyond the standard day |
| `status` | `AttendanceStatus` | |

Unique on `[employeeId, date]`. An open check-in is the row where `checkIn` is
set and `checkOut` is null — the uniqueness constraint is what guarantees only
one can exist per day.

### LeaveType

`id`, `companyId`, `name`, `code` (`LeaveCode`), `requiresAttachment`,
`defaultAllocationDays`, `isPaid`.

Seeded per company at signup: Paid Time Off (24 days), Sick Leave (7 days,
attachment allowed), Unpaid Leave (unlimited, `isPaid = false`).

### LeaveAllocation

An employee's balance for one leave type in one year.

`id`, `employeeId`, `leaveTypeId`, `year`, `allocatedDays` decimal(5,1),
`usedDays` decimal(5,1). Unique on `[employeeId, leaveTypeId, year]`.

`usedDays` increments only on approval, so pending requests do not lock balance.
Available balance is `allocatedDays - usedDays`.

### LeaveRequest

| Field | Type | Notes |
| ----- | ---- | ----- |
| `id` | uuid PK | |
| `employeeId` | uuid FK | |
| `leaveTypeId` | uuid FK | |
| `startDate` / `endDate` | date | |
| `days` | decimal(5,1) | Working days in range, computed at submission |
| `reason` | text? | |
| `attachmentUrl` | string? | Sick-leave certificate |
| `status` | `LeaveStatus` | |
| `reviewedById` | uuid FK? | The approving `User` |
| `reviewComment` | text? | |
| `reviewedAt` | timestamp? | |

---

## Design decisions worth noting

**`User` and `Employee` are separate tables.** Merging them would force every
credential change to touch the profile row, and would make it awkward to express
"Admin may edit all profile fields but only the owner may change the password".

**Salary components are stored, not computed on read.** Recomputing from the wage
on every read would be simpler, but it would silently rewrite history the moment
a rate changes. Persisting keeps past structures explainable.

**`usedDays` lives on `LeaveAllocation`, not derived by summing requests.**
Summing approved requests would be the normalised choice, but balance is read on
nearly every Time Off screen and the aggregate cost is not worth it here. The
increment happens in the same transaction as the approval, so the two cannot
drift.

**Company-scoped uniqueness on email, global on `loginId`.** Two companies may
legitimately have the same contact email, but a Login ID already encodes its
company code, so it is globally unique by construction.
