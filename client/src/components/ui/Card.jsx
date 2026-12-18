/**
 * Reusable surface container with optional header, footer, and hover state.
 */
export function Card({
  title = null,
  subtitle = null,
  headerAction = null,
  footer = null,
  interactive = false,
  className = '',
  bodyClassName = '',
  children,
  ...props
}) {
  const hasHeader = title || subtitle || headerAction;

  return (
    <section
      className={`dc-card ${interactive ? 'dc-card-interactive' : ''} ${className}`.trim()}
      {...props}
    >
      {hasHeader && (
        <div
          className="d-flex align-items-start justify-content-between gap-2 px-3 py-3"
          style={{ borderBottom: '1px solid var(--dc-border-subtle)' }}
        >
          <div>
            {title && <h2 className="h6 fw-semibold mb-0">{title}</h2>}
            {subtitle && (
              <p className="mb-0 mt-1 small" style={{ color: 'var(--dc-text-muted)' }}>
                {subtitle}
              </p>
            )}
          </div>
          {headerAction && <div className="flex-shrink-0">{headerAction}</div>}
        </div>
      )}

      <div className={`p-3 ${bodyClassName}`.trim()}>{children}</div>

      {footer && (
        <div
          className="px-3 py-2"
          style={{
            borderTop: '1px solid var(--dc-border-subtle)',
            backgroundColor: 'var(--dc-bg-subtle)',
          }}
        >
          {footer}
        </div>
      )}
    </section>
  );
}
