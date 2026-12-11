import api from './api';

export const categoryService = {
  async list() {
    const { data } = await api.get('/categories');
    return data.data;
  },
  async create(payload) {
    const { data } = await api.post('/categories', payload);
    return data.data;
  },
  async update(id, payload) {
    const { data } = await api.put(`/categories/${id}`, payload);
    return data.data;
  },
  async remove(id) {
    const { data } = await api.delete(`/categories/${id}`);
    return data;
  },
};

