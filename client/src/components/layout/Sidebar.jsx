import { Offcanvas } from 'react-bootstrap';
import { NavLink } from 'react-router-dom';
import { useToast } from '../../hooks/useToast.js';
import { useAuth } from '../../hooks/useAuth.js';

const PRIMARY_LINKS = [
  { label: 'Home', to: '/', icon: 'bi-house', end: true },
  { label: 'Browse', to: '/projects', icon: 'bi-compass', end: true },
  { label: 'Styleguide', to: '/styleguide', icon: 'bi-palette' },
];

const UPCOMING_MODULES = [
  { label: 'Collaborators', icon: 'bi-people' },
  { label: 'Messages', icon: 'bi-chat-dots' },
  { label: 'Marketplace', icon: 'bi-bag' },
];

function SidebarContent({ onNavigate }) {
  const { addToast } = useToast();
  const { isAuthenticated, user } = useAuth();

  const authLinks = isAuthenticated
    ? [
        { label: 'My Projects', to: '/projects/mine', icon: 'bi-kanban' },
        { label: 'New Project', to: '/projects/new', icon: 'bi-plus-circle' },
        { label: 'My Profile', to: `/u/${user.username}`, icon: 'bi-person' },
        { label: 'Edit Profile', to: '/profile/edit', icon: 'bi-pencil-square' },
        { label: 'Settings', to: '/settings', icon: 'bi-gear' },
      ]
    : [
        { label: 'Sign in', to: '/login', icon: 'bi-box-arrow-in-right' },
        { label: 'Create account', to: '/register', icon: 'bi-person-plus' },
      ];

  return (
    <nav aria-label="Primary navigation" className="d-flex flex-column gap-4 h-100">
      <div>
        <div
          className="px-3 mb-2 small fw-semibold text-uppercase"
          style={{ color: 'var(--dc-text-muted)', letterSpacing: '0.04em' }}
        >
          Platform
        </div>
        <ul className="list-unstyled d-flex flex-column gap-1 mb-0">
          {[...PRIMARY_LINKS, ...authLinks].map((item) => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                end={item.end}
                onClick={onNavigate}
                className={({ isActive }) => `dc-nav-link ${isActive ? 'active' : ''}`}
              >
                <i className={`bi ${item.icon}`} aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <div
          className="px-3 mb-2 small fw-semibold text-uppercase"
          style={{ color: 'var(--dc-text-muted)', letterSpacing: '0.04em' }}
        >
          Coming Soon
        </div>
        <ul className="list-unstyled d-flex flex-column gap-1 mb-0">
          {UPCOMING_MODULES.map((item) => (
            <li key={item.label}>
              <button
                type="button"
                className="dc-nav-link w-100 border-0 bg-transparent text-start"
                onClick={() => {
                  onNavigate?.();
                  addToast({
                    title: item.label,
                    message: `${item.label} is scheduled in an upcoming milestone.`,
                    variant: 'info',
                  });
                }}
              >
                <i className={`bi ${item.icon}`} aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}

/**
 * Responsive application sidebar: fixed rail on >= 768px and Offcanvas drawer on mobile.
 */
export function Sidebar({ mobileOpen, onCloseMobile }) {
  return (
    <>
      <aside className="dc-sidebar d-none d-md-block" aria-label="Sidebar navigation">
        <SidebarContent />
      </aside>

      <Offcanvas
        show={mobileOpen}
        onHide={onCloseMobile}
        placement="start"
        aria-label="Mobile navigation"
      >
        <Offcanvas.Header closeButton>
          <Offcanvas.Title className="fw-bold">Dev-Collab</Offcanvas.Title>
        </Offcanvas.Header>
        <Offcanvas.Body>
          <SidebarContent onNavigate={onCloseMobile} />
        </Offcanvas.Body>
      </Offcanvas>
    </>
  );
}
