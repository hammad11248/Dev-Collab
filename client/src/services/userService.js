import api from './api.js';

export const userService = {
  getPublicProfile(username) {
    return api.get(`/users/${encodeURIComponent(username)}`);
  },

  updateMyProfile(payload) {
    return api.patch('/users/me', payload);
  },

  uploadAvatar(file, onUploadProgress) {
    const formData = new FormData();
    formData.append('avatar', file);
    return api.post('/users/me/avatar', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress,
    });
  },

  addExperience(payload) {
    return api.post('/users/me/experience', payload);
  },

  updateExperience(experienceId, payload) {
    return api.patch(`/users/me/experience/${experienceId}`, payload);
  },

  deleteExperience(experienceId) {
    return api.delete(`/users/me/experience/${experienceId}`);
  },
};
