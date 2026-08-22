import { AttendanceStatus, type Prisma, Role } from '@prisma/client';
import type { AuthContext } from '../../middleware/auth';
import { prisma } from '../../lib/prisma';
import { conflict, forbidden, notFound } from '../../utils/errors';
import {
  currentMonth,
  formatDate,
  formatMinutes,
  isWorkingDay,
  minutesBetween,
  parseDate,
  parseMonth,
  today,
  workingDatesInRange,
} from '../../utils/dates';
import { paginated, toSkipTake } from '../../utils/pagination';
import type { DayAttendanceQuery, MyAttendanceQuery, SummaryQuery } from './attendance.schema';

interface WorkSchedule {
  workingDaysPerWeek: number;
  standardWorkMinutes: number;
  breakMinutes: number;
}

/**
 * An employee's salary structure may override the company's schedule, so both
 * are consulted with the employee-level value winning.
 */
async function getWorkSchedule(companyId: string, employeeId: string): Promise<WorkSchedule> {
  const [company, structure] = await Promise.all([
    prisma.company.findUnique({
      where: { id: companyId },
      select: { workingDaysPerWeek: true, standardWorkMinutes: true, breakMinutes: true },
    }),
    prisma.salaryStructure.findUnique({
      where: { employeeId },
      select: { workingDaysPerWeek: true, breakMinutes: true },
    }),
  ]);

  if (!company) throw notFound('Company');

  return {
    workingDaysPerWeek: structure?.workingDaysPerWeek ?? company.workingDaysPerWeek,
    standardWorkMinutes: company.standardWorkMinutes,
    breakMinutes: structure?.breakMinutes ?? company.breakMinutes,
  };
}

// ------------------------------------------------------------------ check in/out

export async function checkIn(auth: AuthContext) {
  const date = today();

  const existing = await prisma.attendanceRecord.findUnique({
    where: { employeeId_date: { employeeId: auth.employeeId, date } },
  });

  if (existing?.checkIn && !existing.checkOut) {
    throw conflict('You are already checked in');
  }
  if (existing?.checkIn && existing.checkOut) {
    throw conflict('You have already completed your attendance for today');
  }

  // Upsert rather than create: an approved leave may have already written a
  // LEAVE row for today, and checking in should adopt that row rather than
  // collide with it.
  return prisma.attendanceRecord.upsert({
    where: { employeeId_date: { employeeId: auth.employeeId, date } },
    create: {
      employeeId: auth.employeeId,
      date,
      checkIn: new Date(),
      status: AttendanceStatus.PRESENT,
    },
    update: {
      checkIn: new Date(),
      checkOut: null,
      status: AttendanceStatus.PRESENT,
    },
  });
}

export async function checkOut(auth: AuthContext) {
  const date = today();

  const record = await prisma.attendanceRecord.findUnique({
    where: { employeeId_date: { employeeId: auth.employeeId, date } },
  });

  if (!record?.checkIn) throw conflict('You are not checked in');
  if (record.checkOut) throw conflict('You have already checked out today');

  const schedule = await getWorkSchedule(auth.companyId, auth.employeeId);
  const checkOutAt = new Date();
  const workedMinutes = minutesBetween(record.checkIn, checkOutAt);

  return prisma.attendanceRecord.update({
    where: { id: record.id },
    data: {
      checkOut: checkOutAt,
      workedMinutes,
      extraMinutes: Math.max(0, workedMinutes - schedule.standardWorkMinutes),
      status: resolveWorkedStatus(workedMinutes, schedule.standardWorkMinutes),
    },
  });
}

/** Half a standard day is the threshold between a half-day and a full one. */
function resolveWorkedStatus(workedMinutes: number, standardWorkMinutes: number) {
  if (workedMinutes >= standardWorkMinutes / 2) return AttendanceStatus.PRESENT;
  if (workedMinutes > 0) return AttendanceStatus.HALF_DAY;
  return AttendanceStatus.ABSENT;
}

/** The open session, if any — drives the check-in systray in the top bar. */
export async function getCurrentSession(auth: AuthContext) {
  const record = await prisma.attendanceRecord.findUnique({
    where: { employeeId_date: { employeeId: auth.employeeId, date: today() } },
  });

  if (!record?.checkIn) {
    return { checkedIn: false, checkIn: null, checkOut: null, workedMinutes: 0 };
  }

  return {
    checkedIn: !record.checkOut,
    checkIn: record.checkIn,
    checkOut: record.checkOut,
    workedMinutes: record.checkOut
      ? record.workedMinutes
      : minutesBetween(record.checkIn, new Date()),
  };
}

// ------------------------------------------------------------------ views

const serialiseRecord = (record: {
  date: Date;
  checkIn: Date | null;
  checkOut: Date | null;
  workedMinutes: number;
  extraMinutes: number;
  status: AttendanceStatus;
}) => ({
  date: formatDate(record.date),
  checkIn: record.checkIn,
  checkOut: record.checkOut,
  workedMinutes: record.workedMinutes,
  extraMinutes: record.extraMinutes,
  workHours: formatMinutes(record.workedMinutes),
  extraHours: formatMinutes(record.extraMinutes),
  status: record.status,
});

/**
 * One employee's month, day by day, with the summary tiles the wireframe shows
 * above the table.
 */
export async function getMonthlyAttendance(auth: AuthContext, query: MyAttendanceQuery) {
  const employeeId = query.employeeId ?? auth.employeeId;

  if (employeeId !== auth.employeeId && auth.role === Role.EMPLOYEE) {
    throw forbidden('You may only view your own attendance');
  }

  await assertEmployeeInCompany(auth.companyId, employeeId);

  const range = query.month ? parseMonth(query.month) : currentMonth();
  const schedule = await getWorkSchedule(auth.companyId, employeeId);

  const records = await prisma.attendanceRecord.findMany({
    where: { employeeId, date: { gte: range.start, lte: range.end } },
    orderBy: { date: 'asc' },
  });

  const summary = await buildSummary({
    employeeId,
    range,
    schedule,
    records,
  });

  return { data: records.map(serialiseRecord), summary };
}

/** Every employee on a single date — the Admin and HR attendance table. */
export async function getDayAttendance(auth: AuthContext, query: DayAttendanceQuery) {
  const date = query.date ? parseDate(query.date) : today();

  const employeeWhere: Prisma.EmployeeWhereInput = {
    companyId: auth.companyId,
    user: { isActive: true },
    ...(query.search
      ? {
          OR: [
            { firstName: { contains: query.search, mode: 'insensitive' } },
            { lastName: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [employees, total] = await Promise.all([
    prisma.employee.findMany({
      where: employeeWhere,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        avatarUrl: true,
        jobPosition: true,
        attendance: { where: { date }, take: 1 },
      },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
      ...toSkipTake(query),
    }),
    prisma.employee.count({ where: employeeWhere }),
  ]);

  // Employees with no row for the date still appear, marked absent — an empty
  // table row is far more useful to HR than a missing one.
  const data = employees.map((employee) => {
    const record = employee.attendance[0];

    return {
      employee: {
        id: employee.id,
        firstName: employee.firstName,
        lastName: employee.lastName,
        avatarUrl: employee.avatarUrl,
        jobPosition: employee.jobPosition,
      },
      ...(record
        ? serialiseRecord(record)
        : {
            date: formatDate(date),
            checkIn: null,
            checkOut: null,
            workedMinutes: 0,
            extraMinutes: 0,
            workHours: '00:00',
            extraHours: '00:00',
            status: AttendanceStatus.ABSENT,
          }),
    };
  });

  return { ...paginated(data, query, total), date: formatDate(date) };
}

/** Payable-day computation — the input to payslip generation. */
export async function getSummary(auth: AuthContext, query: SummaryQuery) {
  const employeeId = query.employeeId ?? auth.employeeId;

  if (employeeId !== auth.employeeId && auth.role === Role.EMPLOYEE) {
    throw forbidden('You may only view your own attendance summary');
  }

  await assertEmployeeInCompany(auth.companyId, employeeId);

  const range = query.month ? parseMonth(query.month) : currentMonth();
  const schedule = await getWorkSchedule(auth.companyId, employeeId);

  const records = await prisma.attendanceRecord.findMany({
    where: { employeeId, date: { gte: range.start, lte: range.end } },
  });

  return buildSummary({ employeeId, range, schedule, records });
}

interface SummaryArgs {
  employeeId: string;
  range: { start: Date; end: Date };
  schedule: WorkSchedule;
  records: { date: Date; status: AttendanceStatus }[];
}

async function buildSummary({ employeeId, range, schedule, records }: SummaryArgs) {
  const byDate = new Map(records.map((r) => [formatDate(r.date), r.status]));

  const totalWorkingDays = workingDatesInRange(
    range.start,
    range.end,
    schedule.workingDaysPerWeek,
  ).length;

  // A day in the future cannot be an absence. For the current month the
  // evaluation window stops at today, so the tiles do not accuse an employee
  // of missing days that have not happened yet.
  const now = today();
  const evaluationEnd = range.end < now ? range.end : now;

  const elapsedWorkingDates =
    evaluationEnd < range.start
      ? []
      : workingDatesInRange(range.start, evaluationEnd, schedule.workingDaysPerWeek);

  let daysPresent = 0;
  let halfDays = 0;
  let leavesCount = 0;
  let absentDays = 0;

  for (const date of elapsedWorkingDates) {
    switch (byDate.get(formatDate(date)) ?? AttendanceStatus.ABSENT) {
      case AttendanceStatus.PRESENT:
        daysPresent++;
        break;
      case AttendanceStatus.HALF_DAY:
        halfDays++;
        break;
      case AttendanceStatus.LEAVE:
        leavesCount++;
        break;
      default:
        absentDays++;
    }
  }

  const unpaidLeaveDays = await countUnpaidLeaveDays(employeeId, range, schedule);

  // Unpaid leave is already counted in `leavesCount`, so it is subtracted once
  // here and paid leave simply never reduces the total.
  const payableDays = Math.max(
    0,
    totalWorkingDays - unpaidLeaveDays - absentDays - halfDays * 0.5,
  );

  return {
    month: `${range.start.getUTCFullYear()}-${String(range.start.getUTCMonth() + 1).padStart(2, '0')}`,
    daysPresent,
    halfDays,
    leavesCount,
    absentDays,
    unpaidLeaveDays,
    totalWorkingDays,
    payableDays,
  };
}

/**
 * Unpaid leave is the only leave that costs payable days, so it is counted
 * from the approved requests rather than from attendance rows, which do not
 * record whether the leave was paid.
 */
async function countUnpaidLeaveDays(
  employeeId: string,
  range: { start: Date; end: Date },
  schedule: WorkSchedule,
): Promise<number> {
  const requests = await prisma.leaveRequest.findMany({
    where: {
      employeeId,
      status: 'APPROVED',
      leaveType: { isPaid: false },
      startDate: { lte: range.end },
      endDate: { gte: range.start },
    },
    select: { startDate: true, endDate: true },
  });

  let total = 0;

  for (const request of requests) {
    // Clip to the month, since a request may straddle the boundary.
    const from = request.startDate < range.start ? range.start : request.startDate;
    const to = request.endDate > range.end ? range.end : request.endDate;

    total += workingDatesInRange(from, to, schedule.workingDaysPerWeek).filter((date) =>
      isWorkingDay(date, schedule.workingDaysPerWeek),
    ).length;
  }

  return total;
}

async function assertEmployeeInCompany(companyId: string, employeeId: string) {
  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, companyId },
    select: { id: true },
  });
  if (!employee) throw notFound('Employee');
}
