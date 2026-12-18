const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const API_ORIGIN = (() => {
  try {
    return new URL(API_BASE_URL, typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5000').origin;
  } catch {
    return '';
  }
})();

/**
 * Resolves relative backend file paths (e.g., /api/files/avatars/:id) into
 * absolute URLs using the API origin derived from VITE_API_URL.
 */
export function fileUrl(path) {
  if (!path) return '';
  if (/^(https?:|blob:|data:)/i.test(path)) {
    return path;
  }
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_ORIGIN}${normalized}`;
}
