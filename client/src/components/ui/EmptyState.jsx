import { Button } from './Button.jsx';

/**
 * Empty state card with plain-language guidance and optional primary CTA.
 */
export function EmptyState({
  icon = 'bi-inbox',
  title = 'Nothing here yet',
  description = 'Items will appear here once they are created.',
  actionLabel = null,
  onAction = null,
}) {
  return (
    <div
      className="dc-card text-center p-4 p-md-5 d-flex flex-column align-items-center justify-content-center"
      role="status"
    >
      <div
        className="d-inline-flex align-items-center justify-content-center rounded-circle mb-3"
        style={{
          width: 56,
          height: 56,
          backgroundColor: 'var(--dc-primary-soft)',
          color: 'var(--dc-primary-soft-text)',
          fontSize: '1.5rem',
        }}
        aria-hidden="true"
      >
        <i className={`bi ${icon}`} />
      </div>
      <h3 className="h5 fw-semibold mb-2">{title}</h3>
      <p className="mb-3" style={{ color: 'var(--dc-text-muted)', maxWidth: 440 }}>
        {description}
      </p>
      {actionLabel && onAction && (
        <Button variant="primary" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
