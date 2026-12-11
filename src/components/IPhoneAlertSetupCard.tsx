import React, { useEffect, useState } from 'react';
import {
  Smartphone,
  Bell,
  CalendarPlus,
  Volume2,
  Share,
  PlusSquare,
  ExternalLink,
  CheckCircle2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DEFAULT_NOTIFICATION_SETTINGS, DEFAULT_PERIOD_TIMES } from '../data/initialData';
import {
  getNotificationEnvironmentStatus,
  requestBrowserNotificationPermission,
  subscribeAudioStatus,
  triggerFullPeriodAlert,
  unlockAudioAndSpeech,
} from '../utils/notificationSound';
import { exportTimetableToICS } from '../utils/calendarExport';

interface IPhoneAlertSetupCardProps {
  compact?: boolean;
}

export const IPhoneAlertSetupCard: React.FC<IPhoneAlertSetupCardProps> = ({ compact = false }) => {
  const { timetable, classes, settings, showToast } = useApp();
  const [status, setStatus] = useState(() => getNotificationEnvironmentStatus());
  const [dismissed, setDismissed] = useState(() => {
    if (!compact) return false;
    try {
      return localStorage.getItem('pe_ios_alert_banner_dismissed') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const refresh = () => setStatus(getNotificationEnvironmentStatus());
    refresh();
    const unsub = subscribeAudioStatus(() => refresh());
    window.addEventListener('focus', refresh);
    return () => {
      unsub();
      window.removeEventListener('focus', refresh);
    };
  }, []);

  if (compact && (!status.isIOS || dismissed || (status.canBrowserNotify && status.audioState === 'running'))) {
    return null;
  }

  const periodTimes =
    settings.periodTimes && settings.periodTimes.length > 0
      ? settings.periodTimes
      : DEFAULT_PERIOD_TIMES;

  const preMinutes =
    settings.notifications?.preClassMinutes ?? DEFAULT_NOTIFICATION_SETTINGS.preClassMinutes;

  const handleAddToIPhoneCalendar = () => {
    const count = exportTimetableToICS(
      timetable,
      classes,
      periodTimes,
      preMinutes,
      settings.schoolName || 'حصتي الرياضية'
    );
    if (count === 0) {
      showToast('أضف حصصك في الجدول الأسبوعي أولاً لإضافتها إلى تقويم الآيفون.', 'warning');
    } else {
      showToast('جاري فتح تقويم الآيفون لإضافة منبهات الحصص تلقائياً 📅', 'success');
    }
  };

  // CRITICAL for iOS Safari 16.4+: call requestPermission synchronously first before any await
  const handleEnableIOSNotification = () => {
    const permPromise = requestBrowserNotificationPermission();
    void unlockAudioAndSpeech();
    void permPromise.then((perm) => {
      setStatus(getNotificationEnvironmentStatus());
      if (perm === 'granted') {
        showToast('تم تفعيل إشعارات الآيفون بنجاح! 🔔', 'success');
      } else if (perm === 'ios-needs-homescreen') {
        showToast('ثبّت التطبيق على الشاشة الرئيسية أولاً ثم افتحه من الأيقونة لتفعيل إشعارات الآيفون.', 'warning');
      } else if (perm === 'iframe-blocked') {
        showToast('افتح التطبيق في متصفح سفاري المستقل أولاً ثم أضفه للشاشة الرئيسية.', 'warning');
      } else {
        showToast('لم يتم منح إذن الإشعارات، تأكد من السماح في إعدادات الآيفون أو استخدم تقويم الآيفون.', 'warning');
      }
    });
  };

  const handleTestIPhoneSound = async () => {
    await unlockAudioAndSpeech();
    const res = await triggerFullPeriodAlert(
      'جرس الحصة على الآيفون',
      `تنبيه تجريبي: حان الآن موعد حصة ${classes[0]?.name || 'الأول ثانوي'}`,
      'start',
      {
        enableSound: true,
        enableTTS: settings.notifications?.enableTTS ?? true,
        enableBrowser: status.canBrowserNotify,
      }
    );
    setStatus(getNotificationEnvironmentStatus());
    if (res.soundPlayed) {
      showToast('تم تفعيل الصوت وتشغيل جرس الآيفون بنجاح 🔊', 'success');
    } else {
      showToast('تم إرسال التنبيه التجريبي — ارفع مستوى صوت الوسائط في الآيفون.', 'info');
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem('pe_ios_alert_banner_dismissed', '1');
    } catch {
      // ignore
    }
  };

  return (
    <div className="bg-white rounded-2xl p-4 sm:p-5 border border-indigo-200 shadow-xs space-y-3 font-sans" dir="rtl">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5 text-indigo-600" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              تشغيل التنبيهات والجرس على الآيفون (iPhone)
            </h3>
            <p className="text-xs text-slate-600 font-medium">
              لضمان وصول التنبيه على الآيفون حتى لو كانت الشاشة مقفلة
            </p>
          </div>
        </div>

        {compact && (
          <button
            type="button"
            onClick={handleDismiss}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            title="إخفاء"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Step-by-step guidance tailored to current iPhone state */}
      <div className="space-y-2 text-xs text-slate-700 bg-slate-50 rounded-xl p-3 border border-slate-200/80 leading-relaxed">
        {status.isIframe && (
          <div className="flex items-start gap-2 text-amber-900 font-medium">
            <ExternalLink className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              <strong>1. افتح الرابط في سفاري:</strong> التطبيق حالياً داخل نافذة معاينة، افتحه في متصفح سفاري المستقل أولاً.
            </span>
          </div>
        )}

        {!status.isStandalone && (
          <div className="space-y-1.5">
            <div className="flex items-start gap-2">
              <Share className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
              <span>
                <strong>أ) لإشعارات التطبيق:</strong> في متصفح سفاري اضغط زر <strong>المشاركة</strong> (بالأسفل) ← اختر <strong>إضافة إلى الشاشة الرئيسية</strong>.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <PlusSquare className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                ثم افتح التطبيق من <strong>أيقونته على الشاشة الرئيسية</strong> واضغط تفعيل الإشعارات (شرط نظام أبل iOS).
              </span>
            </div>
          </div>
        )}

        {status.isStandalone && !status.canBrowserNotify && (
          <div className="flex items-center gap-2 text-indigo-900 font-bold">
            <Bell className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>التطبيق مثبت على الشاشة الرئيسية! اضغط الزر بالأسفل لمنح إذن إشعارات الآيفون.</span>
          </div>
        )}

        {status.canBrowserNotify && (
          <div className="flex items-center gap-2 text-emerald-800 font-bold">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>إشعارات التطبيق مفعّلة على الآيفون!</span>
          </div>
        )}

        <div className="pt-1 border-t border-slate-200/80 text-slate-600">
          <strong>ب) الحل الأضمن للشاشة المقفلة (بدون انتظار):</strong> أضف جدولك إلى <strong>تقويم الآيفون</strong> بضغطة واحدة ليرن منبه الآيفون وساعة أبل أسبوعياً قبل كل حصة!
        </div>
      </div>

      {/* Action Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleAddToIPhoneCalendar}
          className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-xs cursor-pointer transition-colors"
        >
          <CalendarPlus className="w-4 h-4 shrink-0" />
          <span>إضافة منبهات الجدول لتقويم الآيفون 📅</span>
        </button>

        <button
          type="button"
          onClick={handleTestIPhoneSound}
          className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-xs cursor-pointer transition-colors"
        >
          <Volume2 className="w-4 h-4 shrink-0" />
          <span>تفعيل وتجربة صوت الجرس 🔊</span>
        </button>

        {status.isIframe ? (
          <a
            href={typeof window !== 'undefined' ? window.location.href : '/'}
            target="_blank"
            rel="noopener noreferrer"
            className="sm:col-span-2 bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-300 px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors"
          >
            <ExternalLink className="w-4 h-4 text-amber-700 shrink-0" />
            <span>فتح التطبيق في متصفح سفاري المستقل</span>
          </a>
        ) : (
          !status.canBrowserNotify && (
            <button
              type="button"
              onClick={handleEnableIOSNotification}
              className="sm:col-span-2 bg-white hover:bg-indigo-50 text-indigo-900 border border-indigo-200 px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Bell className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>
                {status.isStandalone
                  ? 'تفعيل إشعارات الآيفون الآن 🔔'
                  : 'فحص وتفعيل إشعارات الآيفون (بعد الإضافة للشاشة الرئيسية)'}
              </span>
            </button>
          )
        )}
      </div>
    </div>
  );
};
