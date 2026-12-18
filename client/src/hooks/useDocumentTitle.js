import { useEffect } from 'react';

export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · Dev-Collab` : 'Dev-Collab';
  }, [title]);
}
