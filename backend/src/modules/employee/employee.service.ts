import { type Prisma, Role } from '@prisma/client';
import type { AuthContext } from '../../middleware/auth';
import { prisma, TRANSACTION_OPTIONS } from '../../lib/prisma';
import { badRequest, conflict, forbidden, notFound } from '../../utils/errors';
import { generateTemporaryPassword, hashPassword } from '../../utils/password';
import { parseDate, today } from '../../utils/dates';
import { toDecimal } from '../../utils/money';
import { paginated, toSkipTake } from '../../utils/pagination';
import { computeSalaryBreakdown, toComponentRows } from '../payroll/payroll.service';
import {
  generateLoginId,
  isUniqueViolation,
  seedLeaveAllocations,
} from './onboarding';
import {
  SELF_EDITABLE_FIELDS,
  type AddSkillInput,
  type CreateEmployeeInput,
  type ListEmployeesQuery,
  type UpdateEmployeeInput,
} from './employee.schema';

export type TodayStatus = 'PRESENT' | 'ON_LEAVE' | 'ABSENT';

const employeeCardSelect = {
  id: true,
  firstName: true,
  lastName: true,
  avatarUrl: true,
  jobPosition: true,
  department: { select: { id: true, name: true } },
  user: { select: { loginId: true, role: true, isActive: true } },
} satisfies Prisma.EmployeeSelect;

/**
 * Resolves the dashboard status dot for a set of employees in two queries
 * rather than per card, which would be N+1 across the whole grid.
 */
async function resolveTodayStatuses(employeeIds: string[]): Promise<Map<string, TodayStatus>> {
  const statuses = new Map<string, TodayStatus>();
  if (employeeIds.length === 0) return statuses;

  const now = today();

  const [checkedIn, onLeave] = await Promise.all([
    prisma.attendanceRecord.findMany({
      where: { employeeId: { in: employeeIds }, date: now, checkIn: { not: null } },
      select: { employeeId: true },
    }),
    prisma.leaveRequest.findMany({
      where: {
        employeeId: { in: employeeIds },
        status: 'APPROVED',
        startDate: { lte: now },
        endDate: { gte: now },
      },
      select: { employeeId: true },
    }),
  ]);

  for (const id of employeeIds) statuses.set(id, 'ABSENT');
  // Leave is applied last so it wins over a stray check-in on a leave day.
  for (const row of checkedIn) statuses.set(row.employeeId, 'PRESENT');
  for (const row of onLeave) statuses.set(row.employeeId, 'ON_LEAVE');

  return statuses;
}

export async function listEmployees(auth: AuthContext, query: ListEmployeesQuery) {
  const where: Prisma.EmployeeWhereInput = {
    companyId: auth.companyId,
    ...(query.departmentId ? { departmentId: query.departmentId } : {}),
    ...(query.includeInactive ? {} : { user: { isActive: true } }),
    ...(query.search
      ? {
          OR: [
            { firstName: { contains: query.search, mode: 'insensitive' } },
            { lastName: { contains: query.search, mode: 'insensitive' } },
            { jobPosition: { contains: query.search, mode: 'insensitive' } },
            { user: { loginId: { contains: query.search, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.employee.findMany({
      where,
      select: employeeCardSelect,
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
      ...toSkipTake(query),
    }),
    prisma.employee.count({ where }),
  ]);

  const statuses = await resolveTodayStatuses(rows.map((r) => r.id));

  const data = rows.map(({ user, ...employee }) => ({
    ...employee,
    loginId: user.loginId,
    role: user.role,
    isActive: user.isActive,
    todayStatus: statuses.get(employee.id) ?? 'ABSENT',
  }));

  return paginated(data, query, total);
}

export async function createEmployee(auth: AuthContext, input: CreateEmployeeInput) {
  // HR may onboard, but wages are Admin-only — see the authorisation matrix.
  if (input.monthlyWage !== undefined && auth.role !== Role.ADMIN) {
    throw forbidden('Only an Admin may set an employee wage');
  }

  const company = await prisma.company.findUnique({ where: { id: auth.companyId } });
  if (!company) throw notFound('Company');

  const emailTaken = await prisma.user.findFirst({
    where: { companyId: auth.companyId, email: input.email },
    select: { id: true },
  });
  if (emailTaken) throw conflict('An account with this email already exists');

  await assertReferencesBelongToCompany(auth.companyId, input.departmentId, input.managerId);

  const dateOfJoining = parseDate(input.dateOfJoining);
  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await hashPassword(temporaryPassword);

  // Read outside the transaction and pass in. Leave types are static per
  // company, so fetching them here costs nothing and removes a round trip from
  // inside the transaction window.
  const leaveTypes = await prisma.leaveType.findMany({
    where: { companyId: auth.companyId },
    select: { id: true, defaultAllocationDays: true },
  });

  // The Login ID serial is derived from a count, so a concurrent onboarding can
  // claim the same value between generation and insert. Retrying is cheaper and
  // simpler than locking the table for what is a rare collision.
  const employee = await withLoginIdRetry(async () =>
    prisma.$transaction(async (tx) => {
      const loginId = await generateLoginId(tx, {
        companyId: auth.companyId,
        companyCode: company.code,
        firstName: input.firstName,
        lastName: input.lastName,
        dateOfJoining,
      });

      const user = await tx.user.create({
        data: {
          companyId: auth.companyId,
          loginId,
          email: input.email,
          passwordHash,
          role: input.role,
          // Forces the change-password gate on first sign-in.
          mustChangePassword: true,
        },
      });

      const created = await tx.employee.create({
        data: {
          companyId: auth.companyId,
          userId: user.id,
          firstName: input.firstName,
          lastName: input.lastName,
          workEmail: input.email,
          jobPosition: input.jobPosition ?? null,
          departmentId: input.departmentId ?? null,
          managerId: input.managerId ?? null,
          workLocation: input.workLocation ?? null,
          dateOfJoining,
          mobile: input.mobile ?? null,
          personalEmail: input.personalEmail ?? null,
          dateOfBirth: input.dateOfBirth ? parseDate(input.dateOfBirth) : null,
          gender: input.gender ?? null,
          maritalStatus: input.maritalStatus ?? null,
          nationality: input.nationality ?? null,
          residingAddress: input.residingAddress ?? null,
          bankName: input.bankName ?? null,
          accountNumber: input.accountNumber ?? null,
          ifscCode: input.ifscCode ?? null,
          panNo: input.panNo ?? null,
          uanNo: input.uanNo ?? null,
          empCode: input.empCode ?? null,
        },
        include: { department: true, user: { select: { loginId: true, role: true } } },
      });

      await seedLeaveAllocations(
        tx,
        auth.companyId,
        created.id,
        new Date().getUTCFullYear(),
        leaveTypes,
      );

      if (input.monthlyWage !== undefined) {
        const breakdown = computeSalaryBreakdown({
          monthlyWage: input.monthlyWage,
          pfRatePercent: company.pfRatePercent,
          professionalTax: company.professionalTax,
        });

        const structure = await tx.salaryStructure.create({
          data: {
            employeeId: created.id,
            monthlyWage: toDecimal(breakdown.monthlyWage),
            yearlyWage: toDecimal(breakdown.yearlyWage),
            workingDaysPerWeek: company.workingDaysPerWeek,
            breakMinutes: company.breakMinutes,
            pfRatePercent: company.pfRatePercent,
            professionalTax: company.professionalTax,
          },
        });

        await tx.salaryComponent.createMany({
          data: toComponentRows(breakdown, structure.id),
        });
      }

      return created;
    }, TRANSACTION_OPTIONS),
  );

  return {
    employee,
    // Returned exactly once. There is no endpoint that can retrieve it again —
    // it exists only as a bcrypt hash from here on.
    credentials: {
      loginId: employee.user.loginId,
      temporaryPassword,
    },
  };
}

export async function getEmployee(auth: AuthContext, employeeId: string) {
  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, companyId: auth.companyId },
    include: {
      department: true,
      manager: { select: { id: true, firstName: true, lastName: true } },
      skills: { orderBy: { name: 'asc' } },
      user: {
        select: { loginId: true, email: true, role: true, isActive: true, mustChangePassword: true },
      },
    },
  });

  if (!employee) throw notFound('Employee');

  const canSeeSalary = auth.role === Role.ADMIN || auth.employeeId === employeeId;

  return {
    ...employee,
    canEdit: auth.role === Role.ADMIN || auth.employeeId === employeeId,
    canSeeSalary,
  };
}

export async function updateEmployee(
  auth: AuthContext,
  employeeId: string,
  input: UpdateEmployeeInput,
) {
  const existing = await prisma.employee.findFirst({
    where: { id: employeeId, companyId: auth.companyId },
    select: { id: true },
  });
  if (!existing) throw notFound('Employee');

  const isAdmin = auth.role === Role.ADMIN;
  const isSelf = auth.employeeId === employeeId;

  if (!isAdmin && !isSelf) {
    throw forbidden('You may only edit your own profile');
  }

  // Non-admins are restricted to a fixed field list. Rejecting the request
  // outright — rather than silently dropping the extra fields — means a client
  // bug surfaces instead of appearing to succeed.
  if (!isAdmin) {
    const allowed = new Set<string>(SELF_EDITABLE_FIELDS);
    const rejected = Object.keys(input).filter((field) => !allowed.has(field));

    if (rejected.length > 0) {
      throw forbidden(
        `You may only edit ${SELF_EDITABLE_FIELDS.join(', ')}. Rejected: ${rejected.join(', ')}`,
      );
    }
  }

  if (isAdmin) {
    await assertReferencesBelongToCompany(auth.companyId, input.departmentId, input.managerId);

    if (input.managerId === employeeId) {
      throw badRequest('An employee cannot be their own manager');
    }
  }

  const { dateOfBirth, ...rest } = input;

  return prisma.employee.update({
    where: { id: employeeId },
    data: {
      ...rest,
      ...(dateOfBirth !== undefined
        ? { dateOfBirth: dateOfBirth ? parseDate(dateOfBirth) : null }
        : {}),
    },
    include: { department: true, skills: true },
  });
}

export async function deactivateEmployee(auth: AuthContext, employeeId: string) {
  if (auth.employeeId === employeeId) {
    throw badRequest('You cannot deactivate your own account');
  }

  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, companyId: auth.companyId },
    select: { userId: true },
  });
  if (!employee) throw notFound('Employee');

  // Soft deactivation — attendance and leave history must survive.
  await prisma.user.update({
    where: { id: employee.userId },
    data: { isActive: false },
  });

  return { ok: true };
}

export async function addSkill(auth: AuthContext, employeeId: string, input: AddSkillInput) {
  await assertCanEditProfile(auth, employeeId);

  return prisma.skill.create({
    data: { employeeId, name: input.name, kind: input.kind },
  });
}

export async function removeSkill(auth: AuthContext, employeeId: string, skillId: string) {
  await assertCanEditProfile(auth, employeeId);

  const skill = await prisma.skill.findFirst({
    where: { id: skillId, employeeId },
    select: { id: true },
  });
  if (!skill) throw notFound('Skill');

  await prisma.skill.delete({ where: { id: skillId } });
  return { ok: true };
}

async function assertCanEditProfile(auth: AuthContext, employeeId: string) {
  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, companyId: auth.companyId },
    select: { id: true },
  });
  if (!employee) throw notFound('Employee');

  if (auth.role !== Role.ADMIN && auth.employeeId !== employeeId) {
    throw forbidden('You may only edit your own profile');
  }
}

/**
 * Guards against a caller pointing a department or manager at another
 * company's row. Prisma would happily accept the foreign key, so this is the
 * only thing keeping tenants separate here.
 */
async function assertReferencesBelongToCompany(
  companyId: string,
  departmentId?: string | null,
  managerId?: string | null,
) {
  if (departmentId) {
    const department = await prisma.department.findFirst({
      where: { id: departmentId, companyId },
      select: { id: true },
    });
    if (!department) throw notFound('Department');
  }

  if (managerId) {
    const manager = await prisma.employee.findFirst({
      where: { id: managerId, companyId },
      select: { id: true },
    });
    if (!manager) throw notFound('Manager');
  }
}

async function withLoginIdRetry<T>(operation: () => Promise<T>, attempts = 3): Promise<T> {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (attempt < attempts && isUniqueViolation(error, 'loginId')) continue;
      throw error;
    }
  }
  throw conflict('Could not allocate a unique Login ID; please retry');
}
