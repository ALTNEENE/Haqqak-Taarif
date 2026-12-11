import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Fingerprint, Lock, ShieldCheck, XCircle } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import { useAuthStore } from '../store/authStore';

export function SudaPassVerifyPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { setSession } = useAuthStore();
  const txToken = params.get('tx') || '';

  const [sessionData, setSessionData] = useState(null);
  const [error, setError] = useState(!txToken ? 'رابط التحقق غير مكتمل (txToken مفقود)' : '');
  const [busy, setBusy] = useState(false);
  const [verifiedDone, setVerifiedDone] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(600);

  useEffect(() => {
    if (!txToken) return;
    let active = true;
    apiRequest(`/api/sudapass/session/${encodeURIComponent(txToken)}`)
      .then((data) => {
        if (!active) return;
        setSessionData(data);
        const diff = Math.max(
          0,
          Math.floor((new Date(data.session.expiresAt).getTime() - Date.now()) / 1000),
        );
        setSecondsLeft(diff);
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [txToken]);

  useEffect(() => {
    if (!sessionData || verifiedDone) return;
    const timer = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [sessionData, verifiedDone]);

  const handleConfirm = async () => {
    setBusy(true);
    setError('');
    try {
      const data = await apiRequest('/api/sudapass/confirm', {
        method: 'POST',
        body: JSON.stringify({ txToken }),
      });
      setVerifiedDone(true);
      setSession(data.token, data.user);
      setTimeout(() => {
        navigate('/citizen');
      }, 950);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    await apiRequest('/api/sudapass/cancel', {
      method: 'POST',
      body: JSON.stringify({ txToken }),
    }).catch(() => {});
    navigate('/');
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="min-h-screen bg-[#042f24] text-white flex flex-col">
      {/* Distinct Gov Digital ID Header */}
      <header className="border-b border-emerald-800/70 bg-[#022119]">
        <div className="max-w-3xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
              <Fingerprint className="w-6 h-6 text-emerald-300" />
            </div>
            <div>
              <div className="font-extrabold text-base tracking-wide text-emerald-50">
                SudaPass | سودا باس
              </div>
              <div className="text-[11px] text-emerald-300/80">
                البوابة الوطنية الموحدة للهوية الرقمية والتصديق (3D-Secure Gateway)
              </div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-900/80 border border-emerald-700 text-[11px] font-bold text-emerald-200">
            <Lock className="w-3.5 h-3.5" />
            اتصال مشفر 3DS
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white text-zinc-950 rounded-3xl shadow-2xl border border-emerald-900/20 overflow-hidden">
          <div className="bg-emerald-900 text-white px-6 py-4 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-emerald-200">الجهة الطالبة للتحقق</div>
              <div className="font-bold text-sm">منصة حقك تعرف للمخالفات المرورية</div>
            </div>
            <div className="flex items-center gap-1.5 font-mono text-xs bg-emerald-950/70 px-2.5 py-1 rounded-lg">
              <Clock className="w-3.5 h-3.5 text-emerald-300" />
              <span>
                {mins}:{secs}
              </span>
            </div>
          </div>

          <div className="p-6 space-y-5">
            {error && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
                <XCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            {verifiedDone ? (
              <div className="py-8 text-center space-y-3">
                <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-10 h-10" />
                </div>
                <h2 className="text-lg font-extrabold text-zinc-950">تم التحقق من الهوية الرقمية بنجاح</h2>
                <p className="text-xs text-zinc-500">جاري تحويلك تلقائياً إلى واجهة المواطن في منصة حقك تعرف...</p>
              </div>
            ) : sessionData ? (
              <>
                <div className="text-center space-y-1">
                  <ShieldCheck className="w-10 h-10 text-emerald-700 mx-auto" />
                  <h2 className="text-lg font-extrabold text-zinc-950">طلب تأكيد الهوية الوطنية</h2>
                  <p className="text-xs text-zinc-500">
                    يرجى مراجعة بياناتك المسجلة في SudaPass والضغط على زر التحقق للموافقة على تسجيل الدخول.
                  </p>
                </div>

                <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-4 space-y-2.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-zinc-500">الاسم الكامل</span>
                    <span className="font-bold text-zinc-950">{sessionData.citizen.fullName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">الرقم الوطني</span>
                    <span className="font-mono font-bold text-zinc-950">{sessionData.citizen.nationalNumber}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">رقم الهاتف المسجل</span>
                    <span className="font-mono font-semibold text-zinc-800" dir="ltr">
                      {sessionData.citizen.maskedPhone}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">مرجع طلب 3DS</span>
                    <span className="font-mono text-[11px] text-zinc-600">{sessionData.session.txToken}</span>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={busy || sessionData.session.status !== 'PENDING'}
                    onClick={handleConfirm}
                    className="w-full py-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-extrabold shadow-lg shadow-emerald-900/15 transition cursor-pointer disabled:opacity-60"
                  >
                    {busy ? 'جاري اعتماد التصديق الرقمي...' : 'تحقق وتأكيد الهوية (SudaPass Verify)'}
                  </button>
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="w-full py-2.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-bold transition cursor-pointer"
                  >
                    إلغاء والعودة لمنصة حقك تعرف
                  </button>
                </div>
              </>
            ) : !error ? (
              <div className="py-10 text-center text-xs text-zinc-500">جاري تحميل جلسة SudaPass...</div>
            ) : null}
          </div>
        </div>
      </main>
    </div>
  );
}
