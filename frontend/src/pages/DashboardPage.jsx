import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Boxes,
  ClipboardList,
  DollarSign,
  Package,
  RefreshCw,
  Truck,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { dashboardService } from '../services/dashboardService';
import { getApiErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import LoadingSpinner from '../components/LoadingSpinner';
import { formatCurrency, formatDate, formatDateTime, formatNumber } from '../utils/formatters';

export default function DashboardPage() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const summary = await dashboardService.getSummary();
      setData(summary);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load dashboard summary.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading) {
    return <LoadingSpinner label="Loading live dashboard metrics from MySQL..." />;
  }

  if (!data) {
    return null;
  }

  const { kpis, stockByCategory, lowStockAlerts, recentPurchaseOrders, recentTransactions, stockMovementChart } =
    data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Inventory Overview</h2>
          <p className="text-sm text-slate-500">
            Real-time metrics powered by MySQL views and stock ledger aggregates.
          </p>
        </div>
        <button
          type="button"
          onClick={loadDashboard}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          title="Total Products"
          value={formatNumber(kpis.total_products)}
          subtitle={`${formatNumber(kpis.total_categories)} categories configured`}
          icon={Package}
          tone="blue"
          onClick={() => navigate('/products')}
        />
        <StatCard
          title="Total Stock Units"
          value={formatNumber(kpis.total_stock_units)}
          subtitle="Across all active warehouse SKUs"
          icon={Boxes}
          tone="indigo"
          onClick={() => navigate('/transactions')}
        />
        <StatCard
          title="Inventory Value"
          value={formatCurrency(kpis.inventory_value)}
          subtitle="Current stock valuation (Qty × Price)"
          icon={DollarSign}
          tone="emerald"
          onClick={isAdmin ? () => navigate('/reports') : undefined}
        />
        <StatCard
          title="Low Stock Products"
          value={formatNumber(kpis.low_stock_products)}
          subtitle={`${formatNumber(kpis.out_of_stock_products)} out of stock`}
          icon={AlertTriangle}
          tone={Number(kpis.low_stock_products) > 0 ? 'amber' : 'emerald'}
          onClick={() => navigate('/products?low_stock_only=true')}
        />
        <StatCard
          title="Total Suppliers"
          value={formatNumber(kpis.total_suppliers)}
          subtitle="Active procurement vendors"
          icon={Truck}
          tone="slate"
          onClick={() => navigate('/suppliers')}
        />
        <StatCard
          title="Pending Purchase Orders"
          value={formatNumber(kpis.pending_purchase_orders)}
          subtitle="Pending or partially received"
          icon={ClipboardList}
          tone="rose"
          onClick={isAdmin ? () => navigate('/purchase-orders') : undefined}
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Stock Movement (Last 30 Days)</h3>
            <p className="text-xs text-slate-500">Units received vs units issued per day</p>
          </div>
          <div className="h-72">
            {stockMovementChart.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                No stock movements recorded in the last 30 days.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stockMovementChart.map((d) => ({
                    ...d,
                    stock_in: Number(d.stock_in || 0),
                    stock_out: Number(d.stock_out || 0),
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="movement_date" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="stock_in" name="Stock In / PO Receive" fill="#2563eb" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="stock_out" name="Stock Out" fill="#f43f5e" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Stock Units by Category</h3>
            <p className="text-xs text-slate-500">Aggregated from vw_stock_by_category</p>
          </div>
          <div className="h-72">
            {stockByCategory.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                No category stock data available.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stockByCategory.map((c) => ({
                    ...c,
                    total_units: Number(c.total_units || 0),
                  }))}
                  layout="vertical"
                  margin={{ left: 16 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis
                    type="category"
                    dataKey="category_name"
                    width={110}
                    tick={{ fontSize: 11, fill: '#334155' }}
                  />
                  <Tooltip />
                  <Bar dataKey="total_units" name="Units on Hand" fill="#0f172a" radius={[0, 4, 4, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Low Stock Alerts + Pending POs */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Low-Stock Alerts</h3>
              <p className="text-xs text-slate-500">Products at or below minimum stock threshold</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/products?low_stock_only=true')}
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              Filter Products
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3 text-right">On Hand</th>
                  <th className="px-4 py-3 text-right">Min</th>
                  <th className="px-4 py-3 text-right">Suggested Reorder</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lowStockAlerts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-400">
                      No products are currently below minimum stock.
                    </td>
                  </tr>
                ) : (
                  lowStockAlerts.map((item) => (
                    <tr key={item.product_id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{item.product_name}</p>
                        <p className="text-xs text-slate-500">{item.sku}</p>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {item.current_quantity}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-500">{item.min_stock_level}</td>
                      <td className="px-4 py-3 text-right font-medium text-blue-600">
                        +{item.suggested_reorder_qty}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={item.stock_status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Open Purchase Orders</h3>
              <p className="text-xs text-slate-500">Pending &amp; partially received supplier orders</p>
            </div>
            {isAdmin ? (
              <button
                type="button"
                onClick={() => navigate('/purchase-orders')}
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                Manage POs
              </button>
            ) : null}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">PO #</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3 text-right">Remaining</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentPurchaseOrders.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-400">
                      No pending purchase orders.
                    </td>
                  </tr>
                ) : (
                  recentPurchaseOrders.map((po) => (
                    <tr key={po.po_id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{po.po_number}</p>
                        <p className="text-xs text-slate-500">{formatDate(po.order_date)}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{po.supplier_name}</td>
                      <td className="px-4 py-3 text-right font-medium text-slate-900">
                        {po.total_remaining_qty} / {po.total_ordered_qty}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-slate-900">
                        {formatCurrency(po.total_amount)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={po.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Recent Transactions */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Recent Stock Transactions</h3>
            <p className="text-xs text-slate-500">Latest immutable ledger entries</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/transactions')}
            className="text-xs font-semibold text-blue-600 hover:underline"
          >
            Full Ledger
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3 text-right">Qty</th>
                <th className="px-4 py-3 text-right">Balance</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Recorded By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentTransactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm text-slate-400">
                    No stock transactions recorded yet.
                  </td>
                </tr>
              ) : (
                recentTransactions.map((tx) => (
                  <tr key={tx.transaction_id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                      {formatDateTime(tx.transaction_date)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{tx.product_name}</p>
                      <p className="text-xs text-slate-500">{tx.sku}</p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={tx.transaction_type} />
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {tx.transaction_type === 'STOCK_OUT' ? `-${tx.quantity}` : `+${tx.quantity}`}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-slate-600">
                      {tx.quantity_before} → <span className="font-semibold text-slate-900">{tx.quantity_after}</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{tx.reference_number || '—'}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{tx.created_by_name}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

