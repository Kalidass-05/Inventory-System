import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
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
import { reportService } from '../services/reportService';
import { categoryService } from '../services/categoryService';
import { supplierService } from '../services/supplierService';
import { productService } from '../services/productService';
import { getApiErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import StatusBadge from '../components/StatusBadge';
import LoadingSpinner from '../components/LoadingSpinner';
import {
  exportToCsv,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
} from '../utils/formatters';

const TABS = [
  { id: 'inventory', label: 'Current Inventory' },
  { id: 'low-stock', label: 'Low-Stock Alerts' },
  { id: 'movement', label: 'Stock Movement' },
  { id: 'valuation', label: 'Inventory Valuation' },
  { id: 'suppliers', label: 'Supplier Purchases' },
  { id: 'purchase-orders', label: 'Purchase Orders' },
  { id: 'audit', label: 'Audit Log' },
];

export default function ReportsPage() {
  const toast = useToast();

  const [activeTab, setActiveTab] = useState('inventory');
  const [loading, setLoading] = useState(true);

  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);

  const [filters, setFilters] = useState({
    category_id: '',
    supplier_id: '',
    product_id: '',
    transaction_type: '',
    status: '',
    start_date: '',
    end_date: '',
  });

  const [inventoryData, setInventoryData] = useState({ items: [], summary: {} });
  const [lowStockData, setLowStockData] = useState([]);
  const [movementData, setMovementData] = useState({ transactions: [], dailySummary: [] });
  const [valuationData, setValuationData] = useState({ categories: [], totals: {} });
  const [supplierReportData, setSupplierReportData] = useState([]);
  const [poReportData, setPoReportData] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  useEffect(() => {
    Promise.all([categoryService.list(), supplierService.list(), productService.list({ limit: 200 })])
      .then(([cats, sups, prods]) => {
        setCategories(cats || []);
        setSuppliers(sups || []);
        setProducts(prods.items || []);
      })
      .catch(() => {});
  }, []);

  const fetchActiveReport = async () => {
    setLoading(true);
    try {
      const commonCatSup = {
        category_id: filters.category_id || undefined,
        supplier_id: filters.supplier_id || undefined,
      };
      if (activeTab === 'inventory') {
        setInventoryData(await reportService.getInventory(commonCatSup));
      } else if (activeTab === 'low-stock') {
        setLowStockData(await reportService.getLowStock(commonCatSup));
      } else if (activeTab === 'movement') {
        setMovementData(
          await reportService.getStockMovement({
            ...commonCatSup,
            product_id: filters.product_id || undefined,
            transaction_type: filters.transaction_type || undefined,
            start_date: filters.start_date || undefined,
            end_date: filters.end_date || undefined,
          })
        );
      } else if (activeTab === 'valuation') {
        setValuationData(await reportService.getValuation());
      } else if (activeTab === 'suppliers') {
        setSupplierReportData(await reportService.getSuppliers());
      } else if (activeTab === 'purchase-orders') {
        setPoReportData(
          await reportService.getPurchaseOrders({
            supplier_id: filters.supplier_id || undefined,
            status: filters.status || undefined,
            start_date: filters.start_date || undefined,
            end_date: filters.end_date || undefined,
          })
        );
      } else if (activeTab === 'audit') {
        setAuditLogs(await reportService.getAuditLogs(100));
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to generate report.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchActiveReport();
  }, [activeTab, filters]);

  const handleExportCsv = () => {
    if (activeTab === 'inventory') {
      exportToCsv(
        'stockflow-inventory-report.csv',
        [
          { label: 'SKU', key: 'sku' },
          { label: 'Product', key: 'product_name' },
          { label: 'Category', key: 'category_name' },
          { label: 'Supplier', key: 'supplier_name' },
          { label: 'Quantity', key: 'current_quantity' },
          { label: 'Min Stock', key: 'min_stock_level' },
          { label: 'Unit Price', key: 'unit_price' },
          { label: 'Valuation', key: 'stock_value' },
          { label: 'Status', key: 'stock_status' },
        ],
        inventoryData.items
      );
    } else if (activeTab === 'low-stock') {
      exportToCsv(
        'stockflow-low-stock-report.csv',
        [
          { label: 'SKU', key: 'sku' },
          { label: 'Product', key: 'product_name' },
          { label: 'Current Qty', key: 'current_quantity' },
          { label: 'Min Stock', key: 'min_stock_level' },
          { label: 'Shortage', key: 'shortage_quantity' },
          { label: 'Suggested Reorder', key: 'suggested_reorder_qty' },
          { label: 'Est. Reorder Cost', key: 'estimated_reorder_cost' },
          { label: 'Supplier', key: 'supplier_name' },
        ],
        lowStockData
      );
    } else if (activeTab === 'movement') {
      exportToCsv(
        'stockflow-stock-movement.csv',
        [
          { label: 'ID', key: 'transaction_id' },
          { label: 'Date', key: 'transaction_date' },
          { label: 'SKU', key: 'sku' },
          { label: 'Product', key: 'product_name' },
          { label: 'Type', key: 'transaction_type' },
          { label: 'Qty', key: 'quantity' },
          { label: 'Before', key: 'quantity_before' },
          { label: 'After', key: 'quantity_after' },
          { label: 'Reference', key: 'reference_number' },
        ],
        movementData.transactions
      );
    } else if (activeTab === 'valuation') {
      exportToCsv(
        'stockflow-valuation-report.csv',
        [
          { label: 'Category', key: 'category_name' },
          { label: 'Products', key: 'product_count' },
          { label: 'Total Units', key: 'total_units' },
          { label: 'Avg Price', key: 'average_unit_price' },
          { label: 'Total Valuation', key: 'total_valuation' },
        ],
        valuationData.categories
      );
    } else if (activeTab === 'suppliers') {
      exportToCsv(
        'stockflow-supplier-report.csv',
        [
          { label: 'Supplier', key: 'supplier_name' },
          { label: 'Total Orders', key: 'total_orders' },
          { label: 'Open Orders', key: 'open_orders' },
          { label: 'Received Orders', key: 'received_orders' },
          { label: 'Total Spend', key: 'total_spend' },
        ],
        supplierReportData
      );
    } else if (activeTab === 'purchase-orders') {
      exportToCsv(
        'stockflow-purchase-orders-report.csv',
        [
          { label: 'PO Number', key: 'po_number' },
          { label: 'Supplier', key: 'supplier_name' },
          { label: 'Order Date', key: 'order_date' },
          { label: 'Status', key: 'status' },
          { label: 'Ordered', key: 'ordered_quantity' },
          { label: 'Received', key: 'received_quantity' },
          { label: 'Remaining', key: 'remaining_quantity' },
          { label: 'Total Amount', key: 'total_amount' },
        ],
        poReportData
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Inventory &amp; Operational Reports</h2>
          <p className="text-sm text-slate-500">
            Live analytical views and stored-procedure reports backed by MySQL 8.0.
          </p>
        </div>
        {activeTab !== 'audit' ? (
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
        ) : null}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === tab.id
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Context Filters */}
      {['inventory', 'low-stock', 'movement', 'purchase-orders'].includes(activeTab) ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          {['inventory', 'low-stock', 'movement'].includes(activeTab) ? (
            <select
              value={filters.category_id}
              onChange={(e) => setFilters((f) => ({ ...f, category_id: e.target.value }))}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.category_id} value={c.category_id}>
                  {c.category_name}
                </option>
              ))}
            </select>
          ) : null}

          <select
            value={filters.supplier_id}
            onChange={(e) => setFilters((f) => ({ ...f, supplier_id: e.target.value }))}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
          >
            <option value="">All Suppliers</option>
            {suppliers.map((s) => (
              <option key={s.supplier_id} value={s.supplier_id}>
                {s.supplier_name}
              </option>
            ))}
          </select>

          {activeTab === 'movement' ? (
            <>
              <select
                value={filters.product_id}
                onChange={(e) => setFilters((f) => ({ ...f, product_id: e.target.value }))}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
              >
                <option value="">All Products</option>
                {products.map((p) => (
                  <option key={p.product_id} value={p.product_id}>
                    {p.sku} — {p.product_name}
                  </option>
                ))}
              </select>
              <select
                value={filters.transaction_type}
                onChange={(e) => setFilters((f) => ({ ...f, transaction_type: e.target.value }))}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
              >
                <option value="">All Movement Types</option>
                <option value="STOCK_IN">Stock In</option>
                <option value="STOCK_OUT">Stock Out</option>
                <option value="PO_RECEIVE">PO Receive</option>
                <option value="OPENING_STOCK">Opening Stock</option>
              </select>
            </>
          ) : null}

          {activeTab === 'purchase-orders' ? (
            <select
              value={filters.status}
              onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
            >
              <option value="">All PO Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="PARTIALLY_RECEIVED">Partially Received</option>
              <option value="RECEIVED">Received</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          ) : null}

          {['movement', 'purchase-orders'].includes(activeTab) ? (
            <>
              <input
                type="date"
                value={filters.start_date}
                onChange={(e) => setFilters((f) => ({ ...f, start_date: e.target.value }))}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
              />
              <input
                type="date"
                value={filters.end_date}
                onChange={(e) => setFilters((f) => ({ ...f, end_date: e.target.value }))}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
              />
            </>
          ) : null}

          <button
            type="button"
            onClick={() =>
              setFilters({
                category_id: '',
                supplier_id: '',
                product_id: '',
                transaction_type: '',
                status: '',
                start_date: '',
                end_date: '',
              })
            }
            className="text-xs font-semibold text-blue-600 hover:underline"
          >
            Reset
          </button>
        </div>
      ) : null}

      {loading ? (
        <LoadingSpinner label="Running report query..." />
      ) : (
        <>
          {/* 1. INVENTORY REPORT */}
          {activeTab === 'inventory' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <p className="text-xs text-slate-500">Total Products</p>
                  <p className="mt-1 text-xl font-bold text-slate-900">
                    {formatNumber(inventoryData.summary.total_products)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <p className="text-xs text-slate-500">Total Stock Units</p>
                  <p className="mt-1 text-xl font-bold text-slate-900">
                    {formatNumber(inventoryData.summary.total_units)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <p className="text-xs text-slate-500">Total Valuation</p>
                  <p className="mt-1 text-xl font-bold text-emerald-700">
                    {formatCurrency(inventoryData.summary.total_valuation)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <p className="text-xs text-slate-500">Low Stock Items</p>
                  <p className="mt-1 text-xl font-bold text-amber-600">
                    {formatNumber(inventoryData.summary.low_stock_count)}
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">SKU</th>
                      <th className="px-4 py-3">Product</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Supplier</th>
                      <th className="px-4 py-3 text-right">Qty</th>
                      <th className="px-4 py-3 text-right">Unit Price</th>
                      <th className="px-4 py-3 text-right">Valuation</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {inventoryData.items.map((item) => (
                      <tr key={item.product_id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono text-xs">{item.sku}</td>
                        <td className="px-4 py-3 font-medium text-slate-900">{item.product_name}</td>
                        <td className="px-4 py-3 text-slate-600">{item.category_name}</td>
                        <td className="px-4 py-3 text-slate-600">{item.supplier_name}</td>
                        <td className="px-4 py-3 text-right font-semibold">{item.current_quantity}</td>
                        <td className="px-4 py-3 text-right">{formatCurrency(item.unit_price)}</td>
                        <td className="px-4 py-3 text-right font-semibold">
                          {formatCurrency(item.stock_value)}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={item.stock_status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {/* 2. LOW STOCK REPORT */}
          {activeTab === 'low-stock' ? (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Supplier Contact</th>
                    <th className="px-4 py-3 text-right">On Hand</th>
                    <th className="px-4 py-3 text-right">Min Level</th>
                    <th className="px-4 py-3 text-right">Shortage</th>
                    <th className="px-4 py-3 text-right">Suggested Reorder</th>
                    <th className="px-4 py-3 text-right">Est. Cost</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lowStockData.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                        No products are currently at or below minimum stock levels.
                      </td>
                    </tr>
                  ) : (
                    lowStockData.map((row) => (
                      <tr key={row.product_id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono text-xs">{row.sku}</td>
                        <td className="px-4 py-3 font-medium text-slate-900">{row.product_name}</td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          <p className="font-medium text-slate-800">{row.supplier_name}</p>
                          <p>{row.supplier_email}</p>
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-rose-600">
                          {row.current_quantity}
                        </td>
                        <td className="px-4 py-3 text-right">{row.min_stock_level}</td>
                        <td className="px-4 py-3 text-right">{row.shortage_quantity}</td>
                        <td className="px-4 py-3 text-right font-semibold text-blue-600">
                          +{row.suggested_reorder_qty}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {formatCurrency(row.estimated_reorder_cost)}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={row.stock_status} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : null}

          {/* 3. STOCK MOVEMENT REPORT */}
          {activeTab === 'movement' ? (
            <div className="space-y-6">
              {movementData.dailySummary.length > 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                  <h3 className="mb-3 text-sm font-semibold text-slate-900">
                    Daily Movement Aggregation
                  </h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={movementData.dailySummary.map((d) => ({
                          ...d,
                          dateLabel: String(d.movement_date).slice(0, 10),
                          total_in: Number(d.total_in || 0),
                          total_out: Number(d.total_out || 0),
                        }))}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="dateLabel" tick={{ fontSize: 11, fill: '#64748b' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="total_in" name="Total In" fill="#10b981" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                        <Bar dataKey="total_out" name="Total Out" fill="#f43f5e" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              ) : null}

              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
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
                    {movementData.transactions.map((tx) => (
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
                        <td className="px-4 py-3 text-right font-semibold">
                          {tx.transaction_type === 'STOCK_OUT' ? `-${tx.quantity}` : `+${tx.quantity}`}
                        </td>
                        <td className="px-4 py-3 text-right text-xs">
                          {tx.quantity_before} → {tx.quantity_after}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">{tx.reference_number || '—'}</td>
                        <td className="px-4 py-3 text-xs text-slate-600">{tx.created_by_name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {/* 4. VALUATION REPORT */}
          {activeTab === 'valuation' ? (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <h3 className="mb-3 text-sm font-semibold text-slate-900">
                  Inventory Valuation by Category
                </h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={valuationData.categories.map((c) => ({
                        ...c,
                        total_valuation: Number(c.total_valuation || 0),
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="category_name" tick={{ fontSize: 11, fill: '#64748b' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                      <Tooltip formatter={(val) => formatCurrency(val)} />
                      <Bar dataKey="total_valuation" name="Valuation ($)" fill="#2563eb" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3 text-right">Products</th>
                      <th className="px-4 py-3 text-right">Total Units</th>
                      <th className="px-4 py-3 text-right">Avg Unit Price</th>
                      <th className="px-4 py-3 text-right">Total Valuation</th>
                      <th className="px-4 py-3 text-right">Low Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {valuationData.categories.map((c) => (
                      <tr key={c.category_id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-semibold text-slate-900">{c.category_name}</td>
                        <td className="px-4 py-3 text-right">{formatNumber(c.product_count)}</td>
                        <td className="px-4 py-3 text-right">{formatNumber(c.total_units)}</td>
                        <td className="px-4 py-3 text-right">{formatCurrency(c.average_unit_price)}</td>
                        <td className="px-4 py-3 text-right font-bold text-emerald-700">
                          {formatCurrency(c.total_valuation)}
                        </td>
                        <td className="px-4 py-3 text-right">{formatNumber(c.low_stock_count)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {/* 5. SUPPLIER PURCHASE REPORT */}
          {activeTab === 'suppliers' ? (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Supplier</th>
                    <th className="px-4 py-3">Contact</th>
                    <th className="px-4 py-3 text-right">Total Orders</th>
                    <th className="px-4 py-3 text-right">Open</th>
                    <th className="px-4 py-3 text-right">Received</th>
                    <th className="px-4 py-3 text-right">Cancelled</th>
                    <th className="px-4 py-3 text-right">Total Spend</th>
                    <th className="px-4 py-3">Last Order</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {supplierReportData.map((s) => (
                    <tr key={s.supplier_id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-semibold text-slate-900">{s.supplier_name}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{s.contact_person}</td>
                      <td className="px-4 py-3 text-right">{formatNumber(s.total_orders)}</td>
                      <td className="px-4 py-3 text-right">{formatNumber(s.open_orders)}</td>
                      <td className="px-4 py-3 text-right text-emerald-700 font-medium">
                        {formatNumber(s.received_orders)}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-500">
                        {formatNumber(s.cancelled_orders)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900">
                        {formatCurrency(s.total_spend)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {s.last_order_date ? formatDate(s.last_order_date) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          {/* 6. PURCHASE ORDER REPORT */}
          {activeTab === 'purchase-orders' ? (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">PO Number</th>
                    <th className="px-4 py-3">Supplier</th>
                    <th className="px-4 py-3">Order Date</th>
                    <th className="px-4 py-3 text-right">Ordered</th>
                    <th className="px-4 py-3 text-right">Received</th>
                    <th className="px-4 py-3 text-right">Remaining</th>
                    <th className="px-4 py-3 text-right">Total Amount</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {poReportData.map((po) => (
                    <tr key={po.po_id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs font-semibold">{po.po_number}</td>
                      <td className="px-4 py-3 text-slate-800">{po.supplier_name}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{formatDate(po.order_date)}</td>
                      <td className="px-4 py-3 text-right">{po.ordered_quantity}</td>
                      <td className="px-4 py-3 text-right text-emerald-700">{po.received_quantity}</td>
                      <td className="px-4 py-3 text-right font-semibold">{po.remaining_quantity}</td>
                      <td className="px-4 py-3 text-right font-semibold">
                        {formatCurrency(po.total_amount)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={po.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          {/* 7. AUDIT LOG */}
          {activeTab === 'audit' ? (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">ID</th>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Table</th>
                    <th className="px-4 py-3">Record</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Changes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditLogs.map((log) => (
                    <tr key={log.audit_id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-slate-500">#{log.audit_id}</td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                        {formatDateTime(log.changed_at)}
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-slate-800">
                        {log.table_name}
                      </td>
                      <td className="px-4 py-3 font-mono">{log.record_id}</td>
                      <td className="px-4 py-3 font-semibold">{log.action}</td>
                      <td className="px-4 py-3 text-slate-600">
                        {log.changed_by_name || log.changed_by_username || 'DB Trigger'}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-500 max-w-md truncate">
                        {log.new_values ? JSON.stringify(log.new_values) : JSON.stringify(log.old_values)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
