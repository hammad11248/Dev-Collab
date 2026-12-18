import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { Card } from '../ui/Card.jsx';
import { SkeletonLoader } from '../ui/SkeletonLoader.jsx';

/**
 * Guards authenticated routes and preserves the originally requested location.
 */
export function ProtectedRoute({ children }) {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <Card title="Checking your session...">
        <SkeletonLoader lines={4} />
      </Card>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return children;
}
