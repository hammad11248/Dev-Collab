import { Button } from './Button.jsx';

/**
 * Recoverable error state banner/card with a helpful fix hint and retry trigger.
 */
export function ErrorState({
  title = 'Something went wrong',
  message = 'We could not load this content right now.',
  fixHint = 'Check your connection or try refreshing the data.',
  onRetry = null,
  retryLabel = 'Try again',
}) {
  return (
    <div
      className="dc-card p-4"
      role="alert"
      style={{
        borderColor: 'var(--dc-danger)',
      }}
    >
      <div className="d-flex align-items-start gap-3 flex-wrap">
        <div
          className="d-inline-flex align-items-center justify-content-center rounded-circle flex-shrink-0"
          style={{
            width: 44,
            height: 44,
            backgroundColor: 'var(--dc-danger-soft)',
            color: 'var(--dc-danger-text)',
            fontSize: '1.25rem',
          }}
          aria-hidden="true"
        >
          <i className="bi bi-exclamation-triangle" />
        </div>
        <div className="flex-grow-1 min-w-0">
          <h3 className="h6 fw-semibold mb-1">{title}</h3>
          <p className="small mb-1">{message}</p>
          {fixHint && (
            <p className="small mb-3" style={{ color: 'var(--dc-text-muted)' }}>
              {fixHint}
            </p>
          )}
          {onRetry && (
            <Button
              variant="outline"
              size="sm"
              onClick={onRetry}
              leftIcon={<i className="bi bi-arrow-clockwise" />}
            >
              {retryLabel}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
