import { AttendanceStatus, LeaveStatus, type Prisma, Role } from '@prisma/client';
import type { AuthContext } from '../../middleware/auth';
import { prisma, TRANSACTION_OPTIONS } from '../../lib/prisma';
import { businessRule, conflict, forbidden, notFound } from '../../utils/errors';
import { formatDate, parseDate, workingDatesInRange } from '../../utils/dates';
import { days as formatDays, toDecimal } from '../../utils/money';
import { paginated, toSkipTake } from '../../utils/pagination';
import { ATTACHMENT_ENABLED_CODES } from './leave.defaults';
import type {
  BalancesQuery,
  CreateLeaveRequestInput,
  ListLeaveRequestsQuery,
  ReviewLeaveRequestInput,
} from './leave.schema';

const isReviewer = (role: Role) => role === Role.ADMIN || role === Role.HR;

async function getWorkingDaysPerWeek(companyId: string, employeeId: string): Promise<number> {
  const [company, structure] = await Promise.all([
    prisma.company.findUnique({
      where: { id: companyId },
      select: { workingDaysPerWeek: true },
    }),
    prisma.salaryStructure.findUnique({
      where: { employeeId },
      select: { workingDaysPerWeek: true },
    }),
  ]);

  if (!company) throw notFound('Company');
  return structure?.workingDaysPerWeek ?? company.workingDaysPerWeek;
}

export async function listLeaveTypes(auth: AuthContext) {
  const types = await prisma.leaveType.findMany({
    where: { companyId: auth.companyId },
    orderBy: { name: 'asc' },
  });

  return types.map((type) => ({
    id: type.id,
    code: type.code,
    name: type.name,
    isPaid: type.isPaid,
    requiresAttachment: type.requiresAttachment,
    /** Whether the UI should offer an upload row at all. */
    allowsAttachment: ATTACHMENT_ENABLED_CODES.includes(type.code),
    defaultAllocationDays:
      type.defaultAllocationDays === null ? null : formatDays(type.defaultAllocationDays),
  }));
}

export async function getBalances(auth: AuthContext, query: BalancesQuery) {
  const employeeId = resolveTargetEmployee(auth, query.employeeId);
  await assertEmployeeInCompany(auth.companyId, employeeId);

  const year = query.year ?? new Date().getUTCFullYear();

  const [types, allocations] = await Promise.all([
    prisma.leaveType.findMany({ where: { companyId: auth.companyId }, orderBy: { name: 'asc' } }),
    prisma.leaveAllocation.findMany({ where: { employeeId, year } }),
  ]);

  const byType = new Map(allocations.map((a) => [a.leaveTypeId, a]));

  return types.map((type) => {
    const allocation = byType.get(type.id);

    // Unpaid leave has no allocation row — it is unlimited, so "available" is
    // not a meaningful number and is reported as null rather than zero.
    if (type.defaultAllocationDays === null) {
      return {
        leaveType: { id: type.id, code: type.code, name: type.name },
        unlimited: true,
        allocatedDays: null,
        usedDays: formatDays(allocation?.usedDays ?? 0),
        availableDays: null,
      };
    }

    const allocated = toDecimal(allocation?.allocatedDays ?? 0);
    const used = toDecimal(allocation?.usedDays ?? 0);

    return {
      leaveType: { id: type.id, code: type.code, name: type.name },
      unlimited: false,
      allocatedDays: formatDays(allocated),
      usedDays: formatDays(used),
      availableDays: formatDays(allocated.minus(used)),
    };
  });
}

export async function listRequests(auth: AuthContext, query: ListLeaveRequestsQuery) {
  // An Employee's filter is forced regardless of what they ask for, so a
  // crafted employeeId cannot widen their view.
  const employeeId = isReviewer(auth.role) ? query.employeeId : auth.employeeId;

  const where: Prisma.LeaveRequestWhereInput = {
    employee: { companyId: auth.companyId },
    ...(employeeId ? { employeeId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.from ? { endDate: { gte: parseDate(query.from) } } : {}),
    ...(query.to ? { startDate: { lte: parseDate(query.to) } } : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.leaveRequest.findMany({
      where,
      include: {
        leaveType: { select: { id: true, code: true, name: true } },
        employee: { select: { id: true, firstName: true, lastName: true, avatarUrl: true } },
        reviewedBy: { select: { id: true, loginId: true } },
      },
      orderBy: [{ status: 'asc' }, { startDate: 'desc' }],
      ...toSkipTake(query),
    }),
    prisma.leaveRequest.count({ where }),
  ]);

  return paginated(rows.map(serialiseRequest), query, total);
}

export async function createRequest(auth: AuthContext, input: CreateLeaveRequestInput) {
  const employeeId = resolveTargetEmployee(auth, input.employeeId);
  await assertEmployeeInCompany(auth.companyId, employeeId);

  const leaveType = await prisma.leaveType.findFirst({
    where: { id: input.leaveTypeId, companyId: auth.companyId },
  });
  if (!leaveType) throw notFound('Leave type');

  if (leaveType.requiresAttachment && !input.attachmentUrl) {
    throw businessRule(`${leaveType.name} requires a supporting document`, [
      { path: 'attachmentUrl', message: 'An attachment is required for this leave type' },
    ]);
  }

  const startDate = parseDate(input.startDate);
  const endDate = parseDate(input.endDate);
  const workingDaysPerWeek = await getWorkingDaysPerWeek(auth.companyId, employeeId);

  // Weekends are excluded, so a Friday-to-Monday request costs 2 days, not 4.
  const days = workingDatesInRange(startDate, endDate, workingDaysPerWeek).length;

  if (days === 0) {
    throw businessRule('The selected range contains no working days');
  }

  const overlapping = await prisma.leaveRequest.findFirst({
    where: {
      employeeId,
      status: { in: [LeaveStatus.PENDING, LeaveStatus.APPROVED] },
      startDate: { lte: endDate },
      endDate: { gte: startDate },
    },
    select: { id: true, startDate: true, endDate: true },
  });

  if (overlapping) {
    throw businessRule(
      `This range overlaps an existing request from ${formatDate(overlapping.startDate)} to ${formatDate(overlapping.endDate)}`,
    );
  }

  // Unpaid leave is exempt — it has no ceiling, it simply reduces payable days.
  if (leaveType.defaultAllocationDays !== null) {
    const year = startDate.getUTCFullYear();
    const allocation = await prisma.leaveAllocation.findUnique({
      where: {
        employeeId_leaveTypeId_year: { employeeId, leaveTypeId: leaveType.id, year },
      },
    });

    const available = toDecimal(allocation?.allocatedDays ?? 0).minus(
      allocation?.usedDays ?? 0,
    );

    if (available.lessThan(days)) {
      throw businessRule(
        `Insufficient ${leaveType.name} balance: ${formatDays(available)} day(s) available, ${days} requested`,
      );
    }
  }

  const request = await prisma.leaveRequest.create({
    data: {
      employeeId,
      leaveTypeId: leaveType.id,
      startDate,
      endDate,
      days: toDecimal(days),
      reason: input.reason ?? null,
      attachmentUrl: input.attachmentUrl ?? null,
      status: LeaveStatus.PENDING,
    },
    include: {
      leaveType: { select: { id: true, code: true, name: true } },
      employee: { select: { id: true, firstName: true, lastName: true, avatarUrl: true } },
      reviewedBy: { select: { id: true, loginId: true } },
    },
  });

  return serialiseRequest(request);
}

export async function approveRequest(
  auth: AuthContext,
  requestId: string,
  input: ReviewLeaveRequestInput,
) {
  const request = await loadPendingRequest(auth, requestId);
  const workingDaysPerWeek = await getWorkingDaysPerWeek(auth.companyId, request.employeeId);

  const leaveDates = workingDatesInRange(
    request.startDate,
    request.endDate,
    workingDaysPerWeek,
  );

  // Status change, balance and attendance move together — a partial approval
  // would leave a balance that no longer matches the approved requests.
  await prisma.$transaction(async (tx) => {
    await tx.leaveRequest.update({
      where: { id: requestId },
      data: {
        status: LeaveStatus.APPROVED,
        reviewedById: auth.userId,
        reviewComment: input.comment ?? null,
        reviewedAt: new Date(),
      },
    });

    if (request.leaveType.defaultAllocationDays !== null) {
      const year = request.startDate.getUTCFullYear();

      await tx.leaveAllocation.upsert({
        where: {
          employeeId_leaveTypeId_year: {
            employeeId: request.employeeId,
            leaveTypeId: request.leaveTypeId,
            year,
          },
        },
        create: {
          employeeId: request.employeeId,
          leaveTypeId: request.leaveTypeId,
          year,
          allocatedDays: request.leaveType.defaultAllocationDays,
          usedDays: request.days,
        },
        update: { usedDays: { increment: request.days } },
      });
    }

    for (const date of leaveDates) {
      await tx.attendanceRecord.upsert({
        where: { employeeId_date: { employeeId: request.employeeId, date } },
        create: {
          employeeId: request.employeeId,
          date,
          status: AttendanceStatus.LEAVE,
        },
        update: { status: AttendanceStatus.LEAVE },
      });
    }
  }, TRANSACTION_OPTIONS);

  return getRequest(auth, requestId);
}

export async function rejectRequest(
  auth: AuthContext,
  requestId: string,
  input: ReviewLeaveRequestInput,
) {
  await loadPendingRequest(auth, requestId);

  await prisma.leaveRequest.update({
    where: { id: requestId },
    data: {
      status: LeaveStatus.REJECTED,
      reviewedById: auth.userId,
      reviewComment: input.comment ?? null,
      reviewedAt: new Date(),
    },
  });

  return getRequest(auth, requestId);
}

/** An employee may withdraw their own request while it is still pending. */
export async function cancelRequest(auth: AuthContext, requestId: string) {
  const request = await prisma.leaveRequest.findFirst({
    where: { id: requestId, employee: { companyId: auth.companyId } },
  });

  if (!request) throw notFound('Leave request');

  if (request.employeeId !== auth.employeeId) {
    throw forbidden('You may only cancel your own leave requests');
  }
  if (request.status !== LeaveStatus.PENDING) {
    throw conflict(`Only pending requests can be cancelled; this one is ${request.status}`);
  }

  await prisma.leaveRequest.update({
    where: { id: requestId },
    data: { status: LeaveStatus.CANCELLED },
  });

  return getRequest(auth, requestId);
}

export async function getRequest(auth: AuthContext, requestId: string) {
  const request = await prisma.leaveRequest.findFirst({
    where: { id: requestId, employee: { companyId: auth.companyId } },
    include: {
      leaveType: { select: { id: true, code: true, name: true } },
      employee: { select: { id: true, firstName: true, lastName: true, avatarUrl: true } },
      reviewedBy: { select: { id: true, loginId: true } },
    },
  });

  if (!request) throw notFound('Leave request');

  if (!isReviewer(auth.role) && request.employeeId !== auth.employeeId) {
    throw notFound('Leave request');
  }

  return serialiseRequest(request);
}

async function loadPendingRequest(auth: AuthContext, requestId: string) {
  if (!isReviewer(auth.role)) {
    throw forbidden('Only an Admin or HR Officer may review leave requests');
  }

  const request = await prisma.leaveRequest.findFirst({
    where: { id: requestId, employee: { companyId: auth.companyId } },
    include: { leaveType: true },
  });

  if (!request) throw notFound('Leave request');

  if (request.status !== LeaveStatus.PENDING) {
    throw conflict(`This request has already been ${request.status.toLowerCase()}`);
  }

  return request;
}

/** Employees act on themselves; reviewers may target anyone in the company. */
function resolveTargetEmployee(auth: AuthContext, requested?: string): string {
  if (!requested || requested === auth.employeeId) return auth.employeeId;

  if (!isReviewer(auth.role)) {
    throw forbidden('You may only act on your own leave records');
  }

  return requested;
}

async function assertEmployeeInCompany(companyId: string, employeeId: string) {
  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, companyId },
    select: { id: true },
  });
  if (!employee) throw notFound('Employee');
}

function serialiseRequest(request: {
  id: string;
  startDate: Date;
  endDate: Date;
  days: Prisma.Decimal;
  reason: string | null;
  attachmentUrl: string | null;
  status: LeaveStatus;
  reviewComment: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  leaveType: { id: string; code: string; name: string };
  employee: { id: string; firstName: string; lastName: string; avatarUrl: string | null };
  reviewedBy: { id: string; loginId: string } | null;
}) {
  return {
    id: request.id,
    startDate: formatDate(request.startDate),
    endDate: formatDate(request.endDate),
    days: formatDays(request.days),
    reason: request.reason,
    attachmentUrl: request.attachmentUrl,
    status: request.status,
    reviewComment: request.reviewComment,
    reviewedAt: request.reviewedAt,
    reviewedBy: request.reviewedBy,
    createdAt: request.createdAt,
    leaveType: request.leaveType,
    employee: request.employee,
  };
}
