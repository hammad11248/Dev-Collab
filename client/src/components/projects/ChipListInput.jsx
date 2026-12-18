import { useState } from 'react';
import { Button } from '../ui/Button.jsx';

/**
 * Reusable chip-based tag/techStack editor for Project Wizard.
 */
export function ChipListInput({
  label,
  placeholder,
  helperText,
  items = [],
  maxItems = 15,
  suggestions = [],
  onChange,
}) {
  const [input, setInput] = useState('');
  const [feedback, setFeedback] = useState('');

  const addChip = (raw) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    if (trimmed.length > 40) {
      setFeedback('Each item must be 40 characters or fewer.');
      return;
    }
    if (items.length >= maxItems) {
      setFeedback(`Maximum of ${maxItems} items reached.`);
      return;
    }
    if (items.some((item) => item.toLowerCase() === trimmed.toLowerCase())) {
      setFeedback(`"${trimmed}" is already added.`);
      return;
    }

    setFeedback('');
    onChange([...items, trimmed]);
    setInput('');
  };

  const removeChip = (target) => {
    setFeedback('');
    onChange(items.filter((item) => item !== target));
  };

  const availableSuggestions = suggestions.filter(
    (s) => !items.some((item) => item.toLowerCase() === s.toLowerCase())
  );

  return (
    <div className="mb-3">
      <div className="d-flex justify-content-between align-items-center mb-1">
        <span className="form-label fw-medium mb-0">{label}</span>
        <span className="dc-mono small" style={{ color: 'var(--dc-text-muted)' }}>
          {items.length} / {maxItems}
        </span>
      </div>

      <div className="d-flex gap-2 mb-2">
        <input
          type="text"
          className="form-control"
          placeholder={placeholder}
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            if (feedback) setFeedback('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addChip(input);
            }
          }}
          disabled={items.length >= maxItems}
          aria-label={label}
        />
        <Button
          type="button"
          variant="outline"
          onClick={() => addChip(input)}
          disabled={!input.trim() || items.length >= maxItems}
        >
          Add
        </Button>
      </div>

      {helperText && (
        <div className="form-text mb-2" style={{ color: 'var(--dc-text-muted)' }}>
          {helperText}
        </div>
      )}

      {feedback && (
        <div role="alert" className="small mb-2" style={{ color: 'var(--dc-danger-text)' }}>
          {feedback}
        </div>
      )}

      {availableSuggestions.length > 0 && items.length < maxItems && (
        <div className="d-flex flex-wrap gap-1 mb-2">
          {availableSuggestions.slice(0, 6).map((s) => (
            <button
              key={s}
              type="button"
              className="dc-btn dc-btn-ghost dc-btn-sm border"
              style={{ borderColor: 'var(--dc-border)' }}
              onClick={() => addChip(s)}
            >
              <i className="bi bi-plus" aria-hidden="true" />
              <span>{s}</span>
            </button>
          ))}
        </div>
      )}

      {items.length > 0 && (
        <div className="d-flex flex-wrap gap-2">
          {items.map((item) => (
            <button
              key={item}
              type="button"
              className="dc-btn dc-btn-sm rounded-pill"
              style={{
                backgroundColor: 'var(--dc-primary-soft)',
                color: 'var(--dc-primary-soft-text)',
              }}
              onClick={() => removeChip(item)}
              aria-label={`Remove ${item}`}
            >
              <span className="dc-mono">{item}</span>
              <i className="bi bi-x-lg" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
