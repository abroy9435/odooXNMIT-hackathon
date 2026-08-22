import { Gender, MaritalStatus, Role, SkillKind } from '@prisma/client';
import { z } from 'zod';
import { paginationSchema } from '../../utils/pagination';

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');

const optionalText = (max: number) => z.string().trim().max(max).optional().nullable();

const money = z
  .union([z.string(), z.number()])
  .transform((v) => String(v))
  .refine((v) => /^\d+(\.\d{1,2})?$/.test(v), 'Expected a positive amount, e.g. "50000.00"');

export const listEmployeesQuerySchema = paginationSchema.extend({
  search: z.string().trim().max(120).optional(),
  departmentId: z.string().uuid().optional(),
  includeInactive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional()
    .default('false'),
});

export const createEmployeeSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required').max(60),
  lastName: z.string().trim().max(60).default(''),
  email: z.string().trim().toLowerCase().email(),
  /** Admins may create HR Officers; a new ADMIN can only come from signup. */
  role: z.enum([Role.EMPLOYEE, Role.HR]).default(Role.EMPLOYEE),

  jobPosition: optionalText(120),
  departmentId: z.string().uuid().optional().nullable(),
  managerId: z.string().uuid().optional().nullable(),
  workLocation: optionalText(120),
  dateOfJoining: dateString,

  mobile: optionalText(30),
  personalEmail: z.string().trim().toLowerCase().email().optional().nullable(),

  dateOfBirth: dateString.optional().nullable(),
  gender: z.nativeEnum(Gender).optional().nullable(),
  maritalStatus: z.nativeEnum(MaritalStatus).optional().nullable(),
  nationality: optionalText(60),
  residingAddress: optionalText(300),

  bankName: optionalText(120),
  accountNumber: optionalText(40),
  ifscCode: optionalText(20),
  panNo: optionalText(20),
  uanNo: optionalText(30),
  empCode: optionalText(40),

  /** Admin-only. Supplying this as HR is rejected with 403. */
  monthlyWage: money.optional(),
});

/**
 * Every field an Admin may change. `dateOfJoining` is absent on purpose — the
 * Login ID encodes its year, so changing it would desynchronise the two.
 */
export const updateEmployeeSchema = z
  .object({
    firstName: z.string().trim().min(1).max(60).optional(),
    lastName: z.string().trim().max(60).optional(),
    avatarUrl: z.string().url().max(2048).optional().nullable(),

    jobPosition: optionalText(120),
    departmentId: z.string().uuid().optional().nullable(),
    managerId: z.string().uuid().optional().nullable(),
    workLocation: optionalText(120),

    mobile: optionalText(30),
    personalEmail: z.string().trim().toLowerCase().email().optional().nullable(),

    dateOfBirth: dateString.optional().nullable(),
    gender: z.nativeEnum(Gender).optional().nullable(),
    maritalStatus: z.nativeEnum(MaritalStatus).optional().nullable(),
    nationality: optionalText(60),
    residingAddress: optionalText(300),

    bankName: optionalText(120),
    accountNumber: optionalText(40),
    ifscCode: optionalText(20),
    panNo: optionalText(20),
    uanNo: optionalText(30),
    empCode: optionalText(40),

    aboutJob: optionalText(2000),
    aboutHobbies: optionalText(2000),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

/**
 * The subset an employee may change on their own record, per
 * docs/03-business-rules.md section 6. Anything outside this list is Admin-only.
 */
export const SELF_EDITABLE_FIELDS = [
  'mobile',
  'residingAddress',
  'avatarUrl',
  'aboutJob',
  'aboutHobbies',
] as const;

export const addSkillSchema = z.object({
  name: z.string().trim().min(1, 'Skill name is required').max(60),
  kind: z.nativeEnum(SkillKind).default(SkillKind.SKILL),
});

export type ListEmployeesQuery = z.infer<typeof listEmployeesQuerySchema>;
export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;
export type AddSkillInput = z.infer<typeof addSkillSchema>;
