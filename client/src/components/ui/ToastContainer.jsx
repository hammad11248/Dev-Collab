import { useToast } from '../../hooks/useToast.js';

const VARIANT_META = {
  success: { icon: 'bi-check-circle-fill', color: 'var(--dc-success)' },
  error: { icon: 'bi-x-circle-fill', color: 'var(--dc-danger)' },
  warning: { icon: 'bi-exclamation-triangle-fill', color: 'var(--dc-warning)' },
  info: { icon: 'bi-info-circle-fill', color: 'var(--dc-info)' },
};

/**
 * Accessible live region rendering active toast notifications with optional action button.
 */
export function ToastContainer() {
  const { toasts, removeToast } = useToast();

  return (
    <div
      className="position-fixed bottom-0 end-0 p-3 d-flex flex-column gap-2"
      style={{ zIndex: 1080, maxWidth: 400, width: '100%' }}
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map((toast) => {
        const meta = VARIANT_META[toast.variant] || VARIANT_META.info;
        return (
          <div
            key={toast.id}
            role="status"
            className="dc-card p-3 d-flex align-items-start gap-2"
            style={{
              boxShadow: 'var(--dc-shadow-md)',
              borderLeft: `4px solid ${meta.color}`,
            }}
          >
            <i
              className={`bi ${meta.icon} mt-1 flex-shrink-0`}
              style={{ color: meta.color }}
              aria-hidden="true"
            />
            <div className="flex-grow-1 min-w-0">
              {toast.title && <div className="fw-semibold small">{toast.title}</div>}
              {toast.message && (
                <div className="small" style={{ color: 'var(--dc-text-muted)' }}>
                  {toast.message}
                </div>
              )}
              {toast.action && (
                <div className="mt-2">
                  <button
                    type="button"
                    className="dc-btn dc-btn-outline dc-btn-sm"
                    onClick={async () => {
                      await toast.action.onClick?.();
                      removeToast(toast.id);
                    }}
                  >
                    {toast.action.label}
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              className="dc-btn dc-btn-ghost p-0"
              style={{ minWidth: 44, minHeight: 44 }}
              aria-label="Dismiss notification"
            >
              <i className="bi bi-x-lg" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
