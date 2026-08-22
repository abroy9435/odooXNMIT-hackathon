/**
 * Response shapes from the Dayflow API. Mirrors docs/04-api-contract.md.
 * Money and day counts arrive as strings — see the money note in that doc.
 */

export type Role = 'ADMIN' | 'HR' | 'EMPLOYEE';
export type TodayStatus = 'PRESENT' | 'ON_LEAVE' | 'ABSENT';
export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'HALF_DAY' | 'LEAVE';
export type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
export type LeaveCode = 'PAID' | 'SICK' | 'UNPAID';
export type Gender = 'MALE' | 'FEMALE' | 'OTHER';
export type MaritalStatus = 'SINGLE' | 'MARRIED' | 'DIVORCED' | 'WIDOWED';
export type SkillKind = 'SKILL' | 'CERTIFICATION';

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Paginated<T> {
  data: T[];
  meta: PageMeta;
}

export interface AuthUser {
  id: string;
  loginId: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
  employeeId: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
}

export interface CompanySummary {
  id: string;
  name: string;
  code: string;
  logoUrl: string | null;
}

export interface Company extends CompanySummary {
  email: string;
  phone: string | null;
  workingDaysPerWeek: number;
  standardWorkMinutes: number;
  breakMinutes: number;
  pfRatePercent: string;
  professionalTax: string;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
  company: CompanySummary;
}

export interface Department {
  id: string;
  name: string;
  employeeCount: number;
}

export interface Skill {
  id: string;
  name: string;
  kind: SkillKind;
}

/** The dashboard card shape. */
export interface EmployeeCard {
  id: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  jobPosition: string | null;
  department: { id: string; name: string } | null;
  loginId: string;
  role: Role;
  isActive: boolean;
  todayStatus: TodayStatus;
}

export interface EmployeeDetail {
  id: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  empCode: string | null;

  jobPosition: string | null;
  department: { id: string; name: string } | null;
  manager: { id: string; firstName: string; lastName: string } | null;
  workLocation: string | null;
  dateOfJoining: string;

  workEmail: string | null;
  personalEmail: string | null;
  mobile: string | null;

  dateOfBirth: string | null;
  gender: Gender | null;
  maritalStatus: MaritalStatus | null;
  nationality: string | null;
  residingAddress: string | null;

  bankName: string | null;
  accountNumber: string | null;
  ifscCode: string | null;
  panNo: string | null;
  uanNo: string | null;

  aboutJob: string | null;
  aboutHobbies: string | null;

  skills: Skill[];
  user: {
    loginId: string;
    email: string;
    role: Role;
    isActive: boolean;
    mustChangePassword: boolean;
  };

  canEdit: boolean;
  canSeeSalary: boolean;
}

export interface CreateEmployeeResponse {
  employee: { id: string; firstName: string; lastName: string };
  /** Shown once, at creation. Never retrievable again. */
  credentials: { loginId: string; temporaryPassword: string };
}

// ------------------------------------------------------------------ payroll

export type ComponentType =
  | 'BASIC'
  | 'HRA'
  | 'STANDARD_ALLOWANCE'
  | 'PERFORMANCE_BONUS'
  | 'LTA'
  | 'FIXED_ALLOWANCE';

export interface SalaryComponent {
  type: ComponentType;
  label: string;
  description: string;
  computationType: 'FIXED' | 'PERCENT_OF_WAGE' | 'PERCENT_OF_BASIC';
  value: string;
  amount: string;
  percentOfBasic: string;
}

export interface SalaryBreakdown {
  monthlyWage: string;
  yearlyWage: string;
  components: SalaryComponent[];
  deductions: {
    employeePf: string;
    employerPf: string;
    professionalTax: string;
    pfRatePercent: string;
  };
  gross: string;
  net: string;
}

/** A wage may simply not be set yet — that is a state, not an error. */
export type SalaryResponse =
  | {
      configured: false;
      defaults: {
        workingDaysPerWeek: number;
        breakMinutes: number;
        pfRatePercent: string;
        professionalTax: string;
      };
    }
  | ({
      configured: true;
      workingDaysPerWeek: number;
      breakMinutes: number;
      effectiveFrom: string;
    } & SalaryBreakdown);

// ------------------------------------------------------------------ attendance

export interface AttendanceRow {
  date: string;
  checkIn: string | null;
  checkOut: string | null;
  workedMinutes: number;
  extraMinutes: number;
  workHours: string;
  extraHours: string;
  status: AttendanceStatus;
}

export interface AttendanceSummary {
  month: string;
  daysPresent: number;
  halfDays: number;
  leavesCount: number;
  absentDays: number;
  unpaidLeaveDays: number;
  totalWorkingDays: number;
  payableDays: number;
}

export interface MonthlyAttendance {
  data: AttendanceRow[];
  summary: AttendanceSummary;
}

export interface DayAttendanceRow extends AttendanceRow {
  employee: {
    id: string;
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
    jobPosition: string | null;
  };
}

export interface DayAttendance extends Paginated<DayAttendanceRow> {
  date: string;
}

export interface CurrentSession {
  checkedIn: boolean;
  checkIn: string | null;
  checkOut: string | null;
  workedMinutes: number;
}

// ------------------------------------------------------------------ time off

export interface LeaveType {
  id: string;
  code: LeaveCode;
  name: string;
  isPaid: boolean;
  requiresAttachment: boolean;
  allowsAttachment: boolean;
  defaultAllocationDays: string | null;
}

export interface LeaveBalance {
  leaveType: { id: string; code: LeaveCode; name: string };
  unlimited: boolean;
  allocatedDays: string | null;
  usedDays: string;
  availableDays: string | null;
}

export interface LeaveRequest {
  id: string;
  startDate: string;
  endDate: string;
  days: string;
  reason: string | null;
  attachmentUrl: string | null;
  status: LeaveStatus;
  reviewComment: string | null;
  reviewedAt: string | null;
  reviewedBy: { id: string; loginId: string } | null;
  createdAt: string;
  leaveType: { id: string; code: LeaveCode; name: string };
  employee: { id: string; firstName: string; lastName: string; avatarUrl: string | null };
}
