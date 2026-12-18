import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTheme } from '../hooks/useTheme.js';
import { useToast } from '../hooks/useToast.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { Breadcrumbs } from '../components/ui/Breadcrumbs.jsx';
import { Card } from '../components/ui/Card.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Avatar } from '../components/ui/Avatar.jsx';
import { ProjectCard } from '../components/ui/ProjectCard.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { SkeletonLoader } from '../components/ui/SkeletonLoader.jsx';
import { ConfirmModal } from '../components/ui/ConfirmModal.jsx';
import { FormField } from '../components/ui/FormField.jsx';
import { Pagination } from '../components/ui/Pagination.jsx';

const PROJECT_STATUSES = ['Idea', 'In progress', 'Abandoned', 'Completed'];

const demoFormSchema = z.object({
  title: z.string().min(3, 'Project title must be at least 3 characters.'),
  status: z.enum(['Idea', 'In progress', 'Abandoned', 'Completed']),
  summary: z.string().min(10, 'Add at least 10 characters describing the project.'),
});

const SAMPLE_CARDS = [
  {
    title: 'AI Commit Message Assistant',
    summary: 'Concept for summarizing staged git diffs into clean conventional commits.',
    status: 'Idea',
    tags: ['Gemini API', 'CLI', 'Node.js'],
    author: { name: 'Sara Ahmed' },
    priceLabel: 'Open to collab',
    collaboratorsCount: 1,
  },
  {
    title: 'Peer Code Review Board',
    summary: 'Real-time annotation board for university project teams with live cursors.',
    status: 'In progress',
    tags: ['React 18', 'Socket.io', 'MongoDB'],
    author: { name: 'Omar Farooq' },
    priceLabel: '2 open roles',
    collaboratorsCount: 3,
  },
  {
    title: 'Legacy Webpack Visualizer',
    summary: 'Paused experiment parsing bundle stats; available for anyone to adopt or fork.',
    status: 'Abandoned',
    tags: ['D3.js', 'AST', 'Vite'],
    author: { name: 'Zainab Ali' },
    priceLabel: '$45 buyout',
    collaboratorsCount: 2,
  },
  {
    title: 'Campus Event Scheduler',
    summary: 'Shipped full-stack calendar with ICS export and Bootstrap 5 responsive UI.',
    status: 'Completed',
    tags: ['Express', 'Bootstrap 5', 'Zod'],
    author: { name: 'Hamza Raza' },
    priceLabel: '$120 license',
    collaboratorsCount: 4,
  },
];

const TOKEN_SWATCHES = [
  { label: 'Background', varName: '--dc-bg' },
  { label: 'Surface', varName: '--dc-surface' },
  { label: 'Primary', varName: '--dc-primary-bg' },
  { label: 'Success', varName: '--dc-success' },
  { label: 'Warning', varName: '--dc-warning' },
  { label: 'Danger', varName: '--dc-danger' },
  { label: 'Info', varName: '--dc-info' },
];

export function StyleguidePage() {
  useDocumentTitle('Styleguide');
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { addToast } = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [page, setPage] = useState(3);
  const [loadingBtn, setLoadingBtn] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(demoFormSchema),
    mode: 'onTouched',
    defaultValues: {
      title: '',
      status: 'Idea',
      summary: '',
    },
  });

  const onDemoSubmit = (values) => {
    addToast({
      title: 'Form validated',
      message: `"${values.title}" (${values.status}) passed Zod validation.`,
      variant: 'success',
    });
    reset();
  };

  return (
    <div className="d-flex flex-column gap-4">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Styleguide' }]} />

      {/* Header + Theme Switcher */}
      <Card>
        <div className="d-flex flex-column flex-lg-row align-items-lg-center justify-content-between gap-3">
          <div>
            <h1 className="h3 fw-bold mb-1">Dev-Collab Design System</h1>
            <p className="mb-0" style={{ color: 'var(--dc-text-muted)' }}>
              WCAG AA light &amp; dark tokens, 8px spacing grid, Inter + JetBrains Mono, and all
              reusable UI states.
            </p>
          </div>
          <div className="d-flex flex-wrap align-items-center gap-2" role="group" aria-label="Theme mode">
            <Button
              variant={theme === 'light' ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setTheme('light')}
              leftIcon={<i className="bi bi-sun" />}
            >
              Light
            </Button>
            <Button
              variant={theme === 'dark' ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setTheme('dark')}
              leftIcon={<i className="bi bi-moon-stars" />}
            >
              Dark
            </Button>
            <Button
              variant={theme === 'system' ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setTheme('system')}
              leftIcon={<i className="bi bi-laptop" />}
            >
              System ({resolvedTheme})
            </Button>
          </div>
        </div>
      </Card>

      {/* Tokens: Colors, Typography, 8px Spacing */}
      <Card title="Tokens: Colors, Typography & 8px Spacing" subtitle="Active theme tokens update live">
        <div className="row g-3 mb-4">
          {TOKEN_SWATCHES.map((swatch) => (
            <div key={swatch.varName} className="col-6 col-sm-4 col-lg-3">
              <div className="p-2 rounded border" style={{ borderColor: 'var(--dc-border-subtle)' }}>
                <div
                  className="rounded mb-2"
                  style={{
                    height: 40,
                    backgroundColor: `var(${swatch.varName})`,
                    border: '1px solid var(--dc-border)',
                  }}
                />
                <div className="small fw-semibold">{swatch.label}</div>
                <div className="dc-mono small" style={{ color: 'var(--dc-text-muted)' }}>
                  {swatch.varName}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="row g-3">
          <div className="col-12 col-md-6">
            <h3 className="h6 fw-semibold">Typography</h3>
            <p className="mb-1">Inter UI body text — clear hierarchy &amp; 1.5 line height.</p>
            <p className="dc-mono small mb-0" style={{ color: 'var(--dc-text-muted)' }}>
              JetBrains Mono — GET /api/health · 200 OK · 8px grid
            </p>
          </div>
          <div className="col-12 col-md-6">
            <h3 className="h6 fw-semibold">8px Spacing Scale</h3>
            <div className="d-flex flex-wrap align-items-end gap-2">
              {[8, 16, 24, 32, 48].map((px) => (
                <div key={px} className="text-center">
                  <div
                    className="rounded-1 mx-auto mb-1"
                    style={{
                      width: px,
                      height: px,
                      backgroundColor: 'var(--dc-primary-soft)',
                      border: '1px solid var(--dc-primary)',
                    }}
                  />
                  <span className="dc-mono small">{px}px</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Card>

      {/* Buttons */}
      <Card title="Buttons" subtitle="Variants, sizes, loading, disabled, and >= 44px touch targets">
        <div className="d-flex flex-wrap gap-2 mb-3">
          <Button variant="primary">Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button variant="primary" disabled>
            Disabled
          </Button>
          <Button
            variant="primary"
            isLoading={loadingBtn}
            onClick={() => {
              setLoadingBtn(true);
              setTimeout(() => setLoadingBtn(false), 1200);
            }}
          >
            {loadingBtn ? 'Saving...' : 'Trigger Loading'}
          </Button>
        </div>
        <div className="d-flex flex-wrap align-items-center gap-2">
          <Button size="sm" leftIcon={<i className="bi bi-plus-lg" />}>
            Small (44px min-height)
          </Button>
          <Button size="md" rightIcon={<i className="bi bi-arrow-right" />}>
            Medium
          </Button>
          <Button size="lg">Large</Button>
        </div>
      </Card>

      {/* Badges & Avatars */}
      <div className="row g-3">
        <div className="col-12 col-lg-6">
          <Card title="Badges" subtitle="Project statuses (Idea, In progress, Abandoned, Completed) & semantic variants">
            <div className="d-flex flex-wrap gap-2 mb-3">
              {PROJECT_STATUSES.map((status) => (
                <Badge key={status} status={status}>
                  {status}
                </Badge>
              ))}
            </div>
            <div className="d-flex flex-wrap gap-2">
              <Badge variant="neutral">Neutral</Badge>
              <Badge variant="primary">Primary</Badge>
              <Badge variant="success">Success</Badge>
              <Badge variant="warning">Warning</Badge>
              <Badge variant="danger">Danger</Badge>
              <Badge variant="info">Info</Badge>
            </div>
          </Card>
        </div>

        <div className="col-12 col-lg-6">
          <Card title="Avatars" subtitle="Sizes, initials fallback, and online status indicators">
            <div className="d-flex flex-wrap align-items-center gap-3">
              <Avatar name="Amina Tariq" size="sm" statusDot="online" />
              <Avatar name="Bilal Khan" size="md" statusDot="online" />
              <Avatar name="Sara Ahmed" size="lg" statusDot="offline" />
              <Avatar name="Broken Image" src="https://invalid.example.test/404.png" size="md" />
            </div>
          </Card>
        </div>
      </div>

      {/* ProjectCard Showcase */}
      <Card title="ProjectCard" subtitle="All four project statuses in responsive grid">
        <div className="row g-3">
          {SAMPLE_CARDS.map((card) => (
            <div key={card.title} className="col-12 col-md-6">
              <ProjectCard
                {...card}
                onAction={() =>
                  addToast({
                    title: card.title,
                    message: `Status: ${card.status}`,
                    variant: 'info',
                  })
                }
              />
            </div>
          ))}
        </div>
      </Card>

      {/* FormField with React Hook Form + Zod */}
      <Card title="FormField (React Hook Form + Zod)" subtitle="Inline validation, helper text, and accessible errors">
        <form onSubmit={handleSubmit(onDemoSubmit)} noValidate>
          <div className="row">
            <div className="col-12 col-md-6">
              <FormField
                label="Project Title"
                required
                placeholder="e.g., Distributed Cache Inspector"
                helperText="Use a concise, recognizable name (min 3 characters)."
                leftIcon={<i className="bi bi-folder2" />}
                error={errors.title?.message}
                {...register('title')}
              />
            </div>
            <div className="col-12 col-md-6">
              <FormField
                label="Project Status"
                as="select"
                required
                helperText="Select the current lifecycle stage."
                error={errors.status?.message}
                {...register('status')}
              >
                {PROJECT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </FormField>
            </div>
          </div>

          <FormField
            label="Summary"
            as="textarea"
            rows={3}
            required
            placeholder="Describe what works, what broke, or what kind of collaborator you need..."
            error={errors.summary?.message}
            {...register('summary')}
          />

          <div className="d-flex flex-wrap gap-2">
            <Button type="submit" variant="primary">
              Validate &amp; Submit
            </Button>
            <Button type="button" variant="secondary" onClick={() => reset()}>
              Reset
            </Button>
          </div>
        </form>
      </Card>

      {/* System Status: SkeletonLoader, EmptyState, ErrorState */}
      <div className="row g-3">
        <div className="col-12 col-lg-4">
          <Card title="SkeletonLoader" subtitle="Loading placeholders">
            <div className="d-flex flex-column gap-3">
              <SkeletonLoader variant="avatar" />
              <SkeletonLoader variant="project-card" />
            </div>
          </Card>
        </div>
        <div className="col-12 col-lg-4">
          <EmptyState
            icon="bi-folder-plus"
            title="No projects match"
            description="Try clearing your filters or share an Idea to start collaborating."
            actionLabel="Create project"
            onAction={() =>
              addToast({
                title: 'Action triggered',
                message: 'EmptyState CTA clicked.',
                variant: 'info',
              })
            }
          />
        </div>
        <div className="col-12 col-lg-4">
          <ErrorState
            title="Failed to load feed"
            message="The server returned an unexpected response."
            fixHint="Click Retry or verify the backend is running."
            onRetry={() =>
              addToast({
                title: 'Retrying...',
                message: 'ErrorState retry callback triggered.',
                variant: 'warning',
              })
            }
          />
        </div>
      </div>

      {/* Overlays, Feedback & Navigation: ConfirmModal, Toasts, Pagination */}
      <div className="row g-3">
        <div className="col-12 col-lg-6">
          <Card title="ConfirmModal & Toast System" subtitle="User control before destructive actions & live feedback">
            <div className="d-flex flex-wrap gap-2">
              <Button variant="danger" onClick={() => setModalOpen(true)}>
                Open Confirm Modal
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  addToast({
                    title: 'Saved',
                    message: 'Changes persisted successfully.',
                    variant: 'success',
                  })
                }
              >
                Success Toast
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  addToast({
                    title: 'Heads up',
                    message: 'This is a warning notification.',
                    variant: 'warning',
                  })
                }
              >
                Warning Toast
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  addToast({
                    title: 'Request failed',
                    message: 'Could not reach endpoint.',
                    variant: 'error',
                  })
                }
              >
                Error Toast
              </Button>
            </div>
          </Card>
        </div>

        <div className="col-12 col-lg-6">
          <Card title="Pagination" subtitle={`Currently viewing page ${page} of 12`}>
            <Pagination page={page} totalPages={12} onPageChange={setPage} />
          </Card>
        </div>
      </div>

      <ConfirmModal
        show={modalOpen}
        title="Archive this project?"
        message="This moves the project to Abandoned status. You can restore it anytime later."
        confirmLabel="Yes, archive"
        cancelLabel="Cancel"
        variant="danger"
        onCancel={() => setModalOpen(false)}
        onConfirm={() => {
          setModalOpen(false);
          addToast({
            title: 'Confirmed',
            message: 'ConfirmModal action confirmed.',
            variant: 'success',
          });
        }}
      />
    </div>
  );
}
