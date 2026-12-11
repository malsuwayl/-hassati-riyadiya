import React from 'react';
import { Bell, Clock, Volume2, X, ArrowLeft } from 'lucide-react';
import { ActivePeriodAlert } from '../hooks/usePeriodNotifier';

interface ActiveAlertBannerProps {
  alert: ActivePeriodAlert | null;
  audioWasBlocked: boolean;
  onDismiss: () => void;
  onReplaySound: () => void;
  onOpenAttendance: (classId: string) => void;
}

export const ActiveAlertBanner: React.FC<ActiveAlertBannerProps> = ({
  alert,
  audioWasBlocked,
  onDismiss,
  onReplaySound,
  onOpenAttendance,
}) => {
  if (!alert) return null;

  const isStart = alert.type === 'start';
  const isEnd = alert.type === 'end';

  const containerStyle = isStart
    ? 'bg-emerald-950 border-emerald-500 text-white'
    : isEnd
    ? 'bg-slate-900 border-indigo-400 text-white'
    : 'bg-amber-950 border-amber-400 text-white';

  const iconBg = isStart
    ? 'bg-emerald-500 text-white'
    : isEnd
    ? 'bg-indigo-500 text-white'
    : 'bg-amber-500 text-slate-950';

  return (
    <div
      className="fixed top-3 left-3 right-3 z-50 max-w-2xl mx-auto animate-in slide-in-from-top-4 fade-in font-sans"
      dir="rtl"
      role="alert"
    >
      <div
        className={`rounded-2xl border-2 p-4 shadow-2xl ${containerStyle} flex flex-col gap-3`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${iconBg}`}>
              {alert.type === 'pre' ? (
                <Clock className="w-6 h-6 animate-pulse" />
              ) : (
                <Bell className="w-6 h-6 animate-bounce" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-bold leading-snug">{alert.title}</h3>
                <span className="text-xs font-medium opacity-75 tabular-nums">
                  {alert.triggeredAt}
                </span>
              </div>
              <p className="text-xs sm:text-sm font-medium opacity-95 mt-0.5 leading-relaxed">
                {alert.message}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors shrink-0 cursor-pointer"
            title="إغلاق التنبيه"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {alert.classId && (
            <button
              type="button"
              onClick={() => {
                onOpenAttendance(alert.classId);
                onDismiss();
              }}
              className="flex-1 sm:flex-none bg-white text-slate-950 hover:bg-slate-100 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-sm"
            >
              <span>بدء التحضير للفصل</span>
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}

          {audioWasBlocked && (
            <button
              type="button"
              onClick={onReplaySound}
              className="bg-amber-400 hover:bg-amber-300 text-slate-950 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Volume2 className="w-4 h-4" />
              <span>تفعيل وتشغيل الجرس الصوتي</span>
            </button>
          )}

          <button
            type="button"
            onClick={onDismiss}
            className="bg-white/15 hover:bg-white/25 text-white px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold cursor-pointer transition-colors"
          >
            تم الاستلام
          </button>
        </div>
      </div>
    </div>
  );
};
