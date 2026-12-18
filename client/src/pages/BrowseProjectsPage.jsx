import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Offcanvas } from 'react-bootstrap';
import { useSearchParams } from 'react-router-dom';
import { projectService } from '../services/projectService.js';
import { PROJECT_CATEGORIES, PROJECT_STATUSES } from '../validators/projectSchemas.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { Breadcrumbs } from '../components/ui/Breadcrumbs.jsx';
import { Card } from '../components/ui/Card.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Pagination } from '../components/ui/Pagination.jsx';
import { SkeletonLoader } from '../components/ui/SkeletonLoader.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { ProjectCard } from '../components/ui/ProjectCard.jsx';
import { SearchBar } from '../components/projects/SearchBar.jsx';

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest' },
  { value: 'popular', label: 'Most Popular' },
  { value: 'price-asc', label: 'Price: Low to High' },
  { value: 'price-desc', label: 'Price: High to Low' },
];

function FilterPanel({
  filters,
  meta,
  onUpdateFilter,
  onToggleTech,
  onClearAll,
}) {
  const categories =
    meta.categories.length > 0
      ? meta.categories
      : PROJECT_CATEGORIES.map((value) => ({ value, count: null }));

  const techOptions =
    meta.techStack.length > 0
      ? meta.techStack
      : ['React', 'Node.js', 'Express', 'MongoDB', 'Python', 'TypeScript'].map((value) => ({
          value,
          count: null,
        }));

  return (
    <div className="d-flex flex-column gap-4">
      <div className="d-flex align-items-center justify-content-between">
        <h2 className="h6 fw-bold mb-0">Filters</h2>
        <button
          type="button"
          className="btn btn-link btn-sm p-0 text-decoration-none"
          style={{ color: 'var(--dc-primary)', minHeight: 36 }}
          onClick={onClearAll}
        >
          Clear all
        </button>
      </div>

      {/* Category */}
      <div>
        <label htmlFor="filter-category" className="form-label small fw-semibold">
          Category
        </label>
        <select
          id="filter-category"
          className="form-select"
          value={filters.category}
          onChange={(e) => onUpdateFilter({ category: e.target.value })}
        >
          <option value="">All categories</option>
          {categories.map((cat) => (
            <option key={cat.value} value={cat.value}>
              {cat.value}
              {cat.count !== null ? ` (${cat.count})` : ''}
            </option>
          ))}
        </select>
      </div>

      {/* Status */}
      <div>
        <label htmlFor="filter-status" className="form-label small fw-semibold">
          Status
        </label>
        <select
          id="filter-status"
          className="form-select"
          value={filters.status}
          onChange={(e) => onUpdateFilter({ status: e.target.value })}
        >
          <option value="">All statuses</option>
          {PROJECT_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      {/* Collaboration & Marketplace toggles */}
      <div className="d-flex flex-column gap-2">
        <span className="small fw-semibold">Listing Type</span>
        <label
          htmlFor="filter-collab"
          className="d-inline-flex align-items-center gap-2 small"
          style={{ minHeight: 44, cursor: 'pointer' }}
        >
          <input
            id="filter-collab"
            type="checkbox"
            className="form-check-input mt-0"
            style={{ width: 18, height: 18 }}
            checked={filters.isOpenToCollab}
            onChange={(e) => onUpdateFilter({ isOpenToCollab: e.target.checked })}
          />
          <span>Open to collaborate</span>
        </label>

        <label
          htmlFor="filter-forsale"
          className="d-inline-flex align-items-center gap-2 small"
          style={{ minHeight: 44, cursor: 'pointer' }}
        >
          <input
            id="filter-forsale"
            type="checkbox"
            className="form-check-input mt-0"
            style={{ width: 18, height: 18 }}
            checked={filters.isForSale}
            onChange={(e) => onUpdateFilter({ isForSale: e.target.checked })}
          />
          <span>For sale</span>
        </label>
      </div>

      {/* Price Range */}
      <div>
        <span className="form-label small fw-semibold d-block">Price Range (USD)</span>
        <div className="row g-2">
          <div className="col-6">
            <input
              type="number"
              min={0}
              className="form-control"
              placeholder="Min"
              aria-label="Minimum price"
              value={filters.minPrice}
              onChange={(e) => onUpdateFilter({ minPrice: e.target.value })}
            />
          </div>
          <div className="col-6">
            <input
              type="number"
              min={0}
              className="form-control"
              placeholder="Max"
              aria-label="Maximum price"
              value={filters.maxPrice}
              onChange={(e) => onUpdateFilter({ maxPrice: e.target.value })}
            />
          </div>
        </div>
      </div>

      {/* Tech Stack */}
      <div>
        <span className="form-label small fw-semibold d-block mb-2">Tech Stack</span>
        <div className="d-flex flex-column gap-1" style={{ maxHeight: 240, overflowY: 'auto' }}>
          {techOptions.map((tech) => {
            const checked = filters.techStack.some(
              (item) => item.toLowerCase() === tech.value.toLowerCase()
            );
            const id = `filter-tech-${tech.value.replace(/[^a-z0-9]/gi, '-')}`;
            return (
              <label
                key={tech.value}
                htmlFor={id}
                className="d-flex align-items-center justify-content-between gap-2 small px-1"
                style={{ minHeight: 36, cursor: 'pointer' }}
              >
                <span className="d-inline-flex align-items-center gap-2">
                  <input
                    id={id}
                    type="checkbox"
                    className="form-check-input mt-0"
                    checked={checked}
                    onChange={() => onToggleTech(tech.value)}
                  />
                  <span className="dc-mono">{tech.value}</span>
                </span>
                {tech.count !== null && (
                  <span className="dc-mono small" style={{ color: 'var(--dc-text-muted)' }}>
                    {tech.count}
                  </span>
                )}
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function BrowseProjectsPage() {
  useDocumentTitle('Browse Projects');
  const [searchParams, setSearchParams] = useSearchParams();
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'
  const resultsHeadingRef = useRef(null);
  const hasInteractedRef = useRef(false);

  const filters = useMemo(() => {
    const techParam = searchParams.get('techStack') || '';
    return {
      q: searchParams.get('q') || '',
      category: searchParams.get('category') || '',
      status: searchParams.get('status') || '',
      techStack: techParam
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      isForSale: searchParams.get('isForSale') === 'true',
      isOpenToCollab: searchParams.get('isOpenToCollab') === 'true',
      minPrice: searchParams.get('minPrice') || '',
      maxPrice: searchParams.get('maxPrice') || '',
      sort: searchParams.get('sort') || 'newest',
      page: Math.max(1, Number(searchParams.get('page')) || 1),
    };
  }, [searchParams]);

  const [meta, setMeta] = useState({ categories: [], techStack: [] });
  const [state, setState] = useState({
    status: 'loading', // 'loading' | 'success' | 'error'
    items: [],
    pagination: { page: 1, limit: 12, total: 0, totalPages: 1 },
    error: '',
  });

  useEffect(() => {
    projectService
      .getFilterMeta()
      .then((res) => {
        setMeta({
          categories: res.data?.categories || [],
          techStack: res.data?.techStack || [],
        });
      })
      .catch(() => {});
  }, []);

  const loadProjects = useCallback(async () => {
    setState((prev) => ({ ...prev, status: 'loading', error: '' }));
    try {
      const params = {
        page: filters.page,
        limit: 12,
      };
      if (filters.q.trim()) params.q = filters.q.trim();
      if (filters.category) params.category = filters.category;
      if (filters.status) params.status = filters.status;
      if (filters.techStack.length > 0) params.techStack = filters.techStack.join(',');
      if (filters.isForSale) params.isForSale = 'true';
      if (filters.isOpenToCollab) params.isOpenToCollab = 'true';
      if (filters.minPrice !== '') params.minPrice = filters.minPrice;
      if (filters.maxPrice !== '') params.maxPrice = filters.maxPrice;
      if (filters.sort) params.sort = filters.sort;

      const res = await projectService.discoverProjects(params);
      setState({
        status: 'success',
        items: res.data?.items || [],
        pagination: res.data?.pagination || { page: 1, limit: 12, total: 0, totalPages: 1 },
        error: '',
      });
    } catch (err) {
      setState((prev) => ({
        ...prev,
        status: 'error',
        error: err.message || 'Unable to load projects.',
      }));
    }
  }, [filters]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  // Focus results summary after filter changes for keyboard & screen-reader orientation
  useEffect(() => {
    if (hasInteractedRef.current && state.status === 'success') {
      resultsHeadingRef.current?.focus({ preventScroll: true });
    }
  }, [state.status, filters]);

  const updateParams = (patch, { resetPage = true } = {}) => {
    hasInteractedRef.current = true;
    const merged = { ...filters, ...patch };
    if (resetPage) merged.page = 1;

    const next = new URLSearchParams();
    if (merged.q?.trim()) next.set('q', merged.q.trim());
    if (merged.category) next.set('category', merged.category);
    if (merged.status) next.set('status', merged.status);
    if (merged.techStack?.length > 0) next.set('techStack', merged.techStack.join(','));
    if (merged.isForSale) next.set('isForSale', 'true');
    if (merged.isOpenToCollab) next.set('isOpenToCollab', 'true');
    if (merged.minPrice !== '') next.set('minPrice', merged.minPrice);
    if (merged.maxPrice !== '') next.set('maxPrice', merged.maxPrice);
    if (merged.sort && merged.sort !== 'newest') next.set('sort', merged.sort);
    if (merged.page > 1) next.set('page', String(merged.page));

    setSearchParams(next);
  };

  const handleToggleTech = (techValue) => {
    const exists = filters.techStack.some(
      (item) => item.toLowerCase() === techValue.toLowerCase()
    );
    const nextStack = exists
      ? filters.techStack.filter((item) => item.toLowerCase() !== techValue.toLowerCase())
      : [...filters.techStack, techValue];
    updateParams({ techStack: nextStack });
  };

  const handleClearAll = () => {
    hasInteractedRef.current = true;
    setSearchParams(new URLSearchParams());
  };

  const activeChips = useMemo(() => {
    const chips = [];
    if (filters.q) chips.push({ key: 'q', label: `Search: "${filters.q}"`, clear: () => updateParams({ q: '' }) });
    if (filters.category)
      chips.push({ key: 'category', label: `Category: ${filters.category}`, clear: () => updateParams({ category: '' }) });
    if (filters.status) {
      const label = PROJECT_STATUSES.find((s) => s.value === filters.status)?.label || filters.status;
      chips.push({ key: 'status', label: `Status: ${label}`, clear: () => updateParams({ status: '' }) });
    }
    if (filters.isOpenToCollab)
      chips.push({ key: 'collab', label: 'Open to collaborate', clear: () => updateParams({ isOpenToCollab: false }) });
    if (filters.isForSale)
      chips.push({ key: 'forsale', label: 'For sale', clear: () => updateParams({ isForSale: false }) });
    if (filters.minPrice !== '')
      chips.push({ key: 'minPrice', label: `Min $${filters.minPrice}`, clear: () => updateParams({ minPrice: '' }) });
    if (filters.maxPrice !== '')
      chips.push({ key: 'maxPrice', label: `Max $${filters.maxPrice}`, clear: () => updateParams({ maxPrice: '' }) });
    filters.techStack.forEach((tech) => {
      chips.push({
        key: `tech-${tech}`,
        label: `Tech: ${tech}`,
        clear: () => handleToggleTech(tech),
      });
    });
    return chips;
  }, [filters]);

  const totalFound = state.pagination.total;
  const resultCountLabel = `${totalFound} ${totalFound === 1 ? 'project' : 'projects'} found`;

  return (
    <div className="d-flex flex-column gap-4">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Browse Projects' }]} />

      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3">
        <div>
          <h1 className="h3 fw-bold mb-1">Browse Projects</h1>
          <p className="mb-0 small" style={{ color: 'var(--dc-text-muted)' }}>
            Filter by category, status, tech stack, collaboration, or price.
          </p>
        </div>

        <div className="flex-grow-1" style={{ maxWidth: 460 }}>
          <SearchBar
            value={filters.q}
            onChange={(nextQ) => {
              if (!nextQ && filters.q) {
                updateParams({ q: '' });
              }
            }}
            onSubmitSearch={(term) => updateParams({ q: term })}
            enableSlashShortcut
            slashPriority={2}
            placeholder="Search projects... (Press /)"
            ariaLabel="Search browse results"
          />
        </div>
      </div>

      <div className="row g-4 align-items-start">
        {/* Desktop Filter Sidebar */}
        <aside className="col-lg-3 d-none d-lg-block" aria-label="Project filters">
          <Card>
            <FilterPanel
              filters={filters}
              meta={meta}
              onUpdateFilter={(patch) => updateParams(patch)}
              onToggleTech={handleToggleTech}
              onClearAll={handleClearAll}
            />
          </Card>
        </aside>

        {/* Results Column */}
        <div className="col-12 col-lg-9 d-flex flex-column gap-3">
          {/* Toolbar */}
          <Card>
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div className="d-flex align-items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="d-lg-none"
                  onClick={() => setMobileFiltersOpen(true)}
                  leftIcon={<i className="bi bi-funnel" />}
                >
                  Filters {activeChips.length > 0 ? `(${activeChips.length})` : ''}
                </Button>

                <div
                  ref={resultsHeadingRef}
                  tabIndex={-1}
                  aria-live="polite"
                  className="small fw-semibold"
                >
                  {state.status === 'loading' ? 'Loading projects...' : resultCountLabel}
                </div>
              </div>

              <div className="d-flex align-items-center gap-2 flex-wrap">
                <label htmlFor="browse-sort" className="visually-hidden">
                  Sort projects
                </label>
                <select
                  id="browse-sort"
                  className="form-select"
                  style={{ width: 'auto' }}
                  value={filters.sort}
                  onChange={(e) => updateParams({ sort: e.target.value })}
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      Sort: {opt.label}
                    </option>
                  ))}
                </select>

                <div className="d-flex gap-1" role="group" aria-label="Result layout">
                  <Button
                    size="sm"
                    variant={viewMode === 'grid' ? 'primary' : 'outline'}
                    onClick={() => setViewMode('grid')}
                    aria-label="Grid view"
                  >
                    <i className="bi bi-grid" aria-hidden="true" />
                  </Button>
                  <Button
                    size="sm"
                    variant={viewMode === 'list' ? 'primary' : 'outline'}
                    onClick={() => setViewMode('list')}
                    aria-label="List view"
                  >
                    <i className="bi bi-list-ul" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </div>

            {/* Active Filter Chips */}
            {activeChips.length > 0 && (
              <div
                className="d-flex flex-wrap align-items-center gap-2 pt-3 mt-3"
                style={{ borderTop: '1px solid var(--dc-border-subtle)' }}
              >
                {activeChips.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    className="dc-btn dc-btn-sm rounded-pill"
                    style={{
                      backgroundColor: 'var(--dc-primary-soft)',
                      color: 'var(--dc-primary-soft-text)',
                    }}
                    onClick={chip.clear}
                    aria-label={`Remove filter ${chip.label}`}
                  >
                    <span>{chip.label}</span>
                    <i className="bi bi-x-lg" aria-hidden="true" />
                  </button>
                ))}
                <Button variant="ghost" size="sm" onClick={handleClearAll}>
                  Clear all
                </Button>
              </div>
            )}
          </Card>

          {/* States */}
          {state.status === 'loading' && (
            <div className="row g-3">
              {[1, 2, 3, 4, 5, 6].map((idx) => (
                <div key={idx} className={viewMode === 'grid' ? 'col-12 col-md-6' : 'col-12'}>
                  <SkeletonLoader variant="project-card" />
                </div>
              ))}
            </div>
          )}

          {state.status === 'error' && (
            <ErrorState
              title="Could not load projects"
              message={state.error}
              fixHint="Check your filter values or backend connection, then retry."
              onRetry={loadProjects}
            />
          )}

          {state.status === 'success' && state.items.length === 0 && (
            <EmptyState
              icon="bi-search"
              title="No projects match"
              description="No projects match. Try removing a filter or broadening your search."
              actionLabel="Clear filters"
              onAction={handleClearAll}
            />
          )}

          {state.status === 'success' && state.items.length > 0 && (
            <div className="row g-3">
              {state.items.map((project) => (
                <div
                  key={project._id}
                  className={viewMode === 'grid' ? 'col-12 col-md-6' : 'col-12'}
                >
                  <ProjectCard
                    layout={viewMode}
                    slug={project.slug}
                    id={project._id}
                    title={project.title}
                    summary={project.summary}
                    status={project.status}
                    tags={project.tags?.slice(0, 4) || []}
                    author={project.owner}
                    isForSale={project.isForSale}
                    price={project.price}
                    isOpenToCollab={project.isOpenToCollab}
                    hasRevivalPlan={Boolean(project.hasRevivalPlan)}
                    collaboratorsCount={project.collaborators?.length || 0}
                  />
                </div>
              ))}
            </div>
          )}

          {state.status === 'success' && state.pagination.totalPages > 1 && (
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 pt-2">
              <span className="small" style={{ color: 'var(--dc-text-muted)' }}>
                Page {state.pagination.page} of {state.pagination.totalPages}
              </span>
              <Pagination
                page={state.pagination.page}
                totalPages={state.pagination.totalPages}
                onPageChange={(nextPage) => updateParams({ page: nextPage }, { resetPage: false })}
              />
            </div>
          )}
        </div>
      </div>

      {/* Mobile / Tablet Filter Drawer */}
      <Offcanvas
        show={mobileFiltersOpen}
        onHide={() => setMobileFiltersOpen(false)}
        placement="end"
        aria-label="Project filters drawer"
      >
        <Offcanvas.Header closeButton>
          <Offcanvas.Title className="fw-bold">Filter Projects</Offcanvas.Title>
        </Offcanvas.Header>
        <Offcanvas.Body>
          <FilterPanel
            filters={filters}
            meta={meta}
            onUpdateFilter={(patch) => updateParams(patch)}
            onToggleTech={handleToggleTech}
            onClearAll={() => {
              handleClearAll();
              setMobileFiltersOpen(false);
            }}
          />
        </Offcanvas.Body>
      </Offcanvas>
    </div>
  );
}
