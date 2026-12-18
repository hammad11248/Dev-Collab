import { Modal } from 'react-bootstrap';
import { Button } from './Button.jsx';

/**
 * Confirmation dialog for destructive or important user actions.
 */
export function ConfirmModal({
  show,
  title = 'Confirm action',
  message = 'Are you sure you want to continue?',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  isLoading = false,
  confirmDisabled = false,
  onConfirm,
  onCancel,
  children = null,
}) {
  return (
    <Modal show={show} onHide={onCancel} centered aria-labelledby="dc-confirm-modal-title">
      <Modal.Header closeButton>
        <Modal.Title id="dc-confirm-modal-title" className="h5 fw-semibold">
          {title}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <p className={children ? 'mb-3' : 'mb-0'} style={{ color: 'var(--dc-text-muted)' }}>
          {message}
        </p>
        {children}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={onCancel} disabled={isLoading}>
          {cancelLabel}
        </Button>
        <Button
          variant={variant}
          onClick={onConfirm}
          isLoading={isLoading}
          disabled={confirmDisabled}
        >
          {confirmLabel}
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
