import { useEffect, useState } from 'react';
import { startRegistration } from '@simplewebauthn/browser';
import {
  AlertCircle,
  Car,
  CheckCircle2,
  FilePlus2,
  Fingerprint,
  Lock,
  Printer,
  Search,
  User,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { ReceiptModal } from '../components/ReceiptModal';
import { ScopeBadge, ViolationStatusBadge } from '../components/StatusBadge';
import { apiRequest, formatDateAr, formatSDG } from '../lib/api';

export function OfficerDashboard() {
  const [types, setTypes] = useState([]);
  const [violations, setViolations] = useState([]);
  const [scope, setScope] = useState('VEHICLE'); // VEHICLE | DRIVER_IN_PERSON
  const [violationTypeId, setViolationTypeId] = useState('');
  const [plateNumber, setPlateNumber] = useState('');
  const [nationalNumber, setNationalNumber] = useState('');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');

  const [lookupResult, setLookupResult] = useState(null);
  const [lookupError, setLookupError] = useState('');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState(null);
  const [passkeyMsg, setPasskeyMsg] = useState('');

  const loadData = async () => {
    try {
      const [typesRes, violRes] = await Promise.all([
        apiRequest('/api/violations/types'),
        apiRequest('/api/officer/violations'),
      ]);
      setTypes(typesRes.types || []);
      setViolations(violRes.violations || []);
      const firstMatch = (typesRes.types || []).find((t) => t.scope === scope);
      if (firstMatch && !violationTypeId) {
        setViolationTypeId(firstMatch.id);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest('/api/violations/types'),
      apiRequest('/api/officer/violations'),
    ])
      .then(([typesRes, violRes]) => {
        if (!active) return;
        setTypes(typesRes.types || []);
        setViolations(violRes.violations || []);
        const firstMatch = (typesRes.types || []).find((t) => t.scope === 'VEHICLE');
        if (firstMatch) setViolationTypeId(firstMatch.id);
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, []);

  const scopedTypes = types.filter((t) => t.scope === scope);
  const selectedType = scopedTypes.find((t) => t.id === violationTypeId) || scopedTypes[0] || null;

  const handleScopeChange = (nextScope) => {
    setScope(nextScope);
    const nextList = types.filter((t) => t.scope === nextScope);
    setViolationTypeId(nextList[0]?.id || '');
    setLookupResult(null);
    setLookupError('');
  };

  const handleLookup = async () => {
    setLookupError('');
    setLookupResult(null);
    try {
      if (scope === 'VEHICLE') {
        if (!plateNumber.trim()) return;
        const data = await apiRequest(`/api/officer/lookup/vehicle/${encodeURIComponent(plateNumber.trim())}`);
        setLookupResult({ kind: 'VEHICLE', ...data.vehicle });
      } else {
        if (!nationalNumber.trim()) return;
        const data = await apiRequest(`/api/officer/lookup/citizen/${encodeURIComponent(nationalNumber.trim())}`);
        setLookupResult({ kind: 'DRIVER', ...data.citizen });
      }
    } catch (err) {
      setLookupError(err.message);
    }
  };

  const handleCreateViolation = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const payload = {
        violationTypeId: selectedType?.id,
        scope,
        plateNumber: scope === 'VEHICLE' ? plateNumber.trim() : undefined,
        nationalNumber: scope === 'DRIVER_IN_PERSON' ? nationalNumber.trim() : undefined,
        location: location.trim(),
        notes: notes.trim(),
      };
      const data = await apiRequest('/api/officer/violations', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setSuccessMsg(`تم تسجيل المخالفة (${data.violation.referenceNumber}) بقيمة ثابتة ${formatSDG(data.violation.amount)}`);
      setActiveReceipt(data.ticketReceipt);
      setPlateNumber('');
      setNationalNumber('');
      setLocation('');
      setNotes('');
      setLookupResult(null);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterPasskey = async () => {
    setPasskeyMsg('');
    try {
      const { options } = await apiRequest('/api/auth/staff/passkey/register/options', { method: 'POST' });
      const regResp = await startRegistration({ optionsJSON: options });
      const res = await apiRequest('/api/auth/staff/passkey/register/verify', {
        method: 'POST',
        body: JSON.stringify({ response: regResp, deviceName: 'جهاز رجل المرور' }),
      });
      setPasskeyMsg(res.message);
    } catch (err) {
      setPasskeyMsg(err.message || 'تعذر تسجيل Passkey على هذا المتصفح');
    }
  };

  return (
    <AppShell subtitle="تسجيل المخالفات بأسعار الجدول المعتمد وإصدار القسائم الرقمية">
      <div className="space-y-6">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-zinc-200 rounded-2xl p-4 shadow-sm">
          <div>
            <h1 className="text-lg font-extrabold text-zinc-950">لوحة رجل المرور الميدانية</h1>
            <p className="text-xs text-zinc-500">
              يُحدَّد مبلغ المخالفة تلقائياً من جدول الرسوم التجريبي ولا يمكن تعديله يدوياً.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRegisterPasskey}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-bold transition cursor-pointer"
          >
            <Fingerprint className="w-4 h-4 text-emerald-400" />
            <span>ربط Passkey / بصمة هذا الجهاز</span>
          </button>
        </div>

        {passkeyMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
            {passkeyMsg}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Violation Issuance Form */}
          <div className="lg:col-span-5 bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex items-center gap-2 border-b border-zinc-100 pb-3">
              <FilePlus2 className="w-5 h-5 text-emerald-600" />
              <h2 className="font-extrabold text-base text-zinc-950">تسجيل مخالفة جديدة</h2>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            {successMsg && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                <span>{successMsg}</span>
              </div>
            )}

            <form onSubmit={handleCreateViolation} className="space-y-4">
              {/* Scope Switcher */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-zinc-700">تصنيف المخالفة</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleScopeChange('VEHICLE')}
                    className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
                      scope === 'VEHICLE'
                        ? 'bg-zinc-950 text-white border-zinc-950'
                        : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100'
                    }`}
                  >
                    <Car className="w-4 h-4" />
                    <span>مخالفة مركبة (سرعة/إشارة...)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleScopeChange('DRIVER_IN_PERSON')}
                    className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
                      scope === 'DRIVER_IN_PERSON'
                        ? 'bg-zinc-950 text-white border-zinc-950'
                        : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100'
                    }`}
                  >
                    <User className="w-4 h-4" />
                    <span>مخالفة حضورية للسائق</span>
                  </button>
                </div>
              </div>

              {/* Target Lookup Input */}
              {scope === 'VEHICLE' ? (
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-zinc-700">رقم لوحة المركبة</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={plateNumber}
                      onChange={(e) => setPlateNumber(e.target.value)}
                      placeholder="مثال: خ 4521 أ"
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-zinc-300 bg-zinc-50 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-950"
                    />
                    <button
                      type="button"
                      onClick={handleLookup}
                      className="px-3.5 py-2.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5" />
                      فحص
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[11px] text-zinc-500">
                    <span>لوحات تجريبية:</span>
                    {['خ 4521 أ', 'خ 3094 ج', 'ج 7721 د'].map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPlateNumber(p)}
                        className="px-2 py-0.5 rounded bg-zinc-100 hover:bg-zinc-200 text-zinc-800 cursor-pointer"
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-zinc-700">
                    الرقم الوطني أو رقم رخصة السائق (SudaPass)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={nationalNumber}
                      onChange={(e) => setNationalNumber(e.target.value)}
                      placeholder="مثال: 11998877664 أو SD-LIC-44210"
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-zinc-300 bg-zinc-50 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-zinc-950"
                    />
                    <button
                      type="button"
                      onClick={handleLookup}
                      className="px-3.5 py-2.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5" />
                      فحص
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[11px] text-zinc-500">
                    <span>سائقون تجريبيون:</span>
                    {['11998877661', '11998877664', 'SD-LIC-44210'].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setNationalNumber(n)}
                        className="font-mono px-2 py-0.5 rounded bg-zinc-100 hover:bg-zinc-200 text-zinc-800 cursor-pointer"
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {lookupError && <div className="text-xs text-rose-600 font-semibold">{lookupError}</div>}
              {lookupResult && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1">
                  <div className="font-bold text-emerald-950">
                    {lookupResult.kind === 'VEHICLE'
                      ? `المالك: ${lookupResult.ownerName}`
                      : `السائق: ${lookupResult.fullName}`}
                  </div>
                  <div className="text-emerald-800">
                    {lookupResult.kind === 'VEHICLE'
                      ? `${lookupResult.model} • ${lookupResult.color} • ${lookupResult.year}`
                      : `الرقم الوطني: ${lookupResult.nationalNumber} • الرخصة: ${lookupResult.licenseNumber || '—'}`}
                  </div>
                </div>
              )}

              {/* Violation Type Dropdown */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-zinc-700">نوع المخالفة (من جدول الرسوم)</label>
                <select
                  value={selectedType?.id || ''}
                  onChange={(e) => setViolationTypeId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 bg-zinc-50 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-zinc-950"
                >
                  {scopedTypes.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({formatSDG(t.fixedAmount)})
                    </option>
                  ))}
                </select>
              </div>

              {/* Locked Fixed Amount Display */}
              <div className="p-3.5 rounded-xl bg-zinc-950 text-white flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs text-zinc-300">
                  <Lock className="w-4 h-4 text-emerald-400" />
                  <span>القيمة الثابتة المعتمدة (مقفلة)</span>
                </div>
                <div className="text-lg font-extrabold text-emerald-400">
                  {selectedType ? formatSDG(selectedType.fixedAmount) : '—'}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-zinc-700">موقع الضبط / التقاطع</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="مثال: تقاطع شارع الستين"
                  className="w-full px-3.5 py-2 rounded-xl border border-zinc-300 bg-zinc-50 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-zinc-700">ملاحظات إضافية</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="تفاصيل ميدانية مختصرة..."
                  className="w-full px-3.5 py-2 rounded-xl border border-zinc-300 bg-zinc-50 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={busy || !selectedType}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition cursor-pointer disabled:opacity-50"
              >
                {busy ? 'جاري تسجيل المخالفة...' : 'اعتماد المخالفة وإصدار القسيمة (QR)'}
              </button>
            </form>
          </div>

          {/* Officer History & Ticket Extraction */}
          <div className="lg:col-span-7 bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <h2 className="font-extrabold text-base text-zinc-950">
                سجل المخالفات المسجلة ({violations.length})
              </h2>
              <span className="text-xs text-zinc-500">اضغط على «استخراج الإيصال» لطباعة قسيمة السائق</span>
            </div>

            <div className="space-y-3 max-h-[640px] overflow-y-auto pl-1">
              {violations.map((v) => {
                const ticket = v.receipts?.find((r) => r.type === 'VIOLATION_TICKET') || v.receipts?.[0];
                return (
                  <div
                    key={v.id}
                    className="rounded-2xl border border-zinc-200 p-4 hover:border-zinc-300 transition space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-sm text-zinc-950">{v.referenceNumber}</span>
                        <ScopeBadge scope={v.scope} />
                        <ViolationStatusBadge status={v.status} />
                      </div>
                      <span className="font-extrabold text-sm text-emerald-700">{formatSDG(v.amount)}</span>
                    </div>

                    <div className="font-bold text-sm text-zinc-900">{v.name}</div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs text-zinc-600">
                      <div>المواطن: {v.citizen?.name}</div>
                      <div>{v.plateNumberSnapshot ? `اللوحة: ${v.plateNumberSnapshot}` : 'بدون مركبة'}</div>
                      <div>{formatDateAr(v.createdAt)}</div>
                    </div>

                    <div className="pt-2 border-t border-zinc-100 flex items-center justify-between">
                      <span className="text-[11px] text-zinc-500">{v.location || 'نقطة تفتيش'}</span>
                      {ticket && (
                        <button
                          type="button"
                          onClick={() => setActiveReceipt(ticket)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-bold transition cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5 text-emerald-400" />
                          <span>استخراج الإيصال (QR)</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {violations.length === 0 && (
                <div className="text-center py-12 text-xs text-zinc-500">لا توجد مخالفات مسجلة بواسطتك بعد.</div>
              )}
            </div>
          </div>
        </div>
      </div>

      <ReceiptModal receipt={activeReceipt} onClose={() => setActiveReceipt(null)} />
    </AppShell>
  );
}
