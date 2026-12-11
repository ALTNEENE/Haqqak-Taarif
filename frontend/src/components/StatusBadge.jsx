export function ViolationStatusBadge({ status }) {
  const map = {
    UNPAID: { label: 'غير مدفوعة', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
    PAID: { label: 'مدفوعة', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    UNDER_APPEAL: { label: 'قيد الاعتراض', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
    WAIVED: { label: 'مُلغاة بقرار إداري', cls: 'bg-zinc-100 text-zinc-700 border-zinc-300' },
  };
  const cfg = map[status] || { label: status, cls: 'bg-zinc-100 text-zinc-700 border-zinc-200' };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}

export function AppealStatusBadge({ status }) {
  const map = {
    PENDING: { label: 'قيد المراجعة', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
    ACCEPTED: { label: 'مقبول', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    REJECTED: { label: 'مرفوض', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  };
  const cfg = map[status] || { label: status, cls: 'bg-zinc-100 text-zinc-700 border-zinc-200' };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}

export function PaymentStatusBadge({ status }) {
  const map = {
    PAID: { label: 'ناجحة', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    PENDING: { label: 'قيد التنفيذ', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
    FAILED: { label: 'فشلت', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  };
  const cfg = map[status] || { label: status, cls: 'bg-zinc-100 text-zinc-700 border-zinc-200' };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}

export function SeverityBadge({ severity }) {
  const map = {
    INFO: { label: 'اعتيادي', cls: 'bg-zinc-100 text-zinc-700 border-zinc-200' },
    WARNING: { label: 'تنبيه', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
    SUSPICIOUS: { label: 'نشاط مشبوه', cls: 'bg-rose-600 text-white border-rose-700' },
  };
  const cfg = map[severity] || { label: severity, cls: 'bg-zinc-100 text-zinc-700 border-zinc-200' };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}

export function ScopeBadge({ scope }) {
  return scope === 'VEHICLE' ? (
    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-zinc-900 text-white">
      مخالفة مركبة
    </span>
  ) : (
    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-zinc-200 text-zinc-900">
      حضورية للسائق
    </span>
  );
}
