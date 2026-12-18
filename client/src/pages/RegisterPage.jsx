import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '../hooks/useAuth.js';
import { useToast } from '../hooks/useToast.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { registerSchema } from '../validators/authSchemas.js';
import { AuthSplitLayout } from '../components/auth/AuthSplitLayout.jsx';
import { PasswordField } from '../components/auth/PasswordField.jsx';
import { PasswordStrengthMeter } from '../components/auth/PasswordStrengthMeter.jsx';
import { FormField } from '../components/ui/FormField.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';

export function RegisterPage() {
  useDocumentTitle('Create account');
  const { isAuthenticated, register: registerAccount } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState('');

  const fromLocation = location.state?.from;
  const redirectTarget = fromLocation
    ? `${fromLocation.pathname}${fromLocation.search || ''}${fromLocation.hash || ''}`
    : '/';

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    defaultValues: {
      name: '',
      username: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
  });

  if (isAuthenticated) {
    return <Navigate to={redirectTarget} replace />;
  }

  const passwordValue = watch('password', '');

  const onSubmit = async (values) => {
    setServerError('');
    try {
      const response = await registerAccount(values);
      addToast({
        title: 'Account created',
        message: `Welcome to Dev-Collab, @${response.data.user.username}!`,
        variant: 'success',
      });
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      setServerError(err.message || 'Unable to create your account. Please review the form.');
    }
  };

  return (
    <AuthSplitLayout
      title="Create your Dev-Collab account"
      subtitle="Join developers sharing ideas, unfinished experiments, and completed apps."
      footer={
        <div className="small text-center" style={{ color: 'var(--dc-text-muted)' }}>
          Already have an account?{' '}
          <Link to="/login" state={{ from: fromLocation }} className="fw-semibold">
            Sign in
          </Link>
        </div>
      }
    >
      {serverError && (
        <div className="mb-3">
          <ErrorState
            title="Could not create account"
            message={serverError}
            fixHint="Adjust the highlighted details or sign in if you already registered."
          />
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="row">
          <div className="col-12 col-md-6">
            <FormField
              label="Full name"
              autoComplete="name"
              autoFocus
              required
              placeholder="Amina Tariq"
              leftIcon={<i className="bi bi-person" />}
              error={errors.name?.message}
              {...register('name')}
            />
          </div>
          <div className="col-12 col-md-6">
            <FormField
              label="Username"
              autoComplete="username"
              required
              placeholder="amina_dev"
              helperText="Lowercase letters, numbers, hyphens, or underscores."
              leftIcon={<i className="bi bi-at" />}
              error={errors.username?.message}
              {...register('username')}
            />
          </div>
        </div>

        <FormField
          label="Email address"
          type="email"
          autoComplete="email"
          required
          placeholder="amina@example.com"
          leftIcon={<i className="bi bi-envelope" />}
          error={errors.email?.message}
          {...register('email')}
        />

        <PasswordField
          label="Password"
          autoComplete="new-password"
          required
          placeholder="Create a strong password"
          error={errors.password?.message}
          {...register('password')}
        />

        <PasswordStrengthMeter password={passwordValue} />

        <PasswordField
          label="Confirm password"
          autoComplete="new-password"
          required
          placeholder="Re-enter your password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />

        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="w-100 mt-2"
          isLoading={isSubmitting}
        >
          {isSubmitting ? 'Creating account...' : 'Create account'}
        </Button>
      </form>
    </AuthSplitLayout>
  );
}
