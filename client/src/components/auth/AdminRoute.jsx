import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { Card } from '../ui/Card.jsx';
import { ErrorState } from '../ui/ErrorState.jsx';
import { SkeletonLoader } from '../ui/SkeletonLoader.jsx';

/**
 * Guards admin-only routes. Redirects guests to /login and blocks non-admins cleanly.
 */
export function AdminRoute({ children }) {
  const { isAuthenticated, isAdmin, isLoading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (isLoading) {
    return (
      <Card title="Checking permissions...">
        <SkeletonLoader lines={4} />
      </Card>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (!isAdmin) {
    return (
      <ErrorState
        title="Admin access required"
        message="You do not have permission to view this page."
        fixHint="Return to the home workspace or sign in with an administrator account."
        retryLabel="Back to Home"
        onRetry={() => navigate('/')}
      />
    );
  }

  return children;
}
