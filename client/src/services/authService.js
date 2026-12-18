import api from './api.js';

export const authService = {
  register(payload) {
    return api.post('/auth/register', payload);
  },

  login(payload) {
    return api.post('/auth/login', payload);
  },

  logout() {
    return api.post('/auth/logout');
  },

  getMe() {
    return api.get('/auth/me');
  },

  changePassword(payload) {
    return api.patch('/auth/change-password', payload);
  },

  deleteAccount(payload) {
    return api.delete('/auth/account', { data: payload });
  },
};
