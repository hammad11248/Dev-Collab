import { z } from 'zod';

const passwordRules = z
  .string()
  .min(8, 'Password must be at least 8 characters long.')
  .max(128, 'Password must be 128 characters or fewer.')
  .regex(/[A-Z]/, 'Include at least one uppercase letter (A-Z).')
  .regex(/[a-z]/, 'Include at least one lowercase letter (a-z).')
  .regex(/[0-9]/, 'Include at least one number (0-9).');

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address (e.g., alex@example.com).'),
  password: z.string().min(1, 'Enter your password to sign in.'),
  rememberMe: z.boolean().default(true),
});

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters.')
      .max(60, 'Full name must be 60 characters or fewer.'),
    username: z
      .string()
      .trim()
      .toLowerCase()
      .min(3, 'Username must be at least 3 characters.')
      .max(30, 'Username must be 30 characters or fewer.')
      .regex(
        /^[a-z0-9_-]+$/,
        'Use only lowercase letters, numbers, hyphens (-), or underscores (_).'
      ),
    email: z.string().trim().email('Enter a valid email address.'),
    password: passwordRules,
    confirmPassword: z.string().min(1, 'Confirm your password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password.'),
    newPassword: passwordRules,
    confirmPassword: z.string().min(1, 'Confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'New passwords do not match.',
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    path: ['newPassword'],
    message: 'New password must be different from your current password.',
  });
