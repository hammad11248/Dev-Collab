import { z } from 'zod';

const passwordRules = z
  .string({ required_error: 'Password is required' })
  .min(8, 'Password must be at least 8 characters long.')
  .max(128, 'Password must be 128 characters or fewer.')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter.')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter.')
  .regex(/[0-9]/, 'Password must include at least one number.');

export const registerSchema = z
  .object({
    name: z
      .string({ required_error: 'Name is required' })
      .trim()
      .min(2, 'Name must be at least 2 characters.')
      .max(60, 'Name must be 60 characters or fewer.'),
    username: z
      .string({ required_error: 'Username is required' })
      .trim()
      .toLowerCase()
      .min(3, 'Username must be at least 3 characters.')
      .max(30, 'Username must be 30 characters or fewer.')
      .regex(
        /^[a-z0-9_-]+$/,
        'Username may only contain lowercase letters, numbers, hyphens, and underscores.'
      ),
    email: z
      .string({ required_error: 'Email is required' })
      .trim()
      .toLowerCase()
      .email('Enter a valid email address.'),
    password: passwordRules,
    confirmPassword: z.string({ required_error: 'Please confirm your password' }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

export const loginSchema = z.object({
  email: z
    .string({ required_error: 'Email is required' })
    .trim()
    .toLowerCase()
    .email('Enter a valid email address.'),
  password: z
    .string({ required_error: 'Password is required' })
    .min(1, 'Password is required.'),
  rememberMe: z.boolean().optional().default(true),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string({ required_error: 'Current password is required' })
      .min(1, 'Current password is required.'),
    newPassword: passwordRules,
    confirmPassword: z.string({ required_error: 'Please confirm your new password' }),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'New passwords do not match.',
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    path: ['newPassword'],
    message: 'New password must be different from your current password.',
  });

export const deleteAccountSchema = z.object({
  username: z
    .string({ required_error: 'Username confirmation is required' })
    .trim()
    .toLowerCase()
    .min(1, 'Enter your username to confirm account deletion.'),
});
