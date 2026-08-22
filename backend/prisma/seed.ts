/**
 * Seeds a demo company so the UI has something to render during development.
 *
 * Safe to re-run: it bails out if the demo company already exists rather than
 * duplicating it. Pass RESET=true to wipe and rebuild.
 *
 *   npm run db:seed
 *   RESET=true npm run db:seed
 */
import {
  AttendanceStatus,
  Gender,
  LeaveStatus,
  MaritalStatus,
  PrismaClient,
  Role,
  SkillKind,
} from '@prisma/client';
import bcrypt from 'bcryptjs';
import { DEFAULT_LEAVE_TYPES } from '../src/modules/leave/leave.defaults';
import { computeSalaryBreakdown, toComponentRows } from '../src/modules/payroll/payroll.service';
import { buildLoginId } from '../src/utils/login-id';
import { toDecimal } from '../src/utils/money';
import { isWorkingDay, toDateOnly } from '../src/utils/dates';

const prisma = new PrismaClient();

const COMPANY_NAME = 'Odoo India';
const COMPANY_CODE = 'OI';
const DEMO_PASSWORD = 'Dayflow@123';

interface SeedPerson {
  firstName: string;
  lastName: string;
  role: Role;
  jobPosition: string;
  department: string;
  monthlyWage: number;
  joinYear: number;
  gender: Gender;
}

const PEOPLE: SeedPerson[] = [
  { firstName: 'Jane', lastName: 'Sharma', role: Role.ADMIN, jobPosition: 'Administrator', department: 'Operations', monthlyWage: 120000, joinYear: 2021, gender: Gender.FEMALE },
  { firstName: 'Rahul', lastName: 'Menon', role: Role.HR, jobPosition: 'HR Officer', department: 'Human Resources', monthlyWage: 75000, joinYear: 2022, gender: Gender.MALE },
  { firstName: 'John', lastName: 'Doe', role: Role.EMPLOYEE, jobPosition: 'Backend Engineer', department: 'Engineering', monthlyWage: 50000, joinYear: 2022, gender: Gender.MALE },
  { firstName: 'Asha', lastName: 'Rao', role: Role.EMPLOYEE, jobPosition: 'Product Designer', department: 'Design', monthlyWage: 62000, joinYear: 2023, gender: Gender.FEMALE },
  { firstName: 'Ravi', lastName: 'Kumar', role: Role.EMPLOYEE, jobPosition: 'QA Engineer', department: 'Engineering', monthlyWage: 45000, joinYear: 2023, gender: Gender.MALE },
  { firstName: 'Meera', lastName: 'Iyer', role: Role.EMPLOYEE, jobPosition: 'Frontend Engineer', department: 'Engineering', monthlyWage: 58000, joinYear: 2024, gender: Gender.FEMALE },
  { firstName: 'Arjun', lastName: 'Nair', role: Role.EMPLOYEE, jobPosition: 'Data Analyst', department: 'Operations', monthlyWage: 52000, joinYear: 2024, gender: Gender.MALE },
  { firstName: 'Priya', lastName: 'Desai', role: Role.EMPLOYEE, jobPosition: 'Recruiter', department: 'Human Resources', monthlyWage: 48000, joinYear: 2025, gender: Gender.FEMALE },
];

const DEPARTMENTS = ['Engineering', 'Design', 'Human Resources', 'Operations'];

const SKILLS: Record<string, { name: string; kind: SkillKind }[]> = {
  'Backend Engineer': [
    { name: 'TypeScript', kind: SkillKind.SKILL },
    { name: 'PostgreSQL', kind: SkillKind.SKILL },
    { name: 'AWS Certified Developer', kind: SkillKind.CERTIFICATION },
  ],
  'Product Designer': [
    { name: 'Figma', kind: SkillKind.SKILL },
    { name: 'Design Systems', kind: SkillKind.SKILL },
  ],
  'Frontend Engineer': [
    { name: 'React', kind: SkillKind.SKILL },
    { name: 'Accessibility', kind: SkillKind.SKILL },
  ],
};

async function main() {
  const existing = await prisma.company.findUnique({ where: { code: COMPANY_CODE } });

  if (existing) {
    if (process.env.RESET !== 'true') {
      console.log(
        `Company "${COMPANY_NAME}" already exists. Re-run with RESET=true to rebuild it.`,
      );
      return;
    }
    console.log('RESET=true — removing the existing demo company');
    await prisma.company.delete({ where: { id: existing.id } });
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  const company = await prisma.company.create({
    data: {
      name: COMPANY_NAME,
      code: COMPANY_CODE,
      email: 'hr@odooindia.example',
      phone: '+91 80 4000 1000',
    },
  });

  await prisma.leaveType.createMany({
    data: DEFAULT_LEAVE_TYPES.map((type) => ({
      companyId: company.id,
      code: type.code,
      name: type.name,
      isPaid: type.isPaid,
      requiresAttachment: type.requiresAttachment,
      defaultAllocationDays:
        type.defaultAllocationDays === null ? null : toDecimal(type.defaultAllocationDays),
    })),
  });

  const leaveTypes = await prisma.leaveType.findMany({ where: { companyId: company.id } });

  const departments = new Map<string, string>();
  for (const name of DEPARTMENTS) {
    const department = await prisma.department.create({
      data: { companyId: company.id, name },
    });
    departments.set(name, department.id);
  }

  const year = new Date().getUTCFullYear();
  const serialByYear = new Map<number, number>();
  const employeeIds: string[] = [];
  let adminEmployeeId = '';

  for (const person of PEOPLE) {
    const serial = (serialByYear.get(person.joinYear) ?? 0) + 1;
    serialByYear.set(person.joinYear, serial);

    const dateOfJoining = new Date(Date.UTC(person.joinYear, 3, 1));
    const loginId = buildLoginId({
      companyCode: COMPANY_CODE,
      firstName: person.firstName,
      lastName: person.lastName,
      dateOfJoining,
      serial,
    });

    const email = `${person.firstName}.${person.lastName}`.toLowerCase() + '@odooindia.example';

    const user = await prisma.user.create({
      data: {
        companyId: company.id,
        loginId,
        email,
        passwordHash,
        role: person.role,
        // Demo accounts skip the forced change so the app is usable immediately.
        mustChangePassword: false,
      },
    });

    const employee = await prisma.employee.create({
      data: {
        companyId: company.id,
        userId: user.id,
        firstName: person.firstName,
        lastName: person.lastName,
        workEmail: email,
        personalEmail: `${person.firstName.toLowerCase()}@personal.example`,
        mobile: `+91 98${String(1000000 + serial * 7919).slice(0, 8)}`,
        jobPosition: person.jobPosition,
        departmentId: departments.get(person.department) ?? null,
        workLocation: 'Bengaluru',
        dateOfJoining,
        dateOfBirth: new Date(Date.UTC(1995, serial % 12, (serial % 27) + 1)),
        gender: person.gender,
        maritalStatus: serial % 2 === 0 ? MaritalStatus.MARRIED : MaritalStatus.SINGLE,
        nationality: 'Indian',
        residingAddress: `${serial} MG Road, Bengaluru, Karnataka`,
        bankName: 'HDFC Bank',
        accountNumber: `5010${String(10000000 + serial * 137).slice(0, 8)}`,
        ifscCode: 'HDFC0001234',
        panNo: `ABCDE${String(1000 + serial)}F`,
        uanNo: `10012345${String(1000 + serial)}`,
        empCode: `EMP${String(serial).padStart(3, '0')}`,
        aboutJob:
          'I enjoy solving problems that make everyday work simpler for the people around me.',
        aboutHobbies: 'Cycling, reading and far too much filter coffee.',
      },
    });

    employeeIds.push(employee.id);
    if (person.role === Role.ADMIN) adminEmployeeId = employee.id;

    for (const skill of SKILLS[person.jobPosition] ?? []) {
      await prisma.skill.create({
        data: { employeeId: employee.id, name: skill.name, kind: skill.kind },
      });
    }

    // Salary, computed by the same service the API uses.
    const breakdown = computeSalaryBreakdown({ monthlyWage: person.monthlyWage });
    const structure = await prisma.salaryStructure.create({
      data: {
        employeeId: employee.id,
        monthlyWage: toDecimal(breakdown.monthlyWage),
        yearlyWage: toDecimal(breakdown.yearlyWage),
      },
    });
    await prisma.salaryComponent.createMany({
      data: toComponentRows(breakdown, structure.id),
    });

    await prisma.leaveAllocation.createMany({
      data: leaveTypes
        .filter((type) => type.defaultAllocationDays !== null)
        .map((type) => ({
          employeeId: employee.id,
          leaveTypeId: type.id,
          year,
          allocatedDays: type.defaultAllocationDays!,
          usedDays: toDecimal(0),
        })),
    });
  }

  await seedAttendance(employeeIds);
  await seedLeaveRequests(employeeIds, leaveTypes, adminEmployeeId);

  console.log(`\nSeeded "${COMPANY_NAME}" with ${PEOPLE.length} employees.\n`);
  console.log('Sign in with any of these — password for all is:', DEMO_PASSWORD);
  const users = await prisma.user.findMany({
    where: { companyId: company.id },
    select: { loginId: true, email: true, role: true },
    orderBy: { role: 'asc' },
  });
  for (const user of users) {
    console.log(`  ${user.role.padEnd(9)} ${user.loginId}  ${user.email}`);
  }
}

/** Two weeks of history so the attendance tables and summaries are not empty. */
async function seedAttendance(employeeIds: string[]) {
  const now = toDateOnly(new Date());

  for (let daysAgo = 14; daysAgo >= 1; daysAgo--) {
    const date = new Date(now.getTime() - daysAgo * 86_400_000);
    if (!isWorkingDay(date, 5)) continue;

    for (const [index, employeeId] of employeeIds.entries()) {
      // A deterministic gap so some cards show as absent rather than a
      // uniformly perfect attendance record.
      if ((daysAgo + index) % 11 === 0) continue;

      const checkInHour = 9 + ((index + daysAgo) % 2);
      const checkIn = new Date(date.getTime() + checkInHour * 3_600_000);
      const workedMinutes = 480 + ((index * 17 + daysAgo * 13) % 120);
      const checkOut = new Date(checkIn.getTime() + workedMinutes * 60_000);

      await prisma.attendanceRecord.create({
        data: {
          employeeId,
          date,
          checkIn,
          checkOut,
          workedMinutes,
          extraMinutes: Math.max(0, workedMinutes - 480),
          status: AttendanceStatus.PRESENT,
        },
      });
    }
  }
}

/** A pending request for the approval queue, plus one already approved. */
async function seedLeaveRequests(
  employeeIds: string[],
  leaveTypes: { id: string; code: string; defaultAllocationDays: unknown }[],
  adminEmployeeId: string,
) {
  const paid = leaveTypes.find((t) => t.code === 'PAID');
  const sick = leaveTypes.find((t) => t.code === 'SICK');
  if (!paid || !sick) return;

  const candidates = employeeIds.filter((id) => id !== adminEmployeeId);
  const [first, second] = candidates;
  if (!first || !second) return;

  const now = toDateOnly(new Date());
  const inDays = (n: number) => new Date(now.getTime() + n * 86_400_000);

  await prisma.leaveRequest.create({
    data: {
      employeeId: first,
      leaveTypeId: paid.id,
      startDate: inDays(7),
      endDate: inDays(9),
      days: toDecimal(3),
      reason: 'Family function out of town.',
      status: LeaveStatus.PENDING,
    },
  });

  await prisma.leaveRequest.create({
    data: {
      employeeId: second,
      leaveTypeId: sick.id,
      startDate: inDays(-5),
      endDate: inDays(-5),
      days: toDecimal(1),
      reason: 'Fever, saw a doctor.',
      status: LeaveStatus.APPROVED,
      reviewedAt: new Date(),
      reviewComment: 'Get well soon.',
    },
  });
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
