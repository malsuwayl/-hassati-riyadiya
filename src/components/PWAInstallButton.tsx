import React, { useState } from 'react';
import { Download, Share, ExternalLink, Smartphone, X, PlusSquare } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, isIframe, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // Never show when already running as an installed standalone PWA
  if (isInstalled) {
    return null;
  }

  // Inside an iframe (such as preview), browsers restrict PWA install prompts & push notifications.
  // Provide a safe anchor link to open in a standalone browser tab (no window.open).
  if (isIframe) {
    if (variant === 'compact') {
      return (
        <a
          href={typeof window !== 'undefined' ? window.location.href : '/'}
          target="_blank"
          rel="noopener noreferrer"
          className="h-9 px-2.5 sm:px-3 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1.5 text-xs font-bold transition-all"
          title="فتح التطبيق في نافذة مستقلة لتفعيل الإشعارات والتثبيت"
        >
          <ExternalLink className="w-4 h-4 text-amber-700 shrink-0" />
          <span className="hidden sm:inline">فتح مستقل</span>
        </a>
      );
    }

    return (
      <a
        href={typeof window !== 'undefined' ? window.location.href : '/'}
        target="_blank"
        rel="noopener noreferrer"
        className="w-full sm:w-auto bg-amber-600 hover:bg-amber-700 text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs transition-colors"
      >
        <ExternalLink className="w-4 h-4 shrink-0" />
        <span>فتح في متصفح مستقل للتثبيت وتفعيل التنبيهات</span>
      </a>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          void install();
        }}
        className={
          variant === 'compact'
            ? 'h-9 px-2.5 sm:px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 text-xs font-bold shadow-xs transition-all cursor-pointer active:scale-95'
            : 'w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs cursor-pointer transition-colors'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{variant === 'compact' ? 'تثبيت' : 'تثبيت التطبيق على الجهاز (PWA)'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'compact'
              ? 'h-9 px-2.5 sm:px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 flex items-center gap-1.5 text-xs font-bold transition-all cursor-pointer'
              : 'w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs cursor-pointer transition-colors'
          }
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          <span>{variant === 'compact' ? 'تثبيت' : 'تثبيت التطبيق على الآيفون / الآيباد'}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 font-sans"
            dir="rtl"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl space-y-4 border border-slate-200"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Smartphone className="w-5 h-5 text-emerald-600" />
                  <span>تثبيت التطبيق على الآيفون</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3 text-sm text-slate-700 font-medium leading-relaxed">
                <div className="flex items-start gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <Share className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                  <p>
                    1. اضغط على زر <strong>المشاركة (Share)</strong> أسفل متصفح سفاري.
                  </p>
                </div>
                <div className="flex items-start gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <PlusSquare className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <p>
                    2. اختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>، ثم افتح التطبيق من الأيقونة لتفعيل إشعارات الآيفون.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 py-2.5 text-sm font-bold text-white cursor-pointer transition-colors"
              >
                فهمت
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
