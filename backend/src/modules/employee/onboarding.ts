import { Prisma } from '@prisma/client';
import type { PrismaTransaction } from '../../lib/prisma';
import { buildLoginId } from '../../utils/login-id';
import { conflict } from '../../utils/errors';
import { DEFAULT_LEAVE_TYPES } from '../leave/leave.defaults';

/**
 * Shared onboarding steps, used both by company signup (for the founding
 * Admin) and by the create-employee endpoint.
 */

interface LoginIdArgs {
  companyId: string;
  companyCode: string;
  firstName: string;
  lastName: string;
  dateOfJoining: Date;
}

/** How many Login IDs one joining year can hold before the format overflows. */
const MAX_SERIAL = 9999;

/**
 * Allocates the next free Login ID for a joining year.
 *
 * The serial is derived from a count, so two concurrent onboardings can compute
 * the same value. Rather than lock, this probes forward from the count until it
 * finds an unclaimed ID; the unique constraint on `loginId` remains the real
 * guarantee, and the caller retries if it still loses the race.
 */
export async function generateLoginId(
  tx: PrismaTransaction,
  { companyId, companyCode, firstName, lastName, dateOfJoining }: LoginIdArgs,
): Promise<string> {
  const year = dateOfJoining.getUTCFullYear();

  const joinedThisYear = await tx.employee.count({
    where: {
      companyId,
      dateOfJoining: {
        gte: new Date(Date.UTC(year, 0, 1)),
        lt: new Date(Date.UTC(year + 1, 0, 1)),
      },
    },
  });

  for (let serial = joinedThisYear + 1; serial <= MAX_SERIAL; serial++) {
    const candidate = buildLoginId({
      companyCode,
      firstName,
      lastName,
      dateOfJoining,
      serial,
    });

    const taken = await tx.user.findUnique({
      where: { loginId: candidate },
      select: { id: true },
    });

    if (!taken) return candidate;
  }

  throw conflict(
    `No Login ID is available for joining year ${year}; the 4-digit serial is exhausted`,
  );
}

/**
 * Grants the current year's leave balances. Unpaid Leave is skipped — it has
 * no ceiling, so an allocation row would be meaningless.
 */
export async function seedLeaveAllocations(
  tx: PrismaTransaction,
  companyId: string,
  employeeId: string,
  year: number = new Date().getUTCFullYear(),
  /**
   * Pre-fetched leave types. Passing them saves a round trip inside the
   * transaction, which matters against a remote database where every query
   * costs real latency. Company signup omits it, because the types are
   * created in the same transaction and cannot be read before it opens.
   */
  preloadedTypes?: { id: string; defaultAllocationDays: Prisma.Decimal | null }[],
): Promise<void> {
  const leaveTypes =
    preloadedTypes ?? (await tx.leaveType.findMany({ where: { companyId } }));

  const allocations = leaveTypes
    .filter((type) => type.defaultAllocationDays !== null)
    .map((type) => ({
      employeeId,
      leaveTypeId: type.id,
      year,
      allocatedDays: type.defaultAllocationDays!,
      usedDays: new Prisma.Decimal(0),
    }));

  if (allocations.length > 0) {
    await tx.leaveAllocation.createMany({ data: allocations, skipDuplicates: true });
  }
}

/** Creates the three standard leave types for a newly registered company. */
export async function seedLeaveTypes(
  tx: PrismaTransaction,
  companyId: string,
): Promise<void> {
  await tx.leaveType.createMany({
    data: DEFAULT_LEAVE_TYPES.map((type) => ({
      companyId,
      code: type.code,
      name: type.name,
      isPaid: type.isPaid,
      requiresAttachment: type.requiresAttachment,
      defaultAllocationDays:
        type.defaultAllocationDays === null
          ? null
          : new Prisma.Decimal(type.defaultAllocationDays),
    })),
    skipDuplicates: true,
  });
}

/** True when the error is a unique-constraint violation on the given field. */
export function isUniqueViolation(error: unknown, field: string): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002' &&
    ((error.meta?.target as string[] | undefined) ?? []).includes(field)
  );
}
