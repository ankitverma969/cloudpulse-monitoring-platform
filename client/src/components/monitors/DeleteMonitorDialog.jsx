import { useEffect, useRef } from 'react';

export function DeleteMonitorDialog({ monitor, isDeleting, errorMessage, onConfirm, onCancel }) {
  const cancelBtnRef = useRef(null);

  useEffect(() => {
    if (!monitor) {
      return undefined;
    }

    cancelBtnRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === 'Escape' && !isDeleting) {
        onCancel();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [monitor, isDeleting, onCancel]);

  if (!monitor) {
    return null;
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <div
        className="card modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-monitor-title"
      >
        <h2 id="delete-monitor-title" className="modal-title">
          Delete monitor?
        </h2>
        <p className="modal-body">
          Are you sure you want to delete <strong>{monitor.name}</strong>? Check history for this
          monitor will be removed, while historical incidents remain preserved for auditability.
        </p>

        {errorMessage ? (
          <div className="alert alert-danger" role="alert">
            {errorMessage}
          </div>
        ) : null}

        <div className="modal-actions">
          <button
            ref={cancelBtnRef}
            type="button"
            className="btn btn-secondary"
            onClick={onCancel}
            disabled={isDeleting}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={onConfirm}
            disabled={isDeleting}
          >
            {isDeleting ? 'Deleting...' : 'Delete Monitor'}
          </button>
        </div>
      </div>
    </div>
  );
}
