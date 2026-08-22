# 03 — Business Rules

The algorithms that define Dayflow's behaviour. Backend and frontend must agree
on every number here.

---

## 1. Login ID generation

### Format

```
[Company code][Name code][Year of joining][Serial]
      2 chars     4 chars      4 digits     4 digits
```

Total 14 characters, uppercase.

**Example:** `OIJODO20220001` — John Doe, joined Odoo India in 2022, first hire of
that year.

| Segment | Rule | Example |
| ------- | ---- | ------- |
| Company code | First letter of each of the first two words of the company name. If the name is a single word, its first two letters. | `Odoo India` → `OI` |
| Name code | First two letters of first name + first two letters of last name. | `John Doe` → `JODO` |
| Year | Four-digit year from `dateOfJoining`. | `2022` |
| Serial | Count of employees already onboarded in that company for that year, plus one, zero-padded to 4. | `0001` |

### Edge cases

| Case | Handling |
| ---- | -------- |
| Name segment shorter than 2 characters | Right-pad with `X` — `Al Ng` → `ALNG`, `Bo` (no surname) → `BOXX` |
| Non-alphabetic characters in a name | Stripped before slicing |
| No last name given | Use the first four letters of the first name, padded with `X` |
| Company name shorter than 2 letters | Right-pad with `X` |
| Serial exceeds 9999 in one year | Rejected — a company hitting this needs a wider format, and silently rolling over would produce duplicate IDs |

### Concurrency

The serial is derived from a count, so two simultaneous creations could compute
the same value. Generation therefore runs **inside the same transaction as the
insert**, and the unique constraint on `loginId` is the final arbiter — on
collision the operation retries with the next serial.

---

## 2. Payroll computation

The Admin enters exactly one figure: **monthly wage (W)**. Everything else
derives from it.

### Component formulas

Let `W` be the monthly wage and `B` the Basic component.

| # | Component | Computation | Formula |
| - | --------- | ----------- | ------- |
| 1 | Basic | 50% of wage | `B = 0.50 * W` |
| 2 | House Rent Allowance | 50% of Basic | `0.50 * B` |
| 3 | Standard Allowance | Fixed amount | `4167.00` |
| 4 | Performance Bonus | 8.33% of Basic | `0.0833 * B` |
| 5 | Leave Travel Allowance | 8.33% of Basic | `0.0833 * B` |
| 6 | Fixed Allowance | Remainder | `W - (1+2+3+4+5)` |

Order matters — Basic must be computed first because four components depend on
it, and Fixed Allowance last because it absorbs the remainder.

### Worked example — W = 50,000

| Component | Rate | Amount |
| --------- | ---- | -----: |
| Basic | 50% of wage | 25,000.00 |
| House Rent Allowance | 50% of Basic | 12,500.00 |
| Standard Allowance | fixed | 4,167.00 |
| Performance Bonus | 8.33% of Basic | 2,082.50 |
| Leave Travel Allowance | 8.33% of Basic | 2,082.50 |
| **Subtotal** | | **45,832.00** |
| Fixed Allowance | remainder | 4,168.00 |
| **Gross** | | **50,000.00** |

### Known discrepancy with the wireframe

The wireframe's worked example shows Fixed Allowance as **₹2,918.00 (11.67% of
Basic)**, which makes its components total ₹48,750 against a ₹50,000 wage — a
₹1,250 shortfall with no stated origin.

The same wireframe states the rule in words: *"Fixed allowance is = wage - total
of all the component"*. That rule yields **₹4,168.00** and makes the components
total exactly the wage, which is also what the note *"The total of all components
should not exceed the defined Wage"* demands.

**Implemented: the written rule.** If the ₹2,918 figure reflects a deduction that
was never written down, the rule is a one-line change in
`payroll.service.ts` — the component table is data-driven precisely so this can
be adjusted without touching anything else.

### Deductions

| Deduction | Formula | Example (W = 50,000) |
| --------- | ------- | -------------------: |
| Employee PF | 12% of Basic | 3,000.00 |
| Employer PF | 12% of Basic | 3,000.00 |
| Professional Tax | flat per month | 200.00 |

Both PF rates and the professional tax amount are configurable per company and
overridable per employee.

**Employer PF is a company cost, not an employee deduction** — it does not reduce
take-home pay.

```
Gross      = sum of all six components  = W
Net salary = Gross - Employee PF - Professional Tax
           = 50,000 - 3,000 - 200
           = 46,800.00
```

### Rounding

Every component rounds to 2 decimal places, **half-up**. Fixed Allowance is
computed from unrounded intermediates and only then rounded, so accumulated
rounding error cannot make the components miss the wage.

### Recomputation trigger

Changing `monthlyWage` deletes and rewrites all six component rows in one
transaction. There is no partial-update path — components are never edited
individually, because an edited component would break the invariant that they sum
to the wage.

---

## 3. Attendance

### Check-in / check-out

| Rule | Detail |
| ---- | ------ |
| One session per day | The unique constraint on `[employeeId, date]` enforces it |
| Check-in | Creates today's row with `checkIn = now`, `status = PRESENT` |
| Double check-in | Rejected while an open session exists |
| Check-out | Sets `checkOut = now` and computes worked and extra minutes |
| Check-out without check-in | Rejected |
| Session left open overnight | Auto-closed at the standard day length; flagged for HR review |

### Hours computation

```
workedMinutes = checkOut - checkIn
extraMinutes  = max(0, workedMinutes - standardWorkMinutes)
```

`standardWorkMinutes` defaults to 480 (8 hours).

**Worked example from the wireframe:** check in 10:00, check out 19:00 →
worked 09:00, extra 01:00. This confirms worked hours are the raw span and the
standard day is 8 hours.

Break time is stored as schedule configuration and displayed, but is **not**
subtracted from worked hours — subtracting it would contradict the wireframe's
own 10:00 → 19:00 → 9 h arithmetic.

### Daily status resolution

Evaluated in this order; first match wins:

1. An approved leave request covers the date → `LEAVE`
2. The date is a non-working day → no record created
3. A record exists with `workedMinutes >= 50%` of the standard day → `PRESENT`
4. A record exists with `workedMinutes > 0` but below half → `HALF_DAY`
5. Working day, no record → `ABSENT`

### Dashboard status indicator

| Indicator | Meaning |
| --------- | ------- |
| Green dot | Checked in today and currently in the office |
| Plane icon | On approved leave today |
| Yellow dot | Absent — no check-in and no approved leave |
| Red dot | The viewer's own card before checking in; turns green on check-in |

---

## 4. Payable days

Attendance is the basis for payslip generation.

```
totalWorkingDays = working days in the period, per workingDaysPerWeek
payableDays      = totalWorkingDays
                 - unpaidLeaveDays
                 - absentDays
                 - (halfDays * 0.5)
```

Paid and sick leave **do not** reduce payable days. Unpaid leave and unexplained
absence do.

---

## 5. Time off

### Default allocations

Granted per employee per calendar year at onboarding:

| Type | Days | Paid | Attachment |
| ---- | ---: | ---- | ---------- |
| Paid Time Off | 24 | Yes | No |
| Sick Leave | 7 | Yes | Optional certificate |
| Unpaid Leave | unlimited | No | No |

### Request validation

A request is rejected at submission if:

- `startDate` is after `endDate`
- The range overlaps an existing pending or approved request
- The requested days exceed the available balance — **except Unpaid Leave**,
  which has no ceiling
- The type requires an attachment and none was supplied

### Day counting

`days` counts **working days only** in the range — weekends are excluded per the
company's `workingDaysPerWeek`. A Friday-to-Monday request on a 5-day week counts
as 2 days, not 4.

### Approval

On approval, in one transaction:

1. `status` becomes `APPROVED`, with reviewer, comment and timestamp recorded
2. `usedDays` increments on the matching `LeaveAllocation`
3. Attendance rows for every covered working day are set to `LEAVE`

Rejection records the reviewer and comment and touches nothing else.

An employee may cancel their own request while it is still `PENDING`.

---

## 6. Authorisation matrix

| Action | Admin | HR | Employee |
| ------ | :---: | :-: | :------: |
| Register a company | public | — | — |
| Create employee / HR account | Yes | Yes | No |
| View employee list | Yes | Yes | Yes |
| View any profile (read-only) | Yes | Yes | Yes |
| Edit any profile fully | Yes | No | No |
| Edit own limited fields | Yes | Yes | Yes |
| View own salary | Yes | Yes | Yes (read-only) |
| View others' salary | Yes | **No** | No |
| Set or change a wage | Yes | No | No |
| Check in / out | own | own | own |
| View all attendance | Yes | Yes | No |
| Approve or reject time off | Yes | Yes | No |
| Manage company settings | Yes | No | No |

**Employee-limited editable fields:** `mobile`, `residingAddress`, `avatarUrl`,
`aboutJob`, `aboutHobbies`, and their own skills. Every other field is
Admin-only.

HR Officers can create employees but cannot see salary — so the create-employee
form hides wage entirely for HR, and the Admin sets it afterwards.
