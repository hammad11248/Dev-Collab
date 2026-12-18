import { Card } from '../ui/Card.jsx';
import { Badge } from '../ui/Badge.jsx';

/**
 * Split-screen authentication layout: brand panel on the left, form card on the right.
 */
export function AuthSplitLayout({ title, subtitle, children, footer = null }) {
  return (
    <div className="row g-4 align-items-stretch py-2 py-md-4">
      <div className="col-12 col-lg-5 d-flex">
        <div
          className="dc-card p-4 p-md-5 d-flex flex-column justify-content-between w-100"
          style={{
            background:
              'linear-gradient(155deg, var(--dc-primary-soft) 0%, var(--dc-surface) 75%)',
          }}
        >
          <div>
            <Badge variant="primary" icon="bi-code-slash" className="mb-3">
              Dev-Collab Platform
            </Badge>
            <h1 className="h3 fw-bold mb-3">
              Build together. Ship ideas, revive stalled repos, and trade completed code.
            </h1>
            <p className="mb-4" style={{ color: 'var(--dc-text-muted)' }}>
              Share projects across Idea, In progress, Abandoned, and Completed stages, connect with
              collaborators, and manage your developer workspace securely.
            </p>
          </div>

          <ul className="list-unstyled d-flex flex-column gap-3 mb-0 small">
            <li className="d-flex align-items-start gap-2">
              <i className="bi bi-shield-lock mt-1" style={{ color: 'var(--dc-primary)' }} aria-hidden="true" />
              <span>httpOnly cookie sessions with bcrypt password hashing and Zod validation.</span>
            </li>
            <li className="d-flex align-items-start gap-2">
              <i className="bi bi-people mt-1" style={{ color: 'var(--dc-primary)' }} aria-hidden="true" />
              <span>Find collaborators by stack and jump straight into active discussions.</span>
            </li>
            <li className="d-flex align-items-start gap-2">
              <i className="bi bi-universal-access mt-1" style={{ color: 'var(--dc-primary)' }} aria-hidden="true" />
              <span>Keyboard-accessible, WCAG AA contrast in both Light and Dark themes.</span>
            </li>
          </ul>
        </div>
      </div>

      <div className="col-12 col-lg-7 d-flex">
        <Card className="w-100 p-2 p-md-3" title={title} subtitle={subtitle} footer={footer}>
          {children}
        </Card>
      </div>
    </div>
  );
}
