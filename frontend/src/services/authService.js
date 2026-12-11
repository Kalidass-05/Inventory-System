import api from './api';

export const authService = {
  async login(credentials) {
    const { data } = await api.post('/auth/login', credentials);
    return data.data;
  },
  async logout() {
    const { data } = await api.post('/auth/logout');
    return data;
  },
  async getMe() {
    const { data } = await api.get('/auth/me');
    return data.data;
  },
  async changePassword(payload) {
    const { data } = await api.post('/auth/change-password', payload);
    return data;
  },
  async listUsers() {
    const { data } = await api.get('/users');
    return data.data;
  },
  async createUser(payload) {
    const { data } = await api.post('/users', payload);
    return data.data;
  },
  async updateUser(userId, payload) {
    const { data } = await api.patch(`/users/${userId}`, payload);
    return data.data;
  },
};

