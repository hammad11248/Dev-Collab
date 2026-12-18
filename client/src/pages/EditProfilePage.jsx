import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useBlocker } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '../hooks/useAuth.js';
import { useToast } from '../hooks/useToast.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { userService } from '../services/userService.js';
import { basicInfoSchema, linksSchema } from '../validators/profileSchemas.js';
import { validateImageFile } from '../validators/projectSchemas.js';
import { Breadcrumbs } from '../components/ui/Breadcrumbs.jsx';
import { Card } from '../components/ui/Card.jsx';
import { Avatar } from '../components/ui/Avatar.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { FormField } from '../components/ui/FormField.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { ConfirmModal } from '../components/ui/ConfirmModal.jsx';
import { ProfileCompletenessCard } from '../components/profile/ProfileCompletenessCard.jsx';
import { SkillsInput } from '../components/profile/SkillsInput.jsx';
import { ExperienceSection } from '../components/profile/ExperienceSection.jsx';

export function EditProfilePage() {
  useDocumentTitle('Edit Profile');
  const { user, updateAuthUser } = useAuth();
  const { addToast } = useToast();

  // Independent section error states
  const [basicError, setBasicError] = useState('');
  const [skillsError, setSkillsError] = useState('');
  const [linksError, setLinksError] = useState('');

  // Avatar upload states
  const avatarInputRef = useRef(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarProgress, setAvatarProgress] = useState(0);
  const [avatarError, setAvatarError] = useState('');

  // Skills section local state
  const [skillsDraft, setSkillsDraft] = useState(() => user?.skills || []);
  const [savingSkills, setSavingSkills] = useState(false);

  // Experience form dirty flag
  const [experienceDirty, setExperienceDirty] = useState(false);

  // Basic Info form
  const basicForm = useForm({
    resolver: zodResolver(basicInfoSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    defaultValues: {
      name: user?.name || '',
      headline: user?.headline || '',
      location: user?.location || '',
      availability: user?.availability || 'open-to-collab',
      avatarUrl: user?.avatarUrl || '',
      bio: user?.bio || '',
    },
  });

  // Links form
  const linksForm = useForm({
    resolver: zodResolver(linksSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    defaultValues: {
      github: user?.links?.github || '',
      linkedin: user?.links?.linkedin || '',
      portfolio: user?.links?.portfolio || '',
    },
  });

  // Keep skills synced when user object initializes
  useEffect(() => {
    setSkillsDraft(user?.skills || []);
  }, [user?.skills]);

  const isSkillsDirty = useMemo(() => {
    const saved = user?.skills || [];
    if (saved.length !== skillsDraft.length) return true;
    return saved.some((val, idx) => val !== skillsDraft[idx]);
  }, [user?.skills, skillsDraft]);

  const hasUnsavedChanges =
    basicForm.formState.isDirty ||
    linksForm.formState.isDirty ||
    isSkillsDirty ||
    experienceDirty;

  // Browser tab close / refresh guard
  useEffect(() => {
    if (!hasUnsavedChanges) return undefined;
    const handleBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  // In-app React Router navigation guard
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      hasUnsavedChanges && currentLocation.pathname !== nextLocation.pathname
  );

  const handleAvatarSelected = async (event) => {
    const file = event.target.files?.[0];
    if (avatarInputRef.current) {
      avatarInputRef.current.value = '';
    }
    if (!file) return;

    setAvatarError('');
    const validationErr = validateImageFile(file);
    if (validationErr) {
      setAvatarError(validationErr);
      return;
    }

    setAvatarUploading(true);
    setAvatarProgress(0);
    try {
      const response = await userService.uploadAvatar(file, (evt) => {
        if (evt.total) {
          setAvatarProgress(Math.round((evt.loaded / evt.total) * 100));
        }
      });
      updateAuthUser(response.data.user);
      basicForm.setValue('avatarUrl', response.data.avatarUrl, { shouldDirty: false });
      addToast({
        title: 'Avatar updated',
        message: 'Your profile photo was uploaded.',
        variant: 'success',
      });
    } catch (err) {
      setAvatarError(err.message || 'Avatar upload failed.');
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleSaveBasic = async (values) => {
    setBasicError('');
    try {
      const response = await userService.updateMyProfile(values);
      updateAuthUser(response.data.user);
      basicForm.reset(values);
      addToast({
        title: 'Basic info saved',
        message: 'Your profile details were updated.',
        variant: 'success',
      });
    } catch (err) {
      setBasicError(err.message || 'Unable to save basic info.');
    }
  };

  const handleCancelBasic = () => {
    setBasicError('');
    basicForm.reset({
      name: user?.name || '',
      headline: user?.headline || '',
      location: user?.location || '',
      availability: user?.availability || 'open-to-collab',
      avatarUrl: user?.avatarUrl || '',
      bio: user?.bio || '',
    });
  };

  const handleSaveSkills = async () => {
    setSkillsError('');
    setSavingSkills(true);
    try {
      const response = await userService.updateMyProfile({ skills: skillsDraft });
      updateAuthUser(response.data.user);
      addToast({
        title: 'Skills saved',
        message: `${response.data.user.skills.length} skills updated on your profile.`,
        variant: 'success',
      });
    } catch (err) {
      setSkillsError(err.message || 'Unable to save skills.');
    } finally {
      setSavingSkills(false);
    }
  };

  const handleCancelSkills = () => {
    setSkillsError('');
    setSkillsDraft(user?.skills || []);
  };

  const handleSaveLinks = async (values) => {
    setLinksError('');
    try {
      const response = await userService.updateMyProfile({ links: values });
      updateAuthUser(response.data.user);
      linksForm.reset(values);
      addToast({
        title: 'Links saved',
        message: 'Your social and portfolio links were updated.',
        variant: 'success',
      });
    } catch (err) {
      setLinksError(err.message || 'Unable to save links.');
    }
  };

  const handleCancelLinks = () => {
    setLinksError('');
    linksForm.reset({
      github: user?.links?.github || '',
      linkedin: user?.links?.linkedin || '',
      portfolio: user?.links?.portfolio || '',
    });
  };

  return (
    <div className="d-flex flex-column gap-4" style={{ maxWidth: 920 }}>
      <Breadcrumbs
        items={[
          { label: 'Home', to: '/' },
          { label: `@${user?.username}`, to: `/u/${user?.username}` },
          { label: 'Edit Profile' },
        ]}
      />

      <div className="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3">
        <div>
          <h1 className="h3 fw-bold mb-1">Edit Profile</h1>
          <p className="mb-0" style={{ color: 'var(--dc-text-muted)' }}>
            Update each section independently. Changes reflect on your public profile immediately.
          </p>
        </div>
        <div className="d-flex align-items-center gap-2 flex-shrink-0">
          {hasUnsavedChanges && (
            <Badge variant="warning" icon="bi-exclamation-circle">
              Unsaved changes
            </Badge>
          )}
          <Link to={`/u/${user?.username}`} className="dc-btn dc-btn-outline">
            <i className="bi bi-eye" aria-hidden="true" />
            <span>View public profile</span>
          </Link>
        </div>
      </div>

      {/* Completeness Bar */}
      <ProfileCompletenessCard user={user} />

      {/* Section 0: Avatar Upload */}
      <Card
        title="Profile Photo"
        subtitle="JPG, PNG, or WebP up to 1 MB. Replaces any previously uploaded avatar."
      >
        <div className="d-flex flex-column flex-sm-row align-items-sm-center gap-3">
          <Avatar name={user?.name} src={user?.avatarUrl} size="lg" />
          <div className="flex-grow-1">
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="visually-hidden"
              onChange={handleAvatarSelected}
              aria-label="Choose avatar image"
            />
            <div className="d-flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                isLoading={avatarUploading}
                onClick={() => avatarInputRef.current?.click()}
                leftIcon={<i className="bi bi-upload" />}
              >
                {avatarUploading
                  ? `Uploading (${avatarProgress}%)...`
                  : user?.avatarUrl
                    ? 'Replace avatar'
                    : 'Upload avatar'}
              </Button>
            </div>

            {avatarUploading && (
              <div
                role="progressbar"
                aria-label="Avatar upload progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={avatarProgress}
                className="rounded-pill overflow-hidden mt-2"
                style={{ height: 6, maxWidth: 260, backgroundColor: 'var(--dc-neutral-soft)' }}
              >
                <div
                  style={{
                    width: `${avatarProgress}%`,
                    height: '100%',
                    backgroundColor: 'var(--dc-primary-bg)',
                    transition: 'width 150ms ease',
                  }}
                />
              </div>
            )}

            {avatarError && (
              <div role="alert" className="small mt-2" style={{ color: 'var(--dc-danger-text)' }}>
                <i className="bi bi-exclamation-circle me-1" aria-hidden="true" />
                {avatarError}
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* Section 1: Basic Info & Availability */}
      <Card
        title="Basic Info & Availability"
        subtitle="Headline, bio, location, and collaboration availability"
        headerAction={
          basicForm.formState.isDirty && <Badge variant="warning">Modified</Badge>
        }
      >
        {basicError && (
          <div className="mb-3">
            <ErrorState title="Could not save basic info" message={basicError} fixHint="" />
          </div>
        )}

        <form onSubmit={basicForm.handleSubmit(handleSaveBasic)} noValidate>
          <div className="row">
            <div className="col-12 col-md-6">
              <FormField
                label="Display name"
                required
                placeholder="Amina Tariq"
                error={basicForm.formState.errors.name?.message}
                {...basicForm.register('name')}
              />
            </div>
            <div className="col-12 col-md-6">
              <FormField
                label="Availability"
                as="select"
                helperText="Shows collaborators whether you are taking new projects."
                error={basicForm.formState.errors.availability?.message}
                {...basicForm.register('availability')}
              >
                <option value="open-to-collab">Open to collab</option>
                <option value="busy">Busy</option>
              </FormField>
            </div>
          </div>

          <FormField
            label="Headline"
            placeholder="e.g., Full-stack MERN developer building dev tools"
            helperText="Up to 120 characters."
            error={basicForm.formState.errors.headline?.message}
            {...basicForm.register('headline')}
          />

          <div className="row">
            <div className="col-12 col-md-6">
              <FormField
                label="Location"
                placeholder="e.g., Lahore, PK · UTC+5"
                leftIcon={<i className="bi bi-geo-alt" />}
                error={basicForm.formState.errors.location?.message}
                {...basicForm.register('location')}
              />
            </div>
            <div className="col-12 col-md-6">
              <FormField
                label="Avatar URL"
                type="url"
                placeholder="https://example.com/avatar.png"
                helperText="Leave blank to show your initials."
                leftIcon={<i className="bi bi-image" />}
                error={basicForm.formState.errors.avatarUrl?.message}
                {...basicForm.register('avatarUrl')}
              />
            </div>
          </div>

          <FormField
            label="Bio"
            as="textarea"
            rows={4}
            placeholder="Share your background, favorite stack, and what projects excite you..."
            error={basicForm.formState.errors.bio?.message}
            {...basicForm.register('bio')}
          />

          <div className="d-flex flex-wrap gap-2">
            <Button
              type="submit"
              variant="primary"
              isLoading={basicForm.formState.isSubmitting}
              disabled={!basicForm.formState.isDirty}
            >
              {basicForm.formState.isSubmitting ? 'Saving...' : 'Save basic info'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={handleCancelBasic}
              disabled={!basicForm.formState.isDirty || basicForm.formState.isSubmitting}
            >
              Cancel / Reset
            </Button>
          </div>
        </form>
      </Card>

      {/* Section 2: Skills */}
      <Card
        title="Skills"
        subtitle="Select up to 15 technologies or domains"
        headerAction={isSkillsDirty && <Badge variant="warning">Modified</Badge>}
      >
        {skillsError && (
          <div className="mb-3">
            <ErrorState title="Could not save skills" message={skillsError} fixHint="" />
          </div>
        )}

        <SkillsInput skills={skillsDraft} onChange={setSkillsDraft} maxSkills={15} />

        <div className="d-flex flex-wrap gap-2 mt-4">
          <Button
            type="button"
            variant="primary"
            isLoading={savingSkills}
            disabled={!isSkillsDirty}
            onClick={handleSaveSkills}
          >
            {savingSkills ? 'Saving...' : 'Save skills'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={!isSkillsDirty || savingSkills}
            onClick={handleCancelSkills}
          >
            Cancel / Reset
          </Button>
        </div>
      </Card>

      {/* Section 3: Links */}
      <Card
        title="Links"
        subtitle="GitHub, LinkedIn, and personal portfolio URLs"
        headerAction={linksForm.formState.isDirty && <Badge variant="warning">Modified</Badge>}
      >
        {linksError && (
          <div className="mb-3">
            <ErrorState title="Could not save links" message={linksError} fixHint="" />
          </div>
        )}

        <form onSubmit={linksForm.handleSubmit(handleSaveLinks)} noValidate>
          <FormField
            label="GitHub URL"
            type="url"
            placeholder="https://github.com/username"
            leftIcon={<i className="bi bi-github" />}
            error={linksForm.formState.errors.github?.message}
            {...linksForm.register('github')}
          />

          <FormField
            label="LinkedIn URL"
            type="url"
            placeholder="https://linkedin.com/in/username"
            leftIcon={<i className="bi bi-linkedin" />}
            error={linksForm.formState.errors.linkedin?.message}
            {...linksForm.register('linkedin')}
          />

          <FormField
            label="Portfolio URL"
            type="url"
            placeholder="https://yourdomain.dev"
            leftIcon={<i className="bi bi-globe2" />}
            error={linksForm.formState.errors.portfolio?.message}
            {...linksForm.register('portfolio')}
          />

          <div className="d-flex flex-wrap gap-2">
            <Button
              type="submit"
              variant="primary"
              isLoading={linksForm.formState.isSubmitting}
              disabled={!linksForm.formState.isDirty}
            >
              {linksForm.formState.isSubmitting ? 'Saving...' : 'Save links'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={handleCancelLinks}
              disabled={!linksForm.formState.isDirty || linksForm.formState.isSubmitting}
            >
              Cancel / Reset
            </Button>
          </div>
        </form>
      </Card>

      {/* Section 4: Experience */}
      <ExperienceSection
        experience={user?.experience || []}
        onUserUpdated={updateAuthUser}
        onDirtyChange={setExperienceDirty}
      />

      {/* Unsaved-changes navigation blocker modal */}
      <ConfirmModal
        show={blocker.state === 'blocked'}
        title="Discard unsaved changes?"
        message="You have unsaved edits on your profile. Leaving this page will discard them."
        confirmLabel="Discard & leave"
        cancelLabel="Stay on page"
        variant="danger"
        onCancel={() => blocker.reset?.()}
        onConfirm={() => blocker.proceed?.()}
      />
    </div>
  );
}
