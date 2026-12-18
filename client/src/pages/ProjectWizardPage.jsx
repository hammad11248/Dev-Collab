import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '../hooks/useAuth.js';
import { useToast } from '../hooks/useToast.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { projectService } from '../services/projectService.js';
import { fileUrl } from '../services/fileUrl.js';
import {
  PROJECT_CATEGORIES,
  PROJECT_STATUSES,
  formatBytes,
  projectWizardSchema,
  validateImageFile,
  validateProjectDocumentFile,
} from '../validators/projectSchemas.js';
import { Breadcrumbs } from '../components/ui/Breadcrumbs.jsx';
import { Card } from '../components/ui/Card.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { FormField } from '../components/ui/FormField.jsx';
import { SkeletonLoader } from '../components/ui/SkeletonLoader.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { MarkdownPreview } from '../components/projects/MarkdownPreview.jsx';
import { FileDropzone } from '../components/projects/FileDropzone.jsx';
import { ChipListInput } from '../components/projects/ChipListInput.jsx';
import { AICoachPanel } from '../components/projects/AICoachPanel.jsx';

const WIZARD_STEPS = [
  { id: 0, label: 'Basics', icon: 'bi-card-heading' },
  { id: 1, label: 'Details', icon: 'bi-markdown' },
  { id: 2, label: 'Media & Files', icon: 'bi-images' },
  { id: 3, label: 'Sale & Collab', icon: 'bi-sliders' },
];

const LOCAL_DRAFT_KEY = 'dc-new-project-draft';

const DEFAULT_VALUES = {
  title: '',
  summary: '',
  category: 'Web App',
  status: 'idea',
  description: '',
  techStack: [],
  tags: [],
  repoUrl: '',
  isOpenToCollab: true,
  isForSale: false,
  price: 0,
};

const TECH_SUGGESTIONS = ['React', 'Node.js', 'Express', 'MongoDB', 'Vite', 'Bootstrap 5', 'TypeScript', 'Python'];
const TAG_SUGGESTIONS = ['open-source', 'university', 'api', 'cli', 'saas', 'realtime', 'ai', 'starter-kit'];

export function ProjectWizardPage() {
  const { id: routeProjectId } = useParams();
  const isEditRoute = Boolean(routeProjectId);
  useDocumentTitle(isEditRoute ? 'Edit Project' : 'New Project');

  const { user } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState(0);
  const [projectId, setProjectId] = useState(routeProjectId || null);
  const [projectMeta, setProjectMeta] = useState({ images: [], files: [], isDraft: true });
  const [loadState, setLoadState] = useState(isEditRoute ? 'loading' : 'ready');
  const [loadError, setLoadError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [autosaveState, setAutosaveState] = useState('idle'); // 'idle' | 'saving' | 'saved' | 'error'
  const [detailsTab, setDetailsTab] = useState('write'); // 'write' | 'preview'
  const [coachOpen, setCoachOpen] = useState(false);

  // Upload states
  const [imageUploading, setImageUploading] = useState(false);
  const [imageProgress, setImageProgress] = useState(0);
  const [imageError, setImageError] = useState('');

  const [fileUploading, setFileUploading] = useState(false);
  const [fileProgress, setFileProgress] = useState(0);
  const [fileError, setFileError] = useState('');

  const skipFirstAutosaveRef = useRef(true);

  const form = useForm({
    resolver: zodResolver(projectWizardSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    defaultValues: DEFAULT_VALUES,
  });

  const { register, watch, setValue, trigger, getValues, reset, handleSubmit, formState: { errors, isSubmitting } } = form;
  const values = watch();

  // Load existing project in edit mode or local draft backup in create mode
  const loadProjectForEdit = useCallback(async () => {
    if (!routeProjectId) return;
    setLoadState('loading');
    setLoadError('');
    try {
      const res = await projectService.getProject(routeProjectId);
      const proj = res.data.project;
      const ownerId = proj.owner?._id || proj.owner;
      if (user && ownerId !== user._id && user.role !== 'admin') {
        setLoadError('You do not have permission to edit this project.');
        setLoadState('error');
        return;
      }

      setProjectId(proj._id);
      setProjectMeta({
        images: proj.images || [],
        files: proj.files || [],
        isDraft: Boolean(proj.isDraft),
      });

      skipFirstAutosaveRef.current = true;
      reset({
        title: proj.title || '',
        summary: proj.summary || '',
        category: proj.category || 'Web App',
        status: proj.status || 'idea',
        description: proj.description || '',
        techStack: proj.techStack || [],
        tags: proj.tags || [],
        repoUrl: proj.repoUrl || '',
        isOpenToCollab: proj.isOpenToCollab ?? true,
        isForSale: Boolean(proj.isForSale),
        price: proj.price ?? 0,
      });
      setLoadState('ready');
    } catch (err) {
      setLoadError(err.message || 'Unable to load project.');
      setLoadState('error');
    }
  }, [routeProjectId, user, reset]);

  useEffect(() => {
    if (isEditRoute) {
      loadProjectForEdit();
    } else {
      setProjectId(null);
      setProjectMeta({ images: [], files: [], isDraft: true });
      try {
        const cached = localStorage.getItem(LOCAL_DRAFT_KEY);
        if (cached) {
          const parsed = JSON.parse(cached);
          skipFirstAutosaveRef.current = true;
          reset({ ...DEFAULT_VALUES, ...parsed });
        }
      } catch {
        // Ignore corrupt local draft
      }
      setLoadState('ready');
    }
  }, [isEditRoute, loadProjectForEdit, reset]);

  const buildPayload = useCallback((rawValues, isDraftFlag) => {
    const normalizedPrice = rawValues.isForSale ? Number(rawValues.price) || 1 : 0;
    return {
      title: rawValues.title.trim(),
      summary: rawValues.summary.trim(),
      category: rawValues.category.trim(),
      status: rawValues.status,
      description: rawValues.description || '',
      techStack: rawValues.techStack || [],
      tags: rawValues.tags || [],
      repoUrl: (rawValues.repoUrl || '').trim(),
      isOpenToCollab: Boolean(rawValues.isOpenToCollab),
      isForSale: Boolean(rawValues.isForSale),
      price: normalizedPrice,
      isDraft: isDraftFlag,
    };
  }, []);

  // Ensures a server draft exists before uploading media/files or autosaving
  const ensureServerDraft = useCallback(
    async (rawValues) => {
      if (projectId) return projectId;

      const title = (rawValues.title || '').trim();
      const summary = (rawValues.summary || '').trim();
      if (title.length < 3 || summary.length < 5) {
        return null;
      }

      const payload = buildPayload(rawValues, true);
      const res = await projectService.createProject(payload);
      const created = res.data.project;
      setProjectId(created._id);
      setProjectMeta({
        images: created.images || [],
        files: created.files || [],
        isDraft: true,
      });
      try {
        localStorage.removeItem(LOCAL_DRAFT_KEY);
      } catch {
        // Ignore
      }
      navigate(`/projects/${created._id}/edit`, { replace: true });
      return created._id;
    },
    [projectId, buildPayload, navigate]
  );

  // Debounced draft autosave
  useEffect(() => {
    if (loadState !== 'ready') return undefined;
    if (skipFirstAutosaveRef.current) {
      skipFirstAutosaveRef.current = false;
      return undefined;
    }

    if (!projectId) {
      try {
        localStorage.setItem(LOCAL_DRAFT_KEY, JSON.stringify(values));
      } catch {
        // Ignore storage errors
      }
    }

    const title = (values.title || '').trim();
    const summary = (values.summary || '').trim();
    if (title.length < 3 || summary.length < 5) {
      return undefined;
    }

    const timer = setTimeout(async () => {
      setAutosaveState('saving');
      try {
        if (!projectId) {
          await ensureServerDraft(values);
        } else {
          const payload = buildPayload(values, projectMeta.isDraft);
          await projectService.updateProject(projectId, payload);
        }
        setAutosaveState('saved');
      } catch {
        setAutosaveState('error');
      }
    }, 1000);

    return () => clearTimeout(timer);
  }, [values, loadState, projectId, projectMeta.isDraft, ensureServerDraft, buildPayload]);

  const handleNextStep = async () => {
    if (step === 0) {
      const ok = await trigger(['title', 'summary', 'category', 'status']);
      if (!ok) return;
      try {
        await ensureServerDraft(getValues());
      } catch (err) {
        setSubmitError(err.message);
        return;
      }
    } else if (step === 1) {
      const ok = await trigger(['description', 'repoUrl']);
      if (!ok) return;
    }
    setSubmitError('');
    setStep((prev) => Math.min(WIZARD_STEPS.length - 1, prev + 1));
  };

  const handleImageUpload = async (file) => {
    setImageError('');
    const validationErr = validateImageFile(file);
    if (validationErr) {
      setImageError(validationErr);
      return;
    }

    setImageUploading(true);
    setImageProgress(0);
    try {
      const activeId = await ensureServerDraft(getValues());
      if (!activeId) {
        setImageError('Complete Step 1 (Title & Summary) before uploading images.');
        return;
      }

      const res = await projectService.uploadProjectImage(activeId, file, (evt) => {
        if (evt.total) {
          setImageProgress(Math.round((evt.loaded / evt.total) * 100));
        }
      });
      setProjectMeta((prev) => ({
        ...prev,
        images: res.data.project.images || [],
      }));
      addToast({ title: 'Image uploaded', message: file.name, variant: 'success' });
    } catch (err) {
      setImageError(err.message || 'Image upload failed.');
    } finally {
      setImageUploading(false);
    }
  };

  const handleRemoveImage = async (imgUrl) => {
    if (!projectId) return;
    const imageId = imgUrl.split('/').pop();
    setImageError('');
    try {
      const res = await projectService.deleteProjectImage(projectId, imageId);
      setProjectMeta((prev) => ({ ...prev, images: res.data.project.images || [] }));
      addToast({ title: 'Image removed', message: 'Image deleted from project.', variant: 'info' });
    } catch (err) {
      setImageError(err.message || 'Could not remove image.');
    }
  };

  const handleFileUpload = async (file) => {
    setFileError('');
    const validationErr = validateProjectDocumentFile(file);
    if (validationErr) {
      setFileError(validationErr);
      return;
    }

    setFileUploading(true);
    setFileProgress(0);
    try {
      const activeId = await ensureServerDraft(getValues());
      if (!activeId) {
        setFileError('Complete Step 1 (Title & Summary) before uploading files.');
        return;
      }

      const res = await projectService.uploadProjectFile(activeId, file, (evt) => {
        if (evt.total) {
          setFileProgress(Math.round((evt.loaded / evt.total) * 100));
        }
      });
      setProjectMeta((prev) => ({
        ...prev,
        files: res.data.project.files || [],
      }));
      addToast({ title: 'File attached', message: file.name, variant: 'success' });
    } catch (err) {
      setFileError(err.message || 'File upload failed.');
    } finally {
      setFileUploading(false);
    }
  };

  const handleRemoveFile = async (fileId) => {
    if (!projectId) return;
    setFileError('');
    try {
      const res = await projectService.deleteProjectFile(projectId, fileId);
      setProjectMeta((prev) => ({ ...prev, files: res.data.project.files || [] }));
      addToast({ title: 'File removed', message: 'Attachment deleted.', variant: 'info' });
    } catch (err) {
      setFileError(err.message || 'Could not remove file.');
    }
  };

  const saveProjectFinal = async (rawValues, publish) => {
    setSubmitError('');
    try {
      const payload = buildPayload(rawValues, !publish);
      let savedProject;
      if (projectId) {
        const res = await projectService.updateProject(projectId, payload);
        savedProject = res.data.project;
      } else {
        const res = await projectService.createProject(payload);
        savedProject = res.data.project;
      }

      try {
        localStorage.removeItem(LOCAL_DRAFT_KEY);
      } catch {
        // Ignore
      }

      addToast({
        title: publish ? 'Project published' : 'Draft saved',
        message: publish
          ? `"${savedProject.title}" is now live.`
          : `"${savedProject.title}" saved to My Projects.`,
        variant: 'success',
      });
      navigate(`/projects/${savedProject.slug || savedProject._id}`);
    } catch (err) {
      setSubmitError(err.message || 'Could not save project. Review the fields and try again.');
    }
  };

  if (loadState === 'loading') {
    return (
      <Card title="Loading project...">
        <SkeletonLoader lines={6} />
      </Card>
    );
  }

  if (loadState === 'error') {
    return (
      <ErrorState
        title="Could not open project editor"
        message={loadError}
        fixHint="Return to My Projects or retry loading."
        onRetry={loadProjectForEdit}
      />
    );
  }

  return (
    <div className="d-flex flex-column gap-4" style={{ maxWidth: 960 }}>
      <Breadcrumbs
        items={[
          { label: 'Home', to: '/' },
          { label: 'My Projects', to: '/projects/mine' },
          { label: isEditRoute ? 'Edit Project' : 'New Project' },
        ]}
      />

      <div className="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-2">
        <div>
          <h1 className="h3 fw-bold mb-1">{isEditRoute ? 'Edit Project' : 'Create a Project'}</h1>
          <p className="mb-0 small" style={{ color: 'var(--dc-text-muted)' }}>
            Share an Idea, In progress build, Abandoned repo, or Completed product.
          </p>
        </div>
        <div className="d-flex align-items-center gap-2">
          {autosaveState === 'saving' && <Badge variant="info">Saving draft...</Badge>}
          {autosaveState === 'saved' && (
            <Badge variant="success" icon="bi-cloud-check">
              Draft saved
            </Badge>
          )}
          {autosaveState === 'error' && <Badge variant="warning">Autosave paused</Badge>}
        </div>
      </div>

      {/* Stepper Navigation */}
      <nav aria-label="Project creation steps">
        <ol className="list-unstyled row g-2 mb-0">
          {WIZARD_STEPS.map((item) => {
            const isActive = step === item.id;
            const isDone = step > item.id;
            return (
              <li key={item.id} className="col-6 col-md-3">
                <button
                  type="button"
                  onClick={() => setStep(item.id)}
                  aria-current={isActive ? 'step' : undefined}
                  className={`dc-btn w-100 justify-content-start ${
                    isActive ? 'dc-btn-primary' : isDone ? 'dc-btn-secondary' : 'dc-btn-outline'
                  }`}
                >
                  <i className={`bi ${item.icon}`} aria-hidden="true" />
                  <span>
                    {item.id + 1}. {item.label}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {submitError && (
        <ErrorState
          title="Could not save project"
          message={submitError}
          fixHint="Check highlighted fields across the steps and try again."
        />
      )}

      <form onSubmit={handleSubmit((vals) => saveProjectFinal(vals, true))} noValidate>
        {/* Step 1: Basics */}
        {step === 0 && (
          <Card title="Step 1: Project Basics" subtitle="Give your project a clear title, summary, and lifecycle status.">
            <FormField
              label="Project title"
              required
              placeholder="e.g., Realtime Code Review Whiteboard"
              error={errors.title?.message}
              {...register('title')}
            />

            <FormField
              label="Short summary"
              as="textarea"
              rows={2}
              required
              placeholder="Summarize what this project does in 1–2 sentences..."
              helperText="Shown on project cards and search results (5–300 characters)."
              error={errors.summary?.message}
              {...register('summary')}
            />

            <div className="row">
              <div className="col-12 col-md-6">
                <FormField
                  label="Category"
                  as="select"
                  required
                  error={errors.category?.message}
                  {...register('category')}
                >
                  {PROJECT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </FormField>
              </div>
              <div className="col-12 col-md-6">
                <FormField
                  label="Current status"
                  as="select"
                  required
                  error={errors.status?.message}
                  {...register('status')}
                >
                  {PROJECT_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </FormField>
              </div>
            </div>
          </Card>
        )}

        {/* Step 2: Details */}
        {step === 1 && (
          <Card
            title="Step 2: Details & Stack"
            subtitle="Write your README/pitch in Markdown and tag your technologies."
            headerAction={
              <Button
                variant={coachOpen ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setCoachOpen((prev) => !prev)}
                aria-expanded={coachOpen}
                leftIcon={<i className="bi bi-stars" />}
              >
                AI Coach
              </Button>
            }
          >
            {coachOpen && (
              <AICoachPanel
                status={values.status}
                category={values.category}
                techStack={values.techStack || []}
                isForSale={Boolean(values.isForSale)}
                onClose={() => setCoachOpen(false)}
                onAcceptField={(field, value) => {
                  setValue(field, value, { shouldDirty: true, shouldValidate: true });
                }}
              />
            )}

            <div className="d-flex gap-2 mb-2" role="tablist" aria-label="Markdown editor mode">
              <Button
                size="sm"
                variant={detailsTab === 'write' ? 'primary' : 'outline'}
                onClick={() => setDetailsTab('write')}
              >
                Write Markdown
              </Button>
              <Button
                size="sm"
                variant={detailsTab === 'preview' ? 'primary' : 'outline'}
                onClick={() => setDetailsTab('preview')}
              >
                Live Preview
              </Button>
            </div>

            {detailsTab === 'write' ? (
              <FormField
                label="Description (Markdown supported)"
                as="textarea"
                rows={8}
                placeholder={'## What we built\nExplain architecture, what works, and what help is needed...'}
                helperText="Supports headings, code blocks, lists, and links."
                error={errors.description?.message}
                {...register('description')}
              />
            ) : (
              <div
                className="p-3 rounded border mb-3"
                style={{
                  minHeight: 210,
                  borderColor: 'var(--dc-border)',
                  backgroundColor: 'var(--dc-bg-subtle)',
                }}
              >
                <MarkdownPreview content={values.description} />
              </div>
            )}

            <ChipListInput
              label="Tech Stack"
              placeholder="e.g., React, Express, MongoDB"
              helperText="Up to 20 technologies."
              items={values.techStack || []}
              maxItems={20}
              suggestions={TECH_SUGGESTIONS}
              onChange={(next) => setValue('techStack', next, { shouldDirty: true })}
            />

            <ChipListInput
              label="Tags"
              placeholder="e.g., university, cli, starter-kit"
              helperText="Up to 15 searchable keywords."
              items={values.tags || []}
              maxItems={15}
              suggestions={TAG_SUGGESTIONS}
              onChange={(next) => setValue('tags', next, { shouldDirty: true })}
            />

            <FormField
              label="Repository URL (optional)"
              type="url"
              placeholder="https://github.com/username/repo"
              leftIcon={<i className="bi bi-github" />}
              error={errors.repoUrl?.message}
              {...register('repoUrl')}
            />
          </Card>
        )}

        {/* Step 3: Media & Files */}
        {step === 2 && (
          <Card
            title="Step 3: Media & Files"
            subtitle="Upload screenshots and private source/documentation attachments."
          >
            {!projectId && (
              <div className="mb-3">
                <ErrorState
                  title="Basic title and summary needed first"
                  message="Enter a title (min 3 chars) and summary (min 5 chars) in Step 1 to attach files."
                  fixHint="Uploads automatically attach to your saved project draft."
                />
              </div>
            )}

            <div className="mb-4">
              <FileDropzone
                label="Project Images (public gallery)"
                limitsText="JPG, PNG, or WebP · Max 1 MB per image (up to 10 images)"
                accept="image/jpeg,image/png,image/webp"
                isUploading={imageUploading}
                progress={imageProgress}
                error={imageError}
                disabled={projectMeta.images.length >= 10}
                onFileSelected={handleImageUpload}
              />

              {projectMeta.images.length > 0 && (
                <div className="row g-3 mt-2">
                  {projectMeta.images.map((imgUrl) => (
                    <div key={imgUrl} className="col-6 col-sm-4 col-md-3">
                      <div className="dc-card p-2">
                        <img
                          src={fileUrl(imgUrl)}
                          alt="Project preview"
                          className="w-100 rounded mb-2"
                          style={{ height: 110, objectFit: 'cover' }}
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-100"
                          onClick={() => handleRemoveImage(imgUrl)}
                          leftIcon={<i className="bi bi-trash" />}
                        >
                          Remove
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-3" style={{ borderTop: '1px solid var(--dc-border-subtle)' }}>
              <FileDropzone
                label="Project Files (private — owner & buyers only)"
                limitsText="ZIP, PDF, Markdown (.md), or Text (.txt) · Max 10 MB per file (up to 10 files)"
                accept=".zip,.pdf,.md,.txt"
                isUploading={fileUploading}
                progress={fileProgress}
                error={fileError}
                disabled={projectMeta.files.length >= 10}
                onFileSelected={handleFileUpload}
              />

              {projectMeta.files.length > 0 && (
                <ul className="list-unstyled d-flex flex-column gap-2 mt-3 mb-0">
                  {projectMeta.files.map((file) => (
                    <li
                      key={file.fileId || file.name}
                      className="p-2 px-3 rounded border d-flex align-items-center justify-content-between gap-2 flex-wrap"
                      style={{ borderColor: 'var(--dc-border-subtle)' }}
                    >
                      <div className="d-flex align-items-center gap-2 min-w-0">
                        <i className="bi bi-file-earmark-code" aria-hidden="true" />
                        <span className="fw-medium text-truncate">{file.name}</span>
                        <span className="dc-mono small" style={{ color: 'var(--dc-text-muted)' }}>
                          ({formatBytes(file.size)})
                        </span>
                      </div>
                      {file.fileId && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemoveFile(file.fileId)}
                          style={{ color: 'var(--dc-danger-text)' }}
                          leftIcon={<i className="bi bi-trash" />}
                        >
                          Remove
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        )}

        {/* Step 4: Sale & Collaboration */}
        {step === 3 && (
          <Card
            title="Step 4: Collaboration & Marketplace"
            subtitle="Choose whether teammates can join or buyers can purchase your code."
          >
            <div className="mb-3">
              <label
                htmlFor="proj-open-collab"
                className="d-inline-flex align-items-center gap-2 fw-medium"
                style={{ minHeight: 44, cursor: 'pointer' }}
              >
                <input
                  id="proj-open-collab"
                  type="checkbox"
                  className="form-check-input mt-0"
                  style={{ width: 18, height: 18 }}
                  {...register('isOpenToCollab')}
                />
                <span>Open to collaborators</span>
              </label>
              <div className="small" style={{ color: 'var(--dc-text-muted)' }}>
                Allow developers to see that you are looking for teammates.
              </div>
            </div>

            <div className="mb-3">
              <label
                htmlFor="proj-for-sale"
                className="d-inline-flex align-items-center gap-2 fw-medium"
                style={{ minHeight: 44, cursor: 'pointer' }}
              >
                <input
                  id="proj-for-sale"
                  type="checkbox"
                  className="form-check-input mt-0"
                  style={{ width: 18, height: 18 }}
                  {...register('isForSale')}
                />
                <span>List this project for sale</span>
              </label>
            </div>

            {values.isForSale && (
              <div style={{ maxWidth: 260 }}>
                <FormField
                  label="Price (USD)"
                  type="number"
                  min={1}
                  step="1"
                  required
                  placeholder="49"
                  leftIcon={<i className="bi bi-currency-dollar" />}
                  error={errors.price?.message}
                  {...register('price')}
                />
              </div>
            )}
          </Card>
        )}

        {/* Wizard Footer Controls */}
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-4">
          <div className="d-flex gap-2">
            <Button
              variant="outline"
              disabled={step === 0 || isSubmitting}
              onClick={() => setStep((prev) => Math.max(0, prev - 1))}
              leftIcon={<i className="bi bi-arrow-left" />}
            >
              Previous
            </Button>
            <Link to="/projects/mine" className="dc-btn dc-btn-ghost">
              Cancel
            </Link>
          </div>

          <div className="d-flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmitting}
              onClick={handleSubmit((vals) => saveProjectFinal(vals, false))}
            >
              Save as Draft
            </Button>

            {step < WIZARD_STEPS.length - 1 ? (
              <Button
                type="button"
                variant="primary"
                onClick={handleNextStep}
                rightIcon={<i className="bi bi-arrow-right" />}
              >
                Next step
              </Button>
            ) : (
              <Button type="submit" variant="primary" isLoading={isSubmitting}>
                {isSubmitting ? 'Publishing...' : 'Publish Project'}
              </Button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
