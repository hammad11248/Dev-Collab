import { useMemo } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';

marked.setOptions({
  breaks: true,
  gfm: true,
});

/**
 * Safely parses and sanitizes Markdown content using marked + DOMPurify.
 */
export function MarkdownPreview({ content = '', emptyText = 'No detailed description provided yet.' }) {
  const cleanHtml = useMemo(() => {
    if (!content || !content.trim()) return '';
    const rawHtml = marked.parse(content);
    return DOMPurify.sanitize(rawHtml);
  }, [content]);

  if (!cleanHtml) {
    return (
      <p className="mb-0 small" style={{ color: 'var(--dc-text-muted)' }}>
        {emptyText}
      </p>
    );
  }

  return (
    <div
      className="dc-markdown"
      dangerouslySetInnerHTML={{ __html: cleanHtml }}
    />
  );
}
