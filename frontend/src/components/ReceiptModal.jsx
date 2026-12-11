import { CheckCircle2, ExternalLink, Printer, ShieldCheck, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Link } from 'react-router-dom';
import { formatDateAr, formatSDG } from '../lib/api';

const TYPE_META = {
  VIOLATION_TICKET: {
    title: 'قسيمة تسجيل مخالفة مرورية',
    subtitle: 'وثيقة رسمية بقيمة ثابتة غير قابلة للتعديل',
    badge: 'قسيمة مخالفة',
  },
  PAYMENT_RECEIPT: {
    title: 'إيصال سداد إلكتروني موثق',
    subtitle: 'إثبات تحصيل مؤسسي عبر منصة حقك تعرف',
    badge: 'إيصال سداد',
  },
  APPEAL_RECEIPT: {
    title: 'إشعار تقديم اعتراض مروري',
    subtitle: 'سند قيد مراجعة الإدارة الرقابية',
    badge: 'إشعار اعتراض',
  },
};

export function ReceiptModal({ receipt, onClose }) {
  if (!receipt) return null;

  const meta = receipt.metadata || {};
  const cfg = TYPE_META[receipt.type] || TYPE_META.PAYMENT_RECEIPT;
  const verifyUrl = `${window.location.origin}/verify/${receipt.receiptNumber}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/70 backdrop-blur-sm p-4">
      <div className="print-area relative w-full max-w-lg rounded-2xl bg-white border border-zinc-200 shadow-2xl overflow-hidden">
        <div className="no-print flex items-center justify-between px-5 py-3.5 bg-zinc-950 text-white">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <span className="font-bold text-sm">{cfg.title}</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex items-start justify-between border-b border-dashed border-zinc-200 pb-4">
            <div>
              <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 mb-2">
                {cfg.badge}
              </span>
              <h3 className="text-lg font-extrabold text-zinc-950">{cfg.title}</h3>
              <p className="text-xs text-zinc-500">{cfg.subtitle}</p>
            </div>
            <div className="text-left">
              <div className="text-[11px] text-zinc-500">رقم الوثيقة</div>
              <div className="font-mono font-bold text-sm text-zinc-950">{receipt.receiptNumber}</div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-sm bg-zinc-50 rounded-xl p-4 border border-zinc-200">
            <div>
              <div className="text-xs text-zinc-500">رقم المخالفة</div>
              <div className="font-mono font-bold text-zinc-950">{meta.violationReference || '—'}</div>
            </div>
            <div>
              <div className="text-xs text-zinc-500">التاريخ والوقت</div>
              <div className="font-semibold text-zinc-900 text-xs">{formatDateAr(receipt.issuedAt)}</div>
            </div>
            <div className="col-span-2">
              <div className="text-xs text-zinc-500">نوع المخالفة</div>
              <div className="font-bold text-zinc-950">{meta.violationName || '—'}</div>
            </div>
            <div>
              <div className="text-xs text-zinc-500">
                {receipt.type === 'PAYMENT_RECEIPT' ? 'مبلغ الدفع' : 'القيمة المعتمدة'}
              </div>
              <div className="font-extrabold text-lg text-emerald-700">{formatSDG(receipt.amount)}</div>
            </div>
            <div>
              <div className="text-xs text-zinc-500">
                {meta.channel ? 'قناة التحصيل' : meta.plateNumber ? 'رقم اللوحة' : 'صاحب السجل'}
              </div>
              <div className="font-semibold text-zinc-900">
                {meta.channel
                  ? meta.channel === 'BOK'
                    ? 'بنكك (BOK)'
                    : 'أوكاش (OCASH)'
                  : meta.plateNumber || meta.citizenName || '—'}
              </div>
            </div>
            {meta.citizenName && (
              <div>
                <div className="text-xs text-zinc-500">اسم المواطن</div>
                <div className="font-semibold text-zinc-900">{meta.citizenName}</div>
              </div>
            )}
            {meta.officerName && (
              <div>
                <div className="text-xs text-zinc-500">رجل المرور</div>
                <div className="font-semibold text-zinc-900">
                  {meta.officerName} ({meta.badgeNumber})
                </div>
              </div>
            )}
            {meta.reason && (
              <div className="col-span-2">
                <div className="text-xs text-zinc-500">نص الاعتراض</div>
                <div className="text-xs text-zinc-800 bg-white p-2 rounded border border-zinc-200 mt-1">
                  {meta.reason}
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-4 bg-zinc-950 text-white rounded-xl p-4">
            <div className="space-y-1.5 flex-1">
              <div className="flex items-center gap-1.5 text-emerald-400 text-xs font-bold">
                <CheckCircle2 className="w-4 h-4" />
                <span>موثق رقمياً — قابل للتحقق</span>
              </div>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                امسح رمز الاستجابة السريعة (QR) أو أدخل رقم الوثيقة للتحقق العام من صحتها عبر المنصة.
              </p>
              <div className="pt-1">
                <span className="text-[10px] text-zinc-500 block">التوقيع الرقمي (HMAC)</span>
                <span className="font-mono text-[11px] text-zinc-200">{receipt.signatureHash}</span>
              </div>
            </div>
            <div className="bg-white p-2 rounded-lg shrink-0">
              <QRCodeSVG value={verifyUrl} size={92} level="M" />
            </div>
          </div>

          <div className="no-print flex flex-wrap items-center justify-between gap-2 pt-2">
            <Link
              to={`/verify/${receipt.receiptNumber}`}
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-zinc-100 text-zinc-800 hover:bg-zinc-200 transition"
            >
              <ExternalLink className="w-4 h-4" />
              فتح صفحة التحقق العامة
            </Link>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              طباعة / حفظ كـ PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
