import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { userService } from '../services/userService.js';
import { useAuth } from '../hooks/useAuth.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { Breadcrumbs } from '../components/ui/Breadcrumbs.jsx';
import { Card } from '../components/ui/Card.jsx';
import { Avatar } from '../components/ui/Avatar.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { SkeletonLoader } from '../components/ui/SkeletonLoader.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';

export function PublicProfilePage() {
  const { username } = useParams();
  const { user } = useAuth();
  const [state, setState] = useState({
    status: 'loading', // 'loading' | 'success' | 'not-found' | 'error'
    profile: null,
    error: '',
  });

  useDocumentTitle(state.profile ? `${state.profile.name} (@${state.profile.username})` : `@${username}`);

  const loadProfile = useCallback(async () => {
    setState({ status: 'loading', profile: null, error: '' });
    try {
      const response = await userService.getPublicProfile(username);
      setState({ status: 'success', profile: response.data.profile, error: '' });
    } catch (err) {
      if (err.status === 404) {
        setState({ status: 'not-found', profile: null, error: err.message });
      } else {
        setState({ status: 'error', profile: null, error: err.message });
      }
    }
  }, [username]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  if (state.status === 'loading') {
    return (
      <div className="d-flex flex-column gap-4">
        <Card>
          <SkeletonLoader variant="avatar" />
          <div className="mt-3">
            <SkeletonLoader lines={3} />
          </div>
        </Card>
        <div className="row g-3">
          <div className="col-12 col-lg-5">
            <Card>
              <SkeletonLoader lines={4} />
            </Card>
          </div>
          <div className="col-12 col-lg-7">
            <Card>
              <SkeletonLoader lines={5} />
            </Card>
          </div>
        </div>
      </div>
    );
  }

  if (state.status === 'not-found') {
    return (
      <div className="py-4" style={{ maxWidth: 540, margin: '0 auto' }}>
        <EmptyState
          icon="bi-person-x"
          title="Developer profile not found"
          description={`No active Dev-Collab profile matches "@${username}". Check the spelling or return home.`}
        />
        <div className="d-flex justify-content-center gap-2 mt-3">
          <Link to="/" className="dc-btn dc-btn-primary">
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  if (state.status === 'error') {
    return (
      <ErrorState
        title="Could not load profile"
        message={state.error}
        fixHint="Verify the API server is running and try again."
        onRetry={loadProfile}
      />
    );
  }

  const profile = state.profile;
  const isOwner = Boolean(user?.username && user.username === profile.username);
  const isOpen = profile.availability !== 'busy';

  const linkItems = [
    { key: 'github', label: 'GitHub', icon: 'bi-github', url: profile.links?.github },
    { key: 'linkedin', label: 'LinkedIn', icon: 'bi-linkedin', url: profile.links?.linkedin },
    { key: 'portfolio', label: 'Portfolio', icon: 'bi-globe2', url: profile.links?.portfolio },
  ].filter((item) => Boolean(item.url));

  return (
    <div className="d-flex flex-column gap-4">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: `@${profile.username}` }]} />

      {/* Header Card */}
      <Card>
        <div className="d-flex flex-column flex-md-row align-items-md-start justify-content-between gap-4">
          <div className="d-flex flex-column flex-sm-row align-items-sm-center gap-3 min-w-0">
            <Avatar name={profile.name} src={profile.avatarUrl} size="lg" />
            <div className="min-w-0">
              <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                <h1 className="h3 fw-bold mb-0">{profile.name}</h1>
                <Badge
                  variant={isOpen ? 'success' : 'warning'}
                  icon={isOpen ? 'bi-lightning-charge' : 'bi-hourglass-split'}
                >
                  {isOpen ? 'Open to collab' : 'Busy'}
                </Badge>
              </div>
              <div className="dc-mono small mb-2" style={{ color: 'var(--dc-text-muted)' }}>
                @{profile.username}
                {profile.location && (
                  <>
                    {' · '}
                    <i className="bi bi-geo-alt me-1" aria-hidden="true" />
                    {profile.location}
                  </>
                )}
              </div>
              {profile.headline ? (
                <p className="mb-0 fw-medium">{profile.headline}</p>
              ) : (
                <p className="mb-0 small" style={{ color: 'var(--dc-text-muted)' }}>
                  No headline added yet.
                </p>
              )}
            </div>
          </div>

          <div className="d-flex flex-wrap gap-2 flex-shrink-0">
            {isOwner && (
              <Link to="/profile/edit" className="dc-btn dc-btn-primary">
                <i className="bi bi-pencil-square" aria-hidden="true" />
                <span>Edit profile</span>
              </Link>
            )}
            <Button
              variant="outline"
              disabled
              title="Available in the Collaborators module"
              leftIcon={<i className="bi bi-person-plus" />}
            >
              Connect
            </Button>
            <Button
              variant="outline"
              disabled
              title="Available in the Chat module"
              leftIcon={<i className="bi bi-chat-dots" />}
            >
              Message
            </Button>
          </div>
        </div>

        {linkItems.length > 0 && (
          <div
            className="d-flex flex-wrap gap-2 pt-3 mt-3"
            style={{ borderTop: '1px solid var(--dc-border-subtle)' }}
          >
            {linkItems.map((item) => (
              <a
                key={item.key}
                href={item.url}
                target="_blank"
                rel="noreferrer noopener"
                className="dc-btn dc-btn-ghost dc-btn-sm border"
                style={{ borderColor: 'var(--dc-border)' }}
              >
                <i className={`bi ${item.icon}`} aria-hidden="true" />
                <span>{item.label}</span>
                <i className="bi bi-box-arrow-up-right small" aria-hidden="true" />
              </a>
            ))}
          </div>
        )}
      </Card>

      <div className="row g-4">
        {/* Left column: About + Skills */}
        <div className="col-12 col-lg-5 d-flex flex-column gap-4">
          <Card title="About">
            {profile.bio ? (
              <p className="mb-0" style={{ whiteSpace: 'pre-line' }}>
                {profile.bio}
              </p>
            ) : (
              <p className="mb-0 small" style={{ color: 'var(--dc-text-muted)' }}>
                {isOwner
                  ? 'Tell collaborators about what you are learning or building in Edit profile.'
                  : `${profile.name} hasn't written a bio yet.`}
              </p>
            )}
          </Card>

          <Card title="Skills & Stack" subtitle={`${profile.skills?.length || 0} listed`}>
            {profile.skills?.length > 0 ? (
              <div className="d-flex flex-wrap gap-2">
                {profile.skills.map((skill) => (
                  <Badge key={skill} variant="primary" className="dc-mono">
                    {skill}
                  </Badge>
                ))}
              </div>
            ) : (
              <EmptyState
                icon="bi-tags"
                title="No skills listed"
                description="Skills will appear here once added."
              />
            )}
          </Card>
        </div>

        {/* Right column: Experience Timeline + Projects Placeholder */}
        <div className="col-12 col-lg-7 d-flex flex-column gap-4">
          <Card title="Experience" subtitle="Roles, internships, and collaborative builds">
            {profile.experience?.length > 0 ? (
              <ol className="list-unstyled mb-0 d-flex flex-column gap-3">
                {profile.experience.map((item, idx) => (
                  <li
                    key={item._id || `${item.title}-${idx}`}
                    className="position-relative ps-4"
                    style={{
                      borderLeft: '2px solid var(--dc-border)',
                    }}
                  >
                    <span
                      className="position-absolute rounded-circle"
                      style={{
                        width: 12,
                        height: 12,
                        left: -7,
                        top: 6,
                        backgroundColor: 'var(--dc-primary-bg)',
                        border: '2px solid var(--dc-surface)',
                      }}
                      aria-hidden="true"
                    />
                    <div className="fw-semibold">{item.title}</div>
                    <div className="small mb-1" style={{ color: 'var(--dc-text-muted)' }}>
                      {item.company} ·{' '}
                      <span className="dc-mono">
                        {item.from} – {item.to || 'Present'}
                      </span>
                    </div>
                    {item.description && (
                      <p className="small mb-0" style={{ color: 'var(--dc-text-muted)' }}>
                        {item.description}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            ) : (
              <EmptyState
                icon="bi-briefcase"
                title="No experience entries yet"
                description="Work history, hackathons, and project teams will show up here."
              />
            )}
          </Card>

          <Card title="Projects" subtitle="Shared Idea, In progress, Abandoned & Completed work">
            <EmptyState
              icon="bi-kanban"
              title="Projects showcase coming soon"
              description="User projects will populate here automatically once the Projects module is implemented."
            />
          </Card>
        </div>
      </div>
    </div>
  );
}
