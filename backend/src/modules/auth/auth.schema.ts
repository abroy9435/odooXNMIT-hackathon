import { z } from 'zod';

/**
 * Minimum 8 characters with at least one letter and one digit, per FR-1.1.
 * Deliberately not stricter — arbitrary symbol requirements push users toward
 * predictable substitutions without adding real entropy.
 */
export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[A-Za-z]/, 'Password must contain at least one letter')
  .regex(/\d/, 'Password must contain at least one digit');

export const registerCompanySchema = z
  .object({
    companyName: z.string().trim().min(2, 'Company name is required').max(120),
    logoUrl: z.string().url().max(2048).optional(),
    name: z.string().trim().min(1, 'Your name is required').max(120),
    email: z.string().trim().toLowerCase().email(),
    phone: z.string().trim().max(30).optional(),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export const loginSchema = z.object({
  /** Accepts either the Login ID or the email address. */
  identifier: z.string().trim().min(1, 'Login ID or email is required'),
  password: z.string().min(1, 'Password is required'),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: passwordSchema,
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    path: ['newPassword'],
    message: 'New password must be different from the current one',
  });

export type RegisterCompanyInput = z.infer<typeof registerCompanySchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
