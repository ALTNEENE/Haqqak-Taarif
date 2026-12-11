import { useState } from 'react';
import { startAuthentication, startRegistration } from '@simplewebauthn/browser';
import {
  AlertCircle,
  BadgeCheck,
  ChevronDown,
  ChevronUp,
  Fingerprint,
  KeyRound,
  Lock,
  ScanFace,
  Shield,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import { useAuthStore } from '../store/authStore';
import { FaceAuthScanner } from '../components/FaceAuthScanner';

export function StaffAuthPage({ initialTab = 'login', roleHint = null }) {
  const navigate = useNavigate();
  const { setSession } = useAuthStore();

  const [tab, setTab] = useState(initialTab); // login | activate
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showDemo, setShowDemo] = useState(true);

  const defaultIdentifier = roleHint === 'OFFICER' ? 'OFF-101' : 'ADMIN-001';
  const defaultPassword = roleHint === 'OFFICER' ? 'Officer@123' : 'Admin@123';

  // Staff Login State
  const [identifier, setIdentifier] = useState(defaultIdentifier);
  const [password, setPassword] = useState(defaultPassword);
  const [challenge, setChallenge] = useState(null);
  const [staffMethod, setStaffMethod] = useState('totp'); // totp | passkey | face
  const [totpCode, setTotpCode] = useState('');
  const [demoTotpInfo, setDemoTotpInfo] = useState(null);

  // Officer Invite Activation State
  const [inviteCode, setInviteCode] = useState('OFF-DEMO-2026');
  const [inviteData, setInviteData] = useState(null);
  const [actPassword, setActPassword] = useState('');
  const [actMethod, setActMethod] = useState('TOTP'); // TOTP | PASSKEY | FACE
  const [actTotpCode, setActTotpCode] = useState('');
  const [actFaceToken, setActFaceToken] = useState('');

  const completeStaffLogin = (data) => {
    setSession(data.token, data.user);
    if (data.user.role === 'ADMIN') navigate('/admin');
    else if (data.user.role === 'OFFICER') navigate('/officer');
    else navigate('/citizen');
  };

  const handleStaffInit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    setDemoTotpInfo(null);
    try {
      const data = await apiRequest('/api/auth/staff/login/init', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      setChallenge(data);
      if (data.methods.totp) setStaffMethod('totp');
      else if (data.methods.passkey) setStaffMethod('passkey');
      else if (data.methods.faceAuth) setStaffMethod('face');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleTotpVerify = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await apiRequest('/api/auth/staff/login/verify-totp', {
        method: 'POST',
        body: JSON.stringify({
          challengeToken: challenge.challengeToken,
          code: totpCode,
        }),
      });
      completeStaffLogin(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handlePasskeyLogin = async () => {
    setError('');
    setBusy(true);
    try {
      const { options } = await apiRequest('/api/auth/staff/login/passkey/options', {
        method: 'POST',
        body: JSON.stringify({ challengeToken: challenge.challengeToken }),
      });
      const assertion = await startAuthentication({ optionsJSON: options });
      const data = await apiRequest('/api/auth/staff/login/passkey/verify', {
        method: 'POST',
        body: JSON.stringify({
          challengeToken: challenge.challengeToken,
          response: assertion,
        }),
      });
      completeStaffLogin(data);
    } catch (err) {
      setError(err.message || 'تعذر التحقق من Passkey');
    } finally {
      setBusy(false);
    }
  };

  const handleFaceLogin = async (faceFrameHash) => {
    setError('');
    setBusy(true);
    try {
      const data = await apiRequest('/api/auth/staff/login/verify-face', {
        method: 'POST',
        body: JSON.stringify({
          challengeToken: challenge.challengeToken,
          faceFrameHash,
        }),
      });
      completeStaffLogin(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const fetchDemoTotp = async () => {
    const badge = challenge?.user?.badgeNumber;
    if (!badge) return;
    try {
      const data = await apiRequest(`/api/auth/staff/demo-totp/${badge}`);
      setDemoTotpInfo(data);
      setTotpCode(data.currentCode);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleValidateInvite = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await apiRequest('/api/auth/staff/invite/validate', {
        method: 'POST',
        body: JSON.stringify({ code: inviteCode }),
      });
      setInviteData(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleActivateOfficer = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      let passkeyResponse = null;
      if (actMethod === 'PASSKEY') {
        const { options } = await apiRequest('/api/auth/staff/invite/passkey/options', {
          method: 'POST',
          body: JSON.stringify({ code: inviteData.invite.code }),
        });
        passkeyResponse = await startRegistration({ optionsJSON: options });
      }

      const data = await apiRequest('/api/auth/staff/invite/activate', {
        method: 'POST',
        body: JSON.stringify({
          code: inviteData.invite.code,
          password: actPassword,
          method: actMethod,
          totpSecret: inviteData.totpSetup.secret,
          totpCode: actTotpCode,
          passkeyResponse,
          faceDescriptor: actFaceToken,
        }),
      });
      completeStaffLogin(data);
    } catch (err) {
      setError(err.message || 'تعذر تفعيل حساب رجل المرور');
    } finally {
      setBusy(false);
    }
  };

  const roleTitle =
    roleHint === 'ADMIN'
      ? 'بوابة الإدارة الرقابية (دخول مقيد)'
      : roleHint === 'OFFICER'
        ? 'بوابة رجل المرور الميدانية (دخول مقيد)'
        : 'بوابة الكادر والرقابة المرورية (FinTech 2FA)';

  return (
    <div
      className="min-h-screen relative flex flex-col justify-between bg-zinc-950 bg-cover bg-center bg-fixed"
      style={{ backgroundImage: `url('/auth-bg.jpg')` }}
    >
      <div className="fixed inset-0 bg-gradient-to-b from-zinc-950/90 via-zinc-950/85 to-zinc-950/95 backdrop-blur-[2px]" />

      {/* Top Bar */}
      <div className="relative z-10 max-w-5xl w-full mx-auto px-4 sm:px-6 pt-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
            <Shield className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="text-white">
            <h1 className="font-extrabold text-lg leading-tight">حقك تعرف — بوابة الكادر</h1>
            <p className="text-xs text-zinc-300">{roleTitle}</p>
          </div>
        </div>

        <Link
          to="/"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 text-white border border-white/20 transition backdrop-blur"
        >
          <span>بوابة المواطن الرئيسية</span>
        </Link>
      </div>

      {/* Centered FinTech Auth Card */}
      <div className="relative z-10 max-w-xl w-full mx-auto px-4 py-8">
        <div className="bg-white rounded-3xl shadow-2xl border border-zinc-200 overflow-hidden">
          <div className="grid grid-cols-2 bg-zinc-100 p-1.5 gap-1 border-b border-zinc-200">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError('');
              }}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
                tab === 'login' ? 'bg-zinc-950 text-white shadow-sm' : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              <Lock className="w-4 h-4" />
              <span>تسجيل دخول الكادر (2FA)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('activate');
                setError('');
              }}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
                tab === 'activate' ? 'bg-zinc-950 text-white shadow-sm' : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              <BadgeCheck className="w-4 h-4" />
              <span>تفعيل حساب رجل مرور</span>
            </button>
          </div>

          <div className="p-6 sm:p-8 space-y-5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>تحقق إلزامي بخطوتين (Authenticator / Passkey / Face Auth)</span>
            </div>

            {error && (
              <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            {/* Login Step 1 */}
            {tab === 'login' && !challenge && (
              <form onSubmit={handleStaffInit} className="space-y-4">
                <div className="space-y-1">
                  <h2 className="text-lg font-extrabold text-zinc-950">{roleTitle}</h2>
                  <p className="text-xs text-zinc-500">
                    أدخل الرقم الوظيفي وكلمة المرور للانتقال إلى التحقق الثنائي الإلزامي.
                  </p>
                </div>

                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-zinc-700">الرقم الوظيفي أو الهاتف</label>
                    <input
                      type="text"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="ADMIN-001 أو OFF-101"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 bg-zinc-50 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-zinc-950"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-zinc-700">كلمة المرور</label>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 bg-zinc-50 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-950"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3.5 px-5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-sm font-bold transition cursor-pointer disabled:opacity-60"
                >
                  {busy ? 'جاري التحقق الأولي...' : 'متابعة للتحقق الثنائي (الخطوة 2)'}
                </button>
              </form>
            )}

            {/* Login Step 2: 2FA */}
            {tab === 'login' && challenge && (
              <div className="space-y-5">
                <div className="flex items-center justify-between bg-zinc-50 border border-zinc-200 rounded-2xl p-3.5">
                  <div>
                    <div className="text-xs text-zinc-500">المستخدم</div>
                    <div className="font-bold text-sm text-zinc-950">{challenge.user.name}</div>
                    <div className="font-mono text-xs text-zinc-500">{challenge.user.badgeNumber}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setChallenge(null);
                      setTotpCode('');
                      setError('');
                    }}
                    className="text-xs font-bold text-zinc-600 hover:text-zinc-950 underline cursor-pointer"
                  >
                    تغيير الحساب
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={!challenge.methods.totp}
                    onClick={() => setStaffMethod('totp')}
                    className={`p-2.5 rounded-xl border text-xs font-bold flex flex-col items-center gap-1.5 transition cursor-pointer disabled:opacity-40 ${
                      staffMethod === 'totp'
                        ? 'bg-zinc-950 text-white border-zinc-950'
                        : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                    }`}
                  >
                    <Smartphone className="w-4 h-4" />
                    <span>Authenticator</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStaffMethod('passkey')}
                    className={`p-2.5 rounded-xl border text-xs font-bold flex flex-col items-center gap-1.5 transition cursor-pointer ${
                      staffMethod === 'passkey'
                        ? 'bg-zinc-950 text-white border-zinc-950'
                        : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                    }`}
                  >
                    <Fingerprint className="w-4 h-4" />
                    <span>Passkey / بصمة</span>
                  </button>
                  <button
                    type="button"
                    disabled={!challenge.methods.faceAuth}
                    onClick={() => setStaffMethod('face')}
                    className={`p-2.5 rounded-xl border text-xs font-bold flex flex-col items-center gap-1.5 transition cursor-pointer disabled:opacity-40 ${
                      staffMethod === 'face'
                        ? 'bg-zinc-950 text-white border-zinc-950'
                        : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                    }`}
                  >
                    <ScanFace className="w-4 h-4" />
                    <span>Face Auth</span>
                  </button>
                </div>

                {staffMethod === 'totp' && (
                  <form onSubmit={handleTotpVerify} className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-zinc-700">رمز التحقق (6 أرقام)</label>
                      {['ADMIN-001', 'OFF-101'].includes(challenge.user.badgeNumber) && (
                        <button
                          type="button"
                          onClick={fetchDemoTotp}
                          className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
                        >
                          جلب رمز Authenticator التجريبي / QR
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={totpCode}
                      onChange={(e) => setTotpCode(e.target.value)}
                      placeholder="000000"
                      className="w-full px-4 py-3 rounded-xl border border-zinc-300 bg-zinc-50 font-mono text-center text-xl tracking-[0.4em] focus:outline-none focus:ring-2 focus:ring-zinc-950"
                    />
                    {demoTotpInfo && (
                      <div className="flex items-center gap-3 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs">
                        <img
                          src={demoTotpInfo.qrDataUrl}
                          alt="TOTP QR"
                          className="w-16 h-16 rounded-lg border border-emerald-200 bg-white"
                        />
                        <div className="space-y-1">
                          <div className="font-bold text-emerald-900">امسح الرمز في Google Authenticator</div>
                          <div className="text-emerald-800">
                            المفتاح: <span className="font-mono font-bold">{demoTotpInfo.secret}</span>
                          </div>
                          <div className="text-emerald-800">
                            الرمز الحالي: <span className="font-mono font-extrabold">{demoTotpInfo.currentCode}</span>
                          </div>
                        </div>
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition cursor-pointer"
                    >
                      {busy ? 'جاري التحقق...' : 'تأكيد الدخول'}
                    </button>
                  </form>
                )}

                {staffMethod === 'passkey' && (
                  <div className="space-y-3 text-center bg-zinc-50 border border-zinc-200 rounded-2xl p-5">
                    <Fingerprint className="w-10 h-10 text-zinc-800 mx-auto" />
                    <p className="text-xs text-zinc-600">
                      استخدم بصمة الإصبع أو مفتاح المرور (WebAuthn Passkey) المسجل على هذا الجهاز.
                    </p>
                    <button
                      type="button"
                      disabled={busy || !challenge.methods.passkey}
                      onClick={handlePasskeyLogin}
                      className="w-full py-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 disabled:opacity-50 text-white text-sm font-bold transition cursor-pointer"
                    >
                      {challenge.methods.passkey
                        ? 'التحقق عبر Passkey الآن'
                        : 'لم يتم ربط Passkey لهذا الحساب بعد (سجّل عبر Authenticator أولاً ثم اربط جهازك)'}
                    </button>
                  </div>
                )}

                {staffMethod === 'face' && (
                  <FaceAuthScanner
                    buttonLabel="مسح الوجه لتأكيد الدخول"
                    onVerified={(token) => handleFaceLogin(token)}
                  />
                )}
              </div>
            )}

            {/* Officer Invite Activation */}
            {tab === 'activate' && !inviteData && (
              <form onSubmit={handleValidateInvite} className="space-y-4">
                <div className="space-y-1">
                  <h2 className="text-lg font-extrabold text-zinc-950">تفعيل حساب رجل مرور جديد</h2>
                  <p className="text-xs text-zinc-500">
                    تُنشأ حسابات رجال المرور من قِبل الإدارة فقط، ويلزم رمز التفعيل + ربط وسيلة تحقق ثنائي لإتمام التسجيل.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-zinc-700">رمز التفعيل الصادر من الإدارة</label>
                  <input
                    type="text"
                    required
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    placeholder="مثال: OFF-DEMO-2026"
                    className="w-full px-4 py-3 rounded-xl border border-zinc-300 bg-zinc-50 font-mono text-sm uppercase focus:outline-none focus:ring-2 focus:ring-zinc-950"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-sm font-bold transition cursor-pointer"
                >
                  {busy ? 'جاري التحقق من الدعوة...' : 'التحقق من رمز التفعيل'}
                </button>
              </form>
            )}

            {tab === 'activate' && inviteData && (
              <form onSubmit={handleActivateOfficer} className="space-y-4">
                <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs">
                  <div>
                    <div className="font-bold text-emerald-950">{inviteData.invite.name}</div>
                    <div className="font-mono text-emerald-800">
                      {inviteData.invite.badgeNumber} • {inviteData.invite.phone}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInviteData(null)}
                    className="text-emerald-800 underline font-bold cursor-pointer"
                  >
                    رجوع
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-zinc-700">تعيين كلمة المرور الجديدة</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={actPassword}
                    onChange={(e) => setActPassword(e.target.value)}
                    placeholder="6 أحرف على الأقل"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 bg-zinc-50 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-950"
                  />
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-bold text-zinc-700">
                    اختر وسيلة التحقق الثنائي الإلزامية لإتمام التسجيل:
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'TOTP', label: 'Authenticator', icon: Smartphone },
                      { id: 'PASSKEY', label: 'Passkey', icon: Fingerprint },
                      { id: 'FACE', label: 'Face Auth', icon: ScanFace },
                    ].map((m) => {
                      const Icon = m.icon;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setActMethod(m.id)}
                          className={`p-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                            actMethod === m.id
                              ? 'bg-zinc-950 text-white border-zinc-950'
                              : 'bg-white text-zinc-700 border-zinc-200'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{m.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {actMethod === 'TOTP' && (
                  <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={inviteData.totpSetup.qrDataUrl}
                        alt="TOTP Setup QR"
                        className="w-20 h-20 rounded-lg border border-zinc-200 bg-white"
                      />
                      <div className="text-xs space-y-1">
                        <div className="font-bold text-zinc-900">1. امسح الرمز عبر Google Authenticator</div>
                        <div className="text-zinc-500">
                          أو أدخل المفتاح يدوياً:{' '}
                          <span className="font-mono font-bold text-zinc-800">{inviteData.totpSetup.secret}</span>
                        </div>
                      </div>
                    </div>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={actTotpCode}
                      onChange={(e) => setActTotpCode(e.target.value)}
                      placeholder="أدخل رمز التفعيل المكون من 6 أرقام"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 bg-white font-mono text-center text-sm tracking-widest"
                    />
                  </div>
                )}

                {actMethod === 'FACE' && (
                  <FaceAuthScanner
                    buttonLabel="تسجيل بصمة الوجه للتفعيل"
                    onVerified={(tok) => setActFaceToken(tok)}
                  />
                )}

                {actMethod === 'PASSKEY' && (
                  <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 text-xs text-zinc-600">
                    عند الضغط على زر التفعيل أدناه سيطلب المتصفح تسجيل بصمة جهازك أو مفتاح Passkey.
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy || (actMethod === 'FACE' && !actFaceToken)}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-bold transition cursor-pointer"
                >
                  {busy ? 'جاري تفعيل الحساب...' : 'تفعيل الحساب والدخول مباشرة'}
                </button>
              </form>
            )}

            {/* Staff Demo Drawer */}
            <div className="border-t border-zinc-200 pt-4">
              <button
                type="button"
                onClick={() => setShowDemo(!showDemo)}
                className="w-full flex items-center justify-between text-xs font-bold text-zinc-600 hover:text-zinc-950 cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-emerald-600" />
                  بيانات الكادر التجريبية (Demo Staff)
                </span>
                {showDemo ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>

              {showDemo && (
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setTab('login');
                      setChallenge(null);
                      setIdentifier('OFF-101');
                      setPassword('Officer@123');
                    }}
                    className="text-right p-2.5 rounded-xl bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 transition cursor-pointer"
                  >
                    <div className="font-bold text-zinc-900">رجل مرور</div>
                    <div className="font-mono text-zinc-500">OFF-101 / Officer@123</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('login');
                      setChallenge(null);
                      setIdentifier('ADMIN-001');
                      setPassword('Admin@123');
                    }}
                    className="text-right p-2.5 rounded-xl bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 transition cursor-pointer"
                  >
                    <div className="font-bold text-zinc-900">الإدارة الرقابية</div>
                    <div className="font-mono text-zinc-500">ADMIN-001 / Admin@123</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('activate');
                      setInviteData(null);
                      setInviteCode('OFF-DEMO-2026');
                    }}
                    className="text-right p-2.5 rounded-xl bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 transition cursor-pointer"
                  >
                    <div className="font-bold text-zinc-900">تفعيل ضابط جديد</div>
                    <div className="font-mono text-zinc-500">OFF-DEMO-2026</div>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="relative z-10 text-center py-4 text-[11px] text-zinc-400">
        منصة حقك تعرف — دخول مقيد للكوادر المصرح لها فقط
      </div>
    </div>
  );
}
