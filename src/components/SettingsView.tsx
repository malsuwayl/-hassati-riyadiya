import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { exportAppStateToJSON, importAppStateFromJSON, exportToExcel } from '../utils/fileImportExport';
import {
  generateAttendancePDFReport,
  generateGradesPDFReport,
  generateMeasurementsPDFReport,
  generateIncentivesPDFReport,
  generateComprehensivePDFReport,
  generateStudentIndividualPDFReport,
  generateStudentAttendanceAndUniformPDFReport,
  generateStatisticsPDFReport,
} from '../utils/pdfExport';
import {
  Save,
  Download,
  Upload,
  School,
  UserCheck,
  Calendar,
  FileSpreadsheet,
  FileText,
  Plus,
  Trash2,
  Users,
  CloudCheck,
  LogIn,
  LogOut,
  ShieldCheck,
  Bell,
  Volume2,
  Clock,
  Smartphone,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  CalendarPlus,
  Type,
} from 'lucide-react';
import { ImportStudentsModal } from './ImportStudentsModal';
import { ImportTimetableModal } from './ImportTimetableModal';
import { ScheduleManagerModal } from './ScheduleManagerModal';
import { PWAInstallButton } from './PWAInstallButton';
import {
  DEFAULT_PERIOD_TIMES,
  DEFAULT_NOTIFICATION_SETTINGS,
} from '../data/initialData';
import { PeriodTimeConfig, NotificationSettings } from '../types';
import {
  triggerFullPeriodAlert,
  requestBrowserNotificationPermission,
  unlockAudioAndSpeech,
  getNotificationEnvironmentStatus,
  subscribeAudioStatus,
  NotificationEnvStatus,
} from '../utils/notificationSound';
import { exportTimetableToICS } from '../utils/calendarExport';

export const SettingsView: React.FC = () => {
  const {
    settings,
    updateSettings,
    classes,
    addClass,
    deleteClass,
    timetable,
    updateTimetableEntry,
    clearTimetable,
    restoreData,
    students,
    dailyLogs,
    assessments,
    grades,
    measurementItems,
    measurementValues,
    attendanceCheckItems,
    incentiveRecords,
    user,
    setIsAuthModalOpen,
    logoutUser,
    showToast,
  } = useApp();

  const [schoolNameInput, setSchoolNameInput] = useState(settings.schoolName);
  const [teacherNameInput, setTeacherNameInput] = useState(settings.teacherName);
  const [newClassName, setNewClassName] = useState('');
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isImportTimetableModalOpen, setIsImportTimetableModalOpen] = useState(false);
  const [isScheduleManagerOpen, setIsScheduleManagerOpen] = useState(false);
  const [selectedPDFClassId, setSelectedPDFClassId] = useState<string>(classes[0]?.id || '');
  const [selectedPDFStudentId, setSelectedPDFStudentId] = useState<string>('');
  const [pdfReportType, setPdfReportType] = useState<
    'attendance' | 'grades' | 'measurements' | 'incentives' | 'comprehensive' | 'student_individual' | 'student_attendance_uniform' | 'statistics'
  >('attendance');
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const [fontScale, setFontScale] = useState<'normal' | 'large' | 'xlarge'>(() => {
    try {
      const saved = localStorage.getItem('pe_font_size');
      if (saved === 'normal' || saved === 'large' || saved === 'xlarge') return saved;
    } catch {
      // ignore
    }
    return 'large';
  });
  const [envStatus, setEnvStatus] = useState<NotificationEnvStatus>(() =>
    getNotificationEnvironmentStatus()
  );

  useEffect(() => {
    const refreshStatus = () => setEnvStatus(getNotificationEnvironmentStatus());
    refreshStatus();
    const unsubAudio = subscribeAudioStatus(() => refreshStatus());
    window.addEventListener('focus', refreshStatus);
    return () => {
      unsubAudio();
      window.removeEventListener('focus', refreshStatus);
    };
  }, []);

  const handleChangeFontScale = (scale: 'normal' | 'large' | 'xlarge') => {
    setFontScale(scale);
    document.documentElement.dataset.fontSize = scale;
    try {
      localStorage.setItem('pe_font_size', scale);
    } catch {
      // ignore
    }
    showToast('تم تحديث حجم ووضوح الخط بنجاح', 'success');
  };

  const daysArabic = [
    { index: 0, name: 'الأحد' },
    { index: 1, name: 'الإثنين' },
    { index: 2, name: 'الثلاثاء' },
    { index: 3, name: 'الأربعاء' },
    { index: 4, name: 'الخميس' },
  ];

  const periods = [1, 2, 3, 4, 5, 6, 7];

  const periodTimesList: PeriodTimeConfig[] =
    settings.periodTimes && settings.periodTimes.length > 0
      ? settings.periodTimes
      : DEFAULT_PERIOD_TIMES;

  const notifSettings: NotificationSettings = {
    ...DEFAULT_NOTIFICATION_SETTINGS,
    ...(settings.notifications || {}),
  };

  const handleUpdatePeriodTime = (pNum: number, field: 'startTime' | 'endTime', val: string) => {
    const updated = periodTimesList.map((pt) =>
      pt.periodNumber === pNum ? { ...pt, [field]: val } : pt
    );
    updateSettings({ periodTimes: updated });
  };

  const handleUpdateNotifSettings = (updates: Partial<NotificationSettings>) => {
    const newNotif = { ...notifSettings, ...updates };
    updateSettings({ notifications: newNotif });
  };

  const handleTestBell = async () => {
    await unlockAudioAndSpeech();
    const res = await triggerFullPeriodAlert(
      '🔔 تجربة جرس الحصة والمنادي الآلي',
      `تنبيه تجريبي: حان الآن موعد حصة ${classes[0]?.name || 'الأول ثانوي - 1'}!`,
      'start',
      {
        enableSound: notifSettings.enableSound,
        enableTTS: notifSettings.enableTTS,
        enableBrowser: notifSettings.enableBrowserNotifications,
      }
    );
    setEnvStatus(getNotificationEnvironmentStatus());
    if (res.soundPlayed || res.browserNotified) {
      showToast('تم تشغيل نغمة الجرس وتفعيل الصوت بنجاح 🔔', 'success');
    } else {
      showToast('تم إظهار التنبيه التجريبي. تأكد من رفع صوت الجهاز وعدم تفعيل الصامت.', 'info');
    }
  };

  const handleRequestBrowserPermission = async () => {
    await unlockAudioAndSpeech();
    const perm = await requestBrowserNotificationPermission();
    setEnvStatus(getNotificationEnvironmentStatus());
    if (perm === 'granted') {
      showToast('تم تفعيل إشعارات الجهاز بنجاح! 📱', 'success');
      handleUpdateNotifSettings({ enableBrowserNotifications: true });
    } else if (perm === 'iframe-blocked') {
      showToast('المتصفح يمنع الإشعارات داخل نافذة المعاينة؛ افتح التطبيق في متصفح مستقل أو ثبّته.', 'warning');
    } else if (perm === 'unsupported') {
      showToast('على الآيفون: ثبّت التطبيق أولاً على الشاشة الرئيسية لتفعيل الإشعارات.', 'warning');
    } else {
      showToast('لم يتم منح إذن الإشعارات، يمكنك تفعيلها من إعدادات المتصفح أو استخدام تنبيهات التقويم (.ics).', 'warning');
    }
  };

  const handleExportICS = () => {
    const exportedCount = exportTimetableToICS(
      timetable,
      classes,
      periodTimesList,
      notifSettings.preClassMinutes || 5,
      settings.schoolName || 'حصتي الرياضية'
    );
    if (exportedCount === 0) {
      showToast('يرجى إضافة حصص إلى الجدول الأسبوعي أولاً لتصدير التنبيهات.', 'warning');
    } else {
      showToast(`تم تصدير منبهات ${exportedCount} حصة لتقويم الجوال بنجاح 📅`, 'success');
    }
  };

  const handleSaveGeneralSettings = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      schoolName: schoolNameInput.trim(),
      teacherName: teacherNameInput.trim(),
    });
  };

  const handleAddClassSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClassName.trim()) return;
    addClass(newClassName.trim());
    setNewClassName('');
  };

  const handleExportBackup = () => {
    exportAppStateToJSON({
      classes,
      students,
      dailyLogs,
      assessments,
      grades,
      measurementItems,
      measurementValues,
      timetable,
      settings,
    });
    showToast('تم تحميل نسخة الاحتياط بنجاح 💾', 'success');
  };

  const handleRestoreBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    importAppStateFromJSON(file, (data) => {
      restoreData(data);
    });
  };

  const handleExportExcelAll = () => {
    exportToExcel(classes, students, dailyLogs, assessments, grades, measurementItems, measurementValues);
    showToast('تم تصدير ملف Excel الشامل 📊', 'success');
  };

  const handleExportPDFReport = async () => {
    const targetClass = classes.find((c) => c.id === selectedPDFClassId) || classes[0];

    if (pdfReportType === 'student_attendance_uniform') {
      const targetStudent = students.find((s) => s.id === selectedPDFStudentId) || students.filter((s) => s.classId === targetClass?.id)[0];
      if (!targetStudent) {
        showToast('الرجاء اختيار طالب لتوليد التقرير', 'error');
        return;
      }
      setIsExportingPDF(true);
      showToast('جاري إعداد كشف تواريخ الغياب والزي الرياضي...', 'info');
      try {
        const studentClass = classes.find((c) => c.id === targetStudent.classId);
        await generateStudentAttendanceAndUniformPDFReport(
          targetStudent,
          studentClass,
          dailyLogs,
          settings
        );
        showToast('تم تحميل كشف الغياب والزي بالتواريخ بنجاح 🎽', 'success');
      } catch (err) {
        showToast('حدث خطأ أثناء تصدير كشف الغياب والزي للطالب', 'error');
      } finally {
        setIsExportingPDF(false);
      }
      return;
    }

    if (pdfReportType === 'student_individual') {
      const targetStudent = students.find((s) => s.id === selectedPDFStudentId) || students.filter((s) => s.classId === targetClass?.id)[0];
      if (!targetStudent) {
        showToast('الرجاء اختيار طالب لتوليد التقرير', 'error');
        return;
      }
      setIsExportingPDF(true);
      showToast('جاري إعداد التقرير الفردي الشامل للطالب...', 'info');
      try {
        const studentClass = classes.find((c) => c.id === targetStudent.classId);
        await generateStudentIndividualPDFReport(
          targetStudent,
          studentClass,
          dailyLogs,
          measurementItems,
          measurementValues,
          incentiveRecords,
          assessments,
          grades,
          settings
        );
        showToast('تم تحميل التقرير الفردي الشامل للطالب بنجاح 📄', 'success');
      } catch (err) {
        showToast('حدث خطأ أثناء تصدير ملف PDF للطالب', 'error');
      } finally {
        setIsExportingPDF(false);
      }
      return;
    }

    if (!targetClass) {
      showToast('الرجاء اختيار فصل لتوليد التقرير', 'error');
      return;
    }

    setIsExportingPDF(true);
    showToast('جاري إعداد تقرير PDF رسمي ورائع...', 'info');

    try {
      const classSts = students.filter((s) => s.classId === targetClass.id);

      if (pdfReportType === 'attendance') {
        await generateAttendancePDFReport(
          targetClass,
          classSts,
          dailyLogs,
          attendanceCheckItems,
          settings
        );
      } else if (pdfReportType === 'grades') {
        await generateGradesPDFReport(
          targetClass,
          classSts,
          assessments,
          grades,
          settings
        );
      } else if (pdfReportType === 'measurements') {
        await generateMeasurementsPDFReport(
          targetClass,
          classSts,
          measurementItems,
          measurementValues,
          settings
        );
      } else if (pdfReportType === 'incentives') {
        await generateIncentivesPDFReport(
          targetClass,
          classSts,
          incentiveRecords,
          settings
        );
      } else if (pdfReportType === 'comprehensive') {
        await generateComprehensivePDFReport(
          targetClass,
          classSts,
          dailyLogs,
          measurementItems,
          measurementValues,
          incentiveRecords,
          assessments,
          grades,
          settings
        );
      } else if (pdfReportType === 'statistics') {
        await generateStatisticsPDFReport(
          targetClass,
          students,
          dailyLogs,
          measurementItems,
          measurementValues,
          incentiveRecords,
          assessments,
          grades,
          settings
        );
      }

      showToast('تم تحميل التقرير بصيغة PDF بنجاح 📄', 'success');
    } catch (err) {
      showToast('حدث خطأ أثناء تصدير ملف PDF', 'error');
    } finally {
      setIsExportingPDF(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-4 font-sans space-y-6">
      {/* Cloud Account & Data Sync Card */}
      <div className="bg-gradient-to-br from-indigo-900 via-indigo-800 to-slate-900 rounded-2xl p-5 text-white shadow-lg space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-indigo-700/60 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 bg-indigo-500/30 rounded-xl text-indigo-200 border border-indigo-400/30">
              <CloudCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-sm font-black text-white flex items-center gap-2">
                <span>الحساب السحابي والمزامنة الدائمة</span>
                {user && (
                  <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 text-[10px] px-2 py-0.5 rounded-full font-bold">
                    متصل ومتزامن ☁️
                  </span>
                )}
              </h2>
              <p className="text-xs text-indigo-200 font-medium">
                {user
                  ? 'جميع بياناتك وفصولك وطلابك محفوظة سحابياً وتتزامن تلقائياً بحسابك.'
                  : 'سجّل دخولك لحفظ بياناتك في حسابك الخاص واستعادتها من أي جهاز ميكرو.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsAuthModalOpen(true)}
            className="bg-white hover:bg-indigo-50 text-indigo-950 px-4 py-2 rounded-xl text-xs font-black flex items-center gap-2 transition-all cursor-pointer shadow-md"
          >
            {user ? (
              <>
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>إدارة حسابي</span>
              </>
            ) : (
              <>
                <LogIn className="w-4 h-4 text-indigo-600" />
                <span>تسجيل الدخول / إنشاء حساب</span>
              </>
            )}
          </button>
        </div>

        {user && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
            <span className="text-indigo-200 font-bold truncate">
              البريد الإلكتروني: <strong className="text-white font-extrabold" dir="ltr">{user.email}</strong>
            </span>
            <button
              type="button"
              onClick={async () => {
                await logoutUser();
                showToast('تم تسجيل الخروج', 'info');
              }}
              className="text-rose-300 hover:text-rose-100 font-bold flex items-center gap-1 cursor-pointer underline text-[11px]"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>تسجيل الخروج</span>
            </button>
          </div>
        )}
      </div>

      {/* General School Settings */}
      <form onSubmit={handleSaveGeneralSettings} className="bg-white rounded-2xl p-5 border border-zinc-200/80 shadow-xs space-y-4">
        <h2 className="text-sm font-black text-zinc-900 border-b border-zinc-100 pb-2 flex items-center gap-2">
          <School className="w-4 h-4 text-emerald-600" />
          <span>بيانات المدرسة والمعلم</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-bold text-zinc-600 block mb-1">اسم المدرسة</label>
            <input
              type="text"
              value={schoolNameInput}
              onChange={(e) => setSchoolNameInput(e.target.value)}
              className="w-full bg-zinc-50 border border-zinc-200 text-xs font-extrabold rounded-xl px-3 py-2.5 outline-none focus:border-emerald-500"
              required
            />
          </div>

          <div>
            <label className="text-xs font-bold text-zinc-600 block mb-1">اسم معلم التربية البدنية</label>
            <input
              type="text"
              value={teacherNameInput}
              onChange={(e) => setTeacherNameInput(e.target.value)}
              className="w-full bg-zinc-50 border border-zinc-200 text-xs font-extrabold rounded-xl px-3 py-2.5 outline-none focus:border-emerald-500"
              required
            />
          </div>
        </div>

        <div className="pt-2 border-t border-zinc-100 space-y-2">
          <label className="text-xs font-bold text-zinc-700 flex items-center gap-1.5">
            <Type className="w-4 h-4 text-emerald-600" />
            <span>حجم ووضوح الخط في التطبيق</span>
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'normal', label: 'متوسط' },
                { id: 'large', label: 'كبير (واضح)' },
                { id: 'xlarge', label: 'كبير جداً' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleChangeFontScale(opt.id)}
                className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  fontScale === opt.id
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="submit"
          className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-black shadow-xs cursor-pointer flex items-center gap-1.5"
        >
          <Save className="w-4 h-4" />
          <span>حفظ التغييرات</span>
        </button>
      </form>

      {/* Class Management */}
      <div className="bg-white rounded-2xl p-5 border border-zinc-200/80 shadow-xs space-y-4">
        <h2 className="text-sm font-black text-zinc-900 border-b border-zinc-100 pb-2 flex items-center gap-2">
          <UserCheck className="w-4 h-4 text-emerald-600" />
          <span>إدارة الفصول الدراسية</span>
        </h2>

        <form onSubmit={handleAddClassSubmit} className="flex gap-2">
          <input
            type="text"
            placeholder="اسم الفصل الجديد (مثال: الثاني ثانوي - 2)"
            value={newClassName}
            onChange={(e) => setNewClassName(e.target.value)}
            className="flex-1 bg-zinc-50 border border-zinc-200 text-xs font-bold rounded-xl px-3 py-2 outline-none"
            required
          />
          <button
            type="submit"
            className="bg-emerald-600 text-white px-4 py-2 rounded-xl text-xs font-black shadow-xs cursor-pointer flex items-center gap-1"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة فصل</span>
          </button>
        </form>

        <div className="divide-y divide-zinc-100">
          {classes.map((cls) => {
            const stCount = students.filter((s) => s.classId === cls.id).length;
            return (
              <div key={cls.id} className="py-2 flex items-center justify-between text-xs font-extrabold">
                <div>
                  <span className="text-zinc-900">{cls.name}</span>
                  <span className="text-zinc-400 mr-2">({stCount} طالب)</span>
                </div>
                <button
                  type="button"
                  onClick={() => deleteClass(cls.id)}
                  className="p-1.5 text-zinc-400 hover:text-rose-600 rounded-lg hover:bg-zinc-100 transition-colors cursor-pointer"
                  title="حذف الفصل"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Class Alerts & School Bell Notification Settings */}
      <div className="bg-white rounded-2xl p-5 border border-zinc-200/80 shadow-xs space-y-5">
        <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
          <h2 className="text-sm font-black text-zinc-900 flex items-center gap-2">
            <Bell className="w-4 h-4 text-indigo-600" />
            <span>إعدادات تنبيهات وجرس الحصص الدراسية</span>
          </h2>
        </div>

        {/* Live Environment Diagnostic & Reliable Solutions */}
        <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/90 space-y-3.5">
          <div className="flex items-start gap-2.5">
            {envStatus.canBrowserNotify && envStatus.audioState === 'running' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1 text-xs text-slate-700 font-medium leading-relaxed">
              <p className="font-bold text-slate-900">
                {envStatus.isIframe
                  ? 'التطبيق مفتوح حالياً داخل إطار متصفح (معاينة)، لذلك تمنع المتصفحات إشعارات النظام التلقائية.'
                  : envStatus.isIOS && !envStatus.isStandalone
                  ? 'على متصفح الآيفون، يلزم تثبيت التطبيق على الشاشة الرئيسية لتفعيل إشعارات الجهاز.'
                  : envStatus.permission === 'denied'
                  ? 'إذن الإشعارات مرفوض في إعدادات المتصفح حالياً، لكن التنبيه الصوتي واللافتة الداخلية سيعملان.'
                  : envStatus.canBrowserNotify
                  ? 'إشعارات المتصفح مفعّلة وجاهزة لإرسال التنبيهات.'
                  : 'تحتاج التنبيهات إلى تفعيل إذن الإشعارات والصوت بضغطة زر واحدة.'}
              </p>
              <p className="text-slate-600">
                تظهر التنبيهات الآن تلقائياً كـ <strong>لافتة واضحة داخل التطبيق + جرس صوتي</strong> حتى عند تبديل التبويبات، ولضمان الرنين حتى والموبايل مغلق يمكنك تصدير الجدول لتقويم الجوال.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleTestBell}
              className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-xs cursor-pointer transition-colors"
            >
              <Volume2 className="w-4 h-4 shrink-0" />
              <span>تفعيل الصوت وتجربة الجرس 🔔</span>
            </button>

            <button
              type="button"
              onClick={handleRequestBrowserPermission}
              className="bg-white hover:bg-indigo-50 text-indigo-900 border border-indigo-200 px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-2xs cursor-pointer transition-colors"
            >
              <Smartphone className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>
                {envStatus.permission === 'granted'
                  ? 'إشعارات المتصفح مفعّلة ✓'
                  : 'تفعيل إشعارات المتصفح'}
              </span>
            </button>

            <PWAInstallButton variant="card" />

            <button
              type="button"
              onClick={handleExportICS}
              className="bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-2xs cursor-pointer transition-colors"
            >
              <CalendarPlus className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>تصدير منبهات الجدول لتقويم الجوال (.ics)</span>
            </button>
          </div>
        </div>

        {/* Notification Options Switches */}
        <div className="space-y-3">
          <h3 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
            <Bell className="w-3.5 h-3.5 text-indigo-600" />
            <span>خيارات التنبيه والجرس المفعلة</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-extrabold text-slate-800">
            <label className="flex items-center gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200/80 cursor-pointer hover:bg-slate-100">
              <input
                type="checkbox"
                checked={notifSettings.enableAlerts}
                onChange={(e) => handleUpdateNotifSettings({ enableAlerts: e.target.checked })}
                className="w-4 h-4 accent-indigo-600 rounded"
              />
              <span>تفعيل نظام التنبيهات العام</span>
            </label>

            <label className="flex items-center gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200/80 cursor-pointer hover:bg-slate-100">
              <input
                type="checkbox"
                checked={notifSettings.enablePreClassAlert}
                onChange={(e) => handleUpdateNotifSettings({ enablePreClassAlert: e.target.checked })}
                className="w-4 h-4 accent-indigo-600 rounded"
              />
              <span>تنبيه مسبق قبل بداية الحصة</span>
            </label>

            <label className="flex items-center gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200/80 cursor-pointer hover:bg-slate-100">
              <input
                type="checkbox"
                checked={notifSettings.enableClassStartBell}
                onChange={(e) => handleUpdateNotifSettings({ enableClassStartBell: e.target.checked })}
                className="w-4 h-4 accent-indigo-600 rounded"
              />
              <span>جرس بداية الحصة التلقائي</span>
            </label>

            <label className="flex items-center gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200/80 cursor-pointer hover:bg-slate-100">
              <input
                type="checkbox"
                checked={notifSettings.enablePreEndAlert}
                onChange={(e) => handleUpdateNotifSettings({ enablePreEndAlert: e.target.checked })}
                className="w-4 h-4 accent-indigo-600 rounded"
              />
              <span>تنبيه قبل نهاية الحصة بـ 5 دقائق</span>
            </label>

            <label className="flex items-center gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200/80 cursor-pointer hover:bg-slate-100">
              <input
                type="checkbox"
                checked={notifSettings.enableClassEndBell}
                onChange={(e) => handleUpdateNotifSettings({ enableClassEndBell: e.target.checked })}
                className="w-4 h-4 accent-indigo-600 rounded"
              />
              <span>جرس نهاية الحصة / الانصراف</span>
            </label>

            <label className="flex items-center gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200/80 cursor-pointer hover:bg-slate-100">
              <input
                type="checkbox"
                checked={notifSettings.enableSound}
                onChange={(e) => handleUpdateNotifSettings({ enableSound: e.target.checked })}
                className="w-4 h-4 accent-indigo-600 rounded"
              />
              <span>تشغيل نغمة الجرس الصوتي 🔊</span>
            </label>

            <label className="flex items-center gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200/80 cursor-pointer hover:bg-slate-100">
              <input
                type="checkbox"
                checked={notifSettings.enableTTS}
                onChange={(e) => handleUpdateNotifSettings({ enableTTS: e.target.checked })}
                className="w-4 h-4 accent-indigo-600 rounded"
              />
              <span>المنادي الصوتي الناطق باللغة العربية 📢</span>
            </label>

            <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200/80 flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-700">التنبيه المسبق قبل الحصة بـ:</span>
              <select
                value={notifSettings.preClassMinutes || 5}
                onChange={(e) => handleUpdateNotifSettings({ preClassMinutes: parseInt(e.target.value, 10) })}
                className="bg-white border border-slate-200 text-xs font-black rounded-lg px-2 py-1 outline-none"
              >
                <option value={1}>1 دقيقة</option>
                <option value={3}>3 دقائق</option>
                <option value={5}>5 دقائق</option>
                <option value={10}>10 دقائق</option>
              </select>
            </div>
          </div>
        </div>

        {/* Period Times Configuration Table */}
        <div className="space-y-3 pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-indigo-600" />
              <span>ضبط مواعيد بداية ونهاية الحصص الدراسية</span>
            </h3>
            <span className="text-[11px] text-slate-400 font-bold">تحديد التوقيت بالساعة والدقيقة</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {periodTimesList.map((pt) => (
              <div
                key={pt.periodNumber}
                className="bg-slate-50/90 p-3 rounded-xl border border-slate-200/80 space-y-2"
              >
                <div className="flex items-center justify-between border-b border-slate-200/60 pb-1.5">
                  <span className="text-xs font-black text-indigo-900">الحصة {pt.periodNumber}</span>
                  <span className="text-[10px] font-bold text-slate-400">
                    {pt.startTime} - {pt.endTime}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 block mb-0.5">البداية</label>
                    <input
                      type="time"
                      value={pt.startTime}
                      onChange={(e) => handleUpdatePeriodTime(pt.periodNumber, 'startTime', e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1 text-slate-900 font-bold outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-500 block mb-0.5">النهاية</label>
                    <input
                      type="time"
                      value={pt.endTime}
                      onChange={(e) => handleUpdatePeriodTime(pt.periodNumber, 'endTime', e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1 text-slate-900 font-bold outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Weekly Timetable Setup */}
      <div className="bg-white rounded-2xl p-5 border border-zinc-200/80 shadow-xs space-y-4 overflow-x-auto">
        <div className="border-b border-zinc-100 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-emerald-600" />
            <h2 className="text-sm font-black text-zinc-900">جدول الحصص الأسبوعي</h2>
            <span className="text-[11px] text-zinc-400 font-bold">
              ({timetable.length} حصة مسجلة)
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setIsScheduleManagerOpen(true)}
              className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black rounded-xl shadow-xs flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
            >
              <Calendar className="w-4 h-4" />
              <span>مساعد بناء وتعديل الجدول التفاعلي ⚡</span>
            </button>

            <button
              type="button"
              onClick={() => setIsImportTimetableModalOpen(true)}
              className="px-3.5 py-1.5 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-700 hover:to-teal-800 text-white text-xs font-black rounded-xl shadow-xs flex items-center gap-2 transition-all active:scale-95 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>من صورة (ذكاء اصطناعي 📸)</span>
            </button>

            {timetable.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('هل أنت متأكد من رغبتك في إفراغ جدول الحصص بالكامل؟')) {
                    clearTimetable();
                  }
                }}
                className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1"
                title="إفراغ الجدول"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>إفراغ</span>
              </button>
            )}
          </div>
        </div>

        <table className="w-full text-right text-xs font-bold border-collapse min-w-[500px]">
          <thead>
            <tr className="bg-zinc-50 text-zinc-600 border-b border-zinc-200">
              <th className="p-2 border-r border-zinc-200 w-24">اليوم</th>
              {periods.map((p) => (
                <th key={p} className="p-2 text-center border-r border-zinc-200 min-w-[80px]">
                  الحصة {p}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {daysArabic.map((day) => (
              <tr key={day.index} className="hover:bg-zinc-50/60">
                <td className="p-2 font-black text-zinc-900 border-r border-zinc-200 bg-zinc-50/80">
                  {day.name}
                </td>
                {periods.map((p) => {
                  const entry = timetable.find((t) => t.dayOfWeek === day.index && t.periodNumber === p);
                  const selectedVal = entry ? entry.classId : '';

                  return (
                    <td key={p} className="p-1 border-r border-zinc-100 text-center">
                      <select
                        value={selectedVal}
                        onChange={(e) => updateTimetableEntry(day.index, p, e.target.value)}
                        className="w-full bg-transparent text-[11px] font-bold text-zinc-800 rounded p-1 outline-none focus:bg-emerald-50"
                      >
                        <option value="">- فارغ -</option>
                        {classes.map((cls) => (
                          <option key={cls.id} value={cls.id}>
                            {cls.name}
                          </option>
                        ))}
                      </select>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Reports & Backup Export / Import */}
      <div className="bg-white rounded-2xl p-5 border border-zinc-200/80 shadow-xs space-y-5">
        <h2 className="text-sm font-black text-zinc-900 border-b border-zinc-100 pb-2 flex items-center gap-2">
          <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
          <span>مركز التقارير والنسخ الاحتياطي</span>
        </h2>

        {/* PDF Reports Studio */}
        <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2 text-emerald-950 font-black text-xs">
            <FileText className="w-4 h-4 text-emerald-700" />
            <span>طباعة وتصدير التقارير الرسمية (PDF)</span>
          </div>
          <p className="text-[11px] font-bold text-emerald-800 leading-relaxed">
            اختر الفصل ونوع التقرير المطلوب لتوليد ملف PDF عالي الجودة جاهز للطباعة أو المشاركة الرسمية:
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="text-[10px] font-black text-emerald-900 block mb-1">اختر الفصل الدراسي</label>
              <select
                value={selectedPDFClassId}
                onChange={(e) => {
                  setSelectedPDFClassId(e.target.value);
                  const firstSt = students.find((s) => s.classId === e.target.value);
                  if (firstSt) setSelectedPDFStudentId(firstSt.id);
                }}
                className="w-full bg-white border border-emerald-200 text-xs font-bold text-zinc-900 rounded-xl px-3 py-2 outline-none focus:border-emerald-500"
              >
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[10px] font-black text-emerald-900 block mb-1">نوع التقرير</label>
              <select
                value={pdfReportType}
                onChange={(e) => {
                  const val = e.target.value as any;
                  setPdfReportType(val);
                  if ((val === 'student_individual' || val === 'student_attendance_uniform') && !selectedPDFStudentId) {
                    const firstSt = students.find((s) => s.classId === selectedPDFClassId) || students[0];
                    if (firstSt) setSelectedPDFStudentId(firstSt.id);
                  }
                }}
                className="w-full bg-white border border-emerald-200 text-xs font-bold text-zinc-900 rounded-xl px-3 py-2 outline-none focus:border-emerald-500"
              >
                <option value="attendance">📋 تقرير الحضور والغياب والزي الرياضي (للفصل)</option>
                <option value="grades">📝 تقرير كشف الدرجات واختبارات التقييم (للفصل)</option>
                <option value="measurements">🏃‍♂️ تقرير القياسات وعناصر اللياقة البدنية (للفصل)</option>
                <option value="incentives">⭐️ تقرير بنك التحفيز والسلوك والمخالفات (للفصل)</option>
                <option value="statistics">📈 تقرير الإحصائيات والتحليلات العامة (للفصل)</option>
                <option value="comprehensive">📊 التقرير الشامل والموحد للمادة (للفصل)</option>
                <option value="student_attendance_uniform">🎽 كشف تواريخ الغياب ومخالفات الزي الرياضي (لطالب محدد بالتاريخ)</option>
                <option value="student_individual">👤 تقرير الأداء الفردي الشامل (لطالب محدد)</option>
              </select>
            </div>
          </div>

          {(pdfReportType === 'student_individual' || pdfReportType === 'student_attendance_uniform') && (
            <div className="pt-1">
              <label className="text-[10px] font-black text-emerald-900 block mb-1">اختر الطالب المطلوب</label>
              <select
                value={selectedPDFStudentId}
                onChange={(e) => setSelectedPDFStudentId(e.target.value)}
                className="w-full bg-white border border-emerald-200 text-xs font-bold text-zinc-900 rounded-xl px-3 py-2 outline-none focus:border-emerald-500"
              >
                {students
                  .filter((s) => s.classId === selectedPDFClassId)
                  .map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name}
                    </option>
                  ))}
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={handleExportPDFReport}
            disabled={isExportingPDF || classes.length === 0}
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:opacity-50 transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>{isExportingPDF ? 'جاري إنشاء ملف PDF المنسق...' : 'تحميل وتصدير تقرير PDF المنسق 📄'}</span>
          </button>
        </div>

        {/* Other Exports & Backups */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-zinc-100">
          <button
            type="button"
            onClick={() => setIsImportModalOpen(true)}
            className="p-3 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-black flex items-center gap-2 cursor-pointer transition-colors shadow-2xs"
          >
            <Users className="w-5 h-5" />
            <span>استيراد قائمة الطلاب (Excel / CSV)</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcelAll}
            className="p-3 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl text-emerald-900 text-xs font-black flex items-center gap-2 cursor-pointer transition-colors"
          >
            <FileSpreadsheet className="w-5 h-5 text-emerald-700" />
            <span>تصدير تقرير Excel الشامل</span>
          </button>

          <button
            type="button"
            onClick={handleExportBackup}
            className="p-3 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl text-sky-900 text-xs font-black flex items-center gap-2 cursor-pointer transition-colors"
          >
            <Download className="w-5 h-5 text-sky-700" />
            <span>تنزيل نسخة احتياطية (JSON)</span>
          </button>

          <label className="p-3 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-xl text-purple-900 text-xs font-black flex items-center gap-2 cursor-pointer transition-colors">
            <Upload className="w-5 h-5 text-purple-700" />
            <span>استعادة نسخة احتياطية</span>
            <input
              type="file"
              accept=".json"
              onChange={handleRestoreBackup}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {/* Import Students Modal */}
      <ImportStudentsModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        defaultClassId={selectedPDFClassId || classes[0]?.id}
      />

      {/* Schedule Manager Modal */}
      <ScheduleManagerModal
        isOpen={isScheduleManagerOpen}
        onClose={() => setIsScheduleManagerOpen(false)}
        onOpenImageImport={() => setIsImportTimetableModalOpen(true)}
      />

      {/* Import Timetable AI Modal */}
      <ImportTimetableModal
        isOpen={isImportTimetableModalOpen}
        onClose={() => setIsImportTimetableModalOpen(false)}
      />
    </div>
  );
};
