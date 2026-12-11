import { useEffect, useState } from 'react';
import { AlertCircle, ArrowUpFromLine, CheckCircle2 } from 'lucide-react';
import { productService } from '../services/productService';
import { stockService } from '../services/stockService';
import { getApiErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import StatusBadge from '../components/StatusBadge';
import LoadingSpinner from '../components/LoadingSpinner';
import { formatDateTime, formatNumber } from '../utils/formatters';

export default function StockOutPage() {
  const toast = useToast();

  const [products, setProducts] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    product_id: '',
    quantity: '',
    reason: '',
    reference_number: '',
    notes: '',
  });
  const [apiError, setApiError] = useState('');
  const [lastIssue, setLastIssue] = useState(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [prodRes, histRes] = await Promise.all([
        productService.list({ limit: 200 }),
        stockService.getHistory({ transaction_type: 'STOCK_OUT', limit: 20 }),
      ]);
      const items = prodRes.items || [];
      setProducts(items);
      setHistory(histRes.items || []);
      if (!form.product_id && items.length > 0) {
        setForm((f) => ({ ...f, product_id: String(items[0].product_id) }));
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load Stock Out data.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const selectedProduct = products.find((p) => String(p.product_id) === String(form.product_id));
  const exceedsStock =
    selectedProduct && form.quantity && Number(form.quantity) > Number(selectedProduct.current_quantity);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setApiError('');
    setLastIssue(null);

    const qty = Number(form.quantity);
    if (!form.product_id) {
      setApiError('Please select a product.');
      return;
    }
    if (!Number.isInteger(qty) || qty <= 0) {
      setApiError('Quantity to issue must be a positive whole number.');
      return;
    }
    if (!form.reason.trim()) {
      setApiError('A reason is required when issuing stock.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await stockService.stockOut({
        product_id: Number(form.product_id),
        quantity: qty,
        reason: form.reason.trim(),
        reference_number: form.reference_number.trim() || null,
        notes: form.notes.trim() || null,
      });

      setLastIssue(result);
      toast.success(
        `Issued -${result.quantity} units of ${result.product_name}. Remaining: ${result.quantity_after}.`
      );
      setForm((f) => ({ ...f, quantity: '', reason: '', reference_number: '', notes: '' }));
      await loadData();
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Stock Out rejected by database.');
      setApiError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading Stock Out module..." />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Record Stock Out</h2>
        <p className="text-sm text-slate-500">
          Executes <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">sp_stock_out</code> with row locking (<code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">FOR UPDATE</code>) to prevent negative inventory or concurrent overselling.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <ArrowUpFromLine className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Stock Issue Form</h3>
              <p className="text-xs text-slate-500">Database rejects over-issuance</p>
            </div>
          </div>

          {apiError ? (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
              <span>{apiError}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Product *</label>
              <select
                required
                value={form.product_id}
                onChange={(e) => {
                  setApiError('');
                  setForm((f) => ({ ...f, product_id: e.target.value }));
                }}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                <option value="">Select product</option>
                {products.map((p) => (
                  <option key={p.product_id} value={p.product_id}>
                    {p.sku} — {p.product_name} (Avail: {p.current_quantity})
                  </option>
                ))}
              </select>
            </div>

            {selectedProduct ? (
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                <span className="text-slate-600">Available Quantity:</span>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900 text-sm">
                    {formatNumber(selectedProduct.current_quantity)} units
                  </span>
                  <StatusBadge status={selectedProduct.stock_status} />
                </div>
              </div>
            ) : null}

            <div>
              <label className="block text-xs font-semibold text-slate-700">Quantity to Issue *</label>
              <input
                type="number"
                required
                min="1"
                step="1"
                value={form.quantity}
                onChange={(e) => {
                  setApiError('');
                  setForm((f) => ({ ...f, quantity: e.target.value }));
                }}
                placeholder="e.g. 2"
                className={`mt-1.5 w-full rounded-xl border px-3.5 py-2 text-sm focus:outline-none ${
                  exceedsStock
                    ? 'border-amber-400 bg-amber-50/40 focus:border-amber-500'
                    : 'border-slate-200 focus:border-blue-500'
                }`}
              />
              {exceedsStock ? (
                <p className="mt-1 text-xs font-medium text-amber-700">
                  Requested quantity exceeds available stock ({selectedProduct.current_quantity}). MySQL will reject this transaction.
                </p>
              ) : null}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Reason *</label>
              <input
                type="text"
                required
                maxLength={255}
                value={form.reason}
                onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
                placeholder="e.g. Customer fulfillment, Internal IT kit"
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Reference Number</label>
              <input
                type="text"
                maxLength={100}
                value={form.reference_number}
                onChange={(e) => setForm((f) => ({ ...f, reference_number: e.target.value }))}
                placeholder="e.g. REQ-405"
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Notes</label>
              <textarea
                rows={3}
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Optional dispatch notes..."
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-rose-600 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-rose-700 disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Issue Stock'}
            </button>
          </form>

          {lastIssue ? (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>Transaction #{lastIssue.transaction_id} Committed</span>
              </div>
              <p className="mt-1">
                {lastIssue.product_name}: {lastIssue.quantity_before} →{' '}
                <strong>{lastIssue.quantity_after}</strong> units
              </p>
            </div>
          ) : null}
        </div>

        {/* Stock Out History */}
        <div className="lg:col-span-3 rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-4">
            <h3 className="text-sm font-semibold text-slate-900">Recent Stock-Out History</h3>
            <p className="text-xs text-slate-500">Latest stock issuances recorded in MySQL</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3">Ref</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-400">
                      No Stock-Out records yet.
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
                      <td className="px-4 py-3 text-xs text-slate-600">{tx.reason || '—'}</td>
                      <td className="px-4 py-3 text-right">
                        <StatusBadge status="STOCK_OUT" label={`-${tx.quantity}`} />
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

