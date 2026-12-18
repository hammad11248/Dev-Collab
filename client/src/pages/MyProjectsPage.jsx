import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { projectService } from '../services/projectService.js';
import { useToast } from '../hooks/useToast.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { PROJECT_STATUSES } from '../validators/projectSchemas.js';
import { Breadcrumbs } from '../components/ui/Breadcrumbs.jsx';
import { Card } from '../components/ui/Card.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { ProjectCard } from '../components/ui/ProjectCard.jsx';
import { Pagination } from '../components/ui/Pagination.jsx';
import { SkeletonLoader } from '../components/ui/SkeletonLoader.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { ConfirmModal } from '../components/ui/ConfirmModal.jsx';

export function MyProjectsPage() {
  useDocumentTitle('My Projects');
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'table'
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'drafts' | status
  const [page, setPage] = useState(1);

  const [state, setState] = useState({
    status: 'loading', // 'loading' | 'success' | 'error'
    items: [],
    pagination: { page: 1, limit: 9, total: 0, totalPages: 1 },
    error: '',
  });

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [duplicatingId, setDuplicatingId] = useState(null);

  const loadProjects = useCallback(async () => {
    setState((prev) => ({ ...prev, status: 'loading', error: '' }));
    try {
      const params = { page, limit: 9 };
      if (statusFilter === 'drafts') {
        params.isDraft = 'true';
      } else if (statusFilter !== 'all') {
        params.status = statusFilter;
      }

      const res = await projectService.getMyProjects(params);
      setState({
        status: 'success',
        items: res.data.items || [],
        pagination: res.data.pagination || { page: 1, limit: 9, total: 0, totalPages: 1 },
        error: '',
      });
    } catch (err) {
      setState((prev) => ({
        ...prev,
        status: 'error',
        error: err.message || 'Failed to load your projects.',
      }));
    }
  }, [page, statusFilter]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const handleFilterChange = (nextFilter) => {
    setStatusFilter(nextFilter);
    setPage(1);
  };

  const handleDuplicate = async (project) => {
    setDuplicatingId(project._id);
    try {
      const res = await projectService.createProject({
        title: `${project.title} (Copy)`.slice(0, 120),
        summary: project.summary,
        description: project.description || '',
        status: project.status,
        category: project.category,
        techStack: project.techStack || [],
        tags: project.tags || [],
        repoUrl: project.repoUrl || '',
        isForSale: Boolean(project.isForSale),
        price: project.isForSale ? project.price || 1 : 0,
        isOpenToCollab: project.isOpenToCollab ?? true,
        isDraft: true,
      });

      addToast({
        title: 'Project duplicated as draft',
        message: `Created "${res.data.project.title}" without copying files.`,
        variant: 'success',
      });
      await loadProjects();
    } catch (err) {
      addToast({
        title: 'Duplicate failed',
        message: err.message || 'Could not duplicate project.',
        variant: 'error',
      });
    } finally {
      setDuplicatingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setIsDeleting(true);
    try {
      await projectService.deleteProject(target._id);
      setDeleteTarget(null);
      await loadProjects();

      addToast({
        title: 'Project deleted',
        message: `"${target.title}" was moved to trash.`,
        variant: 'info',
        duration: 10000,
        action: {
          label: 'Undo',
          onClick: async () => {
            try {
              await projectService.restoreProject(target._id);
              addToast({
                title: 'Project restored',
                message: `"${target.title}" is back.`,
                variant: 'success',
              });
              await loadProjects();
            } catch (err) {
              addToast({
                title: 'Restore failed',
                message: err.message || 'The 10-second undo window expired.',
                variant: 'error',
              });
            }
          },
        },
      });
    } catch (err) {
      addToast({
        title: 'Delete failed',
        message: err.message || 'Could not delete project.',
        variant: 'error',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="d-flex flex-column gap-4">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'My Projects' }]} />

      <div className="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3">
        <div>
          <h1 className="h3 fw-bold mb-1">My Projects</h1>
          <p className="mb-0" style={{ color: 'var(--dc-text-muted)' }}>
            Manage your drafts, published builds, collaborators, and listings.
          </p>
        </div>
        <Link to="/projects/new" className="dc-btn dc-btn-primary">
          <i className="bi bi-plus-lg" aria-hidden="true" />
          <span>New Project</span>
        </Link>
      </div>

      {/* Filters & View Toggle */}
      <Card>
        <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3">
          <div className="d-flex flex-wrap gap-2" role="group" aria-label="Filter projects by status">
            <Button
              size="sm"
              variant={statusFilter === 'all' ? 'primary' : 'outline'}
              onClick={() => handleFilterChange('all')}
            >
              All
            </Button>
            {PROJECT_STATUSES.map((s) => (
              <Button
                key={s.value}
                size="sm"
                variant={statusFilter === s.value ? 'primary' : 'outline'}
                onClick={() => handleFilterChange(s.value)}
              >
                {s.label}
              </Button>
            ))}
            <Button
              size="sm"
              variant={statusFilter === 'drafts' ? 'primary' : 'outline'}
              onClick={() => handleFilterChange('drafts')}
            >
              Drafts
            </Button>
          </div>

          <div className="d-flex gap-2 flex-shrink-0" role="group" aria-label="Layout view">
            <Button
              size="sm"
              variant={viewMode === 'grid' ? 'primary' : 'outline'}
              onClick={() => setViewMode('grid')}
              leftIcon={<i className="bi bi-grid" />}
            >
              Grid
            </Button>
            <Button
              size="sm"
              variant={viewMode === 'table' ? 'primary' : 'outline'}
              onClick={() => setViewMode('table')}
              leftIcon={<i className="bi bi-table" />}
            >
              Table
            </Button>
          </div>
        </div>
      </Card>

      {/* Content States */}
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
          title="Could not load projects"
          message={state.error}
          fixHint="Verify the backend server is running and try again."
          onRetry={loadProjects}
        />
      )}

      {state.status === 'success' && state.items.length === 0 && (
        <EmptyState
          icon="bi-kanban"
          title={statusFilter === 'all' ? 'You have no projects yet' : 'No projects match this filter'}
          description={
            statusFilter === 'all'
              ? 'Start sharing an Idea, In progress project, or Completed build.'
              : 'Try switching back to All projects or create a new one.'
          }
          actionLabel={statusFilter === 'all' ? 'Create first project' : 'Show all projects'}
          onAction={() =>
            statusFilter === 'all' ? navigate('/projects/new') : handleFilterChange('all')
          }
        />
      )}

      {state.status === 'success' && state.items.length > 0 && viewMode === 'grid' && (
        <div className="row g-3">
          {state.items.map((project) => (
            <div key={project._id} className="col-12 col-md-6 col-lg-4 d-flex flex-column gap-2">
              <ProjectCard
                title={project.isDraft ? `${project.title} (Draft)` : project.title}
                summary={project.summary}
                status={project.status}
                tags={project.tags?.slice(0, 4) || []}
                author={project.owner || { name: 'You' }}
                hasRevivalPlan={Boolean(project.hasRevivalPlan)}
                priceLabel={project.isForSale ? `$${project.price}` : project.isOpenToCollab ? 'Open to collab' : 'Showcase'}
                collaboratorsCount={project.collaborators?.length || 0}
                actionLabel="View"
                onAction={() => navigate(`/projects/${project.slug || project._id}`)}
              />
              <div className="d-flex flex-wrap gap-2">
                <Link
                  to={`/projects/${project._id}/edit`}
                  className="dc-btn dc-btn-outline dc-btn-sm flex-grow-1"
                >
                  <i className="bi bi-pencil" aria-hidden="true" />
                  <span>Edit</span>
                </Link>
                <Button
                  variant="outline"
                  size="sm"
                  isLoading={duplicatingId === project._id}
                  onClick={() => handleDuplicate(project)}
                  leftIcon={<i className="bi bi-copy" />}
                >
                  Duplicate
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  style={{ color: 'var(--dc-danger-text)' }}
                  onClick={() => setDeleteTarget(project)}
                  aria-label={`Delete ${project.title}`}
                  leftIcon={<i className="bi bi-trash" />}
                >
                  Delete
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {state.status === 'success' && state.items.length > 0 && viewMode === 'table' && (
        <Card>
          <div className="table-responsive">
            <table className="table align-middle mb-0">
              <thead>
                <tr>
                  <th scope="col">Project</th>
                  <th scope="col">Status</th>
                  <th scope="col">Visibility</th>
                  <th scope="col">Pricing</th>
                  <th scope="col" className="text-end">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {state.items.map((project) => (
                  <tr key={project._id}>
                    <td>
                      <Link
                        to={`/projects/${project.slug || project._id}`}
                        className="fw-semibold"
                      >
                        {project.title}
                      </Link>
                      <div className="small" style={{ color: 'var(--dc-text-muted)' }}>
                        {project.category}
                      </div>
                    </td>
                    <td>
                      <Badge status={project.status} />
                    </td>
                    <td>
                      <Badge variant={project.isDraft ? 'neutral' : 'success'}>
                        {project.isDraft ? 'Draft' : 'Published'}
                      </Badge>
                    </td>
                    <td className="dc-mono small">
                      {project.isForSale ? `$${project.price}` : 'Free'}
                    </td>
                    <td>
                      <div className="d-flex justify-content-end gap-2 flex-wrap">
                        <Link
                          to={`/projects/${project._id}/edit`}
                          className="dc-btn dc-btn-outline dc-btn-sm"
                        >
                          Edit
                        </Link>
                        <Button
                          variant="outline"
                          size="sm"
                          isLoading={duplicatingId === project._id}
                          onClick={() => handleDuplicate(project)}
                        >
                          Duplicate
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => setDeleteTarget(project)}
                        >
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {state.status === 'success' && state.pagination.totalPages > 1 && (
        <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
          <span className="small" style={{ color: 'var(--dc-text-muted)' }}>
            Showing page {state.pagination.page} of {state.pagination.totalPages} ({state.pagination.total} total)
          </span>
          <Pagination
            page={state.pagination.page}
            totalPages={state.pagination.totalPages}
            onPageChange={setPage}
          />
        </div>
      )}

      <ConfirmModal
        show={Boolean(deleteTarget)}
        title="Delete project?"
        message={
          deleteTarget
            ? `Delete "${deleteTarget.title}"? You will have 10 seconds to undo from the notification toast.`
            : ''
        }
        confirmLabel={isDeleting ? 'Deleting...' : 'Delete project'}
        cancelLabel="Cancel"
        variant="danger"
        isLoading={isDeleting}
        onCancel={() => !isDeleting && setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
