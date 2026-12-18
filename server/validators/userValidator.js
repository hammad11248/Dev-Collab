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

export const updateProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Name must be at least 2 characters.')
      .max(60, 'Name must be 60 characters or fewer.')
      .optional(),
    headline: z
      .string()
      .trim()
      .max(120, 'Headline must be 120 characters or fewer.')
      .optional(),
    bio: z
      .string()
      .trim()
      .max(1000, 'Bio must be 1000 characters or fewer.')
      .optional(),
    location: z
      .string()
      .trim()
      .max(80, 'Location must be 80 characters or fewer.')
      .optional(),
    availability: z.enum(['open-to-collab', 'busy']).optional(),
    avatarUrl: optionalAvatarUrl.optional(),
    skills: z
      .array(
        z
          .string()
          .trim()
          .min(1, 'Skill cannot be empty.')
          .max(40, 'Each skill must be 40 characters or fewer.')
      )
      .max(15, 'You can add up to 15 skills.')
      .transform((arr) => {
        const seen = new Set();
        return arr.filter((skill) => {
          const key = skill.toLowerCase();
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      })
      .optional(),
    links: z
      .object({
        github: optionalHttpUrl.optional(),
        linkedin: optionalHttpUrl.optional(),
        portfolio: optionalHttpUrl.optional(),
      })
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one profile field to update.',
  });

export const createExperienceSchema = z.object({
  title: z
    .string({ required_error: 'Title is required' })
    .trim()
    .min(2, 'Title must be at least 2 characters.')
    .max(80, 'Title must be 80 characters or fewer.'),
  company: z
    .string({ required_error: 'Company or organization is required' })
    .trim()
    .min(2, 'Company or team name must be at least 2 characters.')
    .max(80, 'Company must be 80 characters or fewer.'),
  from: z
    .string({ required_error: 'Start date is required' })
    .trim()
    .min(2, 'Enter a start date (e.g., Jan 2024).')
    .max(30, 'Start date must be 30 characters or fewer.'),
  to: z
    .string()
    .trim()
    .max(30, 'End date must be 30 characters or fewer.')
    .optional()
    .default(''),
  description: z
    .string()
    .trim()
    .max(500, 'Description must be 500 characters or fewer.')
    .optional()
    .default(''),
});

export const updateExperienceSchema = createExperienceSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one experience field to update.',
  });
