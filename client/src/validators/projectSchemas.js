import { z } from 'zod';

export const PROJECT_STATUSES = [
  { value: 'idea', label: 'Idea' },
  { value: 'in-progress', label: 'In progress' },
  { value: 'abandoned', label: 'Abandoned' },
  { value: 'completed', label: 'Completed' },
];

export const PROJECT_CATEGORIES = [
  'Web App',
  'Mobile App',
  'Developer Tools',
  'AI / ML',
  'Backend / API',
  'UI Kit / Templates',
  'Game / Graphics',
  'Other',
];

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

export const projectWizardSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, 'Title must be at least 3 characters.')
      .max(120, 'Title must be 120 characters or fewer.'),
    summary: z
      .string()
      .trim()
      .min(5, 'Summary must be at least 5 characters.')
      .max(300, 'Summary must be 300 characters or fewer.'),
    category: z
      .string()
      .trim()
      .min(2, 'Select or enter a project category.')
      .max(60, 'Category must be 60 characters or fewer.'),
    status: z.enum(['idea', 'in-progress', 'abandoned', 'completed']),
    description: z
      .string()
      .max(10000, 'Description must be 10,000 characters or fewer.'),
    techStack: z.array(z.string().trim().min(1).max(40)).max(20, 'Max 20 tech stack items.'),
    tags: z.array(z.string().trim().min(1).max(40)).max(15, 'Max 15 tags.'),
    repoUrl: optionalHttpUrl,
    isOpenToCollab: z.boolean(),
    isForSale: z.boolean(),
    price: z.coerce
      .number({ invalid_type_error: 'Enter a valid number for the price.' })
      .min(0, 'Price cannot be negative.')
      .max(100000, 'Price cannot exceed 100,000.'),
  })
  .refine((data) => !data.isForSale || data.price > 0, {
    path: ['price'],
    message: 'Set a price greater than $0 when listing this project for sale.',
  });

export const ONE_MB = 1024 * 1024;
export const TEN_MB = 10 * 1024 * 1024;

export function validateImageFile(file) {
  if (!file) return 'Please choose an image file.';
  const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
  const allowedExts = ['.jpg', '.jpeg', '.png', '.webp'];
  const lowerName = (file.name || '').toLowerCase();
  const hasAllowedExt = allowedExts.some((ext) => lowerName.endsWith(ext));

  if (!allowedMimes.includes(file.type) && !hasAllowedExt) {
    return `"${file.name}" is not a supported image. Upload a JPG, PNG, or WebP image.`;
  }
  if (file.size > ONE_MB) {
    return `"${file.name}" is ${(file.size / ONE_MB).toFixed(2)} MB. Images must be 1 MB or smaller.`;
  }
  return null;
}

export function validateProjectDocumentFile(file) {
  if (!file) return 'Please choose a file.';
  const allowedExts = ['.zip', '.pdf', '.md', '.txt'];
  const lowerName = (file.name || '').toLowerCase();
  const hasAllowedExt = allowedExts.some((ext) => lowerName.endsWith(ext));

  if (!hasAllowedExt) {
    return `"${file.name}" is not supported. Upload a ZIP, PDF, Markdown (.md), or Text (.txt) file.`;
  }
  if (file.size > TEN_MB) {
    return `"${file.name}" is ${(file.size / TEN_MB).toFixed(2)} MB. Files must be 10 MB or smaller.`;
  }
  return null;
}

export function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < ONE_MB) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / ONE_MB).toFixed(2)} MB`;
}
