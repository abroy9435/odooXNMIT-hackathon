import { Role } from '@prisma/client';
import type { AuthContext } from '../../middleware/auth';
import { prisma, TRANSACTION_OPTIONS } from '../../lib/prisma';
import { forbidden, notFound } from '../../utils/errors';
import { money, toDecimal } from '../../utils/money';
import { computeSalaryBreakdown, toComponentRows } from './payroll.service';
import type { UpsertSalaryInput } from './payroll.schema';

/**
 * Salary visibility is the one place HR is deliberately blind: an Admin sees
 * every structure, an employee sees only their own, and HR sees none.
 */
function assertCanViewSalary(auth: AuthContext, employeeId: string) {
  if (auth.role === Role.ADMIN) return;
  if (auth.employeeId === employeeId) return;

  throw forbidden('Salary information is visible to Admins only');
}

async function assertEmployeeInCompany(companyId: string, employeeId: string) {
  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, companyId },
    select: { id: true },
  });
  if (!employee) throw notFound('Employee');
  return employee;
}

export async function getSalary(auth: AuthContext, employeeId: string) {
  assertCanViewSalary(auth, employeeId);
  await assertEmployeeInCompany(auth.companyId, employeeId);

  const structure = await prisma.salaryStructure.findUnique({
    where: { employeeId },
    include: { components: true },
  });

  // A wage may simply not be set yet — for instance when HR onboarded the
  // employee. That is an expected state, not an error, so the company defaults
  // are returned to prefill the form the Admin is about to fill in.
  if (!structure) {
    const company = await prisma.company.findUnique({
      where: { id: auth.companyId },
      select: {
        workingDaysPerWeek: true,
        breakMinutes: true,
        pfRatePercent: true,
        professionalTax: true,
      },
    });

    return {
      configured: false,
      defaults: {
        workingDaysPerWeek: company?.workingDaysPerWeek ?? 5,
        breakMinutes: company?.breakMinutes ?? 60,
        pfRatePercent: money(company?.pfRatePercent ?? 12),
        professionalTax: money(company?.professionalTax ?? 200),
      },
    };
  }

  // Recomputed from the stored wage rather than read back from the component
  // rows, so the response always reconciles even if a row were tampered with.
  const breakdown = computeSalaryBreakdown({
    monthlyWage: structure.monthlyWage,
    pfRatePercent: structure.pfRatePercent,
    professionalTax: structure.professionalTax,
  });

  return {
    configured: true,
    workingDaysPerWeek: structure.workingDaysPerWeek,
    breakMinutes: structure.breakMinutes,
    effectiveFrom: structure.effectiveFrom,
    ...breakdown,
  };
}

export async function upsertSalary(
  auth: AuthContext,
  employeeId: string,
  input: UpsertSalaryInput,
) {
  if (auth.role !== Role.ADMIN) {
    throw forbidden('Only an Admin may set a salary structure');
  }

  await assertEmployeeInCompany(auth.companyId, employeeId);

  const company = await prisma.company.findUnique({ where: { id: auth.companyId } });
  if (!company) throw notFound('Company');

  const pfRatePercent = input.pfRatePercent ?? company.pfRatePercent;
  const professionalTax = input.professionalTax ?? company.professionalTax;

  // Computed before the transaction opens: an invalid wage should fail without
  // having taken any locks.
  const breakdown = computeSalaryBreakdown({
    monthlyWage: input.monthlyWage,
    pfRatePercent,
    professionalTax,
  });

  await prisma.$transaction(async (tx) => {
    const structure = await tx.salaryStructure.upsert({
      where: { employeeId },
      create: {
        employeeId,
        monthlyWage: toDecimal(breakdown.monthlyWage),
        yearlyWage: toDecimal(breakdown.yearlyWage),
        workingDaysPerWeek: input.workingDaysPerWeek ?? company.workingDaysPerWeek,
        breakMinutes: input.breakMinutes ?? company.breakMinutes,
        pfRatePercent: toDecimal(pfRatePercent),
        professionalTax: toDecimal(professionalTax),
      },
      update: {
        monthlyWage: toDecimal(breakdown.monthlyWage),
        yearlyWage: toDecimal(breakdown.yearlyWage),
        ...(input.workingDaysPerWeek !== undefined
          ? { workingDaysPerWeek: input.workingDaysPerWeek }
          : {}),
        ...(input.breakMinutes !== undefined ? { breakMinutes: input.breakMinutes } : {}),
        pfRatePercent: toDecimal(pfRatePercent),
        professionalTax: toDecimal(professionalTax),
      },
    });

    // Components are replaced wholesale rather than patched. They only make
    // sense as a set that sums to the wage, so a partial update could leave the
    // structure internally inconsistent.
    await tx.salaryComponent.deleteMany({ where: { salaryStructureId: structure.id } });
    await tx.salaryComponent.createMany({ data: toComponentRows(breakdown, structure.id) });
  }, TRANSACTION_OPTIONS);

  return getSalary(auth, employeeId);
}
