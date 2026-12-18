const STATUS_LABEL_MAP = {
  idea: 'Idea',
  'in-progress': 'In progress',
  abandoned: 'Abandoned',
  completed: 'Completed',
  Idea: 'Idea',
  'In progress': 'In progress',
  Abandoned: 'Abandoned',
  Completed: 'Completed',
};

const STATUS_VARIANT_MAP = {
  Idea: 'info',
  'In progress': 'primary',
  Abandoned: 'warning',
  Completed: 'success',
};

const STATUS_ICON_MAP = {
  Idea: 'bi-lightbulb',
  'In progress': 'bi-hammer',
  Abandoned: 'bi-archive',
  Completed: 'bi-check-circle',
};

/**
 * Semantic badge supporting general variants and Dev-Collab project statuses
 * (Idea, In progress, Abandoned, Completed).
 */
export function Badge({
  children,
  variant = 'neutral',
  status = null,
  icon = null,
  className = '',
}) {
  const normalizedStatus = status ? STATUS_LABEL_MAP[status] || status : null;
  const resolvedVariant = normalizedStatus
    ? STATUS_VARIANT_MAP[normalizedStatus] || 'neutral'
    : variant;
  const resolvedIcon = icon || (normalizedStatus ? STATUS_ICON_MAP[normalizedStatus] : null);

  return (
    <span className={`dc-badge dc-badge-${resolvedVariant} ${className}`.trim()}>
      {resolvedIcon && <i className={`bi ${resolvedIcon}`} aria-hidden="true" />}
      <span>{children ?? normalizedStatus}</span>
    </span>
  );
}
