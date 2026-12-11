import { useEffect, useState } from 'react';
import { startRegistration } from '@simplewebauthn/browser';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Coins,
  Copy,
  Fingerprint,
  Gavel,
  Plus,
  Search,
  ShieldAlert,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { ReceiptModal } from '../components/ReceiptModal';
import {
  AppealStatusBadge,
  ScopeBadge,
  SeverityBadge,
  ViolationStatusBadge,
} from '../components/StatusBadge';
import { apiRequest, formatDateAr, formatSDG } from '../lib/api';

export function AdminDashboard() {
  const [tab, setTab] = useState('overview'); // overview | violations | appeals | fees | officers | audit
  const [dashboard, setDashboard] = useState(null);
  const [anomalies, setAnomalies] = useState(null);
  const [violations, setViolations] = useState([]);
  const [appeals, setAppeals] = useState([]);
  const [fees, setFees] = useState([]);
  const [officersData, setOfficersData] = useState({ officers: [], invites: [] });
  const [auditLogs, setAuditLogs] = useState([]);

  const [vStatusFilter, setVStatusFilter] = useState('ALL');
  const [vSearch, setVSearch] = useState('');
  const [auditSeverity, setAuditSeverity] = useState('ALL');

  const [activeReceipt, setActiveReceipt] = useState(null);
  const [passkeyMsg, setPasskeyMsg] = useState('');
  const [error, setError] = useState('');

  // Appeal Review Form State
  const [reviewingAppeal, setReviewingAppeal] = useState(null);
  const [adminResponse, setAdminResponse] = useState('');

  // Fee Form State
  const [newFee, setNewFee] = useState({
    code: '',
    name: '',
    description: '',
    scope: 'VEHICLE',
    fixedAmount: '',
  });
  const [editingFeeId, setEditingFeeId] = useState(null);
  const [editFeeAmount, setEditFeeAmount] = useState('');

  // Officer Invite Form State
  const [inviteForm, setInviteForm] = useState({
    name: '',
    phone: '',
    nationalNumber: '',
    badgeNumber: '',
  });
  const [createdInvite, setCreatedInvite] = useState(null);

  const loadAll = async () => {
    try {
      const [dash, anom, viols, apps, feeList, offs, logs] = await Promise.all([
        apiRequest('/api/admin/dashboard'),
        apiRequest('/api/admin/anomalies'),
        apiRequest('/api/admin/violations'),
        apiRequest('/api/admin/appeals'),
        apiRequest('/api/admin/fees'),
        apiRequest('/api/admin/officers'),
        apiRequest('/api/admin/audit-logs'),
      ]);
      setDashboard(dash);
      setAnomalies(anom);
      setViolations(viols.violations || []);
      setAppeals(apps.appeals || []);
      setFees(feeList.fees || []);
      setOfficersData(offs);
      setAuditLogs(logs.logs || []);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest('/api/admin/dashboard'),
      apiRequest('/api/admin/anomalies'),
      apiRequest('/api/admin/violations'),
      apiRequest('/api/admin/appeals'),
      apiRequest('/api/admin/fees'),
      apiRequest('/api/admin/officers'),
      apiRequest('/api/admin/audit-logs'),
    ])
      .then(([dash, anom, viols, apps, feeList, offs, logs]) => {
        if (!active) return;
        setDashboard(dash);
        setAnomalies(anom);
        setViolations(viols.violations || []);
        setAppeals(apps.appeals || []);
        setFees(feeList.fees || []);
        setOfficersData(offs);
        setAuditLogs(logs.logs || []);
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleRegisterPasskey = async () => {
    setPasskeyMsg('');
    try {
      const { options } = await apiRequest('/api/auth/staff/passkey/register/options', { method: 'POST' });
      const regResp = await startRegistration({ optionsJSON: options });
      const res = await apiRequest('/api/auth/staff/passkey/register/verify', {
        method: 'POST',
        body: JSON.stringify({ response: regResp, deviceName: 'جهاز الإدارة الرقابية' }),
      });
      setPasskeyMsg(res.message);
    } catch (err) {
      setPasskeyMsg(err.message || 'تعذر تسجيل Passkey');
    }
  };

  const handleFilterViolations = async () => {
    const params = new URLSearchParams();
    if (vStatusFilter !== 'ALL') params.set('status', vStatusFilter);
    if (vSearch.trim()) params.set('search', vSearch.trim());
    const data = await apiRequest(`/api/admin/violations?${params.toString()}`);
    setViolations(data.violations || []);
  };

  const handleReviewAppeal = async (appealId, decision) => {
    setError('');
    try {
      await apiRequest(`/api/admin/appeals/${appealId}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ decision, adminResponse }),
      });
      setReviewingAppeal(null);
      setAdminResponse('');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCreateFee = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/api/admin/fees', {
        method: 'POST',
        body: JSON.stringify({
          ...newFee,
          fixedAmount: Number(newFee.fixedAmount),
        }),
      });
      setNewFee({ code: '', name: '', description: '', scope: 'VEHICLE', fixedAmount: '' });
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleUpdateFee = async (id, payload) => {
    setError('');
    try {
      await apiRequest(`/api/admin/fees/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setEditingFeeId(null);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleInviteOfficer = async (e) => {
    e.preventDefault();
    setError('');
    setCreatedInvite(null);
    try {
      const res = await apiRequest('/api/admin/officers/invite', {
        method: 'POST',
        body: JSON.stringify(inviteForm),
      });
      setCreatedInvite(res.invite);
      setInviteForm({ name: '', phone: '', nationalNumber: '', badgeNumber: '' });
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const kpis = dashboard?.kpis;
  const filteredLogs = auditLogs.filter(
    (l) => auditSeverity === 'ALL' || l.severity === auditSeverity,
  );

  return (
    <AppShell subtitle="المتابعة الشاملة، كشف التعديلات المشبوهة، وإدارة الرسوم والاعتراضات">
      <div className="space-y-6">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-zinc-200 rounded-2xl p-4 shadow-sm">
          <div>
            <h1 className="text-lg font-extrabold text-zinc-950">مركز الرقابة والتدقيق الإداري</h1>
            <p className="text-xs text-zinc-500">
              متابعة فورية للمخالفات، التحصيل المؤسسي، والعمليات المشبوهة مع حفظ جميع السجلات دون حذف.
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
        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
            {error}
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="bg-zinc-950 text-white rounded-2xl p-4 border border-zinc-800">
            <div className="text-xs text-zinc-400">إجمالي التحصيل الفعلي</div>
            <div className="text-xl font-extrabold text-emerald-400 mt-1">
              {formatSDG(kpis?.totalCollected ?? 0)}
            </div>
            <div className="text-[11px] text-zinc-400 mt-1">مدفوعة: {kpis?.paidCount ?? 0}</div>
          </div>
          <div className="bg-white rounded-2xl p-4 border border-zinc-200">
            <div className="text-xs text-zinc-500">مطالبات غير مسددة</div>
            <div className="text-xl font-extrabold text-rose-600 mt-1">
              {formatSDG(kpis?.totalPendingAmount ?? 0)}
            </div>
            <div className="text-[11px] text-zinc-500 mt-1">غير مدفوعة: {kpis?.unpaidCount ?? 0}</div>
          </div>
          <div className="bg-white rounded-2xl p-4 border border-zinc-200">
            <div className="text-xs text-zinc-500">إجمالي المخالفات</div>
            <div className="text-xl font-extrabold text-zinc-950 mt-1">{kpis?.totalViolations ?? 0}</div>
            <div className="text-[11px] text-zinc-500 mt-1">مُلغاة بقرار: {kpis?.waivedCount ?? 0}</div>
          </div>
          <div className="bg-white rounded-2xl p-4 border border-zinc-200">
            <div className="text-xs text-zinc-500">اعتراضات بانتظار البتّ</div>
            <div className="text-xl font-extrabold text-amber-600 mt-1">{kpis?.pendingAppealsCount ?? 0}</div>
            <div className="text-[11px] text-zinc-500 mt-1">تجميد السداد سارٍ</div>
          </div>
          <div className="col-span-2 lg:col-span-1 bg-rose-600 text-white rounded-2xl p-4">
            <div className="text-xs text-rose-100">تنبيهات مشبوهة مرصودة</div>
            <div className="text-xl font-extrabold mt-1">{kpis?.suspiciousAlertsCount ?? 0}</div>
            <div className="text-[11px] text-rose-100 mt-1">تحذيرات: {kpis?.warningAlertsCount ?? 0}</div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 bg-zinc-200/70 p-1.5 rounded-2xl">
          {[
            { id: 'overview', label: 'النظرة العامة والأنماط المشبوهة', icon: ShieldAlert },
            { id: 'violations', label: `المخالفات (${violations.length})`, icon: ClipboardList },
            { id: 'appeals', label: `الاعتراضات (${appeals.length})`, icon: Gavel },
            { id: 'fees', label: `جدول الرسوم (${fees.length})`, icon: Coins },
            { id: 'officers', label: 'إدارة رجال المرور', icon: UserPlus },
            { id: 'audit', label: `سجل التدقيق (${auditLogs.length})`, icon: Activity },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-1.5 py-2 px-3.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  tab === item.id ? 'bg-zinc-950 text-white shadow' : 'text-zinc-700 hover:bg-white/60'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: Overview & Anomaly Detection */}
        {tab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-rose-600" />
                  <h2 className="font-extrabold text-base text-zinc-950">رادار كشف التعديلات والعمليات المشبوهة</h2>
                </div>
                <span className="text-xs font-bold text-rose-600">
                  {anomalies?.alerts?.length || 0} حدث مرصود
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 text-center text-xs">
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                  <div className="font-extrabold text-lg text-rose-700">
                    {anomalies?.summary?.duplicateBlocks ?? 0}
                  </div>
                  <div className="text-rose-900 font-semibold">منع دفع مكرر</div>
                </div>
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                  <div className="font-extrabold text-lg text-rose-700">
                    {anomalies?.summary?.tamperAttempts ?? 0}
                  </div>
                  <div className="text-rose-900 font-semibold">محاولة تعديل رسوم</div>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="font-extrabold text-lg text-amber-700">
                    {anomalies?.summary?.failedPaymentsCount ?? 0}
                  </div>
                  <div className="text-amber-900 font-semibold">دفعات فاشلة</div>
                </div>
              </div>

              <div className="space-y-2.5 max-h-96 overflow-y-auto">
                {anomalies?.alerts?.map((a) => (
                  <div
                    key={a.id}
                    className="p-3.5 rounded-xl border border-zinc-200 bg-zinc-50 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <SeverityBadge severity={a.severity} />
                        <span className="font-mono font-bold text-zinc-950">{a.action}</span>
                      </div>
                      <span className="text-zinc-500">{formatDateAr(a.createdAt)}</span>
                    </div>
                    <div className="text-zinc-700">
                      المنفذ: <strong>{a.actorName || 'النظام'}</strong> • المرجع:{' '}
                      <span className="font-mono">{a.entityId || '—'}</span>
                    </div>
                    {a.details?.message || a.details?.reason ? (
                      <div className="text-rose-800 font-semibold">
                        {a.details.message || a.details.reason}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 space-y-6">
              <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm space-y-3">
                <h3 className="font-extrabold text-sm text-zinc-950">توزيع التحصيل حسب القناة</h3>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between p-3 rounded-xl bg-zinc-50 border border-zinc-200">
                    <span className="font-bold">بنكك (BOK)</span>
                    <span className="font-extrabold text-emerald-700">
                      {formatSDG(dashboard?.channelBreakdown?.BOK ?? 0)}
                    </span>
                  </div>
                  <div className="flex justify-between p-3 rounded-xl bg-zinc-50 border border-zinc-200">
                    <span className="font-bold">أوكاش (OCASH)</span>
                    <span className="font-extrabold text-emerald-700">
                      {formatSDG(dashboard?.channelBreakdown?.OCASH ?? 0)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm space-y-3">
                <h3 className="font-extrabold text-sm text-zinc-950">المخالفات حسب الفئة</h3>
                <div className="space-y-2 text-xs">
                  {dashboard?.byViolationType?.map((item) => (
                    <div
                      key={item.name}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-50 border border-zinc-100"
                    >
                      <span className="font-semibold text-zinc-800">{item.name}</span>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="px-2 py-0.5 rounded bg-zinc-200 font-bold">{item.count}</span>
                        <span className="font-bold text-emerald-700">{formatSDG(item.total)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Violations Ledger */}
        {tab === 'violations' && (
          <div className="space-y-4">
            <div className="bg-white border border-zinc-200 rounded-2xl p-4 flex flex-wrap gap-2 items-center">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-zinc-400 absolute right-3 top-3" />
                <input
                  type="text"
                  value={vSearch}
                  onChange={(e) => setVSearch(e.target.value)}
                  placeholder="بحث برقم المخالفة، اسم المواطن، أو اللوحة..."
                  className="w-full pr-9 pl-3 py-2 rounded-xl border border-zinc-300 bg-zinc-50 text-xs"
                />
              </div>
              <select
                value={vStatusFilter}
                onChange={(e) => setVStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-zinc-300 bg-zinc-50 text-xs font-bold"
              >
                <option value="ALL">جميع الحالات</option>
                <option value="UNPAID">غير مدفوعة</option>
                <option value="PAID">مدفوعة</option>
                <option value="UNDER_APPEAL">قيد الاعتراض</option>
                <option value="WAIVED">مُلغاة بقرار إداري</option>
              </select>
              <button
                type="button"
                onClick={handleFilterViolations}
                className="px-4 py-2 rounded-xl bg-zinc-950 text-white text-xs font-bold cursor-pointer"
              >
                تطبيق الفلتر
              </button>
            </div>

            <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-zinc-950 text-white">
                    <tr>
                      <th className="py-3 px-4">المرجع</th>
                      <th className="py-3 px-4">المخالفة</th>
                      <th className="py-3 px-4">المواطن</th>
                      <th className="py-3 px-4">رجل المرور</th>
                      <th className="py-3 px-4">القيمة</th>
                      <th className="py-3 px-4">الحالة</th>
                      <th className="py-3 px-4">الإيصالات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {violations.map((v) => (
                      <tr key={v.id} className="hover:bg-zinc-50">
                        <td className="py-3 px-4 font-mono font-bold">{v.referenceNumber}</td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-zinc-900">{v.name}</div>
                          <div className="flex items-center gap-1.5 mt-1">
                            <ScopeBadge scope={v.scope} />
                            {v.plateNumberSnapshot && (
                              <span className="text-[11px] text-zinc-500">{v.plateNumberSnapshot}</span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4">{v.citizen?.name}</td>
                        <td className="py-3 px-4">
                          {v.officer?.name}{' '}
                          <span className="font-mono text-zinc-400">({v.officer?.badgeNumber})</span>
                        </td>
                        <td className="py-3 px-4 font-extrabold">{formatSDG(v.amount)}</td>
                        <td className="py-3 px-4">
                          <ViolationStatusBadge status={v.status} />
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap gap-1">
                            {v.receipts?.map((r) => (
                              <button
                                key={r.id}
                                type="button"
                                onClick={() => setActiveReceipt(r)}
                                className="px-2 py-1 rounded bg-zinc-100 hover:bg-zinc-200 font-mono text-[11px] font-bold cursor-pointer"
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
          </div>
        )}

        {/* TAB 3: Appeals Review */}
        {tab === 'appeals' && (
          <div className="space-y-3">
            {appeals.map((a) => (
              <div key={a.id} className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-sm">{a.referenceNumber}</span>
                    <AppealStatusBadge status={a.status} />
                  </div>
                  <span className="text-xs text-zinc-500">{formatDateAr(a.createdAt)}</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs bg-zinc-50 p-3 rounded-xl border border-zinc-200">
                  <div>
                    المواطن: <strong>{a.user?.name}</strong>
                  </div>
                  <div>
                    المخالفة: <span className="font-mono font-bold">{a.violation?.referenceNumber}</span> —{' '}
                    {a.violation?.name}
                  </div>
                  <div>
                    القيمة: <strong className="text-emerald-700">{formatSDG(a.violation?.amount)}</strong>
                  </div>
                </div>

                <div className="text-xs text-zinc-800">
                  <span className="font-bold text-zinc-500">توضيح المواطن: </span>
                  {a.reason}
                </div>

                {a.status === 'PENDING' ? (
                  reviewingAppeal === a.id ? (
                    <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3">
                      <textarea
                        rows={2}
                        value={adminResponse}
                        onChange={(e) => setAdminResponse(e.target.value)}
                        placeholder="اكتب القرار والتعليل الإداري للمواطن..."
                        className="w-full p-2.5 rounded-xl border border-zinc-300 bg-white text-xs"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handleReviewAppeal(a.id, 'ACCEPTED')}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>قبول الاعتراض وإسقاط المطالبة (مع حفظ السجل)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewAppeal(a.id, 'REJECTED')}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                        >
                          <XCircle className="w-4 h-4" />
                          <span>رفض الاعتراض وإعادة المطالبة</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setReviewingAppeal(null)}
                          className="px-3 py-2 rounded-xl bg-zinc-200 text-zinc-800 text-xs font-bold cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setReviewingAppeal(a.id);
                        setAdminResponse('');
                      }}
                      className="px-4 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-bold cursor-pointer"
                    >
                      البتّ في الاعتراض
                    </button>
                  )
                ) : (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                    <strong>قرار الإدارة: </strong>
                    {a.adminResponse}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* TAB 4: Official Fee Schedule Management */}
        {tab === 'fees' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleCreateFee}
              className="lg:col-span-4 bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm space-y-3 h-fit"
            >
              <h2 className="font-extrabold text-sm text-zinc-950 flex items-center gap-2">
                <Plus className="w-4 h-4 text-emerald-600" />
                إضافة فئة مخالفة جديدة
              </h2>
              <input
                type="text"
                required
                value={newFee.code}
                onChange={(e) => setNewFee({ ...newFee, code: e.target.value })}
                placeholder="الرمز (مثال: VT-NEW-09)"
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 bg-zinc-50 font-mono text-xs uppercase"
              />
              <input
                type="text"
                required
                value={newFee.name}
                onChange={(e) => setNewFee({ ...newFee, name: e.target.value })}
                placeholder="اسم المخالفة المعتمد"
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 bg-zinc-50 text-xs"
              />
              <select
                value={newFee.scope}
                onChange={(e) => setNewFee({ ...newFee, scope: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 bg-zinc-50 text-xs font-bold"
              >
                <option value="VEHICLE">مخالفة مركبة</option>
                <option value="DRIVER_IN_PERSON">مخالفة حضورية للسائق</option>
              </select>
              <input
                type="number"
                required
                min={1000}
                value={newFee.fixedAmount}
                onChange={(e) => setNewFee({ ...newFee, fixedAmount: e.target.value })}
                placeholder="المبلغ الثابت (ج.س)"
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 bg-zinc-50 text-xs"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-bold cursor-pointer"
              >
                حفظ في جدول الرسوم المعتمد
              </button>
            </form>

            <div className="lg:col-span-8 bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-sm">
              <table className="w-full text-right text-xs">
                <thead className="bg-zinc-950 text-white">
                  <tr>
                    <th className="py-3 px-4">الرمز</th>
                    <th className="py-3 px-4">المخالفة</th>
                    <th className="py-3 px-4">النطاق</th>
                    <th className="py-3 px-4">الرسوم الثابتة</th>
                    <th className="py-3 px-4">التحكم</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {fees.map((f) => (
                    <tr key={f.id}>
                      <td className="py-3 px-4 font-mono font-bold">{f.code}</td>
                      <td className="py-3 px-4 font-bold">{f.name}</td>
                      <td className="py-3 px-4">
                        <ScopeBadge scope={f.scope} />
                      </td>
                      <td className="py-3 px-4 font-extrabold text-emerald-700">
                        {editingFeeId === f.id ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              value={editFeeAmount}
                              onChange={(e) => setEditFeeAmount(e.target.value)}
                              className="w-24 px-2 py-1 rounded border border-zinc-300 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => handleUpdateFee(f.id, { fixedAmount: Number(editFeeAmount) })}
                              className="px-2 py-1 rounded bg-emerald-600 text-white font-bold cursor-pointer"
                            >
                              حفظ
                            </button>
                          </div>
                        ) : (
                          formatSDG(f.fixedAmount)
                        )}
                      </td>
                      <td className="py-3 px-4 flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingFeeId(f.id);
                            setEditFeeAmount(String(f.fixedAmount));
                          }}
                          className="text-zinc-700 hover:text-zinc-950 font-bold underline cursor-pointer"
                        >
                          تعديل السعر
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateFee(f.id, { isActive: !f.isActive })}
                          className={`font-bold cursor-pointer ${
                            f.isActive ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          {f.isActive ? 'مفعلة' : 'موقوفة'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 5: Officer Management & Invite Generation */}
        {tab === 'officers' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleInviteOfficer}
              className="lg:col-span-5 bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm space-y-3 h-fit"
            >
              <h2 className="font-extrabold text-sm text-zinc-950 flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-emerald-600" />
                إنشاء حساب ودعوة تفعيل لرجل مرور
              </h2>
              <p className="text-[11px] text-zinc-500">
                يصدر النظام رمز تفعيل فريد؛ لا يكتمل تسجيل الضابط إلا بربط TOTP أو Passkey أو Face Auth.
              </p>

              <input
                type="text"
                required
                value={inviteForm.name}
                onChange={(e) => setInviteForm({ ...inviteForm, name: e.target.value })}
                placeholder="الاسم الرباعي والرتبة"
                className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 bg-zinc-50 text-xs"
              />
              <input
                type="text"
                required
                value={inviteForm.badgeNumber}
                onChange={(e) => setInviteForm({ ...inviteForm, badgeNumber: e.target.value })}
                placeholder="الرقم الوظيفي (مثال: OFF-105)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 bg-zinc-50 font-mono text-xs uppercase"
              />
              <input
                type="text"
                required
                value={inviteForm.phone}
                onChange={(e) => setInviteForm({ ...inviteForm, phone: e.target.value })}
                placeholder="رقم الهاتف"
                className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 bg-zinc-50 font-mono text-xs"
              />
              <input
                type="text"
                required
                value={inviteForm.nationalNumber}
                onChange={(e) => setInviteForm({ ...inviteForm, nationalNumber: e.target.value })}
                placeholder="الرقم الوطني"
                className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 bg-zinc-50 font-mono text-xs"
              />

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-bold cursor-pointer"
              >
                إصدار رمز التفعيل
              </button>

              {createdInvite && (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2 text-xs">
                  <div className="font-bold text-emerald-950">تم إصدار رمز التفعيل بنجاح:</div>
                  <div className="flex items-center justify-between bg-white p-2.5 rounded-lg border border-emerald-200">
                    <span className="font-mono font-extrabold text-base text-emerald-700">
                      {createdInvite.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard?.writeText(createdInvite.code)}
                      className="inline-flex items-center gap-1 text-emerald-800 font-bold cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      نسخ
                    </button>
                  </div>
                </div>
              )}
            </form>

            <div className="lg:col-span-7 space-y-4">
              <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm space-y-3">
                <h3 className="font-extrabold text-sm">رجال المرور المفعلون ({officersData.officers.length})</h3>
                <div className="space-y-2 text-xs">
                  {officersData.officers.map((o) => (
                    <div
                      key={o.id}
                      className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-zinc-50 border border-zinc-200"
                    >
                      <div>
                        <div className="font-bold text-zinc-950">{o.name}</div>
                        <div className="font-mono text-zinc-500">
                          {o.badgeNumber} • {o.phone}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold border border-emerald-200">
                          {o.totpEnabled && 'TOTP '}
                          {o.passkeyEnabled && 'Passkey '}
                          {o.faceAuthEnabled && 'Face'}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-zinc-200 font-bold">
                          {o._count?.issuedViolations ?? 0} مخالفة
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm space-y-3">
                <h3 className="font-extrabold text-sm">دعوات التفعيل ({officersData.invites.length})</h3>
                <div className="space-y-2 text-xs">
                  {officersData.invites.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between p-3 rounded-xl bg-zinc-50 border border-zinc-200"
                    >
                      <div>
                        <div className="font-bold">{inv.name}</div>
                        <div className="font-mono text-zinc-500">
                          {inv.code} • {inv.badgeNumber}
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-bold ${
                          inv.usedAt ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {inv.usedAt ? 'مفعّل' : 'بانتظار التفعيل'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: Audit Logs */}
        {tab === 'audit' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 bg-white border border-zinc-200 rounded-2xl p-3">
              <span className="text-xs font-bold text-zinc-600 px-2">تصفية المستوى:</span>
              {['ALL', 'INFO', 'WARNING', 'SUSPICIOUS'].map((sev) => (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setAuditSeverity(sev)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                    auditSeverity === sev ? 'bg-zinc-950 text-white' : 'bg-zinc-100 text-zinc-700'
                  }`}
                >
                  {sev === 'ALL' ? 'الكل' : sev === 'INFO' ? 'اعتيادي' : sev === 'WARNING' ? 'تنبيه' : 'مشبوه'}
                </button>
              ))}
            </div>

            <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-sm">
              <div className="divide-y divide-zinc-100">
                {filteredLogs.map((log) => (
                  <div key={log.id} className="p-4 hover:bg-zinc-50 space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <SeverityBadge severity={log.severity} />
                        <span className="font-mono font-bold text-zinc-950">{log.action}</span>
                        <span className="text-zinc-400">•</span>
                        <span className="font-semibold text-zinc-700">{log.actorName || 'النظام'}</span>
                      </div>
                      <span className="text-zinc-500">{formatDateAr(log.createdAt)}</span>
                    </div>
                    <div className="text-zinc-600 flex flex-wrap gap-3">
                      <span>الكيان: {log.entityType}</span>
                      <span>المرجع: {log.entityId || '—'}</span>
                    </div>
                    {log.details && Object.keys(log.details).length > 0 && (
                      <pre className="mt-1 p-2.5 rounded-xl bg-zinc-950 text-emerald-300 font-mono text-[11px] overflow-x-auto" dir="ltr">
                        {JSON.stringify(log.details, null, 2)}
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <ReceiptModal receipt={activeReceipt} onClose={() => setActiveReceipt(null)} />
    </AppShell>
  );
}
