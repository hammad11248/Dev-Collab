import { useMemo, useState } from 'react';
import { Button } from '../ui/Button.jsx';
import { EmptyState } from '../ui/EmptyState.jsx';

const SUGGESTED_SKILLS = [
  'React',
  'JavaScript',
  'TypeScript',
  'Node.js',
  'Express',
  'MongoDB',
  'PostgreSQL',
  'Python',
  'Next.js',
  'Vite',
  'Bootstrap',
  'Tailwind CSS',
  'Socket.io',
  'Docker',
  'Git',
  'GraphQL',
  'REST APIs',
  'Go',
  'Java',
  'C++',
];

/**
 * Interactive skills tag editor with autocomplete suggestions, chips, and max-15 limit.
 */
export function SkillsInput({ skills = [], onChange, maxSkills = 15 }) {
  const [query, setQuery] = useState('');
  const [feedback, setFeedback] = useState('');

  const filteredSuggestions = useMemo(() => {
    const existingLower = new Set(skills.map((s) => s.toLowerCase()));
    const q = query.trim().toLowerCase();

    return SUGGESTED_SKILLS.filter((item) => {
      if (existingLower.has(item.toLowerCase())) return false;
      return q ? item.toLowerCase().includes(q) : true;
    }).slice(0, 6);
  }, [skills, query]);

  const addSkill = (rawSkill) => {
    const trimmed = rawSkill.trim();
    if (!trimmed) return;

    if (trimmed.length > 40) {
      setFeedback('Each skill must be 40 characters or fewer.');
      return;
    }

    if (skills.length >= maxSkills) {
      setFeedback(`Maximum of ${maxSkills} skills reached. Remove one before adding another.`);
      return;
    }

    const exists = skills.some((s) => s.toLowerCase() === trimmed.toLowerCase());
    if (exists) {
      setFeedback(`"${trimmed}" is already in your skills list.`);
      return;
    }

    setFeedback('');
    onChange([...skills, trimmed]);
    setQuery('');
  };

  const removeSkill = (target) => {
    setFeedback('');
    onChange(skills.filter((s) => s !== target));
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addSkill(query);
    }
  };

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-2">
        <label htmlFor="dc-skill-input" className="form-label fw-medium mb-0">
          Add a skill
        </label>
        <span className="dc-mono small" style={{ color: 'var(--dc-text-muted)' }}>
          {skills.length} / {maxSkills}
        </span>
      </div>

      <div className="d-flex gap-2 mb-2">
        <input
          id="dc-skill-input"
          type="text"
          className="form-control"
          placeholder="Type a skill (e.g., React, Node.js) and press Enter"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (feedback) setFeedback('');
          }}
          onKeyDown={handleKeyDown}
          disabled={skills.length >= maxSkills}
          aria-describedby="dc-skill-help"
        />
        <Button
          type="button"
          variant="outline"
          onClick={() => addSkill(query)}
          disabled={!query.trim() || skills.length >= maxSkills}
        >
          Add
        </Button>
      </div>

      <div id="dc-skill-help" className="form-text mb-3" style={{ color: 'var(--dc-text-muted)' }}>
        Click a suggestion below or type your own technology, framework, or domain.
      </div>

      {feedback && (
        <div role="alert" className="small mb-3" style={{ color: 'var(--dc-danger-text)' }}>
          <i className="bi bi-exclamation-circle me-1" aria-hidden="true" />
          {feedback}
        </div>
      )}

      {/* Autocomplete suggestions */}
      {filteredSuggestions.length > 0 && skills.length < maxSkills && (
        <div className="mb-3">
          <div className="small fw-medium mb-2" style={{ color: 'var(--dc-text-muted)' }}>
            Suggestions:
          </div>
          <div className="d-flex flex-wrap gap-2">
            {filteredSuggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                className="dc-btn dc-btn-ghost dc-btn-sm border"
                style={{ borderColor: 'var(--dc-border)' }}
                onClick={() => addSkill(suggestion)}
              >
                <i className="bi bi-plus" aria-hidden="true" />
                <span>{suggestion}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Selected chips */}
      {skills.length === 0 ? (
        <EmptyState
          icon="bi-tags"
          title="No skills added yet"
          description="Add technologies you know so teammates can match with you."
        />
      ) : (
        <div className="d-flex flex-wrap gap-2" aria-label="Selected skills">
          {skills.map((skill) => (
            <button
              key={skill}
              type="button"
              onClick={() => removeSkill(skill)}
              className="dc-btn dc-btn-sm rounded-pill"
              style={{
                backgroundColor: 'var(--dc-primary-soft)',
                color: 'var(--dc-primary-soft-text)',
                borderColor: 'transparent',
              }}
              aria-label={`Remove ${skill}`}
              title={`Remove ${skill}`}
            >
              <span className="dc-mono">{skill}</span>
              <i className="bi bi-x-lg" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
