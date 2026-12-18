import { Card } from '../ui/Card.jsx';
import { Badge } from '../ui/Badge.jsx';

const COMPLETENESS_CHECKS = [
  {
    key: 'headline',
    weight: 15,
    hint: 'Add a short headline describing what you build',
    done: (u) => Boolean(u?.headline?.trim()),
  },
  {
    key: 'bio',
    weight: 20,
    hint: 'Write a brief bio so collaborators know your interests',
    done: (u) => Boolean(u?.bio?.trim()),
  },
  {
    key: 'skills',
    weight: 20,
    hint: 'Add at least one technical skill',
    done: (u) => Array.isArray(u?.skills) && u.skills.length > 0,
  },
  {
    key: 'experience',
    weight: 20,
    hint: 'Add a past role, internship, or team project under Experience',
    done: (u) => Array.isArray(u?.experience) && u.experience.length > 0,
  },
  {
    key: 'links',
    weight: 10,
    hint: 'Link your GitHub, LinkedIn, or portfolio site',
    done: (u) =>
      Boolean(u?.links?.github?.trim() || u?.links?.linkedin?.trim() || u?.links?.portfolio?.trim()),
  },
  {
    key: 'location',
    weight: 10,
    hint: 'Add your city or timezone',
    done: (u) => Boolean(u?.location?.trim()),
  },
  {
    key: 'avatarUrl',
    weight: 5,
    hint: 'Optional: add an avatar image URL',
    done: (u) => Boolean(u?.avatarUrl?.trim()),
  },
];

/**
 * Shows profile completion percentage and actionable next-step hints.
 */
export function ProfileCompletenessCard({ user }) {
  const completedWeight = COMPLETENESS_CHECKS.reduce(
    (sum, item) => sum + (item.done(user) ? item.weight : 0),
    0
  );
  const missingItems = COMPLETENESS_CHECKS.filter((item) => !item.done(user));

  const badgeVariant =
    completedWeight === 100 ? 'success' : completedWeight >= 60 ? 'primary' : 'warning';

  return (
    <Card
      title="Profile Completeness"
      subtitle={
        completedWeight === 100
          ? 'Your profile is 100% complete and ready for collaborators.'
          : 'Complete a few more details to make it easier for teams to find you.'
      }
      headerAction={<Badge variant={badgeVariant}>{completedWeight}% complete</Badge>}
    >
      <div
        role="progressbar"
        aria-label="Profile completeness"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={completedWeight}
        className="rounded-pill overflow-hidden mb-3"
        style={{ height: 10, backgroundColor: 'var(--dc-neutral-soft)' }}
      >
        <div
          style={{
            width: `${completedWeight}%`,
            height: '100%',
            backgroundColor:
              completedWeight === 100 ? 'var(--dc-success)' : 'var(--dc-primary-bg)',
            transition: 'width 200ms ease',
          }}
        />
      </div>

      {missingItems.length > 0 && (
        <div>
          <div className="small fw-semibold mb-2">Suggested next steps:</div>
          <ul className="list-unstyled mb-0 small d-flex flex-column gap-1">
            {missingItems.slice(0, 3).map((item) => (
              <li
                key={item.key}
                className="d-flex align-items-center gap-2"
                style={{ color: 'var(--dc-text-muted)' }}
              >
                <i className="bi bi-arrow-right-circle" style={{ color: 'var(--dc-primary)' }} aria-hidden="true" />
                <span>
                  {item.hint} <span className="dc-mono">(+{item.weight}%)</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
