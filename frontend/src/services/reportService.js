import api from './api';

export const reportService = {
  async getInventory(params = {}) {
    const { data } = await api.get('/reports/inventory', { params });
    return data.data;
  },
  async getLowStock(params = {}) {
    const { data } = await api.get('/reports/low-stock', { params });
    return data.data;
  },
  async getStockMovement(params = {}) {
    const { data } = await api.get('/reports/stock-movement', { params });
    return data.data;
  },
  async getValuation() {
    const { data } = await api.get('/reports/valuation');
    return data.data;
  },
  async getSuppliers() {
    const { data } = await api.get('/reports/suppliers');
    return data.data;
  },
  async getPurchaseOrders(params = {}) {
    const { data } = await api.get('/reports/purchase-orders', { params });
    return data.data;
  },
  async getAuditLogs(limit = 50) {
    const { data } = await api.get('/reports/audit-logs', { params: { limit } });
    return data.data;
  },
};

