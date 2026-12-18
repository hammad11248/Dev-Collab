import { forwardRef, useState } from 'react';
import { FormField } from '../ui/FormField.jsx';

/**
 * Password input built on FormField with an accessible 44px Show/Hide toggle.
 */
export const PasswordField = forwardRef(function PasswordField(
  { label = 'Password', className = '', ...props },
  ref
) {
  const [visible, setVisible] = useState(false);

  return (
    <FormField
      ref={ref}
      label={label}
      type={visible ? 'text' : 'password'}
      leftIcon={<i className="bi bi-lock" />}
      className={className}
      style={{ paddingRight: '3.25rem', backgroundImage: 'none' }}
      rightSlot={
        <button
          type="button"
          className="dc-btn dc-btn-ghost p-0"
          style={{ minWidth: 44, minHeight: 44 }}
          onClick={() => setVisible((prev) => !prev)}
          aria-pressed={visible}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
        >
          <i className={`bi ${visible ? 'bi-eye-slash' : 'bi-eye'}`} aria-hidden="true" />
        </button>
      }
      {...props}
    />
  );
});
