import api from './api.js';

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
};
