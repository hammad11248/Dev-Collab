import api from './api.js';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

function parseSseBlock(block) {
  let event = 'message';
  const dataLines = [];

  for (const rawLine of block.split(/\r?\n/)) {
    if (rawLine.startsWith('event:')) {
      event = rawLine.slice(6).trim();
    } else if (rawLine.startsWith('data:')) {
      dataLines.push(rawLine.slice(5).trimStart());
    }
  }

  if (dataLines.length === 0) return null;

  try {
    return {
      event,
      data: JSON.parse(dataLines.join('\n')),
    };
  } catch {
    return null;
  }
}

export const aiService = {
  coachProject(payload) {
    return api.post('/ai/project-coach', payload);
  },

  getCollaboratorMatches(projectId, { refresh = false } = {}) {
    return api.post('/ai/collaborator-match', { projectId, refresh });
  },

  getRecommendedProjects({ refresh = false } = {}) {
    return api.get('/ai/recommended-projects', {
      params: refresh ? { refresh: 'true' } : {},
    });
  },

  generateRevivalPlan(projectId) {
    return api.post('/ai/revival-plan', { projectId });
  },

  getAssistantSessions() {
    return api.get('/ai/assistant/sessions');
  },

  getAssistantSession(id) {
    return api.get(`/ai/assistant/sessions/${id}`);
  },

  renameAssistantSession(id, title) {
    return api.patch(`/ai/assistant/sessions/${id}`, { title });
  },

  deleteAssistantSession(id) {
    return api.delete(`/ai/assistant/sessions/${id}`);
  },

  clearAssistantSessions() {
    return api.delete('/ai/assistant/sessions');
  },

  async streamAssistantMessage({
    sessionId = null,
    message,
    pagePath = '',
    signal,
    onToken,
    onDone,
    onError,
  }) {
    const response = await fetch(`${API_BASE_URL}/ai/assistant`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify({
        ...(sessionId ? { sessionId } : {}),
        message,
        pagePath,
      }),
      signal,
    });

    const contentType = response.headers.get('content-type') || '';
    if (!response.ok || !contentType.includes('text/event-stream')) {
      let errMessage = 'The assistant is currently unavailable. Please try again.';
      try {
        const json = await response.json();
        if (json?.message) errMessage = json.message;
      } catch {
        // Ignore JSON parse fallback
      }
      throw new Error(errMessage);
    }

    if (!response.body) {
      throw new Error('Streaming is not supported by this browser.');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() || '';

      for (const block of blocks) {
        if (!block.trim()) continue;
        const parsed = parseSseBlock(block);
        if (!parsed) continue;

        if (parsed.event === 'token' && parsed.data?.text) {
          onToken?.(parsed.data.text);
        } else if (parsed.event === 'done') {
          onDone?.(parsed.data);
        } else if (parsed.event === 'error') {
          onError?.(parsed.data?.message || 'The assistant encountered an error.');
        }
      }
    }

    if (buffer.trim()) {
      const parsed = parseSseBlock(buffer);
      if (parsed?.event === 'done') {
        onDone?.(parsed.data);
      } else if (parsed?.event === 'error') {
        onError?.(parsed.data?.message || 'The assistant encountered an error.');
      }
    }
  },
};
