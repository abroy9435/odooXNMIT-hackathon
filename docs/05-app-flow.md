# 05 — App Flow

How a user moves through Dayflow, per role.

---

## Route map

| Route | Screen | Access |
| ----- | ------ | ------ |
| `/signin` | Sign In | public |
| `/signup` | Company Sign Up | public |
| `/change-password` | Forced password change | authenticated, first login |
| `/` | Employees dashboard | all roles |
| `/employees/new` | Onboard employee | Admin, HR |
| `/employees/:id` | Employee profile (read-only) | all roles |
| `/me` | My Profile (form view) | all roles |
| `/attendance` | Attendance | all roles, content varies |
| `/time-off` | Time Off | all roles, content varies |
| `/settings` | Company settings | Admin |

---

## Entry flow

```mermaid
flowchart TD
    A[Visitor] --> B{Has an account?}
    B -- No, new company --> C[/signup — Company Sign Up/]
    C --> D[Company + Admin created]
    D --> H
    B -- Yes --> E[/signin/]
    E --> F{Credentials valid?}
    F -- No --> E2[Show generic error] --> E
    F -- Yes --> G{mustChangePassword?}
    G -- Yes --> I[/change-password/] --> H
    G -- No --> H[/ — Employees dashboard/]
```

The forced password change is a hard gate: the router blocks every other route
while `mustChangePassword` is true, so a system-generated password can never
remain in use.

---

## Employee onboarding (Admin or HR)

```mermaid
sequenceDiagram
    actor Admin
    participant UI as Dashboard
    participant API
    Admin->>UI: Click "New"
    UI->>API: GET /departments
    Admin->>UI: Fill name, email, role, job, joining date
    Note over Admin,UI: Wage field visible to Admin only
    Admin->>UI: Submit
    UI->>API: POST /employees
    API->>API: Generate Login ID + temp password
    API->>API: Seed leave allocations
    API->>API: Compute salary components (if wage given)
    API-->>UI: 201 + credentials
    UI-->>Admin: Show Login ID + temporary password once
    Admin->>Admin: Hand credentials to the employee
```

The credentials panel is the only moment the temporary password exists in
readable form. The UI states this plainly and offers a copy button.

---

## Daily attendance loop (Employee)

```mermaid
flowchart TD
    A[Land on dashboard] --> B{Checked in today?}
    B -- No --> C[Own status dot is red]
    C --> D[Click Check In]
    D --> E[POST /attendance/check-in]
    E --> F[Dot turns green, timer shows 'Since 10:00']
    B -- Yes --> F
    F --> G[Click Check Out]
    G --> H[POST /attendance/check-out]
    H --> I[Worked and extra hours computed]
    I --> J[Row appears in /attendance]
```

---

## Time off request and approval

```mermaid
sequenceDiagram
    actor Emp as Employee
    participant API
    actor HR as Admin / HR

    Emp->>API: GET /leave/balances
    Emp->>API: POST /leave/requests (type, range, reason)
    API->>API: Validate range, overlap, balance, attachment
    API-->>Emp: 201 PENDING
    Note over Emp: Balance not yet reduced

    HR->>API: GET /leave/requests?status=PENDING
    HR->>API: PATCH /leave/requests/:id/approve

    API->>API: status = APPROVED
    API->>API: usedDays += days
    API->>API: attendance rows -> LEAVE
    API-->>HR: 200

    Note over Emp: Balance drops, dashboard dot becomes a plane on those days
```

Balance is deducted **on approval, not on submission**, so a pending request that
gets rejected never costs the employee anything.

---

## Salary definition (Admin)

```mermaid
flowchart TD
    A[Open employee profile] --> B{Caller is Admin?}
    B -- No --> C[Salary Info tab is not rendered]
    B -- Yes --> D[Salary Info tab]
    D --> E[Type a monthly wage]
    E --> F[POST /salary/preview]
    F --> G[Components recalculate live in the form]
    G --> H[Save]
    H --> I[PUT /employees/:id/salary]
    I --> J[Six component rows rewritten in one transaction]
```

The preview endpoint exists so the Admin sees the breakdown update while typing,
without writing half-finished structures to the database.

---

## Role-conditional screens

The same route renders different content by role, rather than splitting into
separate URLs.

| Screen | Employee | HR | Admin |
| ------ | -------- | -- | ----- |
| Dashboard | Cards, own check-in | + New button | + New button, + Settings |
| Attendance | Own month, day-wise | All employees for a date | All employees for a date |
| Time Off | Own requests, own balances | All requests + approve/reject | All requests + approve/reject |
| Profile | Read-only; own is editable in part | Read-only; no Salary tab | Fully editable + Salary tab |

Server-side authorisation is what actually enforces this. The conditional
rendering is convenience, not a control — every hidden action is independently
rejected by the API.
