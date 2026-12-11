import api from './api';

export const purchaseOrderService = {
  async list(params = {}) {
    const { data } = await api.get('/purchase-orders', { params });
    return data.data;
  },
  async getById(id) {
    const { data } = await api.get(`/purchase-orders/${id}`);
    return data.data;
  },
  async create(payload) {
    const { data } = await api.post('/purchase-orders', payload);
    return data.data;
  },
  async update(id, payload) {
    const { data } = await api.put(`/purchase-orders/${id}`, payload);
    return data.data;
  },
  async receive(id, payload) {
    const { data } = await api.post(`/purchase-orders/${id}/receive`, payload);
    return data.data;
  },
  async cancel(id, payload = {}) {
    const { data } = await api.post(`/purchase-orders/${id}/cancel`, payload);
    return data.data;
  },
};

