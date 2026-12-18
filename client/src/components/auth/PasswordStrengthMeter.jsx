const RULE_CHECKS = [
  { id: 'length', label: 'At least 8 characters', test: (v) => v.length >= 8 },
  { id: 'upper', label: 'One uppercase letter (A-Z)', test: (v) => /[A-Z]/.test(v) },
  { id: 'lower', label: 'One lowercase letter (a-z)', test: (v) => /[a-z]/.test(v) },
  { id: 'number', label: 'One number (0-9)', test: (v) => /[0-9]/.test(v) },
  { id: 'symbol', label: 'Optional symbol (!@#$...) for extra strength', test: (v) => /[^A-Za-z0-9]/.test(v) },
];

function getStrengthMeta(score) {
  if (score <= 1) return { label: 'Weak', color: 'var(--dc-danger)', percent: 25 };
  if (score === 2) return { label: 'Fair', color: 'var(--dc-warning)', percent: 50 };
  if (score === 3 || score === 4) return { label: 'Good', color: 'var(--dc-info)', percent: 75 };
  return { label: 'Strong', color: 'var(--dc-success)', percent: 100 };
}

/**
 * Accessible password strength meter with progress bar and rule checklist.
 */
export function PasswordStrengthMeter({ password = '' }) {
  const passedCount = RULE_CHECKS.reduce((acc, rule) => acc + (rule.test(password) ? 1 : 0), 0);
  const meta = getStrengthMeta(password ? passedCount : 0);

  return (
    <div className="mb-3" aria-live="polite">
      <div className="d-flex justify-content-between align-items-center small mb-1">
        <span style={{ color: 'var(--dc-text-muted)' }}>Password strength</span>
        <span className="fw-semibold" style={{ color: password ? meta.color : 'var(--dc-text-muted)' }}>
          {password ? meta.label : 'Not entered'}
        </span>
      </div>

      <div
        role="progressbar"
        aria-label="Password strength"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={password ? meta.percent : 0}
        className="rounded-pill overflow-hidden mb-2"
        style={{ height: 8, backgroundColor: 'var(--dc-neutral-soft)' }}
      >
        <div
          style={{
            width: `${password ? meta.percent : 0}%`,
            height: '100%',
            backgroundColor: meta.color,
            transition: 'width 150ms ease, background-color 150ms ease',
          }}
        />
      </div>

      <ul className="list-unstyled mb-0 small d-flex flex-column gap-1">
        {RULE_CHECKS.slice(0, 4).map((rule) => {
          const passed = rule.test(password);
          return (
            <li
              key={rule.id}
              className="d-flex align-items-center gap-2"
              style={{ color: passed ? 'var(--dc-success-text)' : 'var(--dc-text-muted)' }}
            >
              <i
                className={`bi ${passed ? 'bi-check-circle-fill' : 'bi-circle'}`}
                style={{ color: passed ? 'var(--dc-success)' : 'var(--dc-text-muted)' }}
                aria-hidden="true"
              />
              <span>{rule.label}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
