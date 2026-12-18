import { useEffect, useState } from 'react';
import { fileUrl } from '../../services/fileUrl.js';

const SIZE_PX = {
  sm: 32,
  md: 40,
  lg: 56,
};

function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * User avatar with image fallback to accessible initials.
 * Resolves relative API paths via fileUrl().
 */
export function Avatar({ src = '', name = 'Developer', size = 'md', statusDot = null, className = '' }) {
  const resolvedSrc = fileUrl(src);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [resolvedSrc]);

  const px = SIZE_PX[size] || SIZE_PX.md;
  const showImage = Boolean(resolvedSrc) && !imgError;

  return (
    <span
      className={`position-relative d-inline-flex align-items-center justify-content-center rounded-circle flex-shrink-0 fw-semibold ${className}`.trim()}
      style={{
        width: px,
        height: px,
        fontSize: size === 'sm' ? '0.75rem' : size === 'lg' ? '1.125rem' : '0.875rem',
        backgroundColor: 'var(--dc-primary-soft)',
        color: 'var(--dc-primary-soft-text)',
        border: '1px solid var(--dc-border-subtle)',
        overflow: 'visible',
      }}
      aria-label={name}
    >
      {showImage ? (
        <img
          src={resolvedSrc}
          alt={name}
          onError={() => setImgError(true)}
          className="rounded-circle w-100 h-100"
          style={{ objectFit: 'cover' }}
        />
      ) : (
        <span aria-hidden="true">{getInitials(name)}</span>
      )}

      {statusDot && (
        <span
          title={statusDot}
          aria-label={`Status: ${statusDot}`}
          className="position-absolute rounded-circle"
          style={{
            width: 10,
            height: 10,
            right: 0,
            bottom: 0,
            backgroundColor:
              statusDot === 'online' ? 'var(--dc-success)' : 'var(--dc-text-muted)',
            border: '2px solid var(--dc-surface)',
          }}
        />
      )}
    </span>
  );
}
