# 01 — Software Requirements Specification

**Project:** Dayflow — Human Resource Management System
**Status:** Baseline for implementation

---

## 1. Introduction

### 1.1 Purpose

Define the functional and non-functional requirements of Dayflow, an HRMS that
digitises and streamlines core HR operations: employee onboarding, profile
management, attendance tracking, leave management, payroll visibility, and
approval workflows for Admins and HR Officers.

### 1.2 Scope

Dayflow provides:

- Secure authentication with role-based access
- Company registration and admin-driven employee onboarding
- Employee profile management (personal, job, bank, salary, skills)
- Attendance tracking with check-in / check-out and day / month views
- Leave and time-off management with allocation balances
- Approval workflows for HR and Admin
- Automatic salary structure computation from a defined wage

### 1.3 Definitions

| Term | Meaning |
| ---- | ------- |
| **Admin** | Company owner account, created at company signup. Full privileges. |
| **HR Officer** | Manages employees, approves time off, views attendance. Cannot see salary data. |
| **Employee** | Regular user. Sees only their own records. |
| **Time Off** | Paid leave, sick leave, or unpaid leave. |
| **Wage** | The monthly gross figure from which all salary components are derived. |
| **Login ID** | System-generated identifier used to sign in (see [Business Rules](03-business-rules.md)). |
| **Payable Days** | Days an employee is paid for in a period, after unpaid leave and missing attendance are deducted. |

---

## 2. User Classes

| User type | Description |
| --------- | ----------- |
| Admin | Manages employees, approves leave and attendance, defines and views salary structures, manages company settings. |
| HR Officer | Manages employees, approves leave, views attendance. **No access to Salary Info.** |
| Employee | Views own profile, attendance and salary; applies for leave; checks in and out. |

---

## 3. Resolved specification conflicts

The SRS and the wireframes disagreed in three places. The resolutions below are
what the implementation follows.

### 3.1 Self-registration — resolved in favour of the wireframe

- **SRS 3.1.1** said users self-register with Employee ID, email, password and a
  chosen role.
- **Wireframe note** said *"Normal user cannot register, so when the HR officer or
  Admin creates a new user/employee, there ID should also be created with this
  method."*

**Implemented:** public signup registers a **company**, creating its Admin.
Employees and HR Officers are created only by an Admin or HR Officer. Letting a
user self-select an HR role would be a privilege-escalation hole, so the
wireframe rule is also the safer one.

### 3.2 Email verification — deferred

SRS 3.1.1 requires email verification. Since employees never self-register, there
is no untrusted email to verify — the Admin creating the account already vouches
for it. First-time credentials are surfaced to the creating Admin to hand over.
Email delivery is listed under Future Enhancements.

### 3.3 Fixed Allowance arithmetic — follow the stated rule

The wireframe states the rule as *"Fixed allowance is = wage - total of all the
component"*, but its own worked example shows a figure that rule does not
produce. The written rule is authoritative, because it is what makes components
sum exactly to the wage. See [Business Rules](03-business-rules.md) for the full
derivation and the exact discrepancy.

---

## 4. Functional Requirements

### 4.1 Authentication and Authorisation

| ID | Requirement |
| -- | ----------- |
| FR-1.1 | A visitor can register a company with company name, logo, admin name, email, phone and password. This creates the company and its Admin user. |
| FR-1.2 | Company registration derives a two-letter company code used in all Login IDs. |
| FR-1.3 | Users sign in with **Login ID or email** plus password. |
| FR-1.4 | Invalid credentials return a generic error that does not reveal whether the identifier exists. |
| FR-1.5 | Successful sign-in issues a JWT and redirects to the dashboard. |
| FR-1.6 | Accounts created by an Admin get a system-generated Login ID and a random first-time password. |
| FR-1.7 | A user with a system-generated password must change it before reaching any other screen. |
| FR-1.8 | Every endpoint enforces role-based access; Employees may only read and write their own records. |

### 4.2 Dashboard

| ID | Requirement |
| -- | ----------- |
| FR-2.1 | After sign-in every user lands on the Employees dashboard. |
| FR-2.2 | The dashboard shows a searchable grid of employee cards with avatar, name, job position and department. |
| FR-2.3 | Each card carries a status indicator: green present, plane on leave, yellow absent. |
| FR-2.4 | Clicking a card opens that employee's profile in **view-only** mode. |
| FR-2.5 | Admins and HR Officers see a **New** button to onboard an employee. |
| FR-2.6 | The avatar menu offers *My Profile* and *Log Out*. |
| FR-2.7 | A check-in / check-out control is available from the dashboard; a successful check-in flips the user's own status dot from red to green. |

### 4.3 Employee Profile

| ID | Requirement |
| -- | ----------- |
| FR-3.1 | A profile is organised into tabs: Resume, Private Info, Salary Info, Security. |
| FR-3.2 | **Resume** holds job position, department, manager, location, "what I love about my job", interests and hobbies, skills and certifications. |
| FR-3.3 | **Private Info** holds date of birth, address, nationality, gender, marital status, personal email, date of joining, bank details, PAN, UAN and employee code. |
| FR-3.4 | **Salary Info** is visible to **Admin only** — not to HR Officers, and to an Employee only for their own record in read-only form. |
| FR-3.5 | Employees may edit a limited field set: address, phone, avatar, hobbies, job-love text and skills. |
| FR-3.6 | Admins may edit every field on any employee. |
| FR-3.7 | Opening a profile from a dashboard card is read-only; opening *My Profile* is a form view. |

### 4.4 Attendance

| ID | Requirement |
| -- | ----------- |
| FR-4.1 | Employees check in and check out; the system records timestamps and computes worked hours. |
| FR-4.2 | Only one open check-in may exist per employee at a time. |
| FR-4.3 | Worked hours subtract the configured break time; hours beyond the standard day count as extra hours. |
| FR-4.4 | Employees see a day-wise view of **their own** attendance for the current month by default. |
| FR-4.5 | The employee view summarises days present, leaves taken and total working days. |
| FR-4.6 | Admins and HR Officers see attendance for **all** employees, filterable by date and searchable by employee. |
| FR-4.7 | Status types are Present, Absent, Half-day and Leave. |
| FR-4.8 | Attendance records are the basis for payable-day computation; unpaid leave and missing days reduce payable days. |

### 4.5 Time Off

| ID | Requirement |
| -- | ----------- |
| FR-5.1 | Leave types are Paid Time Off, Sick Leave and Unpaid Leave. |
| FR-5.2 | Employees see their remaining balance per leave type. |
| FR-5.3 | An employee submits a request with type, date range, reason and — for sick leave — an optional certificate attachment. |
| FR-5.4 | Requests start as Pending and move to Approved or Rejected. |
| FR-5.5 | Employees see only their own requests. Admins and HR Officers see all requests. |
| FR-5.6 | Admins and HR Officers approve or reject with an optional comment. |
| FR-5.7 | Approval decrements the employee's balance and marks the covered dates as Leave in attendance. |
| FR-5.8 | A request may not exceed the available balance for that type (Unpaid Leave excepted). |
| FR-5.9 | Overlapping requests for the same dates are rejected at submission. |

### 4.6 Payroll

| ID | Requirement |
| -- | ----------- |
| FR-6.1 | An Admin defines an employee's monthly wage; the yearly wage is derived. |
| FR-6.2 | Salary components compute automatically from the wage and recompute whenever it changes. |
| FR-6.3 | Components are Basic, HRA, Standard Allowance, Performance Bonus, Leave Travel Allowance and Fixed Allowance. |
| FR-6.4 | Components must total exactly the defined wage and never exceed it. |
| FR-6.5 | Deductions cover Employee PF, Employer PF and Professional Tax, each rate-configurable. |
| FR-6.6 | Payroll data is read-only for Employees and hidden from HR Officers. |

---

## 5. Non-Functional Requirements

| ID | Requirement |
| -- | ----------- |
| NFR-1 | Passwords are stored as bcrypt hashes, never in plaintext or reversible form. |
| NFR-2 | Authorisation is enforced server-side on every request; hiding UI is not a control. |
| NFR-3 | All data is scoped to the requesting user's company — cross-tenant reads must be impossible. |
| NFR-4 | Every request body is schema-validated before it reaches business logic. |
| NFR-5 | List endpoints paginate. |
| NFR-6 | Monetary values are stored as fixed-precision decimals, never floats. |
| NFR-7 | The UI is responsive from 1280 px down to tablet width. |
| NFR-8 | API errors use a consistent shape with a machine-readable code. |

---

## 6. Future Enhancements

- Email and in-app notification alerts
- Analytics dashboard — salary slips, attendance reports
- Payslip PDF generation
- Bulk employee import
- Multi-level approval chains
