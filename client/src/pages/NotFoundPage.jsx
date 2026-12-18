import { Link } from 'react-router-dom';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { EmptyState } from '../components/ui/EmptyState.jsx';

export function NotFoundPage() {
  useDocumentTitle('Page Not Found');

  return (
    <div className="py-5 d-flex flex-column align-items-center text-center">
      <div className="dc-mono fw-bold mb-2" style={{ fontSize: '3rem', color: 'var(--dc-primary)' }}>
        404
      </div>
      <div style={{ maxWidth: 480, width: '100%' }}>
        <EmptyState
          icon="bi-signpost-split"
          title="Page not found"
          description="The page you requested does not exist or may have moved. Head back to Home or explore the Design Styleguide."
        />
        <div className="d-flex justify-content-center gap-2 mt-3 flex-wrap">
          <Link to="/" className="dc-btn dc-btn-primary">
            Back to Home
          </Link>
          <Link to="/styleguide" className="dc-btn dc-btn-outline">
            Open Styleguide
          </Link>
        </div>
      </div>
    </div>
  );
}
