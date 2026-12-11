import { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Printer, QrCode, Search, ShieldCheck, XCircle } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiRequest, formatDateAr, formatSDG } from '../lib/api';
import { ViolationStatusBadge } from '../components/StatusBadge';

export function VerifyReceiptPage() {
  const { code: routeCode } = useParams();
  const navigate = useNavigate();
  const [inputCode, setInputCode] = useState(routeCode || 'RCP-2026-100001');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!routeCode) return;
    let active = true;
    apiRequest(`/api/violations/verify/${encodeURIComponent(routeCode.trim())}`)
      .then((data) => {
        if (active) {
          setInputCode(routeCode);
          setError('');
          setResult(data.receipt);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setInputCode(routeCode);
          setResult(null);
          setError(err.message);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [routeCode]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!inputCode.trim()) return;
    navigate(`/verify/${encodeURIComponent(inputCode.trim().toUpperCase())}`);
  };

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-950">
      <header className="no-print bg-zinc-950 text-white border-b border-zinc-800">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-6 h-6 text-emerald-400" />
            <div>
              <h1 className="font-extrabold text-base">بوابة التحقق العام من الإيصالات والقسائم</h1>
              <p className="text-xs text-zinc-400">خدمة مفتوحة للتحقق من صحة وثائق منظومة حقك تعرف</p>
            </div>
          </div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-bold transition"
          >
            <ArrowRight className="w-4 h-4" />
            <span>الرئيسية</span>
          </Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-8 space-y-6">
        <form onSubmit={handleSubmit} className="no-print bg-white rounded-2xl border border-zinc-200 p-5 shadow-sm space-y-3">
          <label className="block text-xs font-bold text-zinc-700">
            أدخل رقم الإيصال (RCP-...) أو القسيمة (TKT-...) أو الاعتراض (APL-...) أو رقم المخالفة (HT-...)
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <QrCode className="w-4 h-4 text-zinc-400 absolute right-3.5 top-3.5" />
              <input
                type="text"
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value)}
                placeholder="مثال: RCP-2026-100001 أو TKT-2026-100001"
                className="w-full pr-10 pl-4 py-2.5 rounded-xl border border-zinc-300 bg-zinc-50 font-mono text-sm uppercase focus:outline-none focus:ring-2 focus:ring-zinc-950"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <Search className="w-4 h-4" />
              <span>{loading ? 'تحقق...' : 'تحقق الآن'}</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px]">
            <span className="text-zinc-500">رموز تجريبية:</span>
            {['RCP-2026-100001', 'TKT-2026-100001', 'APL-2026-100001'].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => navigate(`/verify/${sample}`)}
                className="font-mono px-2 py-0.5 rounded bg-zinc-100 hover:bg-zinc-200 text-zinc-800 cursor-pointer"
              >
                {sample}
              </button>
            ))}
          </div>
        </form>

        {error && (
          <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 text-center space-y-2">
            <XCircle className="w-10 h-10 text-rose-600 mx-auto" />
            <h2 className="font-extrabold text-rose-950">تعذر التحقق من الوثيقة</h2>
            <p className="text-xs text-rose-700">{error}</p>
          </div>
        )}

        {result && (
          <div className="print-area bg-white rounded-3xl border border-zinc-200 shadow-lg overflow-hidden">
            <div className="bg-emerald-600 text-white px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-6 h-6" />
                <div>
                  <div className="font-extrabold text-base">وثيقة أصلية ومطابقة لسجلات المنصة</div>
                  <div className="text-xs text-emerald-100">تم التحقق من التوقيع التشفيري وحالة السجل</div>
                </div>
              </div>
              <button
                onClick={() => window.print()}
                className="no-print inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-emerald-800 text-xs font-bold hover:bg-emerald-50 transition cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة / PDF</span>
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 bg-zinc-50 rounded-2xl p-4 border border-zinc-200 text-sm">
                <div>
                  <div className="text-xs text-zinc-500">رقم الوثيقة</div>
                  <div className="font-mono font-bold">{result.receiptNumber}</div>
                </div>
                <div>
                  <div className="text-xs text-zinc-500">رقم المخالفة</div>
                  <div className="font-mono font-bold">{result.violation?.referenceNumber}</div>
                </div>
                <div>
                  <div className="text-xs text-zinc-500">حالة المخالفة الحالية</div>
                  <div className="mt-1">
                    <ViolationStatusBadge status={result.violation?.status} />
                  </div>
                </div>
                <div className="col-span-2 sm:col-span-3">
                  <div className="text-xs text-zinc-500">نوع المخالفة</div>
                  <div className="font-bold text-zinc-950">{result.violation?.name}</div>
                </div>
                <div>
                  <div className="text-xs text-zinc-500">المبلغ المعتمد</div>
                  <div className="font-extrabold text-lg text-emerald-700">{formatSDG(result.amount)}</div>
                </div>
                <div>
                  <div className="text-xs text-zinc-500">تاريخ الإصدار</div>
                  <div className="font-semibold text-xs">{formatDateAr(result.issuedAt)}</div>
                </div>
                <div>
                  <div className="text-xs text-zinc-500">المواطن</div>
                  <div className="font-semibold">{result.violation?.citizen?.name}</div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 bg-zinc-950 text-white rounded-2xl p-4">
                <div className="space-y-1 text-xs">
                  <div className="text-emerald-400 font-bold">التوقيع الرقمي (HMAC-SHA256)</div>
                  <div className="font-mono text-zinc-200">{result.signatureHash}</div>
                  {result.payment && (
                    <div className="text-zinc-400 pt-1">
                      قناة السداد: {result.payment.channel === 'BOK' ? 'بنكك (BOK)' : 'أوكاش (OCASH)'}
                    </div>
                  )}
                </div>
                <div className="bg-white p-2 rounded-xl shrink-0">
                  <QRCodeSVG
                    value={`${window.location.origin}/verify/${result.receiptNumber}`}
                    size={88}
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
