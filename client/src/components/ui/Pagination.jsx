function getPageItems(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const items = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) items.push('ellipsis-left');
  for (let p = start; p <= end; p += 1) items.push(p);
  if (end < totalPages - 1) items.push('ellipsis-right');
  items.push(totalPages);

  return items;
}

/**
 * Accessible pagination bar with 44px touch targets.
 */
export function Pagination({ page = 1, totalPages = 1, onPageChange }) {
  if (totalPages <= 1) return null;

  const items = getPageItems(page, totalPages);

  return (
    <nav aria-label="Pagination">
      <ul className="list-unstyled d-flex flex-wrap align-items-center gap-1 mb-0">
        <li>
          <button
            type="button"
            className="dc-btn dc-btn-outline dc-page-btn"
            style={{ minWidth: 44 }}
            onClick={() => onPageChange(page - 1)}
            disabled={page <= 1}
            aria-label="Previous page"
          >
            <i className="bi bi-chevron-left" aria-hidden="true" />
            <span className="d-none d-sm-inline">Prev</span>
          </button>
        </li>

        {items.map((item) => {
          if (typeof item === 'string') {
            return (
              <li key={item} aria-hidden="true" className="px-2" style={{ color: 'var(--dc-text-muted)' }}>
                ...
              </li>
            );
          }

          const isActive = item === page;
          return (
            <li key={item}>
              <button
                type="button"
                className={`dc-btn dc-page-btn ${isActive ? 'dc-btn-primary' : 'dc-btn-ghost'}`}
                style={{ minWidth: 44 }}
                onClick={() => onPageChange(item)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={`Page ${item}`}
              >
                {item}
              </button>
            </li>
          );
        })}

        <li>
          <button
            type="button"
            className="dc-btn dc-btn-outline dc-page-btn"
            style={{ minWidth: 44 }}
            onClick={() => onPageChange(page + 1)}
            disabled={page >= totalPages}
            aria-label="Next page"
          >
            <span className="d-none d-sm-inline">Next</span>
            <i className="bi bi-chevron-right" aria-hidden="true" />
          </button>
        </li>
      </ul>
    </nav>
  );
}
