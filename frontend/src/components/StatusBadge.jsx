const BADGE_STYLES = {
  IN_STOCK: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  LOW_STOCK: 'bg-amber-50 text-amber-700 border-amber-200',
  OUT_OF_STOCK: 'bg-red-50 text-red-700 border-red-200',
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  PARTIALLY_RECEIVED: 'bg-blue-50 text-blue-700 border-blue-200',
  RECEIVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CANCELLED: 'bg-slate-100 text-slate-600 border-slate-200',
  STOCK_IN: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PO_RECEIVE: 'bg-blue-50 text-blue-700 border-blue-200',
  OPENING_STOCK: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  STOCK_OUT: 'bg-rose-50 text-rose-700 border-rose-200',
  ADMIN: 'bg-blue-50 text-blue-700 border-blue-200',
  STAFF: 'bg-slate-100 text-slate-700 border-slate-200',
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  INACTIVE: 'bg-slate-100 text-slate-500 border-slate-200',
};

const LABELS = {
  IN_STOCK: 'In Stock',
  LOW_STOCK: 'Low Stock',
  OUT_OF_STOCK: 'Out of Stock',
  PENDING: 'Pending',
  PARTIALLY_RECEIVED: 'Partially Received',
  RECEIVED: 'Received',
  CANCELLED: 'Cancelled',
  STOCK_IN: 'Stock In',
  PO_RECEIVE: 'PO Receive',
  OPENING_STOCK: 'Opening Stock',
  STOCK_OUT: 'Stock Out',
};

export default function StatusBadge({ status, label }) {
  const style = BADGE_STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  const text = label || LABELS[status] || status;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${style}`}
    >
      {text}
    </span>
  );
}

