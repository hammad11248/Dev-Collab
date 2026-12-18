import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { experienceSchema } from '../../validators/profileSchemas.js';
import { userService } from '../../services/userService.js';
import { useToast } from '../../hooks/useToast.js';
import { Card } from '../ui/Card.jsx';
import { Button } from '../ui/Button.jsx';
import { FormField } from '../ui/FormField.jsx';
import { EmptyState } from '../ui/EmptyState.jsx';
import { ErrorState } from '../ui/ErrorState.jsx';
import { ConfirmModal } from '../ui/ConfirmModal.jsx';

function ExperienceForm({ initialValues, submitLabel, onSubmit, onCancel, onDirtyChange }) {
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(experienceSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    defaultValues: {
      title: initialValues?.title || '',
      company: initialValues?.company || '',
      from: initialValues?.from || '',
      to: initialValues?.to || '',
      description: initialValues?.description || '',
    },
  });

  useEffect(() => {
    onDirtyChange?.(isDirty);
    return () => onDirtyChange?.(false);
  }, [isDirty, onDirtyChange]);

  const handleFormSubmit = async (values) => {
    setServerError('');
    try {
      await onSubmit(values);
    } catch (err) {
      setServerError(err.message || 'Could not save experience entry.');
    }
  };

  return (
    <form
      onSubmit={handleSubmit(handleFormSubmit)}
      noValidate
      className="p-3 rounded border"
      style={{ borderColor: 'var(--dc-border-subtle)', backgroundColor: 'var(--dc-bg-subtle)' }}
    >
      {serverError && (
        <div className="mb-3">
          <ErrorState title="Could not save entry" message={serverError} fixHint="" />
        </div>
      )}

      <div className="row">
        <div className="col-12 col-md-6">
          <FormField
            label="Role / Title"
            required
            placeholder="e.g., Backend Developer"
            error={errors.title?.message}
            {...register('title')}
          />
        </div>
        <div className="col-12 col-md-6">
          <FormField
            label="Company / Team"
            required
            placeholder="e.g., University AI Lab"
            error={errors.company?.message}
            {...register('company')}
          />
        </div>
      </div>

      <div className="row">
        <div className="col-12 col-md-6">
          <FormField
            label="From"
            required
            placeholder="e.g., Jan 2024"
            error={errors.from?.message}
            {...register('from')}
          />
        </div>
        <div className="col-12 col-md-6">
          <FormField
            label="To"
            placeholder="e.g., Present (leave blank if ongoing)"
            error={errors.to?.message}
            {...register('to')}
          />
        </div>
      </div>

      <FormField
        label="Description"
        as="textarea"
        rows={3}
        placeholder="Briefly summarize what you built or contributed..."
        error={errors.description?.message}
        {...register('description')}
      />

      <div className="d-flex flex-wrap gap-2">
        <Button type="submit" variant="primary" size="sm" isLoading={isSubmitting}>
          {isSubmitting ? 'Saving...' : submitLabel}
        </Button>
        <Button type="button" variant="secondary" size="sm" onClick={onCancel} disabled={isSubmitting}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/**
 * Independent Experience CRUD section supporting inline add, edit, and confirmed delete.
 */
export function ExperienceSection({ experience = [], onUserUpdated, onDirtyChange }) {
  const { addToast } = useToast();
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [deletingEntry, setDeletingEntry] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleAdd = async (values) => {
    const response = await userService.addExperience(values);
    onUserUpdated(response.data.user);
    setAdding(false);
    addToast({
      title: 'Experience added',
      message: `${values.title} at ${values.company} saved.`,
      variant: 'success',
    });
  };

  const handleUpdate = async (experienceId, values) => {
    const response = await userService.updateExperience(experienceId, values);
    onUserUpdated(response.data.user);
    setEditingId(null);
    addToast({
      title: 'Experience updated',
      message: `${values.title} saved.`,
      variant: 'success',
    });
  };

  const handleConfirmDelete = async () => {
    if (!deletingEntry) return;
    setIsDeleting(true);
    try {
      const response = await userService.deleteExperience(deletingEntry._id);
      onUserUpdated(response.data.user);
      setDeletingEntry(null);
      addToast({
        title: 'Experience deleted',
        message: 'The entry was removed from your profile.',
        variant: 'info',
      });
    } catch (err) {
      addToast({
        title: 'Delete failed',
        message: err.message || 'Unable to delete entry.',
        variant: 'error',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Card
      title="Experience"
      subtitle="Add internships, jobs, or collaborative projects. Each entry saves immediately."
      headerAction={
        !adding && (
          <Button
            variant="outline"
            size="sm"
            leftIcon={<i className="bi bi-plus-lg" />}
            onClick={() => {
              setEditingId(null);
              setAdding(true);
            }}
          >
            Add experience
          </Button>
        )
      }
    >
      <div className="d-flex flex-column gap-3">
        {adding && (
          <ExperienceForm
            submitLabel="Add entry"
            onSubmit={handleAdd}
            onCancel={() => setAdding(false)}
            onDirtyChange={onDirtyChange}
          />
        )}

        {experience.length === 0 && !adding ? (
          <EmptyState
            icon="bi-briefcase"
            title="No experience listed yet"
            description="Share roles, hackathons, or open-source teams you have worked with."
            actionLabel="Add first experience"
            onAction={() => setAdding(true)}
          />
        ) : (
          experience.map((item) => (
            <div
              key={item._id}
              className="p-3 rounded border"
              style={{ borderColor: 'var(--dc-border-subtle)' }}
            >
              {editingId === item._id ? (
                <ExperienceForm
                  initialValues={item}
                  submitLabel="Save changes"
                  onSubmit={(values) => handleUpdate(item._id, values)}
                  onCancel={() => setEditingId(null)}
                  onDirtyChange={onDirtyChange}
                />
              ) : (
                <div className="d-flex justify-content-between align-items-start gap-3 flex-wrap">
                  <div className="min-w-0 flex-grow-1">
                    <div className="fw-semibold">{item.title}</div>
                    <div className="small" style={{ color: 'var(--dc-text-muted)' }}>
                      {item.company} ·{' '}
                      <span className="dc-mono">
                        {item.from} – {item.to || 'Present'}
                      </span>
                    </div>
                    {item.description && (
                      <p className="small mt-2 mb-0" style={{ color: 'var(--dc-text-muted)' }}>
                        {item.description}
                      </p>
                    )}
                  </div>
                  <div className="d-flex gap-2 flex-shrink-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      leftIcon={<i className="bi bi-pencil" />}
                      onClick={() => {
                        setAdding(false);
                        setEditingId(item._id);
                      }}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      leftIcon={<i className="bi bi-trash" />}
                      style={{ color: 'var(--dc-danger-text)' }}
                      onClick={() => setDeletingEntry(item)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      <ConfirmModal
        show={Boolean(deletingEntry)}
        title="Delete experience entry?"
        message={
          deletingEntry
            ? `Remove "${deletingEntry.title}" at ${deletingEntry.company} from your profile?`
            : ''
        }
        confirmLabel={isDeleting ? 'Deleting...' : 'Delete'}
        cancelLabel="Cancel"
        variant="danger"
        isLoading={isDeleting}
        onCancel={() => !isDeleting && setDeletingEntry(null)}
        onConfirm={handleConfirmDelete}
      />
    </Card>
  );
}
