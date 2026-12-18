import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { projectService } from '../../services/projectService.js';
import {
  addRecentSearch,
  clearRecentSearches,
  getRecentSearches,
} from '../../services/recentSearches.js';

const TYPE_ICON = {
  project: 'bi-kanban',
  tech: 'bi-cpu',
  tag: 'bi-hash',
  recent: 'bi-clock-history',
};

/**
 * Accessible search bar with:
 * - Debounced API suggestions (GET /api/search/suggestions?q=)
 * - Local recent searches with Clear option
 * - Keyboard navigation (ArrowUp, ArrowDown, Enter, Escape)
 * - Optional "/" global shortcut to focus
 */
export function SearchBar({
  value: controlledValue,
  onChange: onControlledChange,
  onSubmitSearch = null,
  placeholder = 'Search projects, tech stack, or tags... (Press /)',
  ariaLabel = 'Search projects',
  enableSlashShortcut = false,
  slashPriority = 1,
  size = 'md', // 'md' | 'lg'
  className = '',
}) {
  const navigate = useNavigate();
  const inputId = useId();
  const listboxId = useId();
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  const [internalValue, setInternalValue] = useState(controlledValue ?? '');
  const query = controlledValue !== undefined ? controlledValue : internalValue;

  const setQuery = (next) => {
    if (controlledValue === undefined) {
      setInternalValue(next);
    }
    onControlledChange?.(next);
  };

  const [isOpen, setIsOpen] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [recentSearches, setRecentSearches] = useState(getRecentSearches);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [isLoading, setIsLoading] = useState(false);

  // Sync "/" global shortcut when not typing in another field
  useEffect(() => {
    if (!enableSlashShortcut) return undefined;

    const handleGlobalKeyDown = (event) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;

      const target = event.target;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target?.isContentEditable
      ) {
        return;
      }

      // If a higher-priority page search bar is mounted, defer to it
      if (slashPriority === 0 && document.querySelector('[data-dc-primary-search="true"]')) {
        return;
      }

      event.preventDefault();
      inputRef.current?.focus();
      setRecentSearches(getRecentSearches());
      setIsOpen(true);
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [enableSlashShortcut, slashPriority]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Debounced suggestions fetch (ignores < 2 chars)
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setIsLoading(false);
      return undefined;
    }

    let cancelled = false;
    setIsLoading(true);

    const timer = setTimeout(async () => {
      try {
        const res = await projectService.getSearchSuggestions(trimmed);
        if (!cancelled) {
          setSuggestions(res.data?.items || []);
          setActiveIndex(-1);
        }
      } catch {
        if (!cancelled) setSuggestions([]);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const trimmedQuery = query.trim();
  const showRecent = isOpen && trimmedQuery.length < 2 && recentSearches.length > 0;
  const showSuggestions = isOpen && trimmedQuery.length >= 2;

  const menuItems = showRecent
    ? recentSearches.map((label) => ({ label, type: 'recent' }))
    : showSuggestions
      ? suggestions
      : [];

  const executeSearch = (rawTerm) => {
    const term = String(rawTerm ?? query).trim();
    if (term) {
      setRecentSearches(addRecentSearch(term));
    }
    setIsOpen(false);
    setActiveIndex(-1);

    if (onSubmitSearch) {
      onSubmitSearch(term);
    } else {
      navigate(term ? `/projects?q=${encodeURIComponent(term)}` : '/projects');
    }
  };

  const handleSelectItem = (item) => {
    if (item.type === 'project' && item.slug) {
      setRecentSearches(addRecentSearch(item.label));
      setIsOpen(false);
      setActiveIndex(-1);
      navigate(`/projects/${item.slug}`);
      return;
    }

    if (item.type === 'tech') {
      setIsOpen(false);
      setActiveIndex(-1);
      navigate(`/projects?techStack=${encodeURIComponent(item.label)}`);
      return;
    }

    setQuery(item.label);
    executeSearch(item.label);
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      setIsOpen(false);
      setActiveIndex(-1);
      return;
    }

    if (event.key === 'ArrowDown') {
      if (!isOpen) setIsOpen(true);
      if (menuItems.length > 0) {
        event.preventDefault();
        setActiveIndex((prev) => (prev + 1) % menuItems.length);
      }
      return;
    }

    if (event.key === 'ArrowUp') {
      if (menuItems.length > 0) {
        event.preventDefault();
        setActiveIndex((prev) => (prev <= 0 ? menuItems.length - 1 : prev - 1));
      }
      return;
    }

    if (event.key === 'Enter') {
      if (isOpen && activeIndex >= 0 && menuItems[activeIndex]) {
        event.preventDefault();
        handleSelectItem(menuItems[activeIndex]);
      }
    }
  };

  const handleFormSubmit = (event) => {
    event.preventDefault();
    executeSearch(query);
  };

  const handleClearRecent = () => {
    setRecentSearches(clearRecentSearches());
    setActiveIndex(-1);
  };

  return (
    <div ref={containerRef} className={`position-relative ${className}`.trim()}>
      <form onSubmit={handleFormSubmit} role="search" aria-label={ariaLabel}>
        <div className={`input-group ${size === 'lg' ? 'input-group-lg' : ''}`}>
          <input
            ref={inputRef}
            id={inputId}
            type="search"
            role="combobox"
            aria-label={ariaLabel}
            aria-expanded={isOpen && (menuItems.length > 0 || isLoading)}
            aria-controls={listboxId}
            aria-activedescendant={
              activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined
            }
            aria-autocomplete="list"
            data-dc-primary-search={slashPriority > 0 ? 'true' : undefined}
            className="form-control"
            placeholder={placeholder}
            value={query}
            onFocus={() => {
              setRecentSearches(getRecentSearches());
              setIsOpen(true);
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setIsOpen(true);
            }}
            onKeyDown={handleKeyDown}
          />
          <button
            type="submit"
            className="dc-btn dc-btn-primary"
            style={{ minWidth: 44 }}
            aria-label="Submit search"
          >
            <i className="bi bi-search" aria-hidden="true" />
            {size === 'lg' && <span className="d-none d-sm-inline">Search</span>}
          </button>
        </div>
      </form>

      {/* Dropdown: Recent searches or Suggestions */}
      {isOpen && (showRecent || showSuggestions) && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={showRecent ? 'Recent searches' : 'Search suggestions'}
          className="dc-card position-absolute start-0 end-0 mt-1 py-2"
          style={{
            zIndex: 1060,
            boxShadow: 'var(--dc-shadow-md)',
            maxHeight: 340,
            overflowY: 'auto',
          }}
        >
          {showRecent && (
            <div className="px-3 pb-1 d-flex align-items-center justify-content-between">
              <span className="small fw-semibold" style={{ color: 'var(--dc-text-muted)' }}>
                Recent searches
              </span>
              <button
                type="button"
                className="btn btn-link btn-sm p-0 text-decoration-none"
                style={{ color: 'var(--dc-primary)', minHeight: 32 }}
                onClick={handleClearRecent}
              >
                Clear
              </button>
            </div>
          )}

          {showSuggestions && isLoading && (
            <div className="px-3 py-2 small" style={{ color: 'var(--dc-text-muted)' }}>
              Searching...
            </div>
          )}

          {showSuggestions && !isLoading && menuItems.length === 0 && (
            <div className="px-3 py-2 small" style={{ color: 'var(--dc-text-muted)' }}>
              No instant matches — press Enter to search all projects.
            </div>
          )}

          {menuItems.map((item, idx) => {
            const isHighlighted = idx === activeIndex;
            return (
              <button
                key={`${item.type}-${item.label}`}
                id={`${listboxId}-opt-${idx}`}
                type="button"
                role="option"
                aria-selected={isHighlighted}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleSelectItem(item)}
                className="w-100 border-0 text-start px-3 py-2 d-flex align-items-center justify-content-between gap-2"
                style={{
                  minHeight: 44,
                  backgroundColor: isHighlighted ? 'var(--dc-primary-soft)' : 'transparent',
                  color: isHighlighted ? 'var(--dc-primary-soft-text)' : 'var(--dc-text)',
                }}
              >
                <span className="d-flex align-items-center gap-2 min-w-0">
                  <i
                    className={`bi ${TYPE_ICON[item.type] || 'bi-search'}`}
                    style={{ color: 'var(--dc-text-muted)' }}
                    aria-hidden="true"
                  />
                  <span className="text-truncate">{item.label}</span>
                </span>
                <span className="dc-mono small text-uppercase" style={{ color: 'var(--dc-text-muted)' }}>
                  {item.type}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
