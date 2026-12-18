import { z } from 'zod';

const optionalHttpUrl = z
  .string()
  .trim()
  .refine(
    (val) => {
      if (!val) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'Enter a valid URL starting with http:// or https://' }
  );

const optionalAvatarUrl = z
  .string()
  .trim()
  .refine(
    (val) => {
      if (!val) return true;
      if (/^\/api\/files\/avatars\/[a-f0-9]{24}$/i.test(val)) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'Enter a valid avatar URL starting with http:// or https://' }
  );

export const basicInfoSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Display name must be at least 2 characters.')
    .max(60, 'Display name must be 60 characters or fewer.'),
  headline: z
    .string()
    .trim()
    .max(120, 'Headline must be 120 characters or fewer.'),
  location: z
    .string()
    .trim()
    .max(80, 'Location must be 80 characters or fewer.'),
  availability: z.enum(['open-to-collab', 'busy']),
  avatarUrl: optionalAvatarUrl,
  bio: z
    .string()
    .trim()
    .max(1000, 'Bio must be 1000 characters or fewer.'),
});

export const linksSchema = z.object({
  github: optionalHttpUrl,
  linkedin: optionalHttpUrl,
  portfolio: optionalHttpUrl,
});

export const experienceSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Role or project title must be at least 2 characters.')
    .max(80, 'Title must be 80 characters or fewer.'),
  company: z
    .string()
    .trim()
    .min(2, 'Company or organization must be at least 2 characters.')
    .max(80, 'Company must be 80 characters or fewer.'),
  from: z
    .string()
    .trim()
    .min(2, 'Enter a start date (e.g., Jan 2024).')
    .max(30, 'Start date must be 30 characters or fewer.'),
  to: z
    .string()
    .trim()
    .max(30, 'End date must be 30 characters or fewer.'),
  description: z
    .string()
    .trim()
    .max(500, 'Description must be 500 characters or fewer.'),
});
