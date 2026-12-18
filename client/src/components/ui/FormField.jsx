import { forwardRef, useId } from 'react';

/**
 * Accessible form field supporting input, textarea, and select with helper & inline error states.
 * Compatible with React Hook Form register() props.
 */
export const FormField = forwardRef(function FormField(
  {
    label,
    name,
    type = 'text',
    as = 'input',
    error = null,
    helperText = null,
    required = false,
    leftIcon = null,
    rightSlot = null,
    children = null,
    className = '',
    ...props
  },
  ref
) {
  const generatedId = useId();
  const fieldId = props.id || `${name || 'field'}-${generatedId}`;
  const helperId = helperText ? `${fieldId}-help` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  const describedBy = [helperId, errorId].filter(Boolean).join(' ') || undefined;

  const controlClass = `${as === 'select' ? 'form-select' : 'form-control'} ${
    error ? 'is-invalid' : ''
  } ${className}`.trim();

  const renderControl = () => {
    if (as === 'textarea') {
      return (
        <textarea
          ref={ref}
          id={fieldId}
          name={name}
          className={controlClass}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          required={required}
          {...props}
        />
      );
    }

    if (as === 'select') {
      return (
        <select
          ref={ref}
          id={fieldId}
          name={name}
          className={controlClass}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          required={required}
          {...props}
        >
          {children}
        </select>
      );
    }

    return (
      <input
        ref={ref}
        id={fieldId}
        name={name}
        type={type}
        className={controlClass}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        required={required}
        {...props}
      />
    );
  };

  return (
    <div className="mb-3">
      {label && (
        <label htmlFor={fieldId} className="form-label fw-medium d-flex align-items-center gap-2">
          {leftIcon && (
            <span aria-hidden="true" style={{ color: 'var(--dc-text-muted)' }}>
              {leftIcon}
            </span>
          )}
          <span>
            {label}
            {required && (
              <span className="ms-1" style={{ color: 'var(--dc-danger)' }} aria-hidden="true">
                *
              </span>
            )}
          </span>
        </label>
      )}

      {rightSlot ? (
        <div className="position-relative">
          {renderControl()}
          <div className="position-absolute top-50 end-0 translate-middle-y pe-1">
            {rightSlot}
          </div>
        </div>
      ) : (
        renderControl()
      )}

      {helperText && (
        <div id={helperId} className="form-text mt-1" style={{ color: 'var(--dc-text-muted)' }}>
          {helperText}
        </div>
      )}

      {error && (
        <div
          id={errorId}
          role="alert"
          className="small mt-1 d-flex align-items-center gap-1"
          style={{ color: 'var(--dc-danger-text)' }}
        >
          <i className="bi bi-exclamation-circle" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
});
