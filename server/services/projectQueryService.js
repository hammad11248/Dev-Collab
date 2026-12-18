import Project from '../models/Project.js';

export const MINIMAL_OWNER_FIELDS = 'name username avatarUrl availability';

export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Shared public project discovery query used by GET /api/projects and the AI assistant search_projects tool.
 * Always excludes drafts and soft-deleted projects, and serializes with toPublicJSON().
 */
export async function queryPublicProjects({
  q = '',
  category = '',
  status = '',
  techStack = [],
  isForSale,
  isOpenToCollab,
  minPrice,
  maxPrice,
  sort,
  page = 1,
  limit = 12,
} = {}) {
  const filter = {
    isDraft: false,
    deletedAt: null,
  };

  const hasSearchQuery = Boolean(q && q.trim());
  if (hasSearchQuery) {
    filter.$text = { $search: q.trim() };
  }

  if (category) {
    filter.category = new RegExp(`^${escapeRegex(category)}$`, 'i');
  }

  if (status) {
    filter.status = status;
  }

  if (Array.isArray(techStack) && techStack.length > 0) {
    filter.techStack = {
      $in: techStack.map((item) => new RegExp(`^${escapeRegex(item)}$`, 'i')),
    };
  }

  if (isForSale !== undefined) {
    filter.isForSale = isForSale;
  }

  if (isOpenToCollab !== undefined) {
    filter.isOpenToCollab = isOpenToCollab;
  }

  if (minPrice !== undefined || maxPrice !== undefined) {
    filter.price = {};
    if (minPrice !== undefined) filter.price.$gte = minPrice;
    if (maxPrice !== undefined) filter.price.$lte = maxPrice;
  }

  const sortMap = {
    newest: { createdAt: -1 },
    popular: { views: -1, createdAt: -1 },
    'price-asc': { price: 1, createdAt: -1 },
    'price-desc': { price: -1, createdAt: -1 },
  };

  let sortOption;
  if (hasSearchQuery && !sort) {
    sortOption = { score: { $meta: 'textScore' }, createdAt: -1 };
  } else {
    sortOption = sortMap[sort || 'newest'] || sortMap.newest;
  }

  const skip = (page - 1) * limit;

  const findQuery = Project.find(
    filter,
    hasSearchQuery ? { score: { $meta: 'textScore' } } : undefined
  )
    .sort(sortOption)
    .skip(skip)
    .limit(limit)
    .populate('owner', MINIMAL_OWNER_FIELDS);

  const [projects, total] = await Promise.all([findQuery, Project.countDocuments(filter)]);

  return {
    items: projects.map((doc) => doc.toPublicJSON()),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}
