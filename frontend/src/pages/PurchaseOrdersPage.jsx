import { useEffect, useState } from 'react';
import {
  Ban,
  ClipboardList,
  Eye,
  PackageCheck,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { purchaseOrderService } from '../services/purchaseOrderService';
import { supplierService } from '../services/supplierService';
import { productService } from '../services/productService';
import { getApiErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import StatusBadge from '../components/StatusBadge';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';
import { formatCurrency, formatDate, formatNumber } from '../utils/formatters';

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export default function PurchaseOrdersPage() {
  const toast = useToast();

  const [orders, setOrders] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);

  // Create / Edit Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingPo, setEditingPo] = useState(null);
  const [saving, setSaving] = useState(false);
  const [poForm, setPoForm] = useState({
    supplier_id: '',
    order_date: todayIso(),
    expected_date: '',
    notes: '',
    items: [{ product_id: '', ordered_quantity: 1, unit_cost: 0 }],
  });

  // Detail Modal
  const [detailPo, setDetailPo] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Receive Modal
  const [receivePo, setReceivePo] = useState(null);
  const [receiveQuantities, setReceiveQuantities] = useState({});
  const [receiveRef, setReceiveRef] = useState('');
  const [receiveNotes, setReceiveNotes] = useState('');
  const [receiving, setReceiving] = useState(false);

  // Cancel Dialog
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    Promise.all([supplierService.list(), productService.list({ limit: 200 })])
      .then(([s, p]) => {
        setSuppliers(s || []);
        setProducts(p.items || []);
      })
      .catch(() => {});
  }, []);

  const loadOrders = async () => {
    setLoading(true);
    try {
      const data = await purchaseOrderService.list({
        status: statusFilter || undefined,
        supplier_id: supplierFilter || undefined,
        search: debouncedSearch || undefined,
      });
      setOrders(data || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load purchase orders.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [statusFilter, supplierFilter, debouncedSearch]);

  const openCreateModal = () => {
    const defaultSup = suppliers[0]?.supplier_id ? String(suppliers[0].supplier_id) : '';
    const defaultProd = products[0];
    setEditingPo(null);
    setPoForm({
      supplier_id: defaultSup,
      order_date: todayIso(),
      expected_date: '',
      notes: '',
      items: defaultProd
        ? [
            {
              product_id: String(defaultProd.product_id),
              ordered_quantity: 10,
              unit_cost: Number(defaultProd.unit_price),
            },
          ]
        : [{ product_id: '', ordered_quantity: 1, unit_cost: 0 }],
    });
    setFormOpen(true);
  };

  const openEditModal = async (po) => {
    try {
      const full = await purchaseOrderService.getById(po.po_id);
      setEditingPo(full);
      setPoForm({
        supplier_id: String(full.supplier_id),
        order_date: full.order_date ? String(full.order_date).slice(0, 10) : todayIso(),
        expected_date: full.expected_date ? String(full.expected_date).slice(0, 10) : '',
        notes: full.notes || '',
        items: full.items.map((item) => ({
          product_id: String(item.product_id),
          ordered_quantity: Number(item.ordered_quantity),
          unit_cost: Number(item.unit_cost),
        })),
      });
      setFormOpen(true);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load purchase order for editing.'));
    }
  };

  const openDetailModal = async (po) => {
    setDetailPo(po);
    setDetailLoading(true);
    try {
      const full = await purchaseOrderService.getById(po.po_id);
      setDetailPo(full);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load purchase order details.'));
    } finally {
      setDetailLoading(false);
    }
  };

  const openReceiveModal = async (po) => {
    try {
      const full = await purchaseOrderService.getById(po.po_id);
      setReceivePo(full);
      const initialQty = {};
      full.items.forEach((item) => {
        initialQty[item.po_item_id] = item.remaining_quantity > 0 ? String(item.remaining_quantity) : '0';
      });
      setReceiveQuantities(initialQty);
      setReceiveRef(full.po_number);
      setReceiveNotes('');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to open receiving form.'));
    }
  };

  const handleLineProductChange = (idx, productId) => {
    const prod = products.find((p) => String(p.product_id) === String(productId));
    setPoForm((prev) => {
      const nextItems = [...prev.items];
      nextItems[idx] = {
        ...nextItems[idx],
        product_id: productId,
        unit_cost: prod ? Number(prod.unit_price) : nextItems[idx].unit_cost,
      };
      return { ...prev, items: nextItems };
    });
  };

  const addLineItem = () => {
    const unused = products.find(
      (p) => !poForm.items.some((i) => String(i.product_id) === String(p.product_id))
    );
    const pick = unused || products[0];
    setPoForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          product_id: pick ? String(pick.product_id) : '',
          ordered_quantity: 1,
          unit_cost: pick ? Number(pick.unit_price) : 0,
        },
      ],
    }));
  };

  const removeLineItem = (idx) => {
    setPoForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== idx),
    }));
  };

  const poDraftTotal = poForm.items.reduce(
    (sum, item) => sum + Number(item.ordered_quantity || 0) * Number(item.unit_cost || 0),
    0
  );

  const handleSavePo = async (e) => {
    e.preventDefault();
    if (!poForm.supplier_id) {
      toast.error('Please select a supplier.');
      return;
    }
    if (poForm.items.length === 0) {
      toast.error('Purchase order must include at least one line item.');
      return;
    }

    const productIds = poForm.items.map((i) => i.product_id);
    if (new Set(productIds).size !== productIds.length) {
      toast.error('Duplicate products are not allowed in the same purchase order.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        supplier_id: Number(poForm.supplier_id),
        order_date: poForm.order_date,
        expected_date: poForm.expected_date || null,
        notes: poForm.notes.trim() || null,
        items: poForm.items.map((i) => ({
          product_id: Number(i.product_id),
          ordered_quantity: Number(i.ordered_quantity),
          unit_cost: Number(i.unit_cost),
        })),
      };

      if (editingPo) {
        await purchaseOrderService.update(editingPo.po_id, payload);
        toast.success(`Purchase order ${editingPo.po_number} updated.`);
      } else {
        const created = await purchaseOrderService.create(payload);
        toast.success(`Purchase order ${created.po_number} created (PENDING).`);
      }
      setFormOpen(false);
      await loadOrders();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save purchase order.'));
    } finally {
      setSaving(false);
    }
  };

  const handleReceiveSubmit = async (e) => {
    e.preventDefault();
    if (!receivePo) return;

    const itemsToReceive = receivePo.items
      .map((item) => ({
        po_item_id: item.po_item_id,
        receive_quantity: Number(receiveQuantities[item.po_item_id] || 0),
      }))
      .filter((item) => item.receive_quantity > 0);

    if (itemsToReceive.length === 0) {
      toast.error('Enter a positive receive quantity for at least one line item.');
      return;
    }

    setReceiving(true);
    try {
      const updated = await purchaseOrderService.receive(receivePo.po_id, {
        reference_number: receiveRef.trim() || null,
        notes: receiveNotes.trim() || null,
        items: itemsToReceive,
      });
      toast.success(`PO ${updated.po_number} updated (${updated.status}). Stock increased.`);
      setReceivePo(null);
      await loadOrders();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to receive purchase order.'));
    } finally {
      setReceiving(false);
    }
  };

  const handleCancelPo = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await purchaseOrderService.cancel(cancelTarget.po_id, {
        reason: cancelReason.trim() || 'Cancelled by administrator',
      });
      toast.success(`Purchase order ${cancelTarget.po_number} cancelled.`);
      setCancelReason('');
      await loadOrders();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to cancel purchase order.'));
    } finally {
      setCancelTarget(null);
      setCancelling(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Purchase Orders</h2>
          <p className="text-sm text-slate-500">
            Create supplier orders, track partial or full deliveries, and commit stock receipts atomically.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          New Purchase Order
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by PO number or supplier..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="PENDING">Pending</option>
          <option value="PARTIALLY_RECEIVED">Partially Received</option>
          <option value="RECEIVED">Received</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
        <select
          value={supplierFilter}
          onChange={(e) => setSupplierFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
        >
          <option value="">All Suppliers</option>
          {suppliers.map((s) => (
            <option key={s.supplier_id} value={s.supplier_id}>
              {s.supplier_name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading purchase orders..." />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No purchase orders found"
          description="Create a new purchase order to restock inventory from your suppliers."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3.5">PO Number</th>
                  <th className="px-4 py-3.5">Supplier</th>
                  <th className="px-4 py-3.5">Order / Expected</th>
                  <th className="px-4 py-3.5 text-right">Ordered</th>
                  <th className="px-4 py-3.5 text-right">Received</th>
                  <th className="px-4 py-3.5 text-right">Remaining</th>
                  <th className="px-4 py-3.5 text-right">Total</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((po) => {
                  const canEdit = po.status === 'PENDING';
                  const canReceive = po.status === 'PENDING' || po.status === 'PARTIALLY_RECEIVED';
                  const canCancel = po.status === 'PENDING';
                  return (
                    <tr key={po.po_id} className="hover:bg-slate-50">
                      <td className="px-4 py-3.5 font-mono text-xs font-bold text-slate-900">
                        {po.po_number}
                      </td>
                      <td className="px-4 py-3.5 font-medium text-slate-800">{po.supplier_name}</td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        <p>{formatDate(po.order_date)}</p>
                        <p className="text-slate-400">
                          Exp: {po.expected_date ? formatDate(po.expected_date) : '—'}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-right text-slate-700">
                        {formatNumber(po.total_ordered_qty)}
                      </td>
                      <td className="px-4 py-3.5 text-right text-emerald-700 font-medium">
                        {formatNumber(po.total_received_qty)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-slate-900">
                        {formatNumber(po.total_remaining_qty)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-slate-900">
                        {formatCurrency(po.total_amount)}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={po.status} />
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openDetailModal(po)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                            title="View PO details"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {canReceive ? (
                            <button
                              type="button"
                              onClick={() => openReceiveModal(po)}
                              className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50"
                              title="Receive stock"
                            >
                              <PackageCheck className="h-4 w-4" />
                            </button>
                          ) : null}
                          {canEdit ? (
                            <button
                              type="button"
                              onClick={() => openEditModal(po)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                              title="Edit PO"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          ) : null}
                          {canCancel ? (
                            <button
                              type="button"
                              onClick={() => {
                                setCancelTarget(po);
                                setCancelReason('');
                              }}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                              title="Cancel PO"
                            >
                              <Ban className="h-4 w-4" />
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Purchase Order Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingPo ? `Edit ${editingPo.po_number}` : 'Create Purchase Order'}
        subtitle="Creating a PO does not increase stock until items are received."
        size="xl"
      >
        <form onSubmit={handleSavePo} className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Supplier *</label>
              <select
                required
                value={poForm.supplier_id}
                onChange={(e) => setPoForm((f) => ({ ...f, supplier_id: e.target.value }))}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="">Select supplier</option>
                {suppliers.map((s) => (
                  <option key={s.supplier_id} value={s.supplier_id}>
                    {s.supplier_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Order Date *</label>
              <input
                type="date"
                required
                value={poForm.order_date}
                onChange={(e) => setPoForm((f) => ({ ...f, order_date: e.target.value }))}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Expected Date</label>
              <input
                type="date"
                value={poForm.expected_date}
                onChange={(e) => setPoForm((f) => ({ ...f, expected_date: e.target.value }))}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Order Line Items
              </label>
              <button
                type="button"
                onClick={addLineItem}
                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Item
              </button>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              {poForm.items.map((item, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 gap-2 rounded-lg bg-white p-2.5 border border-slate-200 sm:grid-cols-12 sm:items-center"
                >
                  <div className="sm:col-span-6">
                    <select
                      required
                      value={item.product_id}
                      onChange={(e) => handleLineProductChange(idx, e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm"
                    >
                      <option value="">Select product</option>
                      {products.map((p) => (
                        <option key={p.product_id} value={p.product_id}>
                          {p.sku} — {p.product_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <input
                      type="number"
                      required
                      min="1"
                      step="1"
                      value={item.ordered_quantity}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPoForm((prev) => {
                          const next = [...prev.items];
                          next[idx] = { ...next[idx], ordered_quantity: val };
                          return { ...prev, items: next };
                        });
                      }}
                      placeholder="Qty"
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-right"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <input
                      type="number"
                      required
                      min="0"
                      step="0.01"
                      value={item.unit_cost}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPoForm((prev) => {
                          const next = [...prev.items];
                          next[idx] = { ...next[idx], unit_cost: val };
                          return { ...prev, items: next };
                        });
                      }}
                      placeholder="Cost"
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-right"
                    />
                  </div>
                  <div className="flex items-center justify-between sm:col-span-2 sm:justify-end gap-2">
                    <span className="text-xs font-semibold text-slate-700">
                      {formatCurrency(Number(item.ordered_quantity || 0) * Number(item.unit_cost || 0))}
                    </span>
                    {poForm.items.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => removeLineItem(idx)}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        title="Remove line item"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Notes</label>
              <textarea
                rows={2}
                value={poForm.notes}
                onChange={(e) => setPoForm((f) => ({ ...f, notes: e.target.value }))}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                placeholder="Delivery instructions or vendor notes..."
              />
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-right">
              <span className="text-xs font-medium text-slate-500">Estimated Order Total</span>
              <p className="text-xl font-bold text-slate-900">{formatCurrency(poDraftTotal)}</p>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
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
              {saving ? 'Saving...' : editingPo ? 'Update Purchase Order' : 'Create Purchase Order'}
            </button>
          </div>
        </form>
      </Modal>

      {/* PO Detail Modal */}
      <Modal
        open={Boolean(detailPo)}
        onClose={() => setDetailPo(null)}
        title={detailPo?.po_number || 'Purchase Order Details'}
        subtitle={detailPo ? `Supplier: ${detailPo.supplier_name}` : ''}
        size="xl"
      >
        {detailLoading || !detailPo?.items ? (
          <LoadingSpinner label="Loading purchase order details..." />
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-4">
              <div>
                <p className="text-slate-500">Status</p>
                <div className="mt-1">
                  <StatusBadge status={detailPo.status} />
                </div>
              </div>
              <div>
                <p className="text-slate-500">Order Date</p>
                <p className="mt-1 font-semibold text-slate-900">{formatDate(detailPo.order_date)}</p>
              </div>
              <div>
                <p className="text-slate-500">Expected Date</p>
                <p className="mt-1 font-semibold text-slate-900">
                  {detailPo.expected_date ? formatDate(detailPo.expected_date) : '—'}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Total Amount</p>
                <p className="mt-1 text-base font-bold text-slate-900">
                  {formatCurrency(detailPo.total_amount)}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3 text-right">Ordered</th>
                    <th className="px-4 py-3 text-right">Received</th>
                    <th className="px-4 py-3 text-right">Remaining</th>
                    <th className="px-4 py-3 text-right">Unit Cost</th>
                    <th className="px-4 py-3 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detailPo.items.map((item) => (
                    <tr key={item.po_item_id}>
                      <td className="px-4 py-3 font-mono">{item.sku}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{item.product_name}</td>
                      <td className="px-4 py-3 text-right">{item.ordered_quantity}</td>
                      <td className="px-4 py-3 text-right text-emerald-700 font-semibold">
                        {item.received_quantity}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold">{item.remaining_quantity}</td>
                      <td className="px-4 py-3 text-right">{formatCurrency(item.unit_cost)}</td>
                      <td className="px-4 py-3 text-right font-semibold">
                        {formatCurrency(item.line_total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {detailPo.notes ? (
              <div className="rounded-xl border border-slate-200 p-3 text-xs text-slate-600 whitespace-pre-line">
                {detailPo.notes}
              </div>
            ) : null}
          </div>
        )}
      </Modal>

      {/* Receive Purchase Order Modal */}
      <Modal
        open={Boolean(receivePo)}
        onClose={() => setReceivePo(null)}
        title={receivePo ? `Receive Stock — ${receivePo.po_number}` : 'Receive Purchase Order'}
        subtitle="Enter newly delivered quantities per item. Partial deliveries are supported."
        size="xl"
      >
        {receivePo ? (
          <form onSubmit={handleReceiveSubmit} className="space-y-4">
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3 text-right">Ordered</th>
                    <th className="px-4 py-3 text-right">Already Received</th>
                    <th className="px-4 py-3 text-right">Remaining</th>
                    <th className="px-4 py-3 text-right">Receive Now</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {receivePo.items.map((item) => (
                    <tr key={item.po_item_id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{item.product_name}</p>
                        <p className="font-mono text-[11px] text-slate-500">{item.sku}</p>
                      </td>
                      <td className="px-4 py-3 text-right">{item.ordered_quantity}</td>
                      <td className="px-4 py-3 text-right text-emerald-700">{item.received_quantity}</td>
                      <td className="px-4 py-3 text-right font-semibold">{item.remaining_quantity}</td>
                      <td className="px-4 py-3 text-right">
                        <input
                          type="number"
                          min="0"
                          max={item.remaining_quantity}
                          step="1"
                          disabled={item.remaining_quantity === 0}
                          value={receiveQuantities[item.po_item_id] ?? '0'}
                          onChange={(e) =>
                            setReceiveQuantities((prev) => ({
                              ...prev,
                              [item.po_item_id]: e.target.value,
                            }))
                          }
                          className="w-24 rounded-lg border border-slate-200 px-2.5 py-1.5 text-right text-sm disabled:bg-slate-100"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Delivery Reference</label>
                <input
                  type="text"
                  maxLength={100}
                  value={receiveRef}
                  onChange={(e) => setReceiveRef(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Receiving Notes</label>
                <input
                  type="text"
                  value={receiveNotes}
                  onChange={(e) => setReceiveNotes(e.target.value)}
                  placeholder="Inspection or packing slip notes..."
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setReceivePo(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={receiving}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {receiving ? 'Processing Receipt...' : 'Confirm & Update Stock'}
              </button>
            </div>
          </form>
        ) : null}
      </Modal>

      {/* Cancel Purchase Order Confirm Dialog */}
      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleCancelPo}
        loading={cancelling}
        title="Cancel Purchase Order"
        confirmText="Cancel Order"
        message={`Cancel pending purchase order "${cancelTarget?.po_number}"? Cancelled orders cannot be received later.`}
      >
        <input
          type="text"
          value={cancelReason}
          onChange={(e) => setCancelReason(e.target.value)}
          placeholder="Optional cancellation reason..."
          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
        />
      </ConfirmDialog>
    </div>
  );
}
