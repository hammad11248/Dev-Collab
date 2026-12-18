import { useId, useRef, useState } from 'react';

/**
 * Accessible drag-and-drop and click/keyboard file upload zone with progress indicator
 * and upfront plain-language limits.
 */
export function FileDropzone({
  label,
  limitsText,
  accept,
  isUploading = false,
  progress = 0,
  error = '',
  disabled = false,
  onFileSelected,
}) {
  const inputId = useId();
  const inputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (fileList) => {
    const file = fileList?.[0];
    if (file && onFileSelected) {
      onFileSelected(file);
    }
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (disabled || isUploading) return;
    handleFiles(e.dataTransfer?.files);
  };

  return (
    <div>
      <div className="d-flex justify-content-between align-items-baseline flex-wrap gap-1 mb-2">
        <label htmlFor={inputId} className="form-label fw-medium mb-0">
          {label}
        </label>
        <span className="small" style={{ color: 'var(--dc-text-muted)' }}>
          {limitsText}
        </span>
      </div>

      <div
        role="button"
        tabIndex={disabled || isUploading ? -1 : 0}
        aria-disabled={disabled || isUploading}
        onClick={() => !disabled && !isUploading && inputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !disabled && !isUploading) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled && !isUploading) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className="p-4 text-center rounded border"
        style={{
          borderStyle: 'dashed',
          borderWidth: 2,
          borderColor: error
            ? 'var(--dc-danger)'
            : isDragging
              ? 'var(--dc-primary)'
              : 'var(--dc-border)',
          backgroundColor: isDragging ? 'var(--dc-primary-soft)' : 'var(--dc-bg-subtle)',
          cursor: disabled || isUploading ? 'not-allowed' : 'pointer',
          minHeight: 112,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={accept}
          className="visually-hidden"
          disabled={disabled || isUploading}
          onChange={(e) => handleFiles(e.target.files)}
        />

        <i
          className="bi bi-cloud-arrow-up fs-3 mb-2"
          style={{ color: 'var(--dc-primary)' }}
          aria-hidden="true"
        />
        <div className="small fw-semibold">
          {isUploading ? `Uploading... ${progress}%` : 'Drag and drop a file here, or click to browse'}
        </div>
        <div className="small mt-1" style={{ color: 'var(--dc-text-muted)' }}>
          {limitsText}
        </div>
      </div>

      {isUploading && (
        <div
          role="progressbar"
          aria-label="Upload progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
          className="rounded-pill overflow-hidden mt-2"
          style={{ height: 8, backgroundColor: 'var(--dc-neutral-soft)' }}
        >
          <div
            style={{
              width: `${progress}%`,
              height: '100%',
              backgroundColor: 'var(--dc-primary-bg)',
              transition: 'width 150ms ease',
            }}
          />
        </div>
      )}

      {error && (
        <div role="alert" className="small mt-2 d-flex align-items-center gap-1" style={{ color: 'var(--dc-danger-text)' }}>
          <i className="bi bi-exclamation-circle" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
