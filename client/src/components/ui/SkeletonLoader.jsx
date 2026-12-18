/**
 * Accessible skeleton loader placeholders respecting prefers-reduced-motion.
 */
export function SkeletonLoader({ variant = 'text', lines = 3, className = '' }) {
  if (variant === 'project-card') {
    return (
      <div className={`dc-card p-3 ${className}`.trim()} aria-busy="true" aria-label="Loading project">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <div className="dc-skeleton" style={{ width: 96, height: 24, borderRadius: 999 }} />
          <div className="dc-skeleton" style={{ width: 80, height: 18 }} />
        </div>
        <div className="dc-skeleton mb-2" style={{ width: '75%', height: 22 }} />
        <div className="dc-skeleton mb-2" style={{ width: '100%', height: 14 }} />
        <div className="dc-skeleton mb-3" style={{ width: '88%', height: 14 }} />
        <div className="d-flex gap-2 mb-3">
          <div className="dc-skeleton" style={{ width: 64, height: 22, borderRadius: 999 }} />
          <div className="dc-skeleton" style={{ width: 72, height: 22, borderRadius: 999 }} />
        </div>
        <div className="d-flex align-items-center gap-2 pt-2">
          <div className="dc-skeleton rounded-circle" style={{ width: 32, height: 32 }} />
          <div className="dc-skeleton" style={{ width: 110, height: 14 }} />
        </div>
      </div>
    );
  }

  if (variant === 'avatar') {
    return (
      <div className="d-flex align-items-center gap-3" aria-busy="true" aria-label="Loading profile">
        <div className="dc-skeleton rounded-circle" style={{ width: 48, height: 48 }} />
        <div className="flex-grow-1">
          <div className="dc-skeleton mb-2" style={{ width: 140, height: 16 }} />
          <div className="dc-skeleton" style={{ width: 96, height: 12 }} />
        </div>
      </div>
    );
  }

  return (
    <div className={className} aria-busy="true" aria-label="Loading content">
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className="dc-skeleton mb-2"
          style={{
            width: idx === lines - 1 ? '65%' : '100%',
            height: 16,
          }}
        />
      ))}
    </div>
  );
}
