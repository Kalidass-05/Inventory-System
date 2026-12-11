import { useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { stockService } from '../services/stockService';
import { productService } from '../services/productService';
import { supplierService } from '../services/supplierService';
import { getApiErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import StatusBadge from '../components/StatusBadge';
import Pagination from '../components/Pagination';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';
import { formatDateTime } from '../utils/formatters';

export default function TransactionsPage() {
  const toast = useToast();

  const [products, setProducts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  const [filters, setFilters] = useState({
    product_id: '',
    transaction_type: '',
    supplier_id: '',
    start_date: '',
    end_date: '',
  });
  const [page, setPage] = useState(1);

  useEffect(() => {
    Promise.all([productService.list({ limit: 200 }), supplierService.list()])
      .then(([p, s]) => {
        setProducts(p.items || []);
        setSuppliers(s || []);
      })
      .catch(() => {});
  }, []);

  const loadHistory = async () => {
    setLoading(true);
    try {
      const res = await stockService.getHistory({
        product_id: filters.product_id || undefined,
        transaction_type: filters.transaction_type || undefined,
        supplier_id: filters.supplier_id || undefined,
        start_date: filters.start_date || undefined,
        end_date: filters.end_date || undefined,
        page,
        limit: 20,
      });
      setTransactions(res.items || []);
      setPagination(res.pagination || { page: 1, limit: 20, total: 0, totalPages: 1 });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load stock transactions.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, [filters, page]);

  const clearFilters = () => {
    setFilters({
      product_id: '',
      transaction_type: '',
      supplier_id: '',
      start_date: '',
      end_date: '',
    });
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Immutable Stock Transaction Ledger</h2>
        <p className="text-sm text-slate-500">
          Every stock change in StockFlow is permanently audited and protected against modification or deletion by MySQL triggers.
        </p>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-6">
        <select
          value={filters.product_id}
          onChange={(e) => {
            setFilters((f) => ({ ...f, product_id: e.target.value }));
            setPage(1);
          }}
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
          onChange={(e) => {
            setFilters((f) => ({ ...f, transaction_type: e.target.value }));
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
        >
          <option value="">All Types</option>
          <option value="STOCK_IN">Stock In</option>
          <option value="STOCK_OUT">Stock Out</option>
          <option value="PO_RECEIVE">PO Receive</option>
          <option value="OPENING_STOCK">Opening Stock</option>
        </select>

        <select
          value={filters.supplier_id}
          onChange={(e) => {
            setFilters((f) => ({ ...f, supplier_id: e.target.value }));
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
        >
          <option value="">All Suppliers</option>
          {suppliers.map((s) => (
            <option key={s.supplier_id} value={s.supplier_id}>
              {s.supplier_name}
            </option>
          ))}
        </select>

        <input
          type="date"
          value={filters.start_date}
          onChange={(e) => {
            setFilters((f) => ({ ...f, start_date: e.target.value }));
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
          title="Start date"
        />

        <input
          type="date"
          value={filters.end_date}
          onChange={(e) => {
            setFilters((f) => ({ ...f, end_date: e.target.value }));
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
          title="End date"
        />

        <button
          type="button"
          onClick={clearFilters}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Reset Filters
        </button>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading transaction ledger..." />
      ) : transactions.length === 0 ? (
        <EmptyState
          icon={History}
          title="No transactions found"
          description="No ledger records matched your selected filters."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3.5">TX #</th>
                  <th className="px-4 py-3.5">Date</th>
                  <th className="px-4 py-3.5">Product</th>
                  <th className="px-4 py-3.5">Type</th>
                  <th className="px-4 py-3.5 text-right">Qty</th>
                  <th className="px-4 py-3.5 text-right">Before → After</th>
                  <th className="px-4 py-3.5">Supplier / PO</th>
                  <th className="px-4 py-3.5">Reference &amp; Reason</th>
                  <th className="px-4 py-3.5">User</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transactions.map((tx) => (
                  <tr key={tx.transaction_id} className="hover:bg-slate-50">
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-500">
                      #{tx.transaction_id}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                      {formatDateTime(tx.transaction_date)}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-slate-900">{tx.product_name}</p>
                      <p className="text-xs text-slate-500">{tx.sku}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={tx.transaction_type} />
                    </td>
                    <td className="px-4 py-3.5 text-right font-bold text-slate-900">
                      {tx.transaction_type === 'STOCK_OUT' ? `-${tx.quantity}` : `+${tx.quantity}`}
                    </td>
                    <td className="px-4 py-3.5 text-right text-xs text-slate-600">
                      {tx.quantity_before} → <span className="font-semibold text-slate-900">{tx.quantity_after}</span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      <p>{tx.supplier_name || '—'}</p>
                      {tx.po_number ? (
                        <p className="font-mono text-[11px] text-blue-600">{tx.po_number}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      <p className="font-medium text-slate-800">{tx.reference_number || '—'}</p>
                      <p className="text-slate-500">{tx.reason || tx.notes || ''}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">{tx.created_by_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            total={pagination.total}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}

