import { useEffect, useState } from 'react';
import { ArrowDownToLine, CheckCircle2 } from 'lucide-react';
import { productService } from '../services/productService';
import { supplierService } from '../services/supplierService';
import { stockService } from '../services/stockService';
import { getApiErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import StatusBadge from '../components/StatusBadge';
import LoadingSpinner from '../components/LoadingSpinner';
import { formatDateTime, formatNumber } from '../utils/formatters';

export default function StockInPage() {
  const toast = useToast();

  const [products, setProducts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    product_id: '',
    quantity: '',
    supplier_id: '',
    reference_number: '',
    notes: '',
  });
  const [lastReceipt, setLastReceipt] = useState(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [prodRes, supRes, histRes] = await Promise.all([
        productService.list({ limit: 200 }),
        supplierService.list(),
        stockService.getHistory({ transaction_type: 'STOCK_IN', limit: 20 }),
      ]);
      const items = prodRes.items || [];
      setProducts(items);
      setSuppliers(supRes || []);
      setHistory(histRes.items || []);

      if (!form.product_id && items.length > 0) {
        setForm((f) => ({
          ...f,
          product_id: String(items[0].product_id),
          supplier_id: String(items[0].supplier_id),
        }));
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load Stock In data.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const selectedProduct = products.find((p) => String(p.product_id) === String(form.product_id));

  const handleProductChange = (productId) => {
    const match = products.find((p) => String(p.product_id) === String(productId));
    setForm((f) => ({
      ...f,
      product_id: productId,
      supplier_id: match ? String(match.supplier_id) : f.supplier_id,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const qty = Number(form.quantity);
    if (!form.product_id) {
      toast.error('Please select a product.');
      return;
    }
    if (!Number.isInteger(qty) || qty <= 0) {
      toast.error('Quantity received must be a positive whole number.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await stockService.stockIn({
        product_id: Number(form.product_id),
        quantity: qty,
        supplier_id: form.supplier_id ? Number(form.supplier_id) : null,
        reference_number: form.reference_number.trim() || null,
        notes: form.notes.trim() || null,
      });

      setLastReceipt(result);
      toast.success(
        `Received +${result.quantity} units of ${result.product_name}. New stock: ${result.quantity_after}.`
      );
      setForm((f) => ({ ...f, quantity: '', reference_number: '', notes: '' }));
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to record stock in.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading Stock In module..." />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Record Stock In</h2>
        <p className="text-sm text-slate-500">
          Executes <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">sp_stock_in</code> to atomically update stock and record an immutable ledger entry.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <ArrowDownToLine className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Stock Receipt Form</h3>
              <p className="text-xs text-slate-500">All fields validated by MySQL</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Product *</label>
              <select
                required
                value={form.product_id}
                onChange={(e) => handleProductChange(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                <option value="">Select product</option>
                {products.map((p) => (
                  <option key={p.product_id} value={p.product_id}>
                    {p.sku} — {p.product_name} (On hand: {p.current_quantity})
                  </option>
                ))}
              </select>
            </div>

            {selectedProduct ? (
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                <span className="text-slate-600">Current Available Stock:</span>
                <span className="font-bold text-slate-900 text-sm">
                  {formatNumber(selectedProduct.current_quantity)} units
                </span>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Quantity Received *</label>
                <input
                  type="number"
                  required
                  min="1"
                  step="1"
                  value={form.quantity}
                  onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))}
                  placeholder="e.g. 10"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Supplier</label>
                <select
                  value={form.supplier_id}
                  onChange={(e) => setForm((f) => ({ ...f, supplier_id: e.target.value }))}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                >
                  <option value="">Product Default</option>
                  {suppliers.map((s) => (
                    <option key={s.supplier_id} value={s.supplier_id}>
                      {s.supplier_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Reference Number</label>
              <input
                type="text"
                maxLength={100}
                value={form.reference_number}
                onChange={(e) => setForm((f) => ({ ...f, reference_number: e.target.value }))}
                placeholder="e.g. GRN-2026-105"
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Notes</label>
              <textarea
                rows={3}
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Batch details or inspection notes..."
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting ? 'Recording Stock In...' : 'Record Stock In'}
            </button>
          </form>

          {lastReceipt ? (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>Transaction #{lastReceipt.transaction_id} Committed</span>
              </div>
              <p className="mt-1">
                {lastReceipt.product_name}: {lastReceipt.quantity_before} →{' '}
                <strong>{lastReceipt.quantity_after}</strong> units
              </p>
            </div>
          ) : null}
        </div>

        {/* Stock In History */}
        <div className="lg:col-span-3 rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-4">
            <h3 className="text-sm font-semibold text-slate-900">Recent Stock-In History</h3>
            <p className="text-xs text-slate-500">Latest manual stock receipts recorded in MySQL</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3">Ref</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-400">
                      No manual Stock-In records yet.
                    </td>
                  </tr>
                ) : (
                  history.map((tx) => (
                    <tr key={tx.transaction_id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                        {formatDateTime(tx.transaction_date)}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{tx.product_name}</p>
                        <p className="text-xs text-slate-500">{tx.sku}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{tx.supplier_name || '—'}</td>
                      <td className="px-4 py-3 text-right">
                        <StatusBadge status="STOCK_IN" label={`+${tx.quantity}`} />
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-slate-600">
                        {tx.quantity_before} → <span className="font-semibold text-slate-900">{tx.quantity_after}</span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{tx.reference_number || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

