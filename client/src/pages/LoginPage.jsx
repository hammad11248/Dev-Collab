import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '../hooks/useAuth.js';
import { useToast } from '../hooks/useToast.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { loginSchema } from '../validators/authSchemas.js';
import { AuthSplitLayout } from '../components/auth/AuthSplitLayout.jsx';
import { PasswordField } from '../components/auth/PasswordField.jsx';
import { FormField } from '../components/ui/FormField.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';

export function LoginPage() {
  useDocumentTitle('Sign in');
  const { isAuthenticated, login } = useAuth();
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
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    defaultValues: {
      email: '',
      password: '',
      rememberMe: true,
    },
  });

  if (isAuthenticated) {
    return <Navigate to={redirectTarget} replace />;
  }

  const onSubmit = async (values) => {
    setServerError('');
    try {
      const response = await login(values);
      addToast({
        title: 'Welcome back',
        message: `Signed in as @${response.data.user.username}.`,
        variant: 'success',
      });
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      setServerError(err.message || 'Unable to sign in. Check your credentials and try again.');
    }
  };

  return (
    <AuthSplitLayout
      title="Sign in to Dev-Collab"
      subtitle="Enter your email and password to access your developer workspace."
      footer={
        <div className="small text-center" style={{ color: 'var(--dc-text-muted)' }}>
          New to Dev-Collab?{' '}
          <Link to="/register" state={{ from: fromLocation }} className="fw-semibold">
            Create an account
          </Link>
        </div>
      }
    >
      {serverError && (
        <div className="mb-3">
          <ErrorState
            title="Sign in failed"
            message={serverError}
            fixHint="Double-check your email and password, or create a new account below."
          />
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <FormField
          label="Email address"
          type="email"
          autoComplete="email"
          autoFocus
          required
          placeholder="you@example.com"
          leftIcon={<i className="bi bi-envelope" />}
          error={errors.email?.message}
          {...register('email')}
        />

        <PasswordField
          label="Password"
          autoComplete="current-password"
          required
          placeholder="Enter your password"
          error={errors.password?.message}
          {...register('password')}
        />

        <div className="d-flex align-items-center justify-content-between mb-4">
          <label
            htmlFor="login-remember-me"
            className="d-inline-flex align-items-center gap-2 small"
            style={{ minHeight: 44, cursor: 'pointer' }}
          >
            <input
              id="login-remember-me"
              type="checkbox"
              className="form-check-input mt-0"
              style={{ width: 18, height: 18 }}
              {...register('rememberMe')}
            />
            <span>Remember me on this browser</span>
          </label>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="w-100"
          isLoading={isSubmitting}
        >
          {isSubmitting ? 'Signing in...' : 'Sign in'}
        </Button>
      </form>
    </AuthSplitLayout>
  );
}
