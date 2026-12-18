import { Link } from 'react-router-dom';

/**
 * Semantic breadcrumb navigation for recognition over recall.
 * items: [{ label, to? }]
 */
export function Breadcrumbs({ items = [] }) {
  if (!items.length) return null;

  return (
    <nav aria-label="Breadcrumb" className="mb-3">
      <ol className="list-unstyled d-flex flex-wrap align-items-center gap-2 mb-0 small">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <li key={`${item.label}-${idx}`} className="d-flex align-items-center gap-2">
              {idx > 0 && (
                <i
                  className="bi bi-chevron-right"
                  style={{ color: 'var(--dc-text-muted)', fontSize: '0.75rem' }}
                  aria-hidden="true"
                />
              )}
              {isLast || !item.to ? (
                <span
                  aria-current={isLast ? 'page' : undefined}
                  className={isLast ? 'fw-semibold' : ''}
                  style={{ color: isLast ? 'var(--dc-text)' : 'var(--dc-text-muted)' }}
                >
                  {item.label}
                </span>
              ) : (
                <Link to={item.to} style={{ color: 'var(--dc-text-muted)' }}>
                  {item.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
