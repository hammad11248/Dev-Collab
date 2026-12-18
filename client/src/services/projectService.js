import api from './api.js';
import { fileUrl } from './fileUrl.js';

export const projectService = {
  discoverProjects(params = {}) {
    return api.get('/projects', { params });
  },

  getTrendingProjects() {
    return api.get('/projects/trending');
  },

  getFilterMeta() {
    return api.get('/projects/meta/filters');
  },

  getSearchSuggestions(q) {
    return api.get('/search/suggestions', { params: { q } });
  },

  createProject(payload) {
    return api.post('/projects', payload);
  },

  getMyProjects(params = {}) {
    return api.get('/projects/mine', { params });
  },

  getProject(idOrSlug) {
    return api.get(`/projects/${encodeURIComponent(idOrSlug)}`);
  },

  updateProject(id, payload) {
    return api.patch(`/projects/${id}`, payload);
  },

  deleteProject(id) {
    return api.delete(`/projects/${id}`);
  },

  restoreProject(id) {
    return api.post(`/projects/${id}/restore`);
  },

  uploadProjectImage(id, file, onUploadProgress) {
    const formData = new FormData();
    formData.append('image', file);
    return api.post(`/projects/${id}/images`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress,
    });
  },

  deleteProjectImage(id, imageId) {
    return api.delete(`/projects/${id}/images/${imageId}`);
  },

  uploadProjectFile(id, file, onUploadProgress) {
    const formData = new FormData();
    formData.append('file', file);
    return api.post(`/projects/${id}/files`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress,
    });
  },

  deleteProjectFile(id, fileId) {
    return api.delete(`/projects/${id}/files/${fileId}`);
  },

  updateRevivalPlan(id, payload) {
    return api.patch(`/projects/${id}/revival-plan`, payload);
  },

  deleteRevivalPlan(id) {
    return api.delete(`/projects/${id}/revival-plan`);
  },

  getProjectFileDownloadUrl(projectId, fileId) {
    return fileUrl(`/api/projects/${projectId}/files/${fileId}/download`);
  },
};
