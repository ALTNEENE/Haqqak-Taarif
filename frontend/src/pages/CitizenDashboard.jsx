import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CheckSquare,
  CreditCard,
  FileWarning,
  History,
  MessageSquareWarning,
  PlusCircle,
  Receipt,
  RefreshCw,
  Search,
  ShieldAlert,
  Square,
  User,
  WifiOff,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { ReceiptModal } from '../components/ReceiptModal';
import {
  AppealStatusBadge,
  PaymentStatusBadge,
  ScopeBadge,
  ViolationStatusBadge,
} from '../components/StatusBadge';
import { apiRequest, formatDateAr, formatSDG } from '../lib/api';

export function CitizenDashboard() {
  const [tab, setTab] = useState('unpaid'); // unpaid | history | payments | appeals
  const [citizen, setCitizen] = useState(null);
  const [stats, setStats] = useState(null);
  const [violations, setViolations] = useState([]);
  const [batches, setBatches] = useState([]);
  const [appeals, setAppeals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Quick Inquiry by Violation Reference
  const [inquireCode, setInquireCode] = useState('');
  const [inquireResult, setInquireResult] = useState(null);
  const [inquireErr, setInquireErr] = useState('');

  // Batch Payment Selection
  const [selectedIds, setSelectedIds] = useState([]);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [channel, setChannel] = useState('BOK');
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [currentIdempKey, setCurrentIdempKey] = useState('');
  const [payBusy, setPayBusy] = useState(false);
  const [payError, setPayError] = useState('');
  const [paySuccess, setPaySuccess] = useState(null); // { batch, receipts, idempotentReplay, message }

  // Appeal Modal State
  const [appealModalOpen, setAppealModalOpen] = useState(false);
  const [appealRef, setAppealRef] = useState('');
  const [appealReason, setAppealReason] = useState('');
  const [appealBusy, setAppealBusy] = useState(false);
  const [appealErr, setAppealErr] = useState('');
  const [appealReceipt, setAppealReceipt] = useState(null);

  // Receipt Modal
  const [activeReceipt, setActiveReceipt] = useState(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [myRes, payRes, appRes] = await Promise.all([
        apiRequest('/api/violations/my'),
        apiRequest('/api/violations/my/payments'),
        apiRequest('/api/violations/my/appeals'),
      ]);
      setCitizen(myRes.citizen);
      setStats(myRes.stats);
      setViolations(myRes.violations || []);
      setBatches(payRes.batches || []);
      setAppeals(appRes.appeals || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest('/api/violations/my'),
      apiRequest('/api/violations/my/payments'),
      apiRequest('/api/violations/my/appeals'),
    ])
      .then(([myRes, payRes, appRes]) => {
        if (!active) return;
        setCitizen(myRes.citizen);
        setStats(myRes.stats);
        setViolations(myRes.violations || []);
        setBatches(payRes.batches || []);
        setAppeals(appRes.appeals || []);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const unpaidViolations = useMemo(
    () => violations.filter((v) => v.status === 'UNPAID'),
    [violations],
  );

  const selectedViolations = useMemo(
    () => unpaidViolations.filter((v) => selectedIds.includes(v.id)),
    [unpaidViolations, selectedIds],
  );

  const selectedSum = useMemo(
    () => selectedViolations.reduce((sum, v) => sum + Number(v.amount), 0),
    [selectedViolations],
  );

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectAllUnpaid = () => {
    if (selectedIds.length === unpaidViolations.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(unpaidViolations.map((v) => v.id));
    }
  };

  const openCheckout = (idsToPay) => {
    const targetIds = idsToPay || selectedIds;
    if (targetIds.length === 0) return;
    setSelectedIds(targetIds);
    setPayError('');
    setPaySuccess(null);
    setSimulateFailure(false);
    setCurrentIdempKey(`PAY-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`);
    setCheckoutOpen(true);
  };

  const handleExecutePayment = async () => {
    setPayBusy(true);
    setPayError('');
    try {
      const data = await apiRequest('/api/violations/pay', {
        method: 'POST',
        body: JSON.stringify({
          violationIds: selectedIds,
          channel,
          idempotencyKey: currentIdempKey,
          simulateFailure,
        }),
      });
      setPaySuccess(data);
      setSelectedIds([]);
      await loadAll();
    } catch (err) {
      setPayError(err.message);
    } finally {
      setPayBusy(false);
    }
  };

  const handleInquire = async (e) => {
    e.preventDefault();
    setInquireErr('');
    setInquireResult(null);
    if (!inquireCode.trim()) return;
    try {
      const data = await apiRequest(`/api/violations/inquire/${encodeURIComponent(inquireCode.trim())}`);
      setInquireResult(data.violation);
    } catch (err) {
      setInquireErr(err.message);
    }
  };

  const openAppealModal = (presetReference = '') => {
    setAppealRef(presetReference);
    setAppealReason('');
    setAppealErr('');
    setAppealReceipt(null);
    setAppealModalOpen(true);
  };

  const handleSubmitAppeal = async (e) => {
    e.preventDefault();
    setAppealBusy(true);
    setAppealErr('');
    try {
      const data = await apiRequest('/api/violations/appeals', {
        method: 'POST',
        body: JSON.stringify({
          violationReference: appealRef.trim(),
          reason: appealReason.trim(),
        }),
      });
      setAppealReceipt(data.receipt);
      await loadAll();
    } catch (err) {
      setAppealErr(err.message);
    } finally {
      setAppealBusy(false);
    }
  };

  return (
    <AppShell subtitle="الاستعلام، السداد الإلكتروني الموحّد، والاعتراضات">
      <div className="space-y-6 pb-24">
        {/* Highlighted Citizen Identity Banner (ابراز الإسم) */}
        <div className="bg-zinc-950 text-white rounded-3xl p-6 shadow-lg border border-zinc-800 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
              <User className="w-7 h-7 text-emerald-400" />
            </div>
            <div className="space-y-1">
              <div className="text-xs text-emerald-400 font-bold">مرحباً بك في بوابة المواطن الموثقة عبر SudaPass</div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                {citizen?.name || 'جاري التحميل...'}
              </h1>
              <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400 pt-1">
                <span>
                  الرقم الوطني: <strong className="font-mono text-zinc-200">{citizen?.nationalNumber}</strong>
                </span>
                <span>•</span>
                <span>المركبات المسجلة: {citizen?.vehicles?.length || 0}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 shrink-0">
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl px-4 py-3">
              <div className="text-[11px] text-zinc-400">مخالفات غير مدفوعة</div>
              <div className="text-xl font-extrabold text-rose-400">{stats?.unpaidCount ?? 0}</div>
              <div className="text-[11px] text-zinc-400">{formatSDG(stats?.unpaidTotal ?? 0)}</div>
            </div>
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl px-4 py-3">
              <div className="text-[11px] text-zinc-400">تم سدادها</div>
              <div className="text-xl font-extrabold text-emerald-400">{stats?.paidCount ?? 0}</div>
              <div className="text-[11px] text-zinc-400">{formatSDG(stats?.paidTotal ?? 0)}</div>
            </div>
            <div className="col-span-2 sm:col-span-1 bg-zinc-900 border border-zinc-800 rounded-2xl px-4 py-3">
              <div className="text-[11px] text-zinc-400">قيد الاعتراض</div>
              <div className="text-xl font-extrabold text-amber-400">{stats?.underAppealCount ?? 0}</div>
              <div className="text-[11px] text-zinc-400">إجمالي السجلات: {stats?.totalCount ?? 0}</div>
            </div>
          </div>
        </div>

        {/* Inquiry Bar by Violation Reference */}
        <div className="bg-white rounded-2xl border border-zinc-200 p-4 shadow-sm space-y-3">
          <form onSubmit={handleInquire} className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-400 absolute right-3.5 top-3" />
              <input
                type="text"
                value={inquireCode}
                onChange={(e) => setInquireCode(e.target.value)}
                placeholder="استعلام برقم المخالفة المرجعي (مثال: HT-2026-100001)"
                className="w-full pr-10 pl-4 py-2 rounded-xl border border-zinc-300 bg-zinc-50 font-mono text-xs uppercase focus:outline-none focus:ring-2 focus:ring-zinc-950"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-bold cursor-pointer"
            >
              استعلام عن مخالفة
            </button>
          </form>
          {inquireErr && <div className="text-xs text-rose-600 font-semibold">{inquireErr}</div>}
          {inquireResult && (
            <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-3 text-xs flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-zinc-950">{inquireResult.referenceNumber}</span>
                  <ViolationStatusBadge status={inquireResult.status} />
                </div>
                <div className="font-bold text-zinc-800">{inquireResult.name}</div>
                <div className="text-zinc-500">
                  المبلغ الثابت: <strong className="text-emerald-700">{formatSDG(inquireResult.amount)}</strong> •{' '}
                  {formatDateAr(inquireResult.createdAt)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInquireResult(null)}
                className="text-zinc-500 hover:text-zinc-900 font-bold cursor-pointer"
              >
                إخفاء
              </button>
            </div>
          )}
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
            {error}
          </div>
        )}

        {/* Main 4 Navigation Tabs */}
        <div className="flex flex-wrap gap-2 bg-zinc-200/70 p-1.5 rounded-2xl">
          {[
            { id: 'unpaid', label: `عرض المخالفات والسداد (${unpaidViolations.length})`, icon: CreditCard },
            { id: 'history', label: `سجل المخالفات (${violations.length})`, icon: History },
            { id: 'payments', label: `سجل الدفعيات (${batches.length})`, icon: Receipt },
            { id: 'appeals', label: `سجل الاعتراضات (${appeals.length})`, icon: MessageSquareWarning },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex-1 min-w-[160px] flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
                  tab === item.id
                    ? 'bg-zinc-950 text-white shadow'
                    : 'text-zinc-700 hover:text-zinc-950 hover:bg-white/60'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: Active Violations & Multi-Select Payment */}
        {tab === 'unpaid' && (
          <div className="space-y-4">
            {unpaidViolations.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-zinc-200 rounded-2xl p-4">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={selectAllUnpaid}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs font-bold transition cursor-pointer"
                  >
                    {selectedIds.length === unpaidViolations.length ? (
                      <CheckSquare className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                    <span>
                      {selectedIds.length === unpaidViolations.length
                        ? 'إلغاء تحديد الكل'
                        : `تحديد جميع المخالفات (${unpaidViolations.length})`}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openCheckout(unpaidViolations.map((v) => v.id))}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer"
                  >
                    <span>دفع جميع المخالفات ({formatSDG(stats?.unpaidTotal || 0)})</span>
                  </button>
                </div>

                <span className="text-xs text-zinc-500">
                  يمكنك تحديد مخالفات معينة للسداد أو الضغط على «اعتراض» قبل الدفع
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {unpaidViolations.map((v) => {
                const checked = selectedIds.includes(v.id);
                const ticket = v.receipts?.find((r) => r.type === 'VIOLATION_TICKET');
                return (
                  <div
                    key={v.id}
                    className={`rounded-2xl border p-5 bg-white transition space-y-3 ${
                      checked ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-zinc-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => toggleSelect(v.id)}
                        className="flex items-center gap-2.5 text-right cursor-pointer"
                      >
                        {checked ? (
                          <CheckSquare className="w-5 h-5 text-emerald-600 shrink-0" />
                        ) : (
                          <Square className="w-5 h-5 text-zinc-400 shrink-0" />
                        )}
                        <div>
                          <div className="font-mono font-bold text-sm text-zinc-950">{v.referenceNumber}</div>
                          <div className="text-[11px] text-zinc-500">{formatDateAr(v.createdAt)}</div>
                        </div>
                      </button>

                      <div className="text-left">
                        <div className="text-lg font-extrabold text-zinc-950">{formatSDG(v.amount)}</div>
                        <ViolationStatusBadge status={v.status} />
                      </div>
                    </div>

                    <div className="font-bold text-sm text-zinc-900">{v.name}</div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600">
                      <ScopeBadge scope={v.scope} />
                      {v.plateNumberSnapshot && (
                        <span className="px-2 py-0.5 rounded bg-zinc-100 font-semibold">
                          المركبة: {v.plateNumberSnapshot}
                        </span>
                      )}
                      <span>الموقع: {v.location || '—'}</span>
                    </div>

                    <div className="pt-3 border-t border-zinc-100 flex items-center justify-between gap-2">
                      {ticket ? (
                        <button
                          type="button"
                          onClick={() => setActiveReceipt(ticket)}
                          className="text-xs font-bold text-zinc-600 hover:text-zinc-950 underline cursor-pointer"
                        >
                          عرض القسيمة
                        </button>
                      ) : (
                        <span />
                      )}

                      <button
                        type="button"
                        onClick={() => openAppealModal(v.referenceNumber)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold transition cursor-pointer"
                      >
                        <FileWarning className="w-3.5 h-3.5" />
                        <span>اعتراض على المخالفة</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {!loading && unpaidViolations.length === 0 && (
              <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center space-y-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                <div className="font-extrabold text-zinc-950">لا توجد عليك أي مخالفات غير مدفوعة حالياً</div>
                <p className="text-xs text-zinc-500">يمكنك مراجعة سجل المخالفات أو الدفعيات والاعتراضات من الأعلى.</p>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: Full Violation History */}
        {tab === 'history' && (
          <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-zinc-950 text-white">
                  <tr>
                    <th className="py-3.5 px-4">المرجع</th>
                    <th className="py-3.5 px-4">نوع المخالفة</th>
                    <th className="py-3.5 px-4">النطاق / المركبة</th>
                    <th className="py-3.5 px-4">القيمة</th>
                    <th className="py-3.5 px-4">الحالة</th>
                    <th className="py-3.5 px-4">التاريخ</th>
                    <th className="py-3.5 px-4">الوثائق</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {violations.map((v) => (
                    <tr key={v.id} className="hover:bg-zinc-50">
                      <td className="py-3 px-4 font-mono font-bold text-zinc-950">{v.referenceNumber}</td>
                      <td className="py-3 px-4 font-bold text-zinc-900">{v.name}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <ScopeBadge scope={v.scope} />
                          {v.plateNumberSnapshot && <span>{v.plateNumberSnapshot}</span>}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-extrabold text-zinc-950">{formatSDG(v.amount)}</td>
                      <td className="py-3 px-4">
                        <ViolationStatusBadge status={v.status} />
                      </td>
                      <td className="py-3 px-4 text-zinc-500">{formatDateAr(v.createdAt)}</td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1.5">
                          {v.receipts?.map((r) => (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => setActiveReceipt(r)}
                              className="px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 font-mono text-[11px] font-bold text-zinc-900 cursor-pointer"
                            >
                              {r.receiptNumber}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: Payments Log */}
        {tab === 'payments' && (
          <div className="space-y-4">
            {batches.map((b) => (
              <div key={b.id} className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-sm text-zinc-950">{b.batchNumber}</span>
                      <PaymentStatusBadge status={b.status} />
                      <span className="text-xs px-2 py-0.5 rounded bg-zinc-100 font-bold">
                        {b.channel === 'BOK' ? 'بنكك (BOK)' : 'أوكاش (OCASH)'}
                      </span>
                    </div>
                    <div className="text-xs text-zinc-500 mt-1">{formatDateAr(b.createdAt)}</div>
                  </div>
                  <div className="text-left">
                    <div className="text-xs text-zinc-500">إجمالي المعاملة</div>
                    <div className="text-lg font-extrabold text-emerald-700">{formatSDG(b.totalAmount)}</div>
                  </div>
                </div>

                {b.failureReason && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                    سبب الفشل المسجل: {b.failureReason}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {b.payments?.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="font-bold text-zinc-950">{p.violation?.name}</div>
                        <div className="font-mono text-zinc-600">{p.violation?.referenceNumber}</div>
                        <div className="font-extrabold text-emerald-700">{formatSDG(p.amount)}</div>
                      </div>
                      {p.receipt && (
                        <button
                          type="button"
                          onClick={() => setActiveReceipt(p.receipt)}
                          className="px-3 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white font-bold shrink-0 cursor-pointer"
                        >
                          إيصال {p.receipt.receiptNumber}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
            {batches.length === 0 && (
              <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center text-xs text-zinc-500">
                لا توجد عمليات دفع مسجلة حتى الآن.
              </div>
            )}
          </div>
        )}

        {/* TAB 4: Appeals Hub & History */}
        {tab === 'appeals' && (
          <div className="space-y-4">
            <div className="bg-white border border-zinc-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-extrabold text-base text-zinc-950">سجل الاعتراضات والمتابعة</h2>
                <p className="text-xs text-zinc-500">
                  يمكنك الاعتراض على المخالفات غير المدفوعة فقط، ويبقى السجل الأصلي محفوظاً للرقابة.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openAppealModal('')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-bold transition cursor-pointer"
              >
                <PlusCircle className="w-4 h-4 text-emerald-400" />
                <span>تقديم اعتراض جديد</span>
              </button>
            </div>

            <div className="space-y-3">
              {appeals.map((a) => (
                <div key={a.id} className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-sm text-zinc-950">{a.referenceNumber}</span>
                      <AppealStatusBadge status={a.status} />
                    </div>
                    <span className="text-xs text-zinc-500">{formatDateAr(a.createdAt)}</span>
                  </div>
                  <div className="text-xs text-zinc-600">
                    المخالفة: <span className="font-mono font-bold text-zinc-950">{a.violation?.referenceNumber}</span> —{' '}
                    <strong className="text-zinc-900">{a.violation?.name}</strong> ({formatSDG(a.violation?.amount)})
                  </div>
                  <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-xs text-zinc-800">
                    <span className="font-bold block mb-1 text-zinc-500">توضيح الاعتراض:</span>
                    {a.reason}
                  </div>
                  {a.adminResponse && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                      <span className="font-bold block mb-1">رد الإدارة الرقابية:</span>
                      {a.adminResponse}
                    </div>
                  )}
                  <div className="flex justify-end">
                    {a.receipt && (
                      <button
                        type="button"
                        onClick={() => setActiveReceipt(a.receipt)}
                        className="px-3.5 py-1.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-bold cursor-pointer"
                      >
                        عرض إشعار الاعتراض (QR)
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {appeals.length === 0 && (
                <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center text-xs text-zinc-500">
                  لم تقم بتقديم أي اعتراضات بعد.
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Sticky Bottom Sum & Next Bar for Batch Payment */}
      {tab === 'unpaid' && selectedIds.length > 0 && (
        <div className="no-print fixed bottom-0 inset-x-0 z-40 bg-zinc-950 text-white border-t border-zinc-800 shadow-2xl">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div>
                <div className="text-xs text-zinc-400">
                  المخالفات المحددة ({selectedIds.length}) — المجموع (Sum):
                </div>
                <div className="text-2xl font-extrabold text-emerald-400">{formatSDG(selectedSum)}</div>
              </div>
              <button
                type="button"
                onClick={() => openAppealModal(selectedViolations[0]?.referenceNumber || '')}
                className="hidden md:inline-block text-[11px] text-zinc-400 hover:text-amber-300 underline cursor-pointer"
              >
                هل هناك خطأ في إحدى المخالفات؟ قدّم اعتراضاً قبل الدفع
              </button>
            </div>

            <button
              type="button"
              onClick={() => openCheckout()}
              className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-extrabold transition cursor-pointer shadow-lg"
            >
              التالي لإتمام المعاملة ←
            </button>
          </div>
        </div>
      )}

      {/* Checkout Modal (BOK / OCASH + Simulate Failure + Individual Receipts) */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg bg-white rounded-3xl border border-zinc-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="bg-zinc-950 text-white px-5 py-4 flex items-center justify-between">
              <div className="font-extrabold text-sm">بوابة التحصيل الإلكتروني المؤسسية</div>
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                className="p-1 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto">
              {!paySuccess ? (
                <>
                  <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-4 space-y-2">
                    <div className="flex justify-between text-xs text-zinc-500">
                      <span>عدد المخالفات المحددة</span>
                      <span className="font-bold text-zinc-950">{selectedViolations.length}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-bold text-zinc-700">الإجمالي المطلوب سداده</span>
                      <span className="text-2xl font-extrabold text-emerald-700">{formatSDG(selectedSum)}</span>
                    </div>
                    <div className="text-[10px] font-mono text-zinc-400 pt-1 border-t border-zinc-200">
                      Idempotency Key: {currentIdempKey}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-zinc-700">اختر قناة التحصيل المعتمدة</label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setChannel('BOK')}
                        className={`p-3.5 rounded-2xl border text-right transition cursor-pointer ${
                          channel === 'BOK'
                            ? 'bg-zinc-950 text-white border-zinc-950'
                            : 'bg-white text-zinc-800 border-zinc-200'
                        }`}
                      >
                        <div className="font-extrabold text-sm">بنكك (BOK)</div>
                        <div className="text-[11px] opacity-75">تحصيل مؤسسي مباشر</div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setChannel('OCASH')}
                        className={`p-3.5 rounded-2xl border text-right transition cursor-pointer ${
                          channel === 'OCASH'
                            ? 'bg-zinc-950 text-white border-zinc-950'
                            : 'bg-white text-zinc-800 border-zinc-200'
                        }`}
                      >
                        <div className="font-extrabold text-sm">أوكاش (OCASH)</div>
                        <div className="text-[11px] opacity-75">محفظة الدفع الوطني</div>
                      </button>
                    </div>
                  </div>

                  <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-amber-50 border border-amber-200 cursor-pointer">
                    <div className="flex items-center gap-2 text-xs text-amber-900 font-semibold">
                      <WifiOff className="w-4 h-4 text-amber-700" />
                      <span>محاكاة تعطل الاتصال / فشل السداد (لاختبار منع التكرار)</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={simulateFailure}
                      onChange={(e) => setSimulateFailure(e.target.checked)}
                      className="w-4 h-4 accent-amber-600"
                    />
                  </label>

                  {payError && (
                    <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold space-y-2">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                        <span>{payError}</span>
                      </div>
                      <div className="text-[11px] text-rose-700">
                        أطفئ خيار «محاكاة التعطل» واضغط إعادة المحاولة بنفس مفتاح عدم التكرار أدناه:
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={payBusy}
                    onClick={handleExecutePayment}
                    className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
                  >
                    {payError ? <RefreshCw className="w-4 h-4" /> : <CreditCard className="w-4 h-4" />}
                    <span>
                      {payBusy
                        ? 'جاري تنفيذ التحصيل المؤسسي...'
                        : payError
                          ? 'إعادة المحاولة بأمان (نفس المعاملة)'
                          : `تأكيد سداد ${formatSDG(selectedSum)}`}
                    </span>
                  </button>
                </>
              ) : (
                <div className="space-y-4">
                  <div className="text-center space-y-2">
                    <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                      <CheckCircle2 className="w-8 h-8" />
                    </div>
                    <h3 className="text-lg font-extrabold text-zinc-950">إشعار السداد الموثق</h3>
                    <p className="text-xs text-zinc-600">{paySuccess.message}</p>
                    <div className="inline-block font-mono text-xs bg-zinc-100 px-3 py-1 rounded-full">
                      رقم المعاملة: {paySuccess.batch?.batchNumber}
                    </div>
                  </div>

                  {/* Individual Receipt Cards (نوع المخالفة، مبلغ الدفع، التاريخ، رقم المخالفة) */}
                  <div className="space-y-2.5">
                    <div className="text-xs font-bold text-zinc-700">
                      الإيصالات الصادرة ({paySuccess.receipts?.length}):
                    </div>
                    {paySuccess.receipts?.map((r) => (
                      <div
                        key={r.id}
                        className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-zinc-950">{r.violationName}</span>
                          <span className="font-extrabold text-emerald-700">{formatSDG(r.amount)}</span>
                        </div>
                        <div className="grid grid-cols-2 gap-1 text-zinc-600">
                          <div>
                            رقم المخالفة: <span className="font-mono font-bold">{r.violationReference}</span>
                          </div>
                          <div>التاريخ: {formatDateAr(r.issuedAt)}</div>
                        </div>
                        <div className="pt-2 border-t border-zinc-200 flex items-center justify-between">
                          <Link
                            to={`/verify/${r.receiptNumber}`}
                            className="font-mono font-bold text-emerald-700 hover:underline"
                          >
                            تحقق عام: {r.receiptNumber}
                          </Link>
                          <button
                            type="button"
                            onClick={() => setActiveReceipt(r)}
                            className="px-3 py-1 rounded-lg bg-zinc-950 text-white font-bold cursor-pointer"
                          >
                            عرض وطباعة QR
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setCheckoutOpen(false)}
                    className="w-full py-2.5 rounded-xl bg-zinc-200 hover:bg-zinc-300 text-zinc-900 text-xs font-bold cursor-pointer"
                  >
                    إغلاق
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Appeal Modal (رقم المخالفة + خانة توضيح الاعتراض + زر التالي -> إشعار) */}
      {appealModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-white rounded-3xl border border-zinc-200 shadow-2xl overflow-hidden">
            <div className="bg-zinc-950 text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2 font-extrabold text-sm">
                <ShieldAlert className="w-4 h-4 text-amber-400" />
                <span>تقديم اعتراض على مخالفة</span>
              </div>
              <button
                type="button"
                onClick={() => setAppealModalOpen(false)}
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6">
              {!appealReceipt ? (
                <form onSubmit={handleSubmitAppeal} className="space-y-4">
                  {appealErr && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
                      {appealErr}
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-zinc-700">إدراج رقم المخالفة</label>
                    <input
                      type="text"
                      required
                      value={appealRef}
                      onChange={(e) => setAppealRef(e.target.value)}
                      placeholder="HT-2026-100001"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 bg-zinc-50 font-mono text-sm uppercase"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-zinc-700">خانة توضيح الاعتراض</label>
                    <textarea
                      required
                      rows={4}
                      minLength={8}
                      value={appealReason}
                      onChange={(e) => setAppealReason(e.target.value)}
                      placeholder="اشرح سبب الاعتراض بوضوح ليتم مراجعته من قِبل الإدارة الرقابية..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 bg-zinc-50 text-sm"
                    />
                  </div>

                  <p className="text-[11px] text-zinc-500">
                    ملاحظة: لا يمكن الاعتراض على المخالفات المدفوعة مسبقاً، ويُجمَّد السداد فور تقديم الاعتراض.
                  </p>

                  <button
                    type="submit"
                    disabled={appealBusy}
                    className="w-full py-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-sm font-bold cursor-pointer"
                  >
                    {appealBusy ? 'جاري تسجيل الاعتراض...' : 'التالي ←'}
                  </button>
                </form>
              ) : (
                <div className="text-center space-y-4">
                  <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                  <h3 className="text-lg font-extrabold text-zinc-950">إشعار استلام الاعتراض</h3>
                  <p className="text-xs text-zinc-600">
                    تم تقييد اعتراضك برقم <strong className="font-mono">{appealReceipt.receiptNumber}</strong> وإحالته
                    للإدارة الرقابية دون حذف السجل الأصلي.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAppealModalOpen(false);
                        setActiveReceipt(appealReceipt);
                      }}
                      className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                    >
                      عرض إيصال الاعتراض (QR)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAppealModalOpen(false)}
                      className="px-4 py-2.5 rounded-xl bg-zinc-200 text-zinc-900 text-xs font-bold cursor-pointer"
                    >
                      إغلاق
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ReceiptModal receipt={activeReceipt} onClose={() => setActiveReceipt(null)} />
    </AppShell>
  );
}
