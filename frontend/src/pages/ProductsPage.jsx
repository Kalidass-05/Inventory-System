import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Eye, Filter, Image as ImageIcon, Package, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { productService } from '../services/productService';
import { categoryService } from '../services/categoryService';
import { supplierService } from '../services/supplierService';
import { stockService } from '../services/stockService';
import { getApiErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import StatusBadge from '../components/StatusBadge';
import Pagination from '../components/Pagination';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';
import { formatCurrency, formatDateTime, formatNumber } from '../utils/formatters';

const INITIAL_FORM = {
  sku: '',
  product_name: '',
  description: '',
  image_url: '',
  category_id: '',
  supplier_id: '',
  unit_price: '',
  opening_stock: '0',
  min_stock_level: '10',
};

export default function ProductsPage() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [categoryFilter, setCategoryFilter] = useState(searchParams.get('category_id') || '');
  const [lowStockOnly, setLowStockOnly] = useState(searchParams.get('low_stock_only') === 'true');
  const [page, setPage] = useState(1);

  const debouncedSearch = useDebounce(search, 300);

  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);

  const [detailProduct, setDetailProduct] = useState(null);
  const [detailHistory, setDetailHistory] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const q = searchParams.get('search') || '';
    const low = searchParams.get('low_stock_only') === 'true';
    setSearch(q);
    setLowStockOnly(low);
  }, [searchParams]);

  useEffect(() => {
    Promise.all([categoryService.list(), supplierService.list()])
      .then(([cats, sups]) => {
        setCategories(cats || []);
        setSuppliers(sups || []);
      })
      .catch(() => {});
  }, []);

  const loadProducts = async () => {
    setLoading(true);
    try {
      const data = await productService.list({
        search: debouncedSearch || undefined,
        category_id: categoryFilter || undefined,
        low_stock_only: lowStockOnly ? 'true' : undefined,
        page,
        limit: 10,
      });
      setProducts(data.items || []);
      setPagination(data.pagination || { page: 1, limit: 10, total: 0, totalPages: 1 });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load products.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, [debouncedSearch, categoryFilter, lowStockOnly, page]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      ...INITIAL_FORM,
      category_id: categories[0]?.category_id ? String(categories[0].category_id) : '',
      supplier_id: suppliers[0]?.supplier_id ? String(suppliers[0].supplier_id) : '',
    });
    setFormOpen(true);
  };

  const openEdit = (product) => {
    setEditing(product);
    setForm({
      sku: product.sku,
      product_name: product.product_name,
      description: product.description || '',
      image_url: product.image_url || '',
      category_id: String(product.category_id),
      supplier_id: String(product.supplier_id),
      unit_price: String(product.unit_price),
      opening_stock: String(product.current_quantity),
      min_stock_level: String(product.min_stock_level),
    });
    setFormOpen(true);
  };

  const openDetails = async (product) => {
    setDetailProduct(product);
    setDetailLoading(true);
    try {
      const [fresh, history] = await Promise.all([
        productService.getById(product.product_id),
        stockService.getHistory({ product_id: product.product_id, limit: 10 }),
      ]);
      setDetailProduct(fresh);
      setDetailHistory(history.items || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load product details.'));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.sku.trim() || !form.product_name.trim()) {
      toast.error('SKU and Product Name are required.');
      return;
    }
    if (Number(form.unit_price) < 0 || Number(form.min_stock_level) < 0) {
      toast.error('Unit price and minimum stock level must be non-negative.');
      return;
    }
    if (!editing && Number(form.opening_stock) < 0) {
      toast.error('Opening stock cannot be negative.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        sku: form.sku.trim().toUpperCase(),
        product_name: form.product_name.trim(),
        description: form.description.trim() || null,
        image_url: form.image_url.trim() || null,
        category_id: Number(form.category_id),
        supplier_id: Number(form.supplier_id),
        unit_price: Number(form.unit_price),
        min_stock_level: Number(form.min_stock_level),
      };

      if (editing) {
        await productService.update(editing.product_id, payload);
        toast.success('Product updated successfully.');
      } else {
        await productService.create({
          ...payload,
          opening_stock: Number(form.opening_stock || 0),
        });
        toast.success('Product created successfully.');
      }
      setFormOpen(false);
      await loadProducts();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save product.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await productService.remove(deleteTarget.product_id);
      toast.success(`Product "${deleteTarget.product_name}" deleted.`);
      await loadProducts();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to delete product.'));
    } finally {
      setDeleteTarget(null);
      setDeleting(false);
    }
  };

  const clearFilters = () => {
    setSearch('');
    setCategoryFilter('');
    setLowStockOnly(false);
    setPage(1);
    setSearchParams({});
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Products Catalog</h2>
          <p className="text-sm text-slate-500">
            Search SKUs, monitor minimum stock thresholds, and manage product records.
          </p>
        </div>
        {isAdmin ? (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Add Product
          </button>
        ) : null}
      </div>

      {/* Filters Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by SKU or product name..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-slate-400" />
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.category_id} value={c.category_id}>
                {c.category_name}
              </option>
            ))}
          </select>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700">
          <input
            type="checkbox"
            checked={lowStockOnly}
            onChange={(e) => {
              setLowStockOnly(e.target.checked);
              setPage(1);
            }}
            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
          />
          <span>Low Stock Only</span>
        </label>

        {(search || categoryFilter || lowStockOnly) ? (
          <button
            type="button"
            onClick={clearFilters}
            className="text-xs font-semibold text-blue-600 hover:underline"
          >
            Clear Filters
          </button>
        ) : null}
      </div>

      {/* Table */}
      {loading ? (
        <LoadingSpinner label="Loading products..." />
      ) : products.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No matching products"
          description="No products matched your current search or filter selection."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3.5">Product</th>
                  <th className="px-4 py-3.5">SKU</th>
                  <th className="px-4 py-3.5">Category</th>
                  <th className="px-4 py-3.5">Supplier</th>
                  <th className="px-4 py-3.5 text-right">Price</th>
                  <th className="px-4 py-3.5 text-right">Available</th>
                  <th className="px-4 py-3.5 text-right">Min Stock</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => (
                  <tr key={p.product_id} className="hover:bg-slate-50">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        {p.image_url ? (
                          <img
                            src={p.image_url}
                            alt={p.product_name}
                            className="h-9 w-9 rounded-lg object-cover border border-slate-200"
                          />
                        ) : (
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
                            <ImageIcon className="h-4 w-4" />
                          </div>
                        )}
                        <span className="font-semibold text-slate-900">{p.product_name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-600">{p.sku}</td>
                    <td className="px-4 py-3.5 text-slate-700">{p.category_name}</td>
                    <td className="px-4 py-3.5 text-slate-600">{p.supplier_name}</td>
                    <td className="px-4 py-3.5 text-right font-medium text-slate-900">
                      {formatCurrency(p.unit_price)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-bold text-slate-900">
                      {formatNumber(p.current_quantity)}
                    </td>
                    <td className="px-4 py-3.5 text-right text-slate-500">
                      {formatNumber(p.min_stock_level)}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={p.stock_status} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openDetails(p)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                          title="View product details"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {isAdmin ? (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(p)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                              title="Edit product"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(p)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                              title="Delete product"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        ) : null}
                      </div>
                    </td>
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

      {/* Add / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Product' : 'Add New Product'}
        subtitle={
          editing
            ? 'Stock quantities must be updated via Stock In, Stock Out, or Purchase Orders.'
            : 'Opening stock is recorded automatically in the immutable stock ledger.'
        }
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">SKU *</label>
              <input
                type="text"
                required
                maxLength={64}
                value={form.sku}
                onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value }))}
                placeholder="ELC-MON-001"
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm uppercase focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Product Name *</label>
              <input
                type="text"
                required
                maxLength={180}
                value={form.product_name}
                onChange={(e) => setForm((f) => ({ ...f, product_name: e.target.value }))}
                placeholder="UltraSharp 27 4K Monitor"
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Category *</label>
              <select
                required
                value={form.category_id}
                onChange={(e) => setForm((f) => ({ ...f, category_id: e.target.value }))}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                <option value="">Select category</option>
                {categories.map((c) => (
                  <option key={c.category_id} value={c.category_id}>
                    {c.category_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Supplier *</label>
              <select
                required
                value={form.supplier_id}
                onChange={(e) => setForm((f) => ({ ...f, supplier_id: e.target.value }))}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                <option value="">Select supplier</option>
                {suppliers.map((s) => (
                  <option key={s.supplier_id} value={s.supplier_id}>
                    {s.supplier_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Unit Price ($) *</label>
              <input
                type="number"
                required
                min="0"
                step="0.01"
                value={form.unit_price}
                onChange={(e) => setForm((f) => ({ ...f, unit_price: e.target.value }))}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            {!editing ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700">Opening Stock</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={form.opening_stock}
                  onChange={(e) => setForm((f) => ({ ...f, opening_stock: e.target.value }))}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700">Current Stock</label>
                <input
                  type="text"
                  disabled
                  value={form.opening_stock}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2 text-sm text-slate-500"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-700">Min Stock Level *</label>
              <input
                type="number"
                required
                min="0"
                step="1"
                value={form.min_stock_level}
                onChange={(e) => setForm((f) => ({ ...f, min_stock_level: e.target.value }))}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Image URL (Optional)</label>
            <input
              type="url"
              value={form.image_url}
              onChange={(e) => setForm((f) => ({ ...f, image_url: e.target.value }))}
              placeholder="https://example.com/product.png"
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Technical specs or warehouse notes..."
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Product'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Product Detail Modal */}
      <Modal
        open={Boolean(detailProduct)}
        onClose={() => setDetailProduct(null)}
        title={detailProduct?.product_name || 'Product Details'}
        subtitle={detailProduct ? `SKU: ${detailProduct.sku}` : ''}
        size="lg"
      >
        {detailProduct ? (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-4">
              <div>
                <p className="text-xs text-slate-500">Available Qty</p>
                <p className="mt-1 text-lg font-bold text-slate-900">{detailProduct.current_quantity}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Min Stock</p>
                <p className="mt-1 text-lg font-semibold text-slate-700">{detailProduct.min_stock_level}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Unit Price</p>
                <p className="mt-1 text-lg font-semibold text-slate-900">
                  {formatCurrency(detailProduct.unit_price)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Stock Value</p>
                <p className="mt-1 text-lg font-semibold text-emerald-700">
                  {formatCurrency(detailProduct.stock_value)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
              <div>
                <span className="text-xs font-semibold text-slate-500">Category:</span>{' '}
                <span className="text-slate-900">{detailProduct.category_name}</span>
              </div>
              <div>
                <span className="text-xs font-semibold text-slate-500">Supplier:</span>{' '}
                <span className="text-slate-900">{detailProduct.supplier_name}</span>
              </div>
              <div>
                <span className="text-xs font-semibold text-slate-500">Status:</span>{' '}
                <StatusBadge status={detailProduct.stock_status} />
              </div>
              <div>
                <span className="text-xs font-semibold text-slate-500">Updated:</span>{' '}
                <span className="text-slate-700">{formatDateTime(detailProduct.updated_at)}</span>
              </div>
            </div>

            {detailProduct.description ? (
              <p className="rounded-xl border border-slate-200 p-3 text-sm text-slate-600">
                {detailProduct.description}
              </p>
            ) : null}

            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Recent Ledger Activity
              </h4>
              {detailLoading ? (
                <LoadingSpinner label="Loading product history..." />
              ) : detailHistory.length === 0 ? (
                <p className="text-xs text-slate-400">No stock transactions recorded for this product.</p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 uppercase text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Date</th>
                        <th className="px-3 py-2">Type</th>
                        <th className="px-3 py-2 text-right">Qty</th>
                        <th className="px-3 py-2 text-right">Balance</th>
                        <th className="px-3 py-2">Reference</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detailHistory.map((h) => (
                        <tr key={h.transaction_id}>
                          <td className="px-3 py-2 text-slate-600">{formatDateTime(h.transaction_date)}</td>
                          <td className="px-3 py-2">
                            <StatusBadge status={h.transaction_type} />
                          </td>
                          <td className="px-3 py-2 text-right font-semibold">
                            {h.transaction_type === 'STOCK_OUT' ? `-${h.quantity}` : `+${h.quantity}`}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {h.quantity_before} → {h.quantity_after}
                          </td>
                          <td className="px-3 py-2 text-slate-600">{h.reference_number || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Product"
        confirmText="Delete Product"
        message={`Delete "${deleteTarget?.product_name}" (${deleteTarget?.sku})? MySQL blocks deletion if stock transactions or purchase orders reference this product.`}
      />
    </div>
  );
}

