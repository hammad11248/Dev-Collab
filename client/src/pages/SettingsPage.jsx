import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '../hooks/useAuth.js';
import { useToast } from '../hooks/useToast.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { changePasswordSchema } from '../validators/authSchemas.js';
import { Breadcrumbs } from '../components/ui/Breadcrumbs.jsx';
import { Card } from '../components/ui/Card.jsx';
import { Avatar } from '../components/ui/Avatar.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { FormField } from '../components/ui/FormField.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { ConfirmModal } from '../components/ui/ConfirmModal.jsx';
import { PasswordField } from '../components/auth/PasswordField.jsx';
import { PasswordStrengthMeter } from '../components/auth/PasswordStrengthMeter.jsx';

export function SettingsPage() {
  useDocumentTitle('Settings');
  const { user, changePassword, deleteAccount } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [passwordError, setPasswordError] = useState('');
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [confirmUsername, setConfirmUsername] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(changePasswordSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const newPasswordValue = watch('newPassword', '');

  const onChangePasswordSubmit = async (values) => {
    setPasswordError('');
    try {
      await changePassword(values);
      reset();
      addToast({
        title: 'Password updated',
        message: 'Your new password is active.',
        variant: 'success',
      });
    } catch (err) {
      setPasswordError(err.message || 'Unable to update password.');
    }
  };

  const normalizedConfirm = confirmUsername.trim().toLowerCase();
  const isUsernameMatched = Boolean(user?.username) && normalizedConfirm === user.username;

  const handleOpenDeleteModal = () => {
    setConfirmUsername('');
    setDeleteError('');
    setDeleteModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!isUsernameMatched) return;
    setIsDeleting(true);
    setDeleteError('');
    try {
      await deleteAccount(normalizedConfirm);
      setDeleteModalOpen(false);
      addToast({
        title: 'Account deleted',
        message: 'Your account and active session have been removed.',
        variant: 'info',
      });
      navigate('/', { replace: true });
    } catch (err) {
      setDeleteError(err.message || 'Could not delete your account. Please try again.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="d-flex flex-column gap-4" style={{ maxWidth: 820 }}>
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Settings' }]} />

      <div>
        <h1 className="h3 fw-bold mb-1">Account Settings</h1>
        <p className="mb-0" style={{ color: 'var(--dc-text-muted)' }}>
          Manage your password and account security.
        </p>
      </div>

      {/* Account Overview */}
      <Card title="Profile Overview" subtitle="Signed-in developer identity">
        <div className="d-flex align-items-center justify-content-between gap-3 flex-wrap">
          <div className="d-flex align-items-center gap-3 min-w-0">
            <Avatar name={user?.name} src={user?.avatarUrl} size="lg" statusDot="online" />
            <div className="min-w-0">
              <div className="fw-semibold">{user?.name}</div>
              <div className="dc-mono small" style={{ color: 'var(--dc-text-muted)' }}>
                @{user?.username} · {user?.email}
              </div>
            </div>
          </div>
          <Badge variant={user?.role === 'admin' ? 'primary' : 'neutral'}>
            Role: {user?.role}
          </Badge>
        </div>
      </Card>

      {/* Change Password */}
      <Card title="Change Password" subtitle="Update your password regularly to keep your account secure.">
        {passwordError && (
          <div className="mb-3">
            <ErrorState
              title="Password update failed"
              message={passwordError}
              fixHint="Verify your current password and ensure the new password meets all requirements."
            />
          </div>
        )}

        <form onSubmit={handleSubmit(onChangePasswordSubmit)} noValidate>
          <PasswordField
            label="Current password"
            autoComplete="current-password"
            required
            placeholder="Enter your current password"
            error={errors.currentPassword?.message}
            {...register('currentPassword')}
          />

          <PasswordField
            label="New password"
            autoComplete="new-password"
            required
            placeholder="Choose a new strong password"
            error={errors.newPassword?.message}
            {...register('newPassword')}
          />

          <PasswordStrengthMeter password={newPasswordValue} />

          <PasswordField
            label="Confirm new password"
            autoComplete="new-password"
            required
            placeholder="Re-enter your new password"
            error={errors.confirmPassword?.message}
            {...register('confirmPassword')}
          />

          <div className="d-flex flex-wrap gap-2">
            <Button type="submit" variant="primary" isLoading={isSubmitting}>
              {isSubmitting ? 'Updating password...' : 'Update password'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmitting}
              onClick={() => {
                reset();
                setPasswordError('');
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Card>

      {/* Danger Zone */}
      <Card
        title="Danger Zone"
        subtitle="Permanently delete your account and sign out across this browser."
        style={{ borderColor: 'var(--dc-danger)' }}
      >
        <div className="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3">
          <div>
            <div className="fw-semibold">Delete account</div>
            <p className="small mb-0" style={{ color: 'var(--dc-text-muted)' }}>
              This action is permanent and cannot be undone.
            </p>
          </div>
          <Button
            variant="danger"
            onClick={handleOpenDeleteModal}
            leftIcon={<i className="bi bi-trash" />}
          >
            Delete account
          </Button>
        </div>
      </Card>

      <ConfirmModal
        show={deleteModalOpen}
        title="Delete your account?"
        message={`This action permanently removes @${user?.username}. Type your username below to confirm.`}
        confirmLabel={isDeleting ? 'Deleting...' : 'Permanently delete'}
        cancelLabel="Cancel"
        variant="danger"
        isLoading={isDeleting}
        confirmDisabled={!isUsernameMatched}
        onCancel={() => !isDeleting && setDeleteModalOpen(false)}
        onConfirm={handleConfirmDelete}
      >
        {deleteError && (
          <div className="mb-3">
            <ErrorState title="Deletion failed" message={deleteError} fixHint="" />
          </div>
        )}
        <FormField
          label={`Type "${user?.username}" to confirm`}
          name="confirmUsername"
          value={confirmUsername}
          onChange={(e) => setConfirmUsername(e.target.value)}
          placeholder={user?.username}
          autoComplete="off"
          required
        />
      </ConfirmModal>
    </div>
  );
}
