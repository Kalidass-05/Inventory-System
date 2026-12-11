import api from './api';

export const stockService = {
  async stockIn(payload) {
    const { data } = await api.post('/stock/in', payload);
    return data.data;
  },
  async stockOut(payload) {
    const { data } = await api.post('/stock/out', payload);
    return data.data;
  },
  async getHistory(params = {}) {
    const { data } = await api.get('/stock/history', { params });
    return data.data;
  },
};

