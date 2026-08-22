import { Role } from '@prisma/client';
import { prisma, TRANSACTION_OPTIONS } from '../../lib/prisma';
import { signToken } from '../../middleware/auth';
import { conflict, invalidCredentials, notFound } from '../../utils/errors';
import { hashPassword, verifyPassword } from '../../utils/password';
import { companyCodeCandidates } from '../../utils/login-id';
import { today } from '../../utils/dates';
import {
  generateLoginId,
  seedLeaveAllocations,
  seedLeaveTypes,
} from '../employee/onboarding';
import type { ChangePasswordInput, LoginInput, RegisterCompanyInput } from './auth.schema';

/** Splits a single free-text name into first and last parts. */
function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] ?? fullName.trim(),
    lastName: parts.length > 1 ? parts.slice(1).join(' ') : '',
  };
}

/**
 * Registers a company and its founding Admin.
 *
 * Everything happens in one transaction — a company without leave types, or an
 * Admin without a company, would both be unusable states to recover from.
 */
export async function registerCompany(input: RegisterCompanyInput) {
  const existingEmail = await prisma.user.findFirst({
    where: { email: input.email },
    select: { id: true },
  });

  if (existingEmail) {
    throw conflict('An account with this email already exists');
  }

  const { firstName, lastName } = splitName(input.name);
  const passwordHash = await hashPassword(input.password);
  const joiningDate = today();

  const result = await prisma.$transaction(async (tx) => {
    // Claim the first company code not already taken. Codes are globally
    // unique, and the preferred derivation collides across similarly named
    // companies, so a fallback list is walked rather than failing outright.
    const taken = await tx.company.findMany({ select: { code: true } });
    const takenCodes = new Set(taken.map((c) => c.code));
    const code = companyCodeCandidates(input.companyName).find((c) => !takenCodes.has(c));

    if (!code) {
      throw conflict(
        'No two-letter company code is available for this company name. Try a different name.',
      );
    }

    const company = await tx.company.create({
      data: {
        name: input.companyName,
        code,
        logoUrl: input.logoUrl ?? null,
        email: input.email,
        phone: input.phone ?? null,
      },
    });

    await seedLeaveTypes(tx, company.id);

    const loginId = await generateLoginId(tx, {
      companyId: company.id,
      companyCode: company.code,
      firstName,
      lastName,
      dateOfJoining: joiningDate,
    });

    const user = await tx.user.create({
      data: {
        companyId: company.id,
        loginId,
        email: input.email,
        passwordHash,
        role: Role.ADMIN,
        // The Admin chose this password themselves, so there is nothing to force.
        mustChangePassword: false,
      },
    });

    const employee = await tx.employee.create({
      data: {
        companyId: company.id,
        userId: user.id,
        firstName,
        lastName,
        workEmail: input.email,
        mobile: input.phone ?? null,
        jobPosition: 'Administrator',
        dateOfJoining: joiningDate,
      },
    });

    await seedLeaveAllocations(tx, company.id, employee.id, joiningDate.getUTCFullYear());

    return { company, user, employee };
  }, TRANSACTION_OPTIONS);

  const token = signToken({
    userId: result.user.id,
    employeeId: result.employee.id,
    companyId: result.company.id,
    role: result.user.role,
  });

  return {
    token,
    user: publicUser(result.user, result.employee),
    company: {
      id: result.company.id,
      name: result.company.name,
      code: result.company.code,
      logoUrl: result.company.logoUrl,
    },
  };
}

export async function login({ identifier, password }: LoginInput) {
  const trimmed = identifier.trim();

  const user = await prisma.user.findFirst({
    where: {
      OR: [
        { loginId: trimmed.toUpperCase() },
        { email: trimmed.toLowerCase() },
      ],
    },
    include: { employee: true, company: true },
  });

  // A password comparison runs even when no user matched, so the response time
  // does not reveal whether the identifier exists.
  const hash = user?.passwordHash ?? '$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalid';
  const passwordMatches = await verifyPassword(password, hash);

  if (!user || !passwordMatches || !user.employee) throw invalidCredentials();
  if (!user.isActive) throw invalidCredentials();

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  const token = signToken({
    userId: user.id,
    employeeId: user.employee.id,
    companyId: user.companyId,
    role: user.role,
  });

  return {
    token,
    user: publicUser(user, user.employee),
    company: {
      id: user.company.id,
      name: user.company.name,
      code: user.company.code,
      logoUrl: user.company.logoUrl,
    },
  };
}

export async function changePassword(userId: string, input: ChangePasswordInput) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw notFound('User');

  const matches = await verifyPassword(input.currentPassword, user.passwordHash);
  if (!matches) throw invalidCredentials();

  await prisma.user.update({
    where: { id: userId },
    data: {
      passwordHash: await hashPassword(input.newPassword),
      mustChangePassword: false,
    },
  });

  return { ok: true };
}

export async function getCurrentUser(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      company: true,
      employee: { include: { department: true } },
    },
  });

  if (!user || !user.employee) throw notFound('User');

  return {
    user: publicUser(user, user.employee),
    employee: user.employee,
    company: {
      id: user.company.id,
      name: user.company.name,
      code: user.company.code,
      logoUrl: user.company.logoUrl,
      workingDaysPerWeek: user.company.workingDaysPerWeek,
      standardWorkMinutes: user.company.standardWorkMinutes,
    },
  };
}

/** The user shape returned to clients — never includes the password hash. */
function publicUser(
  user: { id: string; loginId: string; email: string; role: Role; mustChangePassword: boolean },
  employee: { id: string; firstName: string; lastName: string; avatarUrl: string | null },
) {
  return {
    id: user.id,
    loginId: user.loginId,
    email: user.email,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
    employeeId: employee.id,
    firstName: employee.firstName,
    lastName: employee.lastName,
    avatarUrl: employee.avatarUrl,
  };
}
