import { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  KeyRound,
  QrCode,
  Search,
  Shield,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest, formatDateAr, formatSDG } from '../lib/api';
import { ViolationStatusBadge } from '../components/StatusBadge';

export function AuthPage() {
  const navigate = useNavigate();

  const [tab, setTab] = useState('citizen'); // citizen | inquire
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showDemo, setShowDemo] = useState(true);

  // Citizen SudaPass State
  const [nationalNumber, setNationalNumber] = useState('11998877661');

  // Public Inquiry State
  const [inquireRef, setInquireRef] = useState('HT-2026-100001');
  const [inquireResult, setInquireResult] = useState(null);

  const handleCitizenSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await apiRequest('/api/sudapass/initiate', {
        method: 'POST',
        body: JSON.stringify({ nationalNumber }),
      });
      navigate(data.redirectUrl);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleInquire = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    setInquireResult(null);
    try {
      const data = await apiRequest(`/api/violations/inquire/${encodeURIComponent(inquireRef.trim())}`);
      setInquireResult(data.violation);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="min-h-screen relative flex flex-col justify-between bg-zinc-950 bg-cover bg-center bg-fixed"
      style={{ backgroundImage: `url('/auth-bg.jpg')` }}
    >
      <div className="fixed inset-0 bg-gradient-to-b from-zinc-950/88 via-zinc-950/82 to-zinc-950/92 backdrop-blur-[2px]" />

      {/* Top Bar */}
      <div className="relative z-10 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
            <Shield className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="text-white">
            <h1 className="font-extrabold text-lg leading-tight">حقك تعرف</h1>
            <p className="text-xs text-zinc-300">منظومة المخالفات المرورية والتحصيل والرقابة</p>
          </div>
        </div>

        <Link
          to="/verify"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 text-white border border-white/20 transition backdrop-blur"
        >
          <QrCode className="w-4 h-4 text-emerald-400" />
          <span>التحقق العام من الإيصالات</span>
        </Link>
      </div>

      {/* Center Content */}
      <div className="relative z-10 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Hero Pitch Column */}
        <div className="lg:col-span-5 text-white space-y-5">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            <ShieldCheck className="w-4 h-4" />
            <span>ACS التحدي البرمجي الرابع • بوابة المواطن والاستعلام</span>
          </span>
          <h2 className="text-3xl sm:text-4xl font-extrabold leading-snug">
            قيمة محددة، تحصيل مؤسسي، وإيصال قابل للتحقق.
          </h2>
          <p className="text-sm text-zinc-300 leading-relaxed">
            استعلم فوراً عن مخالفتك وقيمتها المعتمدة قبل الدفع، أو سجّل الدخول عبر بوابة الهوية الرقمية{' '}
            <strong className="text-white">SudaPass</strong> لاستعراض جميع مخالفاتك وسدادها إلكترونياً والحصول على
            إيصال رقمي موثق أو تقديم اعتراض.
          </p>
          <div className="grid grid-cols-3 gap-3 pt-2">
            <div className="rounded-xl bg-white/5 border border-white/10 p-3">
              <div className="text-emerald-400 font-extrabold text-lg">100%</div>
              <div className="text-[11px] text-zinc-300">رسوم ثابتة معتمدة</div>
            </div>
            <div className="rounded-xl bg-white/5 border border-white/10 p-3">
              <div className="text-emerald-400 font-extrabold text-lg">3DS</div>
              <div className="text-[11px] text-zinc-300">ربط هوية SudaPass</div>
            </div>
            <div className="rounded-xl bg-white/5 border border-white/10 p-3">
              <div className="text-emerald-400 font-extrabold text-lg">QR</div>
              <div className="text-[11px] text-zinc-300">إيصالات قابلة للتحقق</div>
            </div>
          </div>
        </div>

        {/* Citizen & Public Inquiry Card */}
        <div className="lg:col-span-7 bg-white rounded-3xl shadow-2xl border border-zinc-200 overflow-hidden">
          <div className="grid grid-cols-2 bg-zinc-100 p-1.5 gap-1 border-b border-zinc-200">
            {[
              { id: 'citizen', label: 'دخول المواطن (SudaPass)', icon: UserCheck },
              { id: 'inquire', label: 'استعلام برقم المخالفة', icon: Search },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setError('');
                  }}
                  className={`flex items-center justify-center gap-2 py-3 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
                    active ? 'bg-zinc-950 text-white shadow-sm' : 'text-zinc-600 hover:text-zinc-950'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="p-6 sm:p-8 space-y-5">
            {error && (
              <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            {/* TAB 1: Citizen SudaPass Login */}
            {tab === 'citizen' && (
              <form onSubmit={handleCitizenSubmit} className="space-y-5">
                <div className="space-y-1">
                  <h3 className="text-lg font-extrabold text-zinc-950">الدخول عبر الهوية الرقمية SudaPass</h3>
                  <p className="text-xs text-zinc-500">
                    يُشترط تسجيل المواطن مسبقاً في منصة SudaPass، وسيتم توجيهك إلى بوابة تحقق آمنة (3D-Secure) لإتمام الدخول.
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-bold text-zinc-700">الرقم الوطني</label>
                  <input
                    type="text"
                    required
                    value={nationalNumber}
                    onChange={(e) => setNationalNumber(e.target.value)}
                    placeholder="مثال: 11998877661"
                    className="w-full px-4 py-3 rounded-xl border border-zinc-300 bg-zinc-50 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-zinc-950"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3.5 px-5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
                >
                  <span>{busy ? 'جاري التحقق من SudaPass...' : 'المتابعة إلى بوابة التحقق SudaPass'}</span>
                  <ArrowLeft className="w-4 h-4" />
                </button>
              </form>
            )}

            {/* TAB 2: Public Quick Inquiry */}
            {tab === 'inquire' && (
              <div className="space-y-4">
                <form onSubmit={handleInquire} className="space-y-3">
                  <div className="space-y-1">
                    <h3 className="text-lg font-extrabold text-zinc-950">الاستعلام الفوري برقم المخالفة</h3>
                    <p className="text-xs text-zinc-500">
                      تحقق من نوع المخالفة وقيمتها المعتمدة وحالتها قبل الدفع باستخدام الرقم المرجعي فقط.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={inquireRef}
                      onChange={(e) => setInquireRef(e.target.value)}
                      placeholder="HT-2026-100001"
                      className="flex-1 px-4 py-2.5 rounded-xl border border-zinc-300 bg-zinc-50 font-mono text-sm uppercase focus:outline-none focus:ring-2 focus:ring-zinc-950"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-5 py-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-bold transition cursor-pointer"
                    >
                      {busy ? 'بحث...' : 'استعلام'}
                    </button>
                  </div>
                </form>

                {inquireResult && (
                  <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-sm text-zinc-950">{inquireResult.referenceNumber}</span>
                      <ViolationStatusBadge status={inquireResult.status} />
                    </div>
                    <div className="font-bold text-sm text-zinc-900">{inquireResult.name}</div>
                    <div className="grid grid-cols-2 gap-2 text-zinc-600">
                      <div>
                        القيمة المعتمدة:{' '}
                        <span className="font-extrabold text-emerald-700">{formatSDG(inquireResult.amount)}</span>
                      </div>
                      <div>التاريخ: {formatDateAr(inquireResult.createdAt)}</div>
                      <div>المواطن: {inquireResult.citizen?.name}</div>
                      <div>
                        {inquireResult.plateNumberSnapshot
                          ? `المركبة: ${inquireResult.plateNumberSnapshot}`
                          : 'مخالفة حضورية للسائق'}
                      </div>
                    </div>
                    <div className="pt-1 flex items-center justify-between border-t border-zinc-200">
                      <span className="text-zinc-500">رجل المرور: {inquireResult.officer?.name}</span>
                      <Link
                        to={`/verify/${inquireResult.receipts?.[0]?.receiptNumber || inquireResult.referenceNumber}`}
                        className="font-bold text-emerald-700 hover:underline"
                      >
                        عرض القسيمة والتحقق ←
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Citizen Demo Quick Fill Drawer */}
            <div className="border-t border-zinc-200 pt-4">
              <button
                type="button"
                onClick={() => setShowDemo(!showDemo)}
                className="w-full flex items-center justify-between text-xs font-bold text-zinc-600 hover:text-zinc-950 cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-emerald-600" />
                  بيانات تجربة المواطن والاستعلام السريع
                </span>
                {showDemo ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>

              {showDemo && (
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setTab('citizen');
                      setNationalNumber('11998877661');
                    }}
                    className="text-right p-2.5 rounded-xl bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 transition cursor-pointer"
                  >
                    <div className="font-bold text-zinc-900">مواطن (أحمد الطيب — 3 مخالفات غير مدفوعة)</div>
                    <div className="font-mono text-zinc-500">الرقم الوطني: 11998877661</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('citizen');
                      setNationalNumber('11998877662');
                    }}
                    className="text-right p-2.5 rounded-xl bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 transition cursor-pointer"
                  >
                    <div className="font-bold text-zinc-900">مواطنة (سارة عبدالله — مخالفة قيد الاعتراض)</div>
                    <div className="font-mono text-zinc-500">الرقم الوطني: 11998877662</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('inquire');
                      setInquireRef('HT-2026-100001');
                    }}
                    className="text-right p-2.5 rounded-xl bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 transition cursor-pointer"
                  >
                    <div className="font-bold text-zinc-900">استعلام عن مخالفة غير مدفوعة</div>
                    <div className="font-mono text-zinc-500">HT-2026-100001</div>
                  </button>
                  <Link
                    to="/verify/RCP-2026-100001"
                    className="text-right p-2.5 rounded-xl bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 transition block"
                  >
                    <div className="font-bold text-zinc-900">التحقق من إيصال سداد معتمد</div>
                    <div className="font-mono text-zinc-500">RCP-2026-100001</div>
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="relative z-10 text-center py-4 text-[11px] text-zinc-400">
        نموذج تنافسي توضيحي لمنظومة حقك تعرف — التحدي البرمجي الرابع (ACS)
      </div>
    </div>
  );
}
