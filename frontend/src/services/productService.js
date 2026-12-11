import api from './api';

export const productService = {
  async list(params = {}) {
    const { data } = await api.get('/products', { params });
    return data.data;
  },
  async getLowStock() {
    const { data } = await api.get('/products/low-stock');
    return data.data;
  },
  async getById(id) {
    const { data } = await api.get(`/products/${id}`);
    return data.data;
  },
  async create(payload) {
    const { data } = await api.post('/products', payload);
    return data.data;
  },
  async update(id, payload) {
    const { data } = await api.put(`/products/${id}`, payload);
    return data.data;
  },
  async remove(id) {
    const { data } = await api.delete(`/products/${id}`);
    return data;
  },
};

