# 06 — UI Specification

Screen-by-screen breakdown derived from the Excalidraw wireframes.

---

## Global shell

A persistent top bar on every authenticated screen:

```
[Company Logo]  Employees  Attendance  Time Off          [Check In ▸]  [Avatar]
```

| Element | Behaviour |
| ------- | --------- |
| Company logo | Left-aligned; links to the dashboard |
| Nav tabs | Employees, Attendance, Time Off. Active tab is underlined |
| Check-in systray | Shows `Check IN ▸` when no open session, otherwise `Since 10:00` with `Check Out ▸` |
| Avatar | Opens a dropdown: **My Profile**, **Log Out** |

The Settings entry appears in the sidebar for Admins only.

---

## 1. Sign In

Centred card on a plain background.

| Field | Notes |
| ----- | ----- |
| App / Web logo | Top of card |
| Login ID / Email | Single field accepting either |
| Password | Masked, with a reveal toggle |
| **SIGN IN** | Primary button, full width |
| "Don't have an Account? Sign Up" | Link to `/signup` |

Errors render inline above the button as a single generic message — never
"user not found", which would leak which Login IDs exist.

---

## 2. Company Sign Up

This registers a **company**, not an employee. The copy must make that obvious,
because an employee arriving here needs to be told to ask their HR for
credentials instead.

| Field | Required |
| ----- | -------- |
| Company Name | Yes — also derives the Login ID prefix |
| Upload Logo | No |
| Name (admin's own) | Yes |
| Email | Yes |
| Phone | No |
| Password | Yes |
| Confirm Password | Yes — must match |

Below the form: "Already have an account? Sign In".

A helper line under Company Name previews the derived code, e.g.
*"Employee IDs will look like `OIJODO20250001`"* — this makes an otherwise
invisible consequence visible before the user commits.

---

## 3. Employees Dashboard — the landing screen

```
[NEW]                              [ Search…                    ]

┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│ 👤        🟢 │  │ 👤        ✈️ │  │ 👤        🟡 │
│ John Doe     │  │ Asha Rao     │  │ Ravi Kumar   │
│ Backend Eng. │  │ Designer     │  │ QA Engineer  │
└──────────────┘  └──────────────┘  └──────────────┘
```

| Element | Behaviour |
| ------- | --------- |
| **NEW** button | Admin and HR only. Opens `/employees/new` |
| Search | Debounced, filters by name, Login ID, job position |
| Card | Avatar, name, job position, department |
| Status indicator | Top-right of the card — 🟢 present, ✈️ on leave, 🟡 absent |
| Card click | Opens the profile **read-only** |

Cards use a responsive grid: 3 columns at desktop, 2 at tablet, 1 at mobile.

Empty state: an illustration plus "No employees yet" and, for Admin and HR, a
direct call to onboard the first one.

---

## 4. Employee Profile

Two entry modes with the same layout:

- From a dashboard card → **read-only**
- From avatar → **My Profile** → **form view**, with editable fields per role

### Header

Large avatar, employee name as the heading, and the tab row.

### Tabs

| Tab | Visible to |
| --- | ---------- |
| Resume | everyone |
| Private Info | self and Admin |
| Salary Info | **Admin only**, plus the employee for their own record |
| Security | self and Admin |

The Salary Info tab is not merely disabled for HR — it is **not rendered at all**.

### Resume tab

Two columns.

*Left:* Login ID, Email, Mobile.
*Right:* Company, Department, Manager, Location, Job Position.

Below, full width:

- **What I love about my job** — free text
- **My interests and hobbies** — free text
- **Skills** — chips with `+ Add Skills`
- **Certification** — chips with `+ Add Skills`

### Private Info tab

*Left column:* Date of Birth, Residing Address, Personal Email, Nationality,
Gender, Marital Status, Date of Joining.

*Right column — Bank Details:* Account Number, Bank Name, IFSC Code, PAN No,
UAN No, Emp Code.

### Salary Info tab

Header row: **Month Wage** and **Yearly Wage** (yearly is derived and read-only),
alongside **No. of working days in a week** and **Break Time**.

**Salary Components** table:

| Column | Notes |
| ------ | ----- |
| Component | Name plus a one-line description of what it is |
| Amount | `₹ / month` |
| Rate | Percentage, or blank for fixed |

Rows: Basic Salary, House Rent Allowance, Standard Allowance, Performance Bonus,
Leave Travel Allowance, Fixed Allowance.

**Right panel — Provident Fund and Tax Deductions:** Employee PF, Employer PF,
Professional Tax, each with amount and rate.

Editing the Month Wage recalculates every row **live**, before saving. A footer
line shows components total vs wage so the Admin can see they reconcile.

### Security tab

Change password. For an Admin viewing another employee: reset password, which
regenerates a temporary one and re-arms `mustChangePassword`.

---

## 5. Onboard Employee

Same field groups as the profile, in a create form.

Wage is shown to Admins only. On success, a dialog presents the generated
**Login ID** and **temporary password** with a copy button and a clear warning
that the password will not be shown again.

---

## 6. Attendance

### Employee view

```
Attendance                    [ ← ] [ Oct ▾ ] [ → ]

Days present: 18    Leaves: 2    Total working days: 22

| Date       | Check In | Check Out | Work Hours | Extra hours |
| 28/10/2025 | 10:00    | 19:00     | 09:00      | 01:00       |
```

Month navigation with arrows; defaults to the current month. Summary tiles sit
above the table.

### Admin / HR view

```
Attendance     [ Searchbar                    ]

[ ← ] [ Date ▾ ] [ → ]        22, October 2025      [ Day ]

| Emp        | Check In | Check Out | Work Hours | Extra hours |
| John Doe   | 10:00    | 19:00     | 09:00      | 01:00       |
```

Day-scoped rather than month-scoped: one date, every employee. Search filters by
employee name.

Rows are colour-cued by status: present neutral, half-day amber, absent red-tinted,
leave blue-tinted.

---

## 7. Time Off

### Balance cards

Shown at the top of both views:

```
┌─────────────────────┐  ┌─────────────────────┐
│ Paid time Off       │  │ Sick time off       │
│ 24 Days Available   │  │ 07 Days Available   │
└─────────────────────┘  └─────────────────────┘
```

### Employee view

**NEW** button, then a table of the employee's own requests:

| Name | Start Date | End Date | Time off Type | Status |

Status is a badge — amber Pending, green Approved, red Rejected.

### Admin / HR view

Same table across all employees, plus an **Allocation** control and two action
buttons on each pending row:

- **Approve** — green
- **Reject** — red

Both open a small confirm dialog with an optional comment field. Rows that are
already decided show the reviewer and comment instead of buttons.

### New request dialog

```
Time off Type Request                                    [ X ]

Employee        [ John Doe            ]   ← locked to self for Employees
Time off Type   [ Paid time off    ▾  ]
Validity Period [ May 13 ] To [ May 14 ]
Allocation      [ 01.00 ] Days           ← computed, read-only
Attachment      [ ☑ ]  (For sick leave certificate)

                              [ Submit ]  [ Discard ]
```

The **Allocation** field is computed from the date range, counting working days
only, and updates as the dates change. The attachment row appears only when the
selected type allows one.

Validation errors surface inline: insufficient balance, overlapping request,
invalid range.

---

## Status indicator reference

| Indicator | Meaning | Where |
| --------- | ------- | ----- |
| 🟢 Green dot | Checked in, present in office | Dashboard card |
| ✈️ Plane | On approved leave today | Dashboard card |
| 🟡 Yellow dot | Absent — no check-in, no leave | Dashboard card |
| 🔴 Red dot | Own card before checking in | Dashboard card, self only |

---

## Design language

| Token | Value |
| ----- | ----- |
| Font | Inter |
| Radius | 12 px cards, 8 px inputs |
| Primary | Indigo — nav active state, primary buttons |
| Success / Danger | Green approve, red reject |
| Elevation | Flat cards with a 1 px border; shadow only on hover and overlays |

Both light and dark themes are supported, driven by CSS custom properties so no
component hard-codes a colour.

### Accessibility

Status is never conveyed by colour alone — each dot carries a text label or
tooltip, so a colour-blind user can still tell present from absent. All
interactive elements are keyboard reachable, dialogs trap focus and restore it on
close, and form errors are associated with their inputs via `aria-describedby`.
