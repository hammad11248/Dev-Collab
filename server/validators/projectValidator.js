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

function normalizeStringArray(maxItems, label) {
  return z
    .array(
      z
        .string()
        .trim()
        .min(1, `${label} item cannot be empty.`)
        .max(40, `${label} items must be 40 characters or fewer.`)
    )
    .max(maxItems, `You can add up to ${maxItems} ${label.toLowerCase()} items.`)
    .transform((arr) => {
      const seen = new Set();
      return arr.filter((item) => {
        const key = item.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    });
}

const baseProjectFields = {
  title: z
    .string({ required_error: 'Title is required' })
    .trim()
    .min(3, 'Title must be at least 3 characters.')
    .max(120, 'Title must be 120 characters or fewer.'),
  summary: z
    .string({ required_error: 'Summary is required' })
    .trim()
    .min(5, 'Summary must be at least 5 characters.')
    .max(300, 'Summary must be 300 characters or fewer.'),
  description: z
    .string()
    .max(10000, 'Description must be 10,000 characters or fewer.')
    .optional()
    .default(''),
  status: z.enum(['idea', 'in-progress', 'abandoned', 'completed']).optional().default('idea'),
  category: z
    .string({ required_error: 'Category is required' })
    .trim()
    .min(2, 'Category must be at least 2 characters.')
    .max(60, 'Category must be 60 characters or fewer.'),
  techStack: normalizeStringArray(20, 'Tech stack').optional().default([]),
  tags: normalizeStringArray(15, 'Tags').optional().default([]),
  repoUrl: optionalHttpUrl.optional().default(''),
  isForSale: z.boolean().optional().default(false),
  price: z.coerce
    .number({ invalid_type_error: 'Price must be a valid number.' })
    .min(0, 'Price cannot be negative.')
    .max(100000, 'Price cannot exceed 100,000.')
    .optional()
    .default(0),
  isOpenToCollab: z.boolean().optional().default(true),
  isDraft: z.boolean().optional().default(false),
};

export const createProjectSchema = z
  .object(baseProjectFields)
  .refine((data) => !data.isForSale || data.price > 0, {
    path: ['price'],
    message: 'Set a price greater than 0 when listing a project for sale.',
  });

export const updateProjectSchema = z
  .object({
    title: baseProjectFields.title.optional(),
    summary: baseProjectFields.summary.optional(),
    description: z
      .string()
      .max(10000, 'Description must be 10,000 characters or fewer.')
      .optional(),
    status: z.enum(['idea', 'in-progress', 'abandoned', 'completed']).optional(),
    category: baseProjectFields.category.optional(),
    techStack: normalizeStringArray(20, 'Tech stack').optional(),
    tags: normalizeStringArray(15, 'Tags').optional(),
    repoUrl: optionalHttpUrl.optional(),
    isForSale: z.boolean().optional(),
    price: z.coerce
      .number({ invalid_type_error: 'Price must be a valid number.' })
      .min(0, 'Price cannot be negative.')
      .max(100000, 'Price cannot exceed 100,000.')
      .optional(),
    isOpenToCollab: z.boolean().optional(),
    isDraft: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one project field to update.',
  })
  .refine((data) => data.isForSale !== true || data.price === undefined || data.price > 0, {
    path: ['price'],
    message: 'Set a price greater than 0 when listing a project for sale.',
  });

export const listMyProjectsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  status: z.enum(['idea', 'in-progress', 'abandoned', 'completed']).optional(),
  isDraft: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .optional(),
});

const optionalBooleanQuery = z
  .enum(['true', 'false'])
  .transform((val) => val === 'true')
  .optional();

export const listProjectsQuerySchema = z
  .object({
    q: z.string().trim().max(120).optional().default(''),
    category: z.string().trim().max(60).optional(),
    status: z.enum(['idea', 'in-progress', 'abandoned', 'completed']).optional(),
    techStack: z
      .string()
      .trim()
      .optional()
      .transform((val) => {
        if (!val) return [];
        return val
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
          .slice(0, 20);
      }),
    isForSale: optionalBooleanQuery,
    isOpenToCollab: optionalBooleanQuery,
    minPrice: z.coerce.number().min(0, 'Minimum price cannot be negative.').optional(),
    maxPrice: z.coerce.number().min(0, 'Maximum price cannot be negative.').optional(),
    sort: z.enum(['newest', 'popular', 'price-asc', 'price-desc']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(12),
  })
  .refine(
    (data) =>
      data.minPrice === undefined ||
      data.maxPrice === undefined ||
      data.minPrice <= data.maxPrice,
    {
      path: ['minPrice'],
      message: 'Minimum price cannot be greater than maximum price.',
    }
  );

export const searchSuggestionsQuerySchema = z.object({
  q: z.string().trim().max(100).optional().default(''),
});

const stepPatchSchema = z
  .object({
    id: z.string().trim().min(1, 'Step id is required.'),
    title: z
      .string()
      .trim()
      .min(3, 'Step title must be at least 3 characters.')
      .max(120, 'Step title must be 120 characters or fewer.')
      .optional(),
    description: z
      .string()
      .trim()
      .min(5, 'Step description must be at least 5 characters.')
      .max(500, 'Step description must be 500 characters or fewer.')
      .optional(),
    effortHours: z.coerce
      .number({ invalid_type_error: 'Effort hours must be a number.' })
      .min(0.5, 'Effort must be at least 0.5 hours.')
      .max(200, 'Effort must be 200 hours or less.')
      .optional(),
    isDone: z.boolean().optional(),
  })
  .refine(
    (val) =>
      val.title !== undefined ||
      val.description !== undefined ||
      val.effortHours !== undefined ||
      val.isDone !== undefined,
    { message: 'Provide at least one field to update on the step.' }
  );

export const updateRevivalPlanSchema = z
  .object({
    isPublic: z.boolean().optional(),
    stepPatch: stepPatchSchema.optional(),
    deleteStepId: z.string().trim().min(1).optional(),
    reorderStepIds: z.array(z.string().trim().min(1)).min(1).max(20).optional(),
  })
  .strict()
  .refine(
    (data) => {
      const ops = ['isPublic', 'stepPatch', 'deleteStepId', 'reorderStepIds'].filter(
        (key) => data[key] !== undefined
      );
      return ops.length === 1;
    },
    {
      message:
        'Provide exactly one operation per request: isPublic, stepPatch, deleteStepId, or reorderStepIds.',
    }
  );
