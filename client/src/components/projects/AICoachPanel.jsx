import { useId, useState } from 'react';
import { aiService } from '../../services/aiService.js';
import { useToast } from '../../hooks/useToast.js';
import { Card } from '../ui/Card.jsx';
import { Button } from '../ui/Button.jsx';
import { Badge } from '../ui/Badge.jsx';
import { SkeletonLoader } from '../ui/SkeletonLoader.jsx';
import { ErrorState } from '../ui/ErrorState.jsx';
import { ChipListInput } from './ChipListInput.jsx';

function SuggestionField({
  label,
  isEditing,
  isAccepted,
  onToggleEdit,
  onAccept,
  previewContent,
  editContent,
}) {
  return (
    <div
      className="p-3 rounded border"
      style={{
        borderColor: isAccepted ? 'var(--dc-success)' : 'var(--dc-border-subtle)',
        backgroundColor: 'var(--dc-surface)',
      }}
    >
      <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap mb-2">
        <div className="d-flex align-items-center gap-2">
          <span className="fw-semibold small">{label}</span>
          <Badge variant="info" icon="bi-stars">
            AI-generated
          </Badge>
          {isAccepted && (
            <Badge variant="success" icon="bi-check2">
              Accepted
            </Badge>
          )}
        </div>

        <div className="d-flex align-items-center gap-2">
          <Button variant="ghost" size="sm" onClick={onToggleEdit}>
            {isEditing ? 'Done editing' : 'Edit'}
          </Button>
          <Button variant="primary" size="sm" onClick={onAccept}>
            Accept
          </Button>
        </div>
      </div>

      {isEditing ? editContent : previewContent}
    </div>
  );
}

/**
 * Interactive AI Project Coach panel for Step 2 (Details) of ProjectWizardPage.
 * Never overwrites wizard fields without explicit Accept clicks.
 */
export function AICoachPanel({
  status,
  category,
  techStack,
  isForSale,
  onAcceptField,
  onClose,
}) {
  const { addToast } = useToast();
  const notesId = useId();

  const [notes, setNotes] = useState('');
  const [notesError, setNotesError] = useState('');
  const [requestState, setRequestState] = useState('idle'); // 'idle' | 'loading' | 'success' | 'error'
  const [apiError, setApiError] = useState('');
  const [draft, setDraft] = useState(null);
  const [editingFields, setEditingFields] = useState({});
  const [acceptedFields, setAcceptedFields] = useState({});
  const [liveStatus, setLiveStatus] = useState('');

  const handleGenerate = async () => {
    const trimmed = notes.trim();
    if (trimmed.length < 20) {
      setNotesError('Enter at least 20 characters of rough notes so the AI Coach can help.');
      return;
    }
    if (trimmed.length > 3000) {
      setNotesError('Notes must be 3,000 characters or fewer.');
      return;
    }

    setNotesError('');
    setApiError('');
    setRequestState('loading');
    setLiveStatus('Generating AI project suggestions...');

    try {
      const res = await aiService.coachProject({
        notes: trimmed,
        status,
        category,
        techStack,
        isForSale: Boolean(isForSale),
      });

      const suggestion = res.data?.suggestion;
      const midpoint = suggestion?.priceSuggestion
        ? Math.round((suggestion.priceSuggestion.min + suggestion.priceSuggestion.max) / 2)
        : 0;

      setDraft({
        ...suggestion,
        acceptedPriceValue: midpoint,
      });
      setEditingFields({});
      setAcceptedFields({});
      setRequestState('success');
      setLiveStatus('AI-generated suggestions are ready. Review and accept individual fields.');
    } catch (err) {
      setApiError(
        err.message || 'AI Coach is unavailable right now. You can continue filling fields manually.'
      );
      setRequestState('error');
      setLiveStatus('AI Coach request failed.');
    }
  };

  const toggleEdit = (field) => {
    setEditingFields((prev) => ({ ...prev, [field]: !prev[field] }));
  };

  const acceptField = (field, value, displayName) => {
    onAcceptField(field, value);
    setAcceptedFields((prev) => ({ ...prev, [field]: true }));
    setEditingFields((prev) => ({ ...prev, [field]: false }));
    setLiveStatus(`Accepted AI-generated ${displayName}.`);
    addToast({
      title: `${displayName} applied`,
      message: 'Copied AI suggestion into the project wizard.',
      variant: 'success',
    });
  };

  return (
    <Card
      className="mb-4"
      style={{ borderColor: 'var(--dc-primary)', backgroundColor: 'var(--dc-bg-subtle)' }}
      title="AI Project Coach"
      subtitle="Turn rough notes into editable suggestions. Nothing in your project changes until you click Accept."
      headerAction={
        <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close AI Coach">
          <i className="bi bi-x-lg" aria-hidden="true" />
        </Button>
      }
    >
      <div className="mb-3">
        <div className="d-flex justify-content-between align-items-center mb-1">
          <label htmlFor={notesId} className="form-label fw-medium mb-0">
            Rough project notes
          </label>
          <span className="dc-mono small" style={{ color: 'var(--dc-text-muted)' }}>
            {notes.trim().length} / 3000
          </span>
        </div>

        <textarea
          id={notesId}
          rows={4}
          className={`form-control ${notesError ? 'is-invalid' : ''}`}
          placeholder="Describe what you built, what works, what broke or isn't finished yet, and what stack you used..."
          value={notes}
          onChange={(e) => {
            setNotes(e.target.value);
            if (notesError) setNotesError('');
          }}
        />
        <div className="form-text" style={{ color: 'var(--dc-text-muted)' }}>
          Minimum 20 characters. Treated strictly as project notes; uncertain items are flagged
          rather than invented.
        </div>

        {notesError && (
          <div role="alert" className="small mt-1" style={{ color: 'var(--dc-danger-text)' }}>
            {notesError}
          </div>
        )}
      </div>

      <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
        <Button
          type="button"
          variant="primary"
          size="sm"
          isLoading={requestState === 'loading'}
          onClick={handleGenerate}
          leftIcon={<i className="bi bi-stars" />}
        >
          {requestState === 'loading'
            ? 'Generating...'
            : draft
              ? 'Regenerate'
              : 'Generate suggestions'}
        </Button>
        {!isForSale && (
          <span className="small" style={{ color: 'var(--dc-text-muted)' }}>
            Tip: Enable &ldquo;List this project for sale&rdquo; in Step 4 if you want a price range
            suggestion.
          </span>
        )}
      </div>

      {/* Live region for loading & results */}
      <div aria-live="polite" className="visually-hidden">
        {liveStatus}
      </div>

      {requestState === 'loading' && (
        <div aria-busy="true">
          <SkeletonLoader lines={5} />
        </div>
      )}

      {requestState === 'error' && (
        <ErrorState
          title="AI Coach unavailable"
          message={apiError}
          fixHint="You can retry below or close the panel and continue editing manually."
          onRetry={handleGenerate}
          retryLabel="Retry"
        />
      )}

      {requestState === 'success' && draft && (
        <div className="d-flex flex-column gap-3">
          <div className="small fw-medium" style={{ color: 'var(--dc-text-muted)' }}>
            Review these AI-generated suggestions and click Accept on any field you want to keep:
          </div>

          {/* Title */}
          <SuggestionField
            label="Title"
            isEditing={Boolean(editingFields.title)}
            isAccepted={Boolean(acceptedFields.title)}
            onToggleEdit={() => toggleEdit('title')}
            onAccept={() => acceptField('title', draft.title, 'Title')}
            previewContent={<div className="fw-semibold">{draft.title}</div>}
            editContent={
              <input
                type="text"
                className="form-control"
                value={draft.title}
                onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
                aria-label="Edit AI-generated title"
              />
            }
          />

          {/* Summary */}
          <SuggestionField
            label="Summary"
            isEditing={Boolean(editingFields.summary)}
            isAccepted={Boolean(acceptedFields.summary)}
            onToggleEdit={() => toggleEdit('summary')}
            onAccept={() => acceptField('summary', draft.summary, 'Summary')}
            previewContent={
              <p className="small mb-0" style={{ color: 'var(--dc-text-muted)' }}>
                {draft.summary}
              </p>
            }
            editContent={
              <textarea
                rows={2}
                className="form-control"
                value={draft.summary}
                onChange={(e) => setDraft((prev) => ({ ...prev, summary: e.target.value }))}
                aria-label="Edit AI-generated summary"
              />
            }
          />

          {/* Description */}
          <SuggestionField
            label="Description (Markdown)"
            isEditing={Boolean(editingFields.description)}
            isAccepted={Boolean(acceptedFields.description)}
            onToggleEdit={() => toggleEdit('description')}
            onAccept={() => acceptField('description', draft.description, 'Description')}
            previewContent={
              <pre
                className="dc-mono small mb-0 p-2 rounded"
                style={{
                  whiteSpace: 'pre-wrap',
                  backgroundColor: 'var(--dc-bg-subtle)',
                  maxHeight: 200,
                  overflowY: 'auto',
                }}
              >
                {draft.description}
              </pre>
            }
            editContent={
              <textarea
                rows={6}
                className="form-control dc-mono small"
                value={draft.description}
                onChange={(e) => setDraft((prev) => ({ ...prev, description: e.target.value }))}
                aria-label="Edit AI-generated description"
              />
            }
          />

          {/* Tech Stack */}
          <SuggestionField
            label="Tech Stack"
            isEditing={Boolean(editingFields.techStack)}
            isAccepted={Boolean(acceptedFields.techStack)}
            onToggleEdit={() => toggleEdit('techStack')}
            onAccept={() => acceptField('techStack', draft.techStack, 'Tech stack')}
            previewContent={
              <div className="d-flex flex-wrap gap-2">
                {(draft.techStack || []).map((item) => (
                  <Badge key={item} variant="primary" className="dc-mono">
                    {item}
                  </Badge>
                ))}
              </div>
            }
            editContent={
              <ChipListInput
                label="Edit AI-generated tech stack"
                placeholder="Add technology"
                items={draft.techStack || []}
                maxItems={10}
                onChange={(next) => setDraft((prev) => ({ ...prev, techStack: next }))}
              />
            }
          />

          {/* Tags */}
          <SuggestionField
            label="Tags"
            isEditing={Boolean(editingFields.tags)}
            isAccepted={Boolean(acceptedFields.tags)}
            onToggleEdit={() => toggleEdit('tags')}
            onAccept={() => acceptField('tags', draft.tags, 'Tags')}
            previewContent={
              <div className="d-flex flex-wrap gap-2">
                {(draft.tags || []).map((item) => (
                  <Badge key={item} variant="neutral" className="dc-mono">
                    #{item}
                  </Badge>
                ))}
              </div>
            }
            editContent={
              <ChipListInput
                label="Edit AI-generated tags"
                placeholder="Add tag"
                items={draft.tags || []}
                maxItems={8}
                onChange={(next) => setDraft((prev) => ({ ...prev, tags: next }))}
              />
            }
          />

          {/* Price Suggestion (ONLY shown when project is already marked for sale) */}
          {isForSale && draft.priceSuggestion && (
            <SuggestionField
              label="Price Range Suggestion"
              isEditing={Boolean(editingFields.price)}
              isAccepted={Boolean(acceptedFields.price)}
              onToggleEdit={() => toggleEdit('price')}
              onAccept={() =>
                acceptField('price', Number(draft.acceptedPriceValue) || 0, 'Price suggestion')
              }
              previewContent={
                <div>
                  <div className="dc-mono fw-semibold mb-1">
                    Suggested range: ${draft.priceSuggestion.min} – ${draft.priceSuggestion.max}{' '}
                    {draft.priceSuggestion.currency} (accepting sets midpoint: $
                    {draft.acceptedPriceValue})
                  </div>
                  <p className="small mb-0" style={{ color: 'var(--dc-text-muted)' }}>
                    {draft.priceSuggestion.reasoning}
                  </p>
                </div>
              }
              editContent={
                <div>
                  <label htmlFor="ai-price-input" className="form-label small fw-medium">
                    Price to apply (USD)
                  </label>
                  <input
                    id="ai-price-input"
                    type="number"
                    min={0}
                    className="form-control"
                    style={{ maxWidth: 200 }}
                    value={draft.acceptedPriceValue}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        acceptedPriceValue: Number(e.target.value),
                      }))
                    }
                  />
                </div>
              }
            />
          )}
        </div>
      )}
    </Card>
  );
}
