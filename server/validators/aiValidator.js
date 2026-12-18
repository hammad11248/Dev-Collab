import { z } from 'zod';

export const projectCoachInputSchema = z.object({
  notes: z
    .string({ required_error: 'Project notes are required.' })
    .trim()
    .min(20, 'Enter at least 20 characters of project notes so the AI Coach has enough context.')
    .max(3000, 'Project notes must be 3,000 characters or fewer.'),
  status: z.enum(['idea', 'in-progress', 'abandoned', 'completed']),
  category: z.string().trim().max(60).optional().default(''),
  techStack: z.array(z.string().trim().min(1).max(40)).max(20).optional().default([]),
  isForSale: z.boolean().optional().default(false),
});

export const priceSuggestionSchema = z
  .object({
    min: z.number().min(0),
    max: z.number().min(0),
    currency: z.literal('USD'),
    reasoning: z.string().trim().min(1).max(400),
  })
  .refine((val) => val.max >= val.min, {
    message: 'max price must be greater than or equal to min price',
  });

export const projectCoachOutputSchema = z.object({
  title: z.string().trim().min(3).max(120),
  summary: z.string().trim().min(5).max(300),
  description: z.string().trim().min(10).max(10000),
  tags: z.array(z.string().trim().min(1).max(40)).max(8),
  techStack: z.array(z.string().trim().min(1).max(40)).max(10),
  priceSuggestion: priceSuggestionSchema.nullable(),
});

export const collaboratorMatchInputSchema = z.object({
  projectId: z
    .string({ required_error: 'projectId is required.' })
    .trim()
    .regex(/^[a-f0-9]{24}$/i, 'Invalid project ID.'),
  refresh: z.boolean().optional().default(false),
});

export const collaboratorMatchOutputSchema = z.object({
  matches: z
    .array(
      z.object({
        username: z.string().trim().min(1).max(60),
        matchPercent: z.number().min(0).max(100),
        reason: z.string().trim().min(3).max(160),
      })
    )
    .max(5),
});

export const recommendedProjectsOutputSchema = z.object({
  reasons: z
    .array(
      z.object({
        slug: z.string().trim().min(1).max(120),
        reason: z.string().trim().min(3).max(160),
      })
    )
    .max(6),
});

export const revivalPlanInputSchema = z.object({
  projectId: z
    .string({ required_error: 'projectId is required.' })
    .trim()
    .regex(/^[a-f0-9]{24}$/i, 'Invalid project ID.'),
});

export const revivalPlanOutputSchema = z.object({
  summary: z.string().trim().min(10).max(400),
  assessment: z.object({
    done: z.array(z.string().trim().min(2).max(200)).max(10),
    missing: z.array(z.string().trim().min(2).max(200)).max(10),
  }),
  steps: z
    .array(
      z.object({
        title: z.string().trim().min(3).max(120),
        description: z.string().trim().min(5).max(500),
        effortHours: z.number().min(0.5).max(200),
        skills: z.array(z.string().trim().min(1).max(40)).max(8),
      })
    )
    .min(5)
    .max(10),
  risks: z.array(z.string().trim().min(2).max(220)).max(8),
  quickWins: z.array(z.string().trim().min(2).max(220)).max(8),
});

export const assistantChatSchema = z.object({
  sessionId: z
    .string()
    .trim()
    .regex(/^[a-f0-9]{24}$/i, 'Invalid chat session ID.')
    .optional(),
  message: z
    .string({ required_error: 'Message is required.' })
    .trim()
    .min(1, 'Enter a message to ask Dev-Collab.')
    .max(1000, 'Message must be 1,000 characters or fewer.'),
  pagePath: z
    .string()
    .trim()
    .max(120, 'pagePath must be 120 characters or fewer.')
    .optional()
    .default(''),
});

export const renameSessionSchema = z.object({
  title: z
    .string({ required_error: 'Session title is required.' })
    .trim()
    .min(1, 'Title cannot be empty.')
    .max(100, 'Title must be 100 characters or fewer.'),
});
