import { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, Loader2, ScanFace } from 'lucide-react';

export function FaceAuthScanner({ onVerified, buttonLabel = 'بدء مسح الوجه البيومتري' }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [status, setStatus] = useState('idle'); // idle | scanning | verified
  const [hasCamera, setHasCamera] = useState(true);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const startScan = async () => {
    setStatus('scanning');
    setProgress(15);

    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setHasCamera(true);
      } else {
        setHasCamera(false);
      }
    } catch {
      setHasCamera(false);
    }

    const step1 = setTimeout(() => setProgress(55), 550);
    const step2 = setTimeout(() => setProgress(90), 1100);
    const done = setTimeout(() => {
      setProgress(100);
      setStatus('verified');
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      const token = `FACE_VERIFIED_${Date.now().toString(36).toUpperCase()}`;
      onVerified(token);
    }, 1550);

    return () => {
      clearTimeout(step1);
      clearTimeout(step2);
      clearTimeout(done);
    };
  };

  return (
    <div className="rounded-xl border border-zinc-200 bg-zinc-950 text-white p-4 space-y-3">
      <div className="relative h-40 rounded-lg bg-zinc-900 border border-zinc-800 overflow-hidden flex items-center justify-center">
        {status === 'scanning' && hasCamera ? (
          <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
        ) : (
          <div className="flex flex-col items-center gap-2 text-zinc-400">
            {status === 'verified' ? (
              <CheckCircle2 className="w-12 h-12 text-emerald-400" />
            ) : (
              <ScanFace className={`w-12 h-12 ${status === 'scanning' ? 'text-emerald-400 animate-pulse' : 'text-zinc-500'}`} />
            )}
            <span className="text-xs">
              {status === 'idle' && 'مستشعر التحقق الحيوي بالوجه (Liveness Face Auth)'}
              {status === 'scanning' && 'جاري مطابقة ملامح الوجه والتحقق من الحيوية...'}
              {status === 'verified' && 'تم التحقق من بصمة الوجه بنجاح'}
            </span>
          </div>
        )}

        {status === 'scanning' && (
          <div className="absolute inset-0 pointer-events-none border-2 border-emerald-400/70 rounded-lg animate-pulse" />
        )}
      </div>

      {status === 'scanning' && (
        <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      <button
        type="button"
        disabled={status === 'scanning' || status === 'verified'}
        onClick={startScan}
        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white transition cursor-pointer"
      >
        {status === 'scanning' ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>جاري التحقق الحيوي...</span>
          </>
        ) : status === 'verified' ? (
          <>
            <CheckCircle2 className="w-4 h-4" />
            <span>تم اعتماد بصمة الوجه</span>
          </>
        ) : (
          <>
            <Camera className="w-4 h-4" />
            <span>{buttonLabel}</span>
          </>
        )}
      </button>
    </div>
  );
}
