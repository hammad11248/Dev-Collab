import { Dropdown } from 'react-bootstrap';
import { Link, useNavigate } from 'react-router-dom';
import { useTheme } from '../../hooks/useTheme.js';
import { useToast } from '../../hooks/useToast.js';
import { useAuth } from '../../hooks/useAuth.js';
import { Avatar } from '../ui/Avatar.jsx';
import { SearchBar } from '../projects/SearchBar.jsx';

/**
 * Top application bar with brand logo, live search bar, Browse link,
 * theme toggle, notifications bell placeholder, and auth-aware user menu.
 */
export function AppNavbar({ onToggleMobileSidebar }) {
  const { resolvedTheme, toggleTheme } = useTheme();
  const { addToast } = useToast();
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    addToast({
      title: 'Signed out',
      message: 'You have been signed out of Dev-Collab.',
      variant: 'info',
    });
    navigate('/login');
  };

  return (
    <header className="dc-navbar sticky-top px-3 d-flex align-items-center justify-content-between gap-2">
      <div className="d-flex align-items-center gap-2">
        <button
          type="button"
          className="dc-btn dc-btn-ghost d-md-none p-0"
          style={{ minWidth: 44, minHeight: 44 }}
          onClick={onToggleMobileSidebar}
          aria-label="Open navigation menu"
        >
          <i className="bi bi-list fs-4" aria-hidden="true" />
        </button>

        <Link
          to="/"
          className="d-flex align-items-center gap-2 text-decoration-none"
          style={{ color: 'var(--dc-text)', minHeight: 44 }}
        >
          <span
            className="d-inline-flex align-items-center justify-content-center rounded-2"
            style={{
              width: 34,
              height: 34,
              backgroundColor: 'var(--dc-primary-bg)',
              color: 'var(--dc-text-inverse)',
            }}
            aria-hidden="true"
          >
            <i className="bi bi-code-slash" />
          </span>
          <span className="fw-bold tracking-tight">Dev-Collab</span>
        </Link>

        <Link
          to="/projects"
          className="dc-btn dc-btn-ghost dc-btn-sm d-none d-lg-inline-flex ms-2"
        >
          Browse
        </Link>
      </div>

      {/* Live Search Bar */}
      <div className="d-none d-md-block flex-grow-1 mx-3" style={{ maxWidth: 420 }}>
        <SearchBar
          enableSlashShortcut
          slashPriority={0}
          placeholder="Search projects... (Press /)"
          ariaLabel="Search Dev-Collab projects"
        />
      </div>

      {/* Right actions: Theme toggle, Notifications bell, User menu */}
      <div className="d-flex align-items-center gap-2">
        <button
          type="button"
          className="dc-btn dc-btn-ghost p-0"
          style={{ minWidth: 44, minHeight: 44 }}
          onClick={toggleTheme}
          aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
          title={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
        >
          <i
            className={`bi ${resolvedTheme === 'dark' ? 'bi-sun' : 'bi-moon-stars'}`}
            aria-hidden="true"
          />
        </button>

        {/* Notifications bell placeholder */}
        <button
          type="button"
          className="dc-btn dc-btn-ghost position-relative p-0"
          style={{ minWidth: 44, minHeight: 44 }}
          onClick={() =>
            addToast({
              title: 'Notifications',
              message: 'No new notifications yet (placeholder).',
              variant: 'info',
            })
          }
          aria-label="Notifications (2 unread placeholder)"
        >
          <i className="bi bi-bell" aria-hidden="true" />
          <span
            className="position-absolute rounded-circle"
            style={{
              width: 8,
              height: 8,
              top: 10,
              right: 10,
              backgroundColor: 'var(--dc-primary)',
            }}
            aria-hidden="true"
          />
        </button>

        {/* Auth-aware User Menu */}
        {isLoading ? (
          <div
            className="dc-skeleton rounded-pill"
            style={{ width: 96, height: 36 }}
            aria-label="Loading account status"
          />
        ) : isAuthenticated ? (
          <div className="d-flex align-items-center gap-2">
            <Link
              to="/projects/new"
              className="dc-btn dc-btn-primary dc-btn-sm d-none d-sm-inline-flex"
            >
              <i className="bi bi-plus-lg" aria-hidden="true" />
              <span>New Project</span>
            </Link>

            <Dropdown align="end">
              <Dropdown.Toggle
                id="dc-user-menu"
                variant="link"
                className="dc-btn dc-btn-ghost p-1 text-decoration-none d-flex align-items-center gap-2"
                aria-label="User menu"
              >
                <Avatar name={user.name} src={user.avatarUrl} size="sm" statusDot="online" />
                <span className="d-none d-lg-inline small fw-medium">{user.name}</span>
              </Dropdown.Toggle>

              <Dropdown.Menu>
                <Dropdown.Header className="dc-mono">@{user.username}</Dropdown.Header>
                <Dropdown.Item as={Link} to="/projects/mine">
                  <i className="bi bi-kanban" aria-hidden="true" />
                  <span>My Projects</span>
                </Dropdown.Item>
                <Dropdown.Item as={Link} to="/projects/new">
                  <i className="bi bi-plus-circle" aria-hidden="true" />
                  <span>New Project</span>
                </Dropdown.Item>
                <Dropdown.Divider />
                <Dropdown.Item as={Link} to={`/u/${user.username}`}>
                  <i className="bi bi-person" aria-hidden="true" />
                  <span>View profile</span>
                </Dropdown.Item>
                <Dropdown.Item as={Link} to="/profile/edit">
                  <i className="bi bi-pencil-square" aria-hidden="true" />
                  <span>Edit profile</span>
                </Dropdown.Item>
                <Dropdown.Item as={Link} to="/settings">
                  <i className="bi bi-gear" aria-hidden="true" />
                  <span>Settings</span>
                </Dropdown.Item>
                <Dropdown.Item as={Link} to="/styleguide">
                  <i className="bi bi-palette" aria-hidden="true" />
                  <span>Design Styleguide</span>
                </Dropdown.Item>
                <Dropdown.Divider />
                <Dropdown.Item onClick={handleLogout}>
                  <i className="bi bi-box-arrow-right" aria-hidden="true" />
                  <span>Sign out</span>
                </Dropdown.Item>
              </Dropdown.Menu>
            </Dropdown>
          </div>
        ) : (
          <div className="d-flex align-items-center gap-2">
            <Link to="/login" className="dc-btn dc-btn-outline dc-btn-sm">
              Sign in
            </Link>
            <Link to="/register" className="dc-btn dc-btn-primary dc-btn-sm d-none d-sm-inline-flex">
              Register
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
