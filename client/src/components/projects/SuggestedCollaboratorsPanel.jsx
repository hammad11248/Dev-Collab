import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { aiService } from '../../services/aiService.js';
import { useToast } from '../../hooks/useToast.js';
import { Card } from '../ui/Card.jsx';
import { Avatar } from '../ui/Avatar.jsx';
import { Badge } from '../ui/Badge.jsx';
import { Button } from '../ui/Button.jsx';
import { SkeletonLoader } from '../ui/SkeletonLoader.jsx';
import { EmptyState } from '../ui/EmptyState.jsx';
import { ErrorState } from '../ui/ErrorState.jsx';

/**
 * Owner-only panel on ProjectDetailsPage suggesting up to 5 compatible collaborators.
 * Works with AI ("AI-suggested") or deterministic fallback ("Based on skills").
 */
export function SuggestedCollaboratorsPanel({ project }) {
  const { addToast } = useToast();
  const hasSignals =
    (project?.techStack?.length || 0) > 0 || (project?.tags?.length || 0) > 0;

  const [state, setState] = useState({
    status: hasSignals ? 'loading' : 'empty-signals', // 'loading' | 'success' | 'error' | 'empty-signals'
    matches: [],
    source: 'basic',
    error: '',
  });
  const [refreshing, setRefreshing] = useState(false);

  const loadMatches = useCallback(
    async ({ refresh = false } = {}) => {
      if (!hasSignals || !project?._id) {
        setState({ status: 'empty-signals', matches: [], source: 'basic', error: '' });
        return;
      }

      if (refresh) {
        setRefreshing(true);
      } else {
        setState((prev) => ({ ...prev, status: 'loading', error: '' }));
      }

      try {
        const res = await aiService.getCollaboratorMatches(project._id, { refresh });
        setState({
          status: 'success',
          matches: res.data?.matches || [],
          source: res.data?.source || 'basic',
          error: '',
        });
        if (refresh) {
          addToast({
            title: 'Suggestions refreshed',
            message: 'Collaborator matches updated.',
            variant: 'success',
          });
        }
      } catch (err) {
        setState((prev) => ({
          ...prev,
          status: 'error',
          error: err.message || 'Could not load collaborator suggestions.',
        }));
      } finally {
        setRefreshing(false);
      }
    },
    [project?._id, hasSignals, addToast]
  );

  useEffect(() => {
    loadMatches({ refresh: false });
  }, [loadMatches]);

  return (
    <Card
      title="Suggested Collaborators"
      subtitle="Developers whose skills and projects align with your stack"
      headerAction={
        <div className="d-flex align-items-center gap-2 flex-wrap">
          {state.status === 'success' && (
            <Badge
              variant={state.source === 'ai' ? 'info' : 'neutral'}
              icon={state.source === 'ai' ? 'bi-stars' : 'bi-cpu'}
            >
              {state.source === 'ai' ? 'AI-suggested' : 'Based on skills'}
            </Badge>
          )}
          {hasSignals && (
            <Button
              variant="outline"
              size="sm"
              isLoading={refreshing}
              onClick={() => loadMatches({ refresh: true })}
              leftIcon={<i className="bi bi-arrow-clockwise" />}
            >
              Refresh
            </Button>
          )}
        </div>
      }
    >
      {state.status === 'empty-signals' && (
        <EmptyState
          icon="bi-tags"
          title="Add tech stack and tags to your project to get suggestions"
          description="List the technologies and tags you use in your project editor so Dev-Collab can match compatible teammates."
        />
      )}

      {state.status === 'loading' && (
        <div className="d-flex flex-column gap-3" aria-busy="true">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="p-3 rounded border" style={{ borderColor: 'var(--dc-border-subtle)' }}>
              <SkeletonLoader variant="avatar" />
            </div>
          ))}
        </div>
      )}

      {state.status === 'error' && (
        <ErrorState
          title="Suggestions unavailable"
          message={state.error}
          fixHint="Click Retry to reload collaborator matches."
          onRetry={() => loadMatches({ refresh: false })}
        />
      )}

      {state.status === 'success' && state.matches.length === 0 && (
        <EmptyState
          icon="bi-people"
          title="No matching collaborators found yet"
          description="Check back as more developers join Dev-Collab and add their skills."
        />
      )}

      {state.status === 'success' && state.matches.length > 0 && (
        <div className="d-flex flex-column gap-3" aria-live="polite">
          {state.matches.map((item) => {
            const candidate = item.user || {};
            const isOpen = candidate.availability !== 'busy';
            const pct = Math.min(100, Math.max(0, Math.round(item.matchPercent || 0)));

            return (
              <div
                key={candidate._id || candidate.username}
                className="p-3 rounded border"
                style={{ borderColor: 'var(--dc-border-subtle)' }}
              >
                <div className="d-flex flex-column flex-sm-row align-items-sm-start justify-content-between gap-3">
                  <div className="d-flex align-items-start gap-3 min-w-0 flex-grow-1">
                    <Avatar name={candidate.name} src={candidate.avatarUrl} size="md" />
                    <div className="min-w-0 flex-grow-1">
                      <div className="d-flex flex-wrap align-items-center gap-2">
                        <span className="fw-semibold">{candidate.name}</span>
                        <Link to={`/u/${candidate.username}`} className="dc-mono small">
                          @{candidate.username}
                        </Link>
                        <Badge
                          variant={isOpen ? 'success' : 'warning'}
                          icon={isOpen ? 'bi-lightning-charge' : 'bi-hourglass-split'}
                        >
                          {isOpen ? 'Open to collab' : 'Busy'}
                        </Badge>
                      </div>

                      {item.reason && (
                        <p className="small mt-1 mb-2" style={{ color: 'var(--dc-text-muted)' }}>
                          {item.reason}
                        </p>
                      )}

                      {/* Match percentage bar + accessible text */}
                      <div className="d-flex align-items-center gap-2" style={{ maxWidth: 280 }}>
                        <div
                          role="progressbar"
                          aria-label={`Match score for ${candidate.name}`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={pct}
                          className="rounded-pill overflow-hidden flex-grow-1"
                          style={{ height: 8, backgroundColor: 'var(--dc-neutral-soft)' }}
                        >
                          <div
                            style={{
                              width: `${pct}%`,
                              height: '100%',
                              backgroundColor:
                                pct >= 75
                                  ? 'var(--dc-success)'
                                  : pct >= 50
                                    ? 'var(--dc-primary-bg)'
                                    : 'var(--dc-warning)',
                            }}
                          />
                        </div>
                        <span className="dc-mono small fw-semibold">{pct}% match</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex-shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled
                      title="Collaboration requests are coming soon"
                      leftIcon={<i className="bi bi-person-plus" />}
                    >
                      Connect
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
