import { useState } from 'react';
import { aiService } from '../../services/aiService.js';
import { projectService } from '../../services/projectService.js';
import { useToast } from '../../hooks/useToast.js';
import { Card } from '../ui/Card.jsx';
import { Badge } from '../ui/Badge.jsx';
import { Button } from '../ui/Button.jsx';
import { SkeletonLoader } from '../ui/SkeletonLoader.jsx';
import { EmptyState } from '../ui/EmptyState.jsx';
import { ErrorState } from '../ui/ErrorState.jsx';
import { ConfirmModal } from '../ui/ConfirmModal.jsx';
import { FormField } from '../ui/FormField.jsx';

const ELIGIBLE_STATUSES = new Set(['idea', 'in-progress', 'abandoned']);

function CollapsibleBlock({ title, icon, items = [], badgeVariant = 'neutral', defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  if (!items || items.length === 0) return null;

  return (
    <div className="rounded border" style={{ borderColor: 'var(--dc-border-subtle)' }}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="w-100 border-0 bg-transparent px-3 py-2 d-flex align-items-center justify-content-between gap-2 text-start"
        style={{ minHeight: 44, color: 'var(--dc-text)' }}
      >
        <span className="d-flex align-items-center gap-2 fw-semibold small">
          <i className={`bi ${icon}`} aria-hidden="true" />
          <span>{title}</span>
          <Badge variant={badgeVariant}>{items.length}</Badge>
        </span>
        <i className={`bi ${open ? 'bi-chevron-up' : 'bi-chevron-down'}`} aria-hidden="true" />
      </button>

      {open && (
        <ul
          className="mb-0 px-4 pb-3 pt-1 small d-flex flex-column gap-1"
          style={{ color: 'var(--dc-text-muted)' }}
        >
          {items.map((item, idx) => (
            <li key={`${title}-${idx}`}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Displays and manages the AI Revival Plan on ProjectDetailsPage.
 * - Owners can generate, toggle public/private, check off/edit/reorder/delete steps, regenerate, or delete the plan.
 * - Non-owners see a read-only view only when revivalPlan.isPublic is true.
 */
export function RevivalPlanSection({ project, isOwner, onProjectUpdated }) {
  const { addToast } = useToast();
  const plan = project?.revivalPlan || null;
  const isEligible = ELIGIBLE_STATUSES.has(project?.status);

  const [genStatus, setGenStatus] = useState('idle'); // 'idle' | 'loading' | 'error'
  const [genError, setGenError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyKey, setBusyKey] = useState('');
  const [liveMessage, setLiveMessage] = useState('');

  // Inline step edit state
  const [editingStepId, setEditingStepId] = useState(null);
  const [editDraft, setEditDraft] = useState({ title: '', description: '', effortHours: 1 });
  const [editError, setEditError] = useState('');

  // Confirmation modals
  const [regenConfirmOpen, setRegenConfirmOpen] = useState(false);
  const [deletePlanConfirmOpen, setDeletePlanConfirmOpen] = useState(false);

  // Non-owners: hide completely unless a public revival plan exists
  if (!isOwner && (!plan || !plan.isPublic)) {
    return null;
  }

  // Owner with completed project and no existing plan: do not offer generation
  if (isOwner && !plan && !isEligible) {
    return null;
  }

  const handleGenerate = async () => {
    setRegenConfirmOpen(false);
    setGenStatus('loading');
    setGenError('');
    setActionError('');
    setLiveMessage('Generating AI revival plan...');

    try {
      const res = await aiService.generateRevivalPlan(project._id);
      onProjectUpdated(res.data.project);
      setGenStatus('idle');
      setLiveMessage('AI revival plan generated.');
      addToast({
        title: 'Revival plan ready',
        message: 'Review the AI-generated steps and adjust them as needed.',
        variant: 'success',
      });
    } catch (err) {
      setGenStatus('error');
      setGenError(err.message || 'Could not generate a revival plan right now.');
      setLiveMessage('Failed to generate revival plan.');
    }
  };

  const applyPatch = async (payload, key, announcement) => {
    setBusyKey(key);
    setActionError('');
    try {
      const res = await projectService.updateRevivalPlan(project._id, payload);
      onProjectUpdated(res.data.project);
      if (announcement) setLiveMessage(announcement);
      return true;
    } catch (err) {
      setActionError(err.message || 'Could not update revival plan.');
      return false;
    } finally {
      setBusyKey('');
    }
  };

  const handleTogglePublic = async () => {
    const nextPublic = !plan.isPublic;
    const ok = await applyPatch(
      { isPublic: nextPublic },
      'visibility',
      `Revival plan set to ${nextPublic ? 'public' : 'private'}.`
    );
    if (ok) {
      addToast({
        title: nextPublic ? 'Plan is now public' : 'Plan is now private',
        message: nextPublic
          ? 'Everyone viewing this project can read your revival plan.'
          : 'Only you can view your revival plan.',
        variant: 'info',
      });
    }
  };

  const handleToggleStep = async (step) => {
    await applyPatch(
      { stepPatch: { id: step.id, isDone: !step.isDone } },
      `toggle-${step.id}`,
      `${step.title} marked ${!step.isDone ? 'done' : 'not done'}.`
    );
  };

  const startEditingStep = (step) => {
    setEditingStepId(step.id);
    setEditError('');
    setEditDraft({
      title: step.title,
      description: step.description,
      effortHours: step.effortHours,
    });
  };

  const handleSaveStepEdit = async (stepId) => {
    const title = editDraft.title.trim();
    const description = editDraft.description.trim();
    const effortHours = Number(editDraft.effortHours);

    if (title.length < 3 || title.length > 120) {
      setEditError('Step title must be between 3 and 120 characters.');
      return;
    }
    if (description.length < 5 || description.length > 500) {
      setEditError('Step description must be between 5 and 500 characters.');
      return;
    }
    if (Number.isNaN(effortHours) || effortHours < 0.5 || effortHours > 200) {
      setEditError('Effort hours must be between 0.5 and 200.');
      return;
    }

    const ok = await applyPatch(
      { stepPatch: { id: stepId, title, description, effortHours } },
      `save-${stepId}`,
      'Step updated.'
    );
    if (ok) {
      setEditingStepId(null);
      addToast({ title: 'Step updated', message: title, variant: 'success' });
    }
  };

  const handleDeleteStep = async (stepId) => {
    const ok = await applyPatch(
      { deleteStepId: stepId },
      `delete-${stepId}`,
      'Step removed from revival plan.'
    );
    if (ok) {
      if (editingStepId === stepId) setEditingStepId(null);
      addToast({ title: 'Step removed', message: 'Updated revival plan checklist.', variant: 'info' });
    }
  };

  const handleMoveStep = async (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= plan.steps.length) return;

    const reordered = [...plan.steps];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    await applyPatch(
      { reorderStepIds: reordered.map((s) => s.id) },
      `move-${moved.id}`,
      `Moved "${moved.title}" to position ${targetIndex + 1}.`
    );
  };

  const handleDeletePlan = async () => {
    setBusyKey('delete-plan');
    setActionError('');
    try {
      const res = await projectService.deleteRevivalPlan(project._id);
      onProjectUpdated(res.data.project);
      setDeletePlanConfirmOpen(false);
      setLiveMessage('Revival plan deleted.');
      addToast({
        title: 'Revival plan deleted',
        message: 'You can generate a new plan anytime.',
        variant: 'info',
      });
    } catch (err) {
      setActionError(err.message || 'Could not delete revival plan.');
    } finally {
      setBusyKey('');
    }
  };

  const steps = plan?.steps || [];
  const totalSteps = steps.length;
  const doneCount = steps.filter((s) => s.isDone).length;
  const remainingHours = Math.round(
    steps.reduce((acc, s) => acc + (s.isDone ? 0 : Number(s.effortHours) || 0), 0) * 10
  ) / 10;
  const progressPercent = totalSteps > 0 ? Math.round((doneCount / totalSteps) * 100) : 0;

  return (
    <Card
      title="Revival Plan"
      subtitle="AI-generated plan, review before relying on it"
      headerAction={
        plan && (
          <div className="d-flex flex-wrap align-items-center gap-2">
            <Badge variant="info" icon="bi-stars">
              AI-generated
            </Badge>
            {isOwner && (
              <>
                {isEligible && (
                  <Button
                    variant="outline"
                    size="sm"
                    isLoading={genStatus === 'loading'}
                    onClick={() => setRegenConfirmOpen(true)}
                    leftIcon={<i className="bi bi-arrow-clockwise" />}
                  >
                    Regenerate
                  </Button>
                )}
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => setDeletePlanConfirmOpen(true)}
                  leftIcon={<i className="bi bi-trash" />}
                >
                  Delete plan
                </Button>
              </>
            )}
          </div>
        )
      }
    >
      <div aria-live="polite" className="visually-hidden">
        {liveMessage}
      </div>

      {/* Loading skeleton */}
      {genStatus === 'loading' && (
        <div aria-busy="true">
          <SkeletonLoader lines={6} />
        </div>
      )}

      {/* Error generating */}
      {genStatus === 'error' && (
        <div className="mb-3">
          <ErrorState
            title="Could not generate revival plan"
            message={genError}
            fixHint="Try again or continue managing your project manually."
            onRetry={handleGenerate}
            retryLabel="Retry"
          />
        </div>
      )}

      {/* Owner empty state */}
      {isOwner && !plan && genStatus !== 'loading' && (
        <EmptyState
          icon="bi-map"
          title="Turn this project into an actionable roadmap"
          description="Generate an AI revival plan with what is done, what is missing, effort estimates, and ordered next steps."
          actionLabel="Generate revival plan"
          onAction={handleGenerate}
        />
      )}

      {/* Plan view */}
      {plan && genStatus !== 'loading' && (
        <div className="d-flex flex-column gap-4">
          {actionError && (
            <ErrorState title="Update failed" message={actionError} fixHint="" />
          )}

          {/* Visibility control for owner */}
          {isOwner && (
            <div
              className="p-3 rounded border d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-2"
              style={{ borderColor: 'var(--dc-border-subtle)', backgroundColor: 'var(--dc-bg-subtle)' }}
            >
              <div>
                <div className="fw-semibold small">
                  Visibility: {plan.isPublic ? 'Public' : 'Private'}
                </div>
                <div className="small" style={{ color: 'var(--dc-text-muted)' }}>
                  Public plans are visible to everyone viewing this project.
                </div>
              </div>
              <Button
                variant={plan.isPublic ? 'primary' : 'outline'}
                size="sm"
                isLoading={busyKey === 'visibility'}
                onClick={handleTogglePublic}
                leftIcon={<i className={`bi ${plan.isPublic ? 'bi-globe2' : 'bi-lock'}`} />}
              >
                {plan.isPublic ? 'Public (Switch to Private)' : 'Private (Switch to Public)'}
              </Button>
            </div>
          )}

          {/* Summary */}
          <div>
            <p className="mb-0">{plan.summary}</p>
          </div>

          {/* Assessment: What's done & What's missing */}
          <div className="row g-3">
            <div className="col-12 col-md-6">
              <div
                className="p-3 rounded border h-100"
                style={{ borderColor: 'var(--dc-border-subtle)' }}
              >
                <h3 className="h6 fw-semibold mb-2 d-flex align-items-center gap-2">
                  <i className="bi bi-check-circle" style={{ color: 'var(--dc-success)' }} aria-hidden="true" />
                  <span>What&apos;s done</span>
                </h3>
                {plan.assessment?.done?.length > 0 ? (
                  <ul className="small mb-0 ps-3 d-flex flex-column gap-1">
                    {plan.assessment.done.map((item, idx) => (
                      <li key={`done-${idx}`}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="small mb-0" style={{ color: 'var(--dc-text-muted)' }}>
                    No completed milestones noted yet.
                  </p>
                )}
              </div>
            </div>

            <div className="col-12 col-md-6">
              <div
                className="p-3 rounded border h-100"
                style={{ borderColor: 'var(--dc-border-subtle)' }}
              >
                <h3 className="h6 fw-semibold mb-2 d-flex align-items-center gap-2">
                  <i className="bi bi-exclamation-circle" style={{ color: 'var(--dc-warning)' }} aria-hidden="true" />
                  <span>What&apos;s missing</span>
                </h3>
                {plan.assessment?.missing?.length > 0 ? (
                  <ul className="small mb-0 ps-3 d-flex flex-column gap-1">
                    {plan.assessment.missing.map((item, idx) => (
                      <li key={`missing-${idx}`}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="small mb-0" style={{ color: 'var(--dc-text-muted)' }}>
                    No missing pieces listed.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Progress Bar */}
          <div>
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 small mb-2">
              <span className="fw-semibold">
                {doneCount} of {totalSteps} {totalSteps === 1 ? 'step' : 'steps'} done, about{' '}
                {remainingHours} {remainingHours === 1 ? 'hour' : 'hours'} left
              </span>
              <span className="dc-mono fw-semibold">{progressPercent}%</span>
            </div>
            <div
              role="progressbar"
              aria-label="Revival plan progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progressPercent}
              className="rounded-pill overflow-hidden"
              style={{ height: 10, backgroundColor: 'var(--dc-neutral-soft)' }}
            >
              <div
                style={{
                  width: `${progressPercent}%`,
                  height: '100%',
                  backgroundColor:
                    progressPercent === 100 ? 'var(--dc-success)' : 'var(--dc-primary-bg)',
                  transition: 'width 200ms ease',
                }}
              />
            </div>
          </div>

          {/* Ordered Checklist of Steps */}
          <div>
            <h3 className="h6 fw-semibold mb-3">Actionable Steps</h3>
            <ol className="list-unstyled d-flex flex-column gap-3 mb-0">
              {steps.map((step, index) => {
                const isEditing = editingStepId === step.id;
                const checkboxId = `revival-step-${step.id}`;

                return (
                  <li
                    key={step.id}
                    className="p-3 rounded border"
                    style={{
                      borderColor: step.isDone ? 'var(--dc-success)' : 'var(--dc-border-subtle)',
                      backgroundColor: step.isDone ? 'var(--dc-bg-subtle)' : 'var(--dc-surface)',
                    }}
                  >
                    {isEditing ? (
                      <div>
                        {editError && (
                          <div role="alert" className="small mb-2" style={{ color: 'var(--dc-danger-text)' }}>
                            {editError}
                          </div>
                        )}
                        <FormField
                          label="Step title"
                          value={editDraft.title}
                          onChange={(e) =>
                            setEditDraft((prev) => ({ ...prev, title: e.target.value }))
                          }
                          required
                        />
                        <FormField
                          label="Description"
                          as="textarea"
                          rows={2}
                          value={editDraft.description}
                          onChange={(e) =>
                            setEditDraft((prev) => ({ ...prev, description: e.target.value }))
                          }
                          required
                        />
                        <div style={{ maxWidth: 200 }}>
                          <FormField
                            label="Effort (hours)"
                            type="number"
                            min={0.5}
                            max={200}
                            step="0.5"
                            value={editDraft.effortHours}
                            onChange={(e) =>
                              setEditDraft((prev) => ({ ...prev, effortHours: e.target.value }))
                            }
                            required
                          />
                        </div>
                        <div className="d-flex gap-2 flex-wrap">
                          <Button
                            size="sm"
                            variant="primary"
                            isLoading={busyKey === `save-${step.id}`}
                            onClick={() => handleSaveStepEdit(step.id)}
                          >
                            Save step
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setEditingStepId(null)}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="d-flex flex-column flex-md-row align-items-md-start justify-content-between gap-3">
                        <div className="d-flex align-items-start gap-3 min-w-0 flex-grow-1">
                          {isOwner ? (
                            <input
                              id={checkboxId}
                              type="checkbox"
                              className="form-check-input mt-1 flex-shrink-0"
                              style={{ width: 20, height: 20, cursor: 'pointer' }}
                              checked={Boolean(step.isDone)}
                              disabled={busyKey === `toggle-${step.id}`}
                              onChange={() => handleToggleStep(step)}
                              aria-label={`Mark step ${index + 1}: ${step.title} as done`}
                            />
                          ) : (
                            <i
                              className={`bi ${
                                step.isDone ? 'bi-check-circle-fill' : 'bi-circle'
                              } mt-1 flex-shrink-0`}
                              style={{
                                color: step.isDone ? 'var(--dc-success)' : 'var(--dc-text-muted)',
                              }}
                              aria-hidden="true"
                            />
                          )}

                          <div className="min-w-0 flex-grow-1">
                            <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                              <span
                                className={`fw-semibold ${
                                  step.isDone ? 'text-decoration-line-through' : ''
                                }`}
                                style={{
                                  color: step.isDone ? 'var(--dc-text-muted)' : 'var(--dc-text)',
                                }}
                              >
                                {index + 1}. {step.title}
                              </span>
                              <Badge variant="neutral" className="dc-mono">
                                ~{step.effortHours}h
                              </Badge>
                            </div>
                            <p className="small mb-2" style={{ color: 'var(--dc-text-muted)' }}>
                              {step.description}
                            </p>
                            {step.skills?.length > 0 && (
                              <div className="d-flex flex-wrap gap-1">
                                {step.skills.map((skill) => (
                                  <Badge key={skill} variant="primary" className="dc-mono">
                                    {skill}
                                  </Badge>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        {isOwner && (
                          <div className="d-flex flex-wrap gap-1 flex-shrink-0">
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={index === 0 || Boolean(busyKey)}
                              onClick={() => handleMoveStep(index, -1)}
                              aria-label={`Move step ${index + 1} up`}
                              title="Move up"
                            >
                              <i className="bi bi-arrow-up" aria-hidden="true" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={index === steps.length - 1 || Boolean(busyKey)}
                              onClick={() => handleMoveStep(index, 1)}
                              aria-label={`Move step ${index + 1} down`}
                              title="Move down"
                            >
                              <i className="bi bi-arrow-down" aria-hidden="true" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => startEditingStep(step)}
                              aria-label={`Edit step ${index + 1}`}
                              leftIcon={<i className="bi bi-pencil" />}
                            >
                              Edit
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={steps.length <= 1 || busyKey === `delete-${step.id}`}
                              onClick={() => handleDeleteStep(step.id)}
                              aria-label={`Delete step ${index + 1}`}
                              title={
                                steps.length <= 1
                                  ? 'Use Delete plan to remove the entire plan'
                                  : 'Delete step'
                              }
                              style={{ color: 'var(--dc-danger-text)' }}
                            >
                              <i className="bi bi-trash" aria-hidden="true" />
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>

          {/* Quick Wins & Risks in collapsible blocks */}
          <div className="d-flex flex-column gap-2">
            <CollapsibleBlock
              title="Quick Wins"
              icon="bi-lightning-charge"
              items={plan.quickWins}
              badgeVariant="success"
            />
            <CollapsibleBlock
              title="Risks & Unknowns"
              icon="bi-shield-exclamation"
              items={plan.risks}
              badgeVariant="warning"
            />
          </div>
        </div>
      )}

      <ConfirmModal
        show={regenConfirmOpen}
        title="Regenerate revival plan?"
        message="This will replace your current revival plan, including any edits or completed steps."
        confirmLabel="Yes, regenerate"
        cancelLabel="Cancel"
        variant="primary"
        isLoading={genStatus === 'loading'}
        onCancel={() => setRegenConfirmOpen(false)}
        onConfirm={handleGenerate}
      />

      <ConfirmModal
        show={deletePlanConfirmOpen}
        title="Delete revival plan?"
        message="Permanently remove this revival plan from your project? You can generate a new one later."
        confirmLabel={busyKey === 'delete-plan' ? 'Deleting...' : 'Delete plan'}
        cancelLabel="Cancel"
        variant="danger"
        isLoading={busyKey === 'delete-plan'}
        onCancel={() => busyKey !== 'delete-plan' && setDeletePlanConfirmOpen(false)}
        onConfirm={handleDeletePlan}
      />
    </Card>
  );
}
