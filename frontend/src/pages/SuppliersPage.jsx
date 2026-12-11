import { useEffect, useState } from 'react';
import { Eye, Mail, MapPin, Pencil, Phone, Plus, Search, Trash2, Truck } from 'lucide-react';
import { supplierService } from '../services/supplierService';
import { getApiErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import StatusBadge from '../components/StatusBadge';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';
import { formatCurrency, formatDate, formatNumber } from '../utils/formatters';

const INITIAL_FORM = {
  supplier_name: '',
  contact_person: '',
  email: '',
  phone: '',
  address: '',
};

export default function SuppliersPage() {
  const { isAdmin } = useAuth();
  const toast = useToast();

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);

  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);

  const [detailData, setDetailData] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadSuppliers = async () => {
    setLoading(true);
    try {
      const data = await supplierService.list({
        search: debouncedSearch || undefined,
      });
      setSuppliers(data || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load suppliers.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSuppliers();
  }, [debouncedSearch]);

  const openAdd = () => {
    setEditing(null);
    setForm(INITIAL_FORM);
    setFormOpen(true);
  };

  const openEdit = (s) => {
    setEditing(s);
    setForm({
      supplier_name: s.supplier_name || '',
      contact_person: s.contact_person || '',
      email: s.email || '',
      phone: s.phone || '',
      address: s.address || '',
    });
    setFormOpen(true);
  };

  const openDetail = async (supplier) => {
    setDetailData({ supplier, purchaseOrders: [], products: [] });
    setDetailLoading(true);
    try {
      const detail = await supplierService.getById(supplier.supplier_id);
      setDetailData(detail);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load supplier details.'));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await supplierService.update(editing.supplier_id, form);
        toast.success('Supplier updated successfully.');
      } else {
        await supplierService.create(form);
        toast.success('Supplier created successfully.');
      }
      setFormOpen(false);
      await loadSuppliers();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to save supplier.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await supplierService.remove(deleteTarget.supplier_id);
      toast.success(`Supplier "${deleteTarget.supplier_name}" deleted.`);
      await loadSuppliers();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to delete supplier.'));
    } finally {
      setDeleteTarget(null);
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Suppliers Directory</h2>
          <p className="text-sm text-slate-500">
            Manage vendor contacts, supplied products, and historical purchase spend.
          </p>
        </div>
        {isAdmin ? (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Add Supplier
          </button>
        ) : null}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by supplier name, contact, email, or phone..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading suppliers..." />
      ) : suppliers.length === 0 ? (
        <EmptyState
          icon={Truck}
          title="No suppliers found"
          description="Try a different search query or add a new vendor."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3.5">Supplier</th>
                  <th className="px-4 py-3.5">Contact Person</th>
                  <th className="px-4 py-3.5">Email &amp; Phone</th>
                  <th className="px-4 py-3.5">Address</th>
                  <th className="px-4 py-3.5 text-right">Orders</th>
                  <th className="px-4 py-3.5 text-right">Total Spend</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {suppliers.map((s) => (
                  <tr key={s.supplier_id} className="hover:bg-slate-50">
                    <td className="px-4 py-3.5 font-semibold text-slate-900">{s.supplier_name}</td>
                    <td className="px-4 py-3.5 text-slate-700">{s.contact_person}</td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      <p>{s.email}</p>
                      <p className="text-slate-500">{s.phone}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 max-w-xs truncate">{s.address}</td>
                    <td className="px-4 py-3.5 text-right font-medium text-slate-900">
                      {formatNumber(s.total_orders)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-slate-900">
                      {formatCurrency(s.total_spend)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openDetail(s)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                          title="View supplier details"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {isAdmin ? (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(s)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                              title="Edit supplier"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(s)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                              title="Delete supplier"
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
        </div>
      )}

      {/* Add / Edit Supplier Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Supplier' : 'Add Supplier'}
        size="md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Supplier Name *</label>
            <input
              type="text"
              required
              maxLength={150}
              value={form.supplier_name}
              onChange={(e) => setForm((f) => ({ ...f, supplier_name: e.target.value }))}
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Contact Person *</label>
              <input
                type="text"
                required
                maxLength={120}
                value={form.contact_person}
                onChange={(e) => setForm((f) => ({ ...f, contact_person: e.target.value }))}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Phone *</label>
              <input
                type="text"
                required
                maxLength={30}
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Email *</label>
            <input
              type="email"
              required
              maxLength={150}
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Address *</label>
            <textarea
              required
              rows={2}
              maxLength={500}
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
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
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Supplier'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Supplier Detail Modal */}
      <Modal
        open={Boolean(detailData)}
        onClose={() => setDetailData(null)}
        title={detailData?.supplier?.supplier_name || 'Supplier Details'}
        subtitle={`Contact: ${detailData?.supplier?.contact_person || ''}`}
        size="lg"
      >
        {detailData ? (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-3">
              <div className="flex items-center gap-2 text-slate-700">
                <Mail className="h-4 w-4 text-slate-400" />
                <span>{detailData.supplier.email}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700">
                <Phone className="h-4 w-4 text-slate-400" />
                <span>{detailData.supplier.phone}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700">
                <MapPin className="h-4 w-4 text-slate-400 shrink-0" />
                <span className="truncate">{detailData.supplier.address}</span>
              </div>
            </div>

            {detailLoading ? (
              <LoadingSpinner label="Loading supplier history..." />
            ) : (
              <>
                <div>
                  <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Supplied Products ({detailData.products.length})
                  </h4>
                  {detailData.products.length === 0 ? (
                    <p className="text-xs text-slate-400">No products linked to this supplier.</p>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 uppercase text-slate-500">
                          <tr>
                            <th className="px-3 py-2">SKU</th>
                            <th className="px-3 py-2">Product</th>
                            <th className="px-3 py-2 text-right">Stock</th>
                            <th className="px-3 py-2 text-right">Price</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {detailData.products.map((p) => (
                            <tr key={p.product_id}>
                              <td className="px-3 py-2 font-mono">{p.sku}</td>
                              <td className="px-3 py-2 font-medium text-slate-900">{p.product_name}</td>
                              <td className="px-3 py-2 text-right">{p.current_quantity}</td>
                              <td className="px-3 py-2 text-right">{formatCurrency(p.unit_price)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Purchase Order History ({detailData.purchaseOrders.length})
                  </h4>
                  {detailData.purchaseOrders.length === 0 ? (
                    <p className="text-xs text-slate-400">No purchase orders placed with this supplier.</p>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 uppercase text-slate-500">
                          <tr>
                            <th className="px-3 py-2">PO Number</th>
                            <th className="px-3 py-2">Order Date</th>
                            <th className="px-3 py-2 text-right">Total</th>
                            <th className="px-3 py-2">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {detailData.purchaseOrders.map((po) => (
                            <tr key={po.po_id}>
                              <td className="px-3 py-2 font-semibold text-slate-900">{po.po_number}</td>
                              <td className="px-3 py-2 text-slate-600">{formatDate(po.order_date)}</td>
                              <td className="px-3 py-2 text-right font-medium">
                                {formatCurrency(po.total_amount)}
                              </td>
                              <td className="px-3 py-2">
                                <StatusBadge status={po.status} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Supplier"
        confirmText="Delete Supplier"
        message={`Are you sure you want to delete "${deleteTarget?.supplier_name}"? MySQL blocks deletion if purchase orders, products, or stock transactions reference this supplier.`}
      />
    </div>
  );
}

