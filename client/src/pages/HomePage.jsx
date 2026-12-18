import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { useAuth } from '../hooks/useAuth.js';
import { projectService } from '../services/projectService.js';
import { aiService } from '../services/aiService.js';
import { PROJECT_CATEGORIES } from '../validators/projectSchemas.js';
import { Breadcrumbs } from '../components/ui/Breadcrumbs.jsx';
import { Card } from '../components/ui/Card.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { SkeletonLoader } from '../components/ui/SkeletonLoader.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { ProjectCard } from '../components/ui/ProjectCard.jsx';
import { SearchBar } from '../components/projects/SearchBar.jsx';

function DiscoveryRow({
  title,
  subtitle,
  viewAllTo,
  state,
  onRetry,
  emptyTitle,
  emptyDescription,
  onEmptyAction,
}) {
  return (
    <section aria-label={title}>
      <div className="d-flex align-items-end justify-content-between gap-2 mb-3 flex-wrap">
        <div>
          <h2 className="h5 fw-bold mb-0">{title}</h2>
          {subtitle && (
            <p className="small mb-0" style={{ color: 'var(--dc-text-muted)' }}>
              {subtitle}
            </p>
          )}
        </div>
        <Link to={viewAllTo} className="small fw-semibold">
          Explore all &rarr;
        </Link>
      </div>

      {state.status === 'loading' && (
        <div className="row g-3">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="col-12 col-md-6 col-lg-4">
              <SkeletonLoader variant="project-card" />
            </div>
          ))}
        </div>
      )}

      {state.status === 'error' && (
        <ErrorState
          title={`Could not load ${title.toLowerCase()}`}
          message={state.error}
          fixHint="Ensure the API server and database are running, then retry."
          onRetry={onRetry}
        />
      )}

      {state.status === 'success' && state.items.length === 0 && (
        <EmptyState
          icon="bi-kanban"
          title={emptyTitle}
          description={emptyDescription}
          actionLabel="Share a project"
          onAction={onEmptyAction}
        />
      )}

      {state.status === 'success' && state.items.length > 0 && (
        <div className="row g-3">
          {state.items.map((project) => (
            <div key={project._id} className="col-12 col-md-6 col-lg-4">
              <ProjectCard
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
    </section>
  );
}

export function HomePage() {
  useDocumentTitle('Discover Projects');
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  const [categories, setCategories] = useState(
    PROJECT_CATEGORIES.slice(0, 6).map((value) => ({ value, count: null }))
  );
  const [recommended, setRecommended] = useState({
    status: 'loading',
    items: [],
    source: 'basic',
    error: '',
  });
  const [trending, setTrending] = useState({ status: 'loading', items: [], error: '' });
  const [collab, setCollab] = useState({ status: 'loading', items: [], error: '' });
  const [forSale, setForSale] = useState({ status: 'loading', items: [], error: '' });

  const loadRecommended = useCallback(async () => {
    if (!isAuthenticated) return;
    setRecommended({ status: 'loading', items: [], source: 'basic', error: '' });
    try {
      const res = await aiService.getRecommendedProjects();
      setRecommended({
        status: 'success',
        items: res.data?.items || [],
        source: res.data?.source || 'basic',
        error: '',
      });
    } catch (err) {
      setRecommended({ status: 'error', items: [], source: 'basic', error: err.message });
    }
  }, [isAuthenticated]);

  const loadCategories = useCallback(async () => {
    try {
      const res = await projectService.getFilterMeta();
      const serverCats = res.data?.categories || [];
      if (serverCats.length > 0) {
        setCategories(serverCats.slice(0, 8));
      }
    } catch {
      // Keep default category chips cleanly
    }
  }, []);

  const loadTrending = useCallback(async () => {
    setTrending({ status: 'loading', items: [], error: '' });
    try {
      const res = await projectService.getTrendingProjects();
      setTrending({ status: 'success', items: res.data?.items || [], error: '' });
    } catch (err) {
      setTrending({ status: 'error', items: [], error: err.message });
    }
  }, []);

  const loadCollab = useCallback(async () => {
    setCollab({ status: 'loading', items: [], error: '' });
    try {
      const res = await projectService.discoverProjects({
        isOpenToCollab: 'true',
        sort: 'popular',
        limit: 6,
      });
      setCollab({ status: 'success', items: res.data?.items || [], error: '' });
    } catch (err) {
      setCollab({ status: 'error', items: [], error: err.message });
    }
  }, []);

  const loadForSale = useCallback(async () => {
    setForSale({ status: 'loading', items: [], error: '' });
    try {
      const res = await projectService.discoverProjects({
        isForSale: 'true',
        sort: 'newest',
        limit: 6,
      });
      setForSale({ status: 'success', items: res.data?.items || [], error: '' });
    } catch (err) {
      setForSale({ status: 'error', items: [], error: err.message });
    }
  }, []);

  useEffect(() => {
    loadCategories();
    loadTrending();
    loadCollab();
    loadForSale();
  }, [loadCategories, loadTrending, loadCollab, loadForSale]);

  useEffect(() => {
    if (isAuthenticated) {
      loadRecommended();
    }
  }, [isAuthenticated, loadRecommended]);

  return (
    <div className="d-flex flex-column gap-4">
      <Breadcrumbs items={[{ label: 'Home' }]} />

      {/* Discovery Hero */}
      <Card
        className="p-2 p-md-3"
        style={{
          background:
            'linear-gradient(145deg, var(--dc-primary-soft) 0%, var(--dc-surface) 75%)',
        }}
      >
        <div className="py-2">
          <Badge variant="primary" icon="bi-compass" className="mb-2">
            Discover · Collaborate · Trade
          </Badge>
          <h1 className="h2 fw-bold mb-2">
            Explore unfinished ideas, active builds, and ready-to-launch projects
          </h1>
          <p className="mb-4" style={{ color: 'var(--dc-text-muted)', maxWidth: 680 }}>
            Find teammates for Idea &amp; In progress builds, adopt Abandoned repositories, or buy
            Completed starter kits from student &amp; indie developers.
          </p>

          <div className="mb-4" style={{ maxWidth: 640 }}>
            <SearchBar
              size="lg"
              enableSlashShortcut
              slashPriority={2}
              placeholder="Search by title, tech stack (e.g., React), or tag... (Press /)"
              ariaLabel="Search projects on Dev-Collab"
            />
          </div>

          <div className="d-flex flex-wrap align-items-center gap-2">
            <span className="small fw-medium me-1" style={{ color: 'var(--dc-text-muted)' }}>
              Categories:
            </span>
            {categories.map((cat) => (
              <Link
                key={cat.value}
                to={`/projects?category=${encodeURIComponent(cat.value)}`}
                className="dc-btn dc-btn-outline dc-btn-sm rounded-pill"
              >
                <span>{cat.value}</span>
                {cat.count !== null && (
                  <span className="dc-mono small" style={{ color: 'var(--dc-text-muted)' }}>
                    {cat.count}
                  </span>
                )}
              </Link>
            ))}
            <Link to="/projects" className="dc-btn dc-btn-ghost dc-btn-sm">
              Browse all &rarr;
            </Link>
          </div>
        </div>
      </Card>

      {/* Projects you might like (Signed-in users only) */}
      {isAuthenticated && (
        <section aria-label="Projects you might like">
          <div className="d-flex align-items-end justify-content-between gap-2 mb-3 flex-wrap">
            <div className="d-flex align-items-center gap-2 flex-wrap">
              <div>
                <h2 className="h5 fw-bold mb-0">Projects you might like</h2>
                <p className="small mb-0" style={{ color: 'var(--dc-text-muted)' }}>
                  Personalized picks matched against your skills and collaboration interests
                </p>
              </div>
              {recommended.status === 'success' && (
                <Badge
                  variant={recommended.source === 'ai' ? 'info' : 'neutral'}
                  icon={recommended.source === 'ai' ? 'bi-stars' : 'bi-cpu'}
                >
                  {recommended.source === 'ai' ? 'AI-suggested' : 'Based on skills'}
                </Badge>
              )}
            </div>
            <Link to="/projects?isOpenToCollab=true" className="small fw-semibold">
              Explore all &rarr;
            </Link>
          </div>

          {recommended.status === 'loading' && (
            <div className="row g-3">
              {[1, 2, 3].map((idx) => (
                <div key={idx} className="col-12 col-md-6 col-lg-4">
                  <SkeletonLoader variant="project-card" />
                </div>
              ))}
            </div>
          )}

          {recommended.status === 'error' && (
            <ErrorState
              title="Could not load recommendations"
              message={recommended.error}
              fixHint="Retry loading personalized recommendations or browse all projects."
              onRetry={loadRecommended}
            />
          )}

          {recommended.status === 'success' && recommended.items.length === 0 && (
            <EmptyState
              icon="bi-stars"
              title="No recommendations yet"
              description="Add skills to your profile or browse published projects to get tailored suggestions."
              actionLabel="Browse projects"
              onAction={() => navigate('/projects')}
            />
          )}

          {recommended.status === 'success' && recommended.items.length > 0 && (
            <div className="row g-3">
              {recommended.items.map(({ project, matchPercent, reason }) => (
                <div key={project._id} className="col-12 col-md-6 col-lg-4 d-flex flex-column gap-2">
                  <ProjectCard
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
                  <div
                    className="px-3 py-2 rounded border small d-flex align-items-center justify-content-between gap-2"
                    style={{
                      borderColor: 'var(--dc-border-subtle)',
                      backgroundColor: 'var(--dc-bg-subtle)',
                    }}
                  >
                    <span className="text-truncate" style={{ color: 'var(--dc-text-muted)' }}>
                      {reason}
                    </span>
                    <span className="dc-mono fw-semibold flex-shrink-0">{matchPercent}%</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Trending Row */}
      <DiscoveryRow
        title="Trending (Last 30 Days)"
        subtitle="Most viewed community projects published recently"
        viewAllTo="/projects?sort=popular"
        state={trending}
        onRetry={loadTrending}
        emptyTitle="No trending projects yet"
        emptyDescription="Publish a project to appear in the 30-day trending showcase."
        onEmptyAction={() => navigate('/projects/new')}
      />

      {/* Open to Collaborate Row */}
      <DiscoveryRow
        title="Open to Collaborate"
        subtitle="Projects actively looking for teammates and contributors"
        viewAllTo="/projects?isOpenToCollab=true"
        state={collab}
        onRetry={loadCollab}
        emptyTitle="No collaboration requests yet"
        emptyDescription="Create a project and mark it Open to collaborators."
        onEmptyAction={() => navigate('/projects/new')}
      />

      {/* For Sale Row */}
      <DiscoveryRow
        title="Projects For Sale"
        subtitle="Acquire codebases, templates, and unfinished experiments"
        viewAllTo="/projects?isForSale=true"
        state={forSale}
        onRetry={loadForSale}
        emptyTitle="No marketplace listings yet"
        emptyDescription="List a Completed or Abandoned project for sale in the Project Wizard."
        onEmptyAction={() => navigate('/projects/new')}
      />
    </div>
  );
}
