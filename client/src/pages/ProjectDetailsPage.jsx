import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { projectService } from '../services/projectService.js';
import { fileUrl } from '../services/fileUrl.js';
import { formatBytes } from '../validators/projectSchemas.js';
import { useAuth } from '../hooks/useAuth.js';
import { useToast } from '../hooks/useToast.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { Breadcrumbs } from '../components/ui/Breadcrumbs.jsx';
import { Card } from '../components/ui/Card.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Avatar } from '../components/ui/Avatar.jsx';
import { Button } from '../components/ui/Button.jsx';
import { SkeletonLoader } from '../components/ui/SkeletonLoader.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { ConfirmModal } from '../components/ui/ConfirmModal.jsx';
import { MarkdownPreview } from '../components/projects/MarkdownPreview.jsx';
import { SuggestedCollaboratorsPanel } from '../components/projects/SuggestedCollaboratorsPanel.jsx';
import { RevivalPlanSection } from '../components/projects/RevivalPlanSection.jsx';

export function ProjectDetailsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [state, setState] = useState({
    status: 'loading', // 'loading' | 'success' | 'not-found' | 'error'
    project: null,
    error: '',
  });
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useDocumentTitle(state.project?.title || 'Project Details');

  const loadProject = useCallback(async () => {
    setState({ status: 'loading', project: null, error: '' });
    try {
      const res = await projectService.getProject(id);
      setState({ status: 'success', project: res.data.project, error: '' });
      setActiveImageIndex(0);
    } catch (err) {
      if (err.status === 404) {
        setState({ status: 'not-found', project: null, error: err.message });
      } else {
        setState({ status: 'error', project: null, error: err.message });
      }
    }
  }, [id]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  const handleConfirmDelete = async () => {
    if (!state.project) return;
    const deleted = state.project;
    setIsDeleting(true);
    try {
      await projectService.deleteProject(deleted._id);
      setDeleteModalOpen(false);
      addToast({
        title: 'Project deleted',
        message: `"${deleted.title}" was deleted.`,
        variant: 'info',
        duration: 10000,
        action: {
          label: 'Undo',
          onClick: async () => {
            try {
              await projectService.restoreProject(deleted._id);
              addToast({
                title: 'Project restored',
                message: `"${deleted.title}" was restored.`,
                variant: 'success',
              });
              navigate(`/projects/${deleted.slug || deleted._id}`);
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
      navigate('/projects/mine');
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

  if (state.status === 'loading') {
    return (
      <div className="d-flex flex-column gap-4">
        <Card>
          <SkeletonLoader lines={4} />
        </Card>
        <div className="row g-4">
          <div className="col-12 col-lg-8">
            <Card>
              <SkeletonLoader lines={8} />
            </Card>
          </div>
          <div className="col-12 col-lg-4">
            <Card>
              <SkeletonLoader variant="avatar" />
            </Card>
          </div>
        </div>
      </div>
    );
  }

  if (state.status === 'not-found') {
    return (
      <div className="py-4" style={{ maxWidth: 540, margin: '0 auto' }}>
        <EmptyState
          icon="bi-kanban"
          title="Project not found"
          description="This project may have been removed or is still a private draft."
        />
        <div className="d-flex justify-content-center gap-2 mt-3">
          <Link to="/" className="dc-btn dc-btn-primary">
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  if (state.status === 'error') {
    return (
      <ErrorState
        title="Could not load project"
        message={state.error}
        fixHint="Verify the backend server is running and retry."
        onRetry={loadProject}
      />
    );
  }

  const project = state.project;
  const owner = project.owner || {};
  const ownerId = owner._id || project.owner;
  const isOwner = Boolean(user && ownerId && user._id === ownerId);
  const canManage = isOwner || user?.role === 'admin';
  const images = project.images || [];
  const activeImage = images[activeImageIndex] || images[0] || '';

  return (
    <div className="d-flex flex-column gap-4">
      <Breadcrumbs
        items={[
          { label: 'Home', to: '/' },
          ...(isOwner ? [{ label: 'My Projects', to: '/projects/mine' }] : []),
          { label: project.title },
        ]}
      />

      {/* Header */}
      <Card>
        <div className="d-flex flex-column flex-lg-row align-items-lg-start justify-content-between gap-3">
          <div>
            <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
              <Badge status={project.status} />
              <Badge variant="neutral">{project.category}</Badge>
              {project.isDraft && <Badge variant="warning">Draft</Badge>}
              {project.isForSale ? (
                <Badge variant="success" icon="bi-tag">
                  For sale · ${project.price}
                </Badge>
              ) : (
                project.isOpenToCollab && (
                  <Badge variant="info" icon="bi-people">
                    Open to collab
                  </Badge>
                )
              )}
            </div>

            <h1 className="h2 fw-bold mb-2">{project.title}</h1>
            <p className="mb-2" style={{ color: 'var(--dc-text-muted)', maxWidth: 720 }}>
              {project.summary}
            </p>
            <div className="dc-mono small" style={{ color: 'var(--dc-text-muted)' }}>
              {project.views} views
              {project.repoUrl && (
                <>
                  {' · '}
                  <a href={project.repoUrl} target="_blank" rel="noreferrer noopener">
                    <i className="bi bi-github me-1" aria-hidden="true" />
                    Repository
                  </a>
                </>
              )}
            </div>
          </div>

          <div className="d-flex flex-wrap gap-2 flex-shrink-0">
            {canManage && (
              <>
                <Link to={`/projects/${project._id}/edit`} className="dc-btn dc-btn-primary">
                  <i className="bi bi-pencil-square" aria-hidden="true" />
                  <span>Edit</span>
                </Link>
                <Button
                  variant="danger"
                  onClick={() => setDeleteModalOpen(true)}
                  leftIcon={<i className="bi bi-trash" />}
                >
                  Delete
                </Button>
              </>
            )}
            {!isOwner && (
              <>
                <Button variant="outline" disabled title="Coming in Collaborators module">
                  Request to collaborate
                </Button>
                {project.isForSale && (
                  <Button variant="outline" disabled title="Coming in Marketplace module">
                    Buy (${project.price})
                  </Button>
                )}
                <Button variant="outline" disabled title="Coming in Chat module">
                  Message owner
                </Button>
                <Button
                  variant="ghost"
                  disabled
                  title="Reporting is coming soon"
                  aria-label="Report project (coming soon)"
                  leftIcon={<i className="bi bi-flag" />}
                >
                  Report
                </Button>
              </>
            )}
          </div>
        </div>
      </Card>

      <div className="row g-4">
        {/* Left: Gallery + Description + Files */}
        <div className="col-12 col-lg-8 d-flex flex-column gap-4">
          {images.length > 0 && (
            <Card title="Gallery">
              <img
                src={fileUrl(activeImage)}
                alt={`${project.title} screenshot ${activeImageIndex + 1}`}
                className="w-100 rounded mb-3"
                style={{ maxHeight: 420, objectFit: 'contain', backgroundColor: 'var(--dc-bg-subtle)' }}
              />
              {images.length > 1 && (
                <div className="d-flex flex-wrap gap-2">
                  {images.map((img, idx) => (
                    <button
                      key={img}
                      type="button"
                      onClick={() => setActiveImageIndex(idx)}
                      className="p-0 border rounded overflow-hidden"
                      style={{
                        width: 72,
                        height: 54,
                        borderColor:
                          idx === activeImageIndex ? 'var(--dc-primary)' : 'var(--dc-border)',
                        borderWidth: idx === activeImageIndex ? 2 : 1,
                      }}
                      aria-label={`View image ${idx + 1}`}
                    >
                      <img
                        src={fileUrl(img)}
                        alt=""
                        className="w-100 h-100"
                        style={{ objectFit: 'cover' }}
                      />
                    </button>
                  ))}
                </div>
              )}
            </Card>
          )}

          <Card title="Project Details">
            <MarkdownPreview content={project.description} />
          </Card>

          <RevivalPlanSection
            project={project}
            isOwner={canManage}
            onProjectUpdated={(updatedProject) =>
              setState((prev) => ({ ...prev, project: updatedProject }))
            }
          />

          <Card title="Project Files" subtitle="Source archives and documentation">
            {project.files?.length > 0 ? (
              <ul className="list-unstyled d-flex flex-column gap-2 mb-0">
                {project.files.map((file, idx) => (
                  <li
                    key={file.fileId || `${file.name}-${idx}`}
                    className="p-3 rounded border d-flex align-items-center justify-content-between gap-2 flex-wrap"
                    style={{ borderColor: 'var(--dc-border-subtle)' }}
                  >
                    <div className="d-flex align-items-center gap-2 min-w-0">
                      <i className="bi bi-file-earmark-zip" aria-hidden="true" />
                      <span className="fw-medium text-truncate">{file.name}</span>
                      <span className="dc-mono small" style={{ color: 'var(--dc-text-muted)' }}>
                        {formatBytes(file.size)}
                      </span>
                    </div>
                    {canManage && file.fileId ? (
                      <a
                        href={projectService.getProjectFileDownloadUrl(project._id, file.fileId)}
                        className="dc-btn dc-btn-outline dc-btn-sm"
                      >
                        <i className="bi bi-download" aria-hidden="true" />
                        <span>Download</span>
                      </a>
                    ) : (
                      <Badge variant="neutral">Owner / Buyers only</Badge>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon="bi-files"
                title="No files attached"
                description="The owner has not uploaded downloadable files for this project."
              />
            )}
          </Card>

          {isOwner && <SuggestedCollaboratorsPanel project={project} />}
        </div>

        {/* Right: Owner Card + Tech Stack + Tags */}
        <div className="col-12 col-lg-4 d-flex flex-column gap-4">
          <Card title="Project Owner">
            <div className="d-flex align-items-center gap-3 mb-3">
              <Avatar name={owner.name || 'Developer'} src={owner.avatarUrl} size="lg" />
              <div className="min-w-0">
                <div className="fw-semibold text-truncate">{owner.name || 'Developer'}</div>
                {owner.username && (
                  <Link to={`/u/${owner.username}`} className="dc-mono small">
                    @{owner.username}
                  </Link>
                )}
              </div>
            </div>
            {owner.headline && (
              <p className="small mb-2" style={{ color: 'var(--dc-text-muted)' }}>
                {owner.headline}
              </p>
            )}
            <Badge variant={owner.availability === 'busy' ? 'warning' : 'success'}>
              {owner.availability === 'busy' ? 'Busy' : 'Open to collab'}
            </Badge>
          </Card>

          <Card title="Tech Stack">
            {project.techStack?.length > 0 ? (
              <div className="d-flex flex-wrap gap-2">
                {project.techStack.map((tech) => (
                  <Badge key={tech} variant="primary" className="dc-mono">
                    {tech}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="small mb-0" style={{ color: 'var(--dc-text-muted)' }}>
                No tech stack listed.
              </p>
            )}
          </Card>

          <Card title="Tags">
            {project.tags?.length > 0 ? (
              <div className="d-flex flex-wrap gap-2">
                {project.tags.map((tag) => (
                  <Badge key={tag} variant="neutral" className="dc-mono">
                    #{tag}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="small mb-0" style={{ color: 'var(--dc-text-muted)' }}>
                No tags listed.
              </p>
            )}
          </Card>
        </div>
      </div>

      <ConfirmModal
        show={deleteModalOpen}
        title="Delete this project?"
        message={`Move "${project.title}" to trash? You can undo within 10 seconds.`}
        confirmLabel={isDeleting ? 'Deleting...' : 'Delete project'}
        cancelLabel="Cancel"
        variant="danger"
        isLoading={isDeleting}
        onCancel={() => !isDeleting && setDeleteModalOpen(false)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
