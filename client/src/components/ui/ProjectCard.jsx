import { Link } from 'react-router-dom';
import { Card } from './Card.jsx';
import { Badge } from './Badge.jsx';
import { Avatar } from './Avatar.jsx';
import { Button } from './Button.jsx';

/**
 * Domain card representing a Dev-Collab project.
 * Links to /projects/:slug when slug/id is provided and shows status,
 * price/collab badge, tags, owner avatar/name, and disabled Report button.
 */
export function ProjectCard({
  slug = '',
  id = '',
  title,
  summary,
  status = 'idea',
  tags = [],
  author = { name: 'Anonymous', avatarUrl: '' },
  isForSale = false,
  price = 0,
  isOpenToCollab = true,
  hasRevivalPlan = false,
  priceLabel = null,
  collaboratorsCount = 0,
  onAction = null,
  actionLabel = 'View project',
  showReport = true,
  layout = 'grid', // 'grid' | 'list'
}) {
  const targetPath = slug ? `/projects/${slug}` : id ? `/projects/${id}` : null;

  const badgeText =
    priceLabel || (isForSale ? `$${price}` : isOpenToCollab ? 'Open to collab' : 'Showcase');

  return (
    <Card
      interactive
      className="h-100 d-flex flex-column"
      bodyClassName="d-flex flex-column flex-grow-1"
      footer={
        <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap">
          <div className="d-flex align-items-center gap-2 min-w-0">
            <Avatar name={author?.name || 'Developer'} src={author?.avatarUrl} size="sm" />
            <span className="small fw-medium text-truncate">{author?.name || 'Developer'}</span>
          </div>

          <div className="d-flex align-items-center gap-2 flex-shrink-0">
            {showReport && (
              <Button
                variant="ghost"
                size="sm"
                disabled
                title="Reporting is coming soon"
                aria-label="Report project (coming soon)"
                leftIcon={<i className="bi bi-flag" />}
              >
                <span className="d-none d-sm-inline">Report</span>
              </Button>
            )}
            {onAction ? (
              <Button variant="outline" size="sm" onClick={onAction}>
                {actionLabel}
              </Button>
            ) : (
              targetPath && (
                <Link to={targetPath} className="dc-btn dc-btn-outline dc-btn-sm">
                  {actionLabel}
                </Link>
              )
            )}
          </div>
        </div>
      }
    >
      <div className="d-flex align-items-center justify-content-between gap-2 mb-2 flex-wrap">
        <div className="d-flex align-items-center gap-1 flex-wrap">
          <Badge status={status} />
          {hasRevivalPlan && (
            <Badge variant="primary" icon="bi-map">
              Has revival plan
            </Badge>
          )}
        </div>
        {isForSale ? (
          <Badge variant="success" icon="bi-tag">
            {badgeText}
          </Badge>
        ) : (
          <Badge variant={isOpenToCollab ? 'info' : 'neutral'} icon={isOpenToCollab ? 'bi-people' : null}>
            {badgeText}
          </Badge>
        )}
      </div>

      <div className={layout === 'list' ? 'd-md-flex align-items-baseline justify-content-between gap-3' : ''}>
        <div className="flex-grow-1">
          <h3 className="h6 fw-semibold mb-2">
            {targetPath ? (
              <Link to={targetPath} style={{ color: 'var(--dc-text)' }}>
                {title}
              </Link>
            ) : (
              title
            )}
          </h3>
          <p className="small mb-3" style={{ color: 'var(--dc-text-muted)' }}>
            {summary}
          </p>
        </div>
      </div>

      <div className="d-flex flex-wrap gap-2 mb-2 mt-auto">
        {tags.map((tag) => (
          <Badge key={tag} variant="neutral" className="dc-mono">
            {tag}
          </Badge>
        ))}
      </div>

      <div className="small d-flex align-items-center gap-1" style={{ color: 'var(--dc-text-muted)' }}>
        <i className="bi bi-people" aria-hidden="true" />
        <span>
          {collaboratorsCount} {collaboratorsCount === 1 ? 'collaborator' : 'collaborators'}
        </span>
      </div>
    </Card>
  );
}
