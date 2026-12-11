import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { AttendanceStatus } from '../types';
import {
  Search,
  CheckCheck,
  RotateCcw,
  Plus,
  Trash2,
  ListChecks,
  FileText,
  StickyNote,
  X,
  Sparkles,
  Save,
  Shirt,
  UserCheck,
} from 'lucide-react';
import { generateAttendancePDFReport } from '../utils/pdfExport';
import { QuickCardMode } from './QuickCardMode';
import { cleanImportedString } from '../utils/fileImportExport';

export const AttendanceView: React.FC = () => {
  const {
    classes,
    students,
    selectedClassId,
    setSelectedClassId,
    selectedDate,
    setSelectedDate,
    attendanceCheckItems,
    addAttendanceCheckItem,
    deleteAttendanceCheckItem,
    toggleStudentCheckItem,
    setStudentAttendance,
    setStudentUniform,
    markAllUniform,
    setStudentDailyLogNote,
    markAllPresent,
    clearAttendance,
    getStudentRecordForDate,
    dailyLogs,
    settings,
    showToast,
    triggerHaptic,
    setSelectedStudentId,
    forceSaveAll,
    saveStatus,
  } = useApp();

  const [activeMode, setActiveMode] = useState<'attendance' | 'uniform'>('attendance');
  const [searchQuery, setSearchQuery] = useState('');
  const [showManageModal, setShowManageModal] = useState(false);
  const [newItemName, setNewItemName] = useState('');
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const [editingNoteStudentId, setEditingNoteStudentId] = useState<string | null>(null);
  const [tempNoteText, setTempNoteText] = useState('');
  const [isCardModeOpen, setIsCardModeOpen] = useState(false);

  const activeClass = classes.find((c) => c.id === selectedClassId) || classes[0];

  const handleExportAttendancePDF = async () => {
    if (!activeClass) return;
    setIsExportingPDF(true);
    showToast('جاري إنشاء تقرير الحضور والزي PDF...', 'info');
    try {
      const classSts = students.filter((s) => s.classId === activeClass.id);
      await generateAttendancePDFReport(
        activeClass,
        classSts,
        dailyLogs,
        attendanceCheckItems,
        settings
      );
      showToast('تم تحميل تقرير الحضور والزي PDF بنجاح 📄', 'success');
    } catch {
      showToast('حدث خطأ أثناء إنشاء الملف', 'error');
    } finally {
      setIsExportingPDF(false);
    }
  };

  const allClassStudents = students.filter((s) => s.classId === selectedClassId);
  const classStudents = allClassStudents.filter((s) =>
    s.name.toLowerCase().includes(searchQuery.toLowerCase().trim())
  );

  const totalClassStudents = allClassStudents.length;

  // Attendance Status Tally (Strictly Attendance)
  let presentCount = 0;
  let absentCount = 0;
  let lateCount = 0;
  let excusedCount = 0;
  let activityCount = 0;

  // Uniform Tally (Strictly Uniform, excluding absent/excused/activity)
  let uniformYesCount = 0;
  let uniformNoCount = 0;
  let uniformSkippedCount = 0;

  allClassStudents.forEach((st) => {
    const rec = getStudentRecordForDate(st.id, selectedDate);
    if (rec) {
      if (rec.attendance === 'present') presentCount++;
      else if (rec.attendance === 'absent') absentCount++;
      else if (rec.attendance === 'late') lateCount++;
      else if (rec.attendance === 'excused') excusedCount++;
      else if (rec.attendance === 'activity') activityCount++;

      const isNotInClass =
        rec.attendance === 'absent' ||
        rec.attendance === 'excused' ||
        rec.attendance === 'activity';

      if (isNotInClass) {
        uniformSkippedCount++;
      } else if (rec.uniform === false) {
        uniformNoCount++;
      } else if (rec.uniform === true) {
        uniformYesCount++;
      }
    }
  });

  const eligibleForUniform = Math.max(0, totalClassStudents - uniformSkippedCount);
  const uniformComplianceRate =
    eligibleForUniform > 0
      ? Math.round(((eligibleForUniform - uniformNoCount) / eligibleForUniform) * 100)
      : 100;

  const setStatus = (studentId: string, status: AttendanceStatus) => {
    triggerHaptic(20);
    setStudentAttendance(studentId, selectedClassId, selectedDate, status);
  };

  const handleOpenNoteModal = (studentId: string, currentNote?: string) => {
    triggerHaptic(15);
    setEditingNoteStudentId(studentId);
    setTempNoteText(currentNote || '');
  };

  const handleSaveNote = (studentId: string, noteText: string) => {
    triggerHaptic(20);
    setStudentDailyLogNote(studentId, selectedClassId, selectedDate, noteText.trim());
    setEditingNoteStudentId(null);
    if (noteText.trim()) {
      showToast('تم حفظ الملاحظة بنجاح 📝', 'success');
    }
  };

  const handleQuickPresetNote = (studentId: string, preset: string) => {
    setTempNoteText(preset);
    handleSaveNote(studentId, preset);
  };

  const handleAddNewItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim()) return;
    triggerHaptic(30);
    addAttendanceCheckItem(newItemName.trim());
    setNewItemName('');
  };

  const handleDeleteItem = (id: string) => {
    triggerHaptic(30);
    deleteAttendanceCheckItem(id);
  };

  const NOTE_PRESETS =
    activeMode === 'uniform'
      ? [
          { label: 'نسي الزي الرياضي 🎽', text: 'نسي إحضار الزي الرياضي' },
          { label: 'بدون حذاء رياضي 👟', text: 'لا يرتدي حذاءً رياضياً مناسباً' },
          { label: 'عذر طبي عن الزي 🩹', text: 'لديه عذر طبي عن الزي الرياضي' },
          { label: 'لباس غير مكتمل', text: 'لباس رياضي غير مكتمل' },
        ]
      : [
          { label: 'غياب بعذر 📄', text: 'غياب بعذر طبي / رسمي' },
          { label: 'رحلة / نشاط 🚌', text: 'مشارك في نشاط / رحلة مدرسية' },
          { label: 'مستأذن 🚪', text: 'مستأذن من الإدارة' },
          { label: 'إصابة 🩹', text: 'مصاب / معفى من الحصة' },
          { label: 'تأخر بالحافلة 🚌', text: 'تأخر بسبب الحافلة المدرسية' },
        ];

  const extraCheckItems = attendanceCheckItems.filter((item) => item.id !== 'uniform');

  return (
    <div className="space-y-4 font-sans pb-6">
      {/* Quick Card Mode Overlay if active */}
      {isCardModeOpen && (
        <QuickCardMode
          mode={activeMode}
          onClose={() => setIsCardModeOpen(false)}
        />
      )}

      {/* Main Container if Card Mode is closed */}
      {!isCardModeOpen && (
        <>
          {/* Streamlined Top Control Panel */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs text-right space-y-3.5">
            {/* Row 1: Class & Date Selection */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs font-black text-slate-700 block mb-1">الفصل الدراسي</label>
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200/90 text-slate-900 font-black text-xs sm:text-sm rounded-xl px-3 py-2.5 outline-none focus:border-indigo-500 cursor-pointer shadow-2xs"
                >
                  {classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name} ({students.filter((s) => s.classId === cls.id).length} طالب)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-black text-slate-700 block mb-1">التاريخ</label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200/90 text-slate-900 font-black text-xs sm:text-sm rounded-xl px-3 py-2 outline-none focus:border-indigo-500 cursor-pointer shadow-2xs"
                />
              </div>
            </div>

            {/* Row 2: Clean Segmented Switcher — Separate Attendance from Uniform */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-2xl border border-slate-200/80">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(20);
                  setActiveMode('attendance');
                  setEditingNoteStudentId(null);
                }}
                className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
                  activeMode === 'attendance'
                    ? 'bg-white text-emerald-800 shadow-xs ring-1 ring-emerald-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UserCheck className={`w-4 h-4 ${activeMode === 'attendance' ? 'text-emerald-600' : 'text-slate-400'}`} />
                <span>الحضور والغياب</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic(20);
                  setActiveMode('uniform');
                  setEditingNoteStudentId(null);
                }}
                className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
                  activeMode === 'uniform'
                    ? 'bg-white text-purple-800 shadow-xs ring-1 ring-purple-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Shirt className={`w-4 h-4 ${activeMode === 'uniform' ? 'text-purple-600' : 'text-slate-400'}`} />
                <span>اللباس والزي الرياضي</span>
              </button>
            </div>

            {/* Row 3: Master Actions (Dedicated to Active Mode) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              {activeMode === 'attendance' ? (
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(40);
                      markAllPresent(selectedClassId, selectedDate);
                    }}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 cursor-pointer whitespace-nowrap shadow-xs active:scale-95 transition-all"
                    title="تسجيل جميع طلاب الفصل حاضرين بلمسة واحدة"
                  >
                    <CheckCheck className="w-4 h-4" />
                    <span>حاضر للكل</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(30);
                      setIsCardModeOpen(true);
                    }}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200/90 px-3.5 py-2.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer whitespace-nowrap active:scale-95 transition-all"
                    title="تحضير الطلاب واحداً تلو الآخر عبر بطاقات سهلة"
                  >
                    <Sparkles className="w-4 h-4 text-emerald-600" />
                    <span>بطاقات التحضير 📱</span>
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(40);
                      markAllUniform(selectedClassId, selectedDate, true);
                    }}
                    className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 cursor-pointer whitespace-nowrap shadow-xs active:scale-95 transition-all"
                    title="تسجيل جميع طلاب الفصل بالزي الرياضي"
                  >
                    <Shirt className="w-4 h-4" />
                    <span>الكل بالزي الرياضي ✓</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(30);
                      setIsCardModeOpen(true);
                    }}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200/90 px-3.5 py-2.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer whitespace-nowrap active:scale-95 transition-all"
                    title="فحص لباس الطلاب واحداً تلو الآخر عبر بطاقات"
                  >
                    <Sparkles className="w-4 h-4 text-purple-600" />
                    <span>بطاقات اللباس 📱</span>
                  </button>
                </div>
              )}

              {/* Utility Tools */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={forceSaveAll}
                  className={`px-3 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer border ${
                    saveStatus === 'saving'
                      ? 'bg-amber-50 text-amber-900 border-amber-300'
                      : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-950 border-emerald-300'
                  }`}
                  title="حفظ فوري للبيانات"
                >
                  <Save className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{saveStatus === 'saving' ? 'جاري...' : 'حفظ 💾'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportAttendancePDF}
                  disabled={isExportingPDF}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200/80 px-3 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                  title="تصدير كشف الحضور والزي كملف PDF"
                >
                  <FileText className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{isExportingPDF ? 'جاري...' : 'كشف PDF'}</span>
                </button>

                {activeMode === 'uniform' && (
                  <button
                    type="button"
                    onClick={() => setShowManageModal(true)}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200/80 px-2.5 py-2 rounded-xl text-xs font-black flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    title="إدارة بنود اللباس والمتابعة الإضافية"
                  >
                    <ListChecks className="w-3.5 h-3.5 text-indigo-600" />
                    <span>بنود إضافية</span>
                  </button>
                )}

                {activeMode === 'attendance' && (
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('هل تريد مسح سجل هذا الفصل لهذا اليوم وإعادة الضبط؟')) {
                        clearAttendance(selectedClassId, selectedDate);
                      }
                    }}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-600 p-2 rounded-xl text-xs font-bold cursor-pointer"
                    title="إعادة ضبط سجل اليوم"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Row 4: Fast Search Input */}
            <div className="relative pt-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-3.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث سريع باسم الطالب..."
                className="w-full pl-3 pr-8 py-2 bg-slate-50 border border-slate-200 text-xs font-bold rounded-xl outline-none focus:border-indigo-500"
              />
            </div>

            {/* Mode-Specific Stats & Progress Bar */}
            {activeMode === 'attendance' ? (
              <div className="pt-2.5 border-t border-slate-100 space-y-2">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-black text-slate-700">
                    <span>نسبة الحضور اليومي:</span>
                    <span className="text-emerald-700 font-extrabold tabular-nums">
                      {totalClassStudents > 0
                        ? Math.round((presentCount / totalClassStudents) * 100)
                        : 0}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200/60">
                    <div
                      className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                      style={{
                        width: `${
                          totalClassStudents > 0
                            ? Math.min(100, Math.round((presentCount / totalClassStudents) * 100))
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-black">
                  <span className="text-slate-700 font-extrabold tabular-nums">
                    العدد الكلي: {totalClassStudents} طالب
                  </span>
                  <div className="flex items-center gap-3 flex-wrap text-xs font-bold tabular-nums">
                    <span className="text-emerald-700">حاضر: {presentCount}</span>
                    <span className="text-slate-300">·</span>
                    <span className="text-rose-700">غائب: {absentCount}</span>
                    {lateCount > 0 && (
                      <>
                        <span className="text-slate-300">·</span>
                        <span className="text-amber-700">متأخر: {lateCount}</span>
                      </>
                    )}
                    {excusedCount > 0 && (
                      <>
                        <span className="text-slate-300">·</span>
                        <span className="text-purple-700">بعذر: {excusedCount}</span>
                      </>
                    )}
                    {activityCount > 0 && (
                      <>
                        <span className="text-slate-300">·</span>
                        <span className="text-sky-700">نشاط: {activityCount}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="pt-2.5 border-t border-slate-100 space-y-2">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-black text-slate-700">
                    <span>نسبة الالتزام باللباس الرياضي:</span>
                    <span className="text-purple-700 font-extrabold tabular-nums">
                      {uniformComplianceRate}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200/60">
                    <div
                      className="h-full bg-purple-600 rounded-full transition-all duration-300"
                      style={{ width: `${Math.min(100, uniformComplianceRate)}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-black">
                  <span className="text-slate-700 font-extrabold tabular-nums">
                    المشمولين بالفحص: {eligibleForUniform} طالب
                  </span>
                  <div className="flex items-center gap-3 flex-wrap text-xs font-bold tabular-nums">
                    <span className="text-emerald-700">بالزي: {uniformYesCount}</span>
                    <span className="text-slate-300">·</span>
                    <span className="text-purple-700">بدون زي: {uniformNoCount}</span>
                    {uniformSkippedCount > 0 && (
                      <>
                        <span className="text-slate-300">·</span>
                        <span className="text-slate-500">غائب/بعذر: {uniformSkippedCount}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Student Rows List */}
          <div className="bg-white rounded-2xl border border-slate-200/90 divide-y divide-slate-100 shadow-2xs">
            {classStudents.length === 0 ? (
              <div className="p-8 text-center text-slate-400 font-bold text-xs space-y-2">
                <p>لا يوجد طلاب في هذا الفصل أو لم يتم مطابقة البحث</p>
              </div>
            ) : (
              classStudents.map((student, idx) => {
                const log = getStudentRecordForDate(student.id, selectedDate);
                const status = log?.attendance || null;
                const isNotInClass =
                  status === 'absent' || status === 'excused' || status === 'activity';
                const uniformState = log?.uniform; // true | false | undefined
                const studentNote = log?.notes || '';
                const isNoteOpen = editingNoteStudentId === student.id;

                return (
                  <div
                    key={student.id}
                    className={`p-3 sm:p-3.5 space-y-2.5 transition-colors ${
                      activeMode === 'attendance'
                        ? status === 'absent'
                          ? 'bg-rose-50/40'
                          : status === 'present'
                          ? 'bg-emerald-50/25 hover:bg-emerald-50/40'
                          : 'bg-white hover:bg-slate-50/60'
                        : isNotInClass
                        ? 'bg-slate-50/80 opacity-80'
                        : uniformState === false
                        ? 'bg-purple-50/40'
                        : uniformState === true
                        ? 'bg-emerald-50/25 hover:bg-emerald-50/40'
                        : 'bg-white hover:bg-slate-50/60'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      {/* Name, Health Info & Note Indicator */}
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <div className="flex items-center gap-2 min-w-0 flex-wrap">
                          <span className="text-xs font-black text-slate-400 w-5 text-center shrink-0 tabular-nums">
                            {idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedStudentId(student.id)}
                            className="text-xs sm:text-sm font-black text-slate-900 hover:text-indigo-700 text-right truncate cursor-pointer"
                          >
                            {student.name}
                          </button>

                          {cleanImportedString(student.medicalNotes) && (
                            <span
                              className="text-[11px] font-bold text-amber-800 shrink-0 cursor-help"
                              title={cleanImportedString(student.medicalNotes)}
                            >
                              · ⚠️ صحي
                            </span>
                          )}

                          {/* In Uniform Tab, quietly show if student is absent today */}
                          {activeMode === 'uniform' && isNotInClass && (
                            <span className="text-[11px] font-bold text-rose-600 shrink-0">
                              · {status === 'absent' ? 'غائب اليوم' : status === 'excused' ? 'بعذر' : 'نشاط'}
                            </span>
                          )}

                          {cleanImportedString(studentNote) && !isNoteOpen && (
                            <button
                              type="button"
                              onClick={() => handleOpenNoteModal(student.id, studentNote)}
                              className="text-purple-700 hover:text-purple-900 text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                              title="تعديل الملاحظة"
                            >
                              <StickyNote className="w-3 h-3 text-purple-600" />
                              <span className="max-w-[90px] sm:max-w-[140px] truncate">
                                {cleanImportedString(studentNote)}
                              </span>
                            </button>
                          )}
                        </div>

                        {/* Mobile Note button */}
                        <button
                          type="button"
                          onClick={() => {
                            if (isNoteOpen) {
                              setEditingNoteStudentId(null);
                            } else {
                              handleOpenNoteModal(student.id, studentNote);
                            }
                          }}
                          className={`sm:hidden p-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer shrink-0 ${
                            studentNote
                              ? 'bg-purple-100 text-purple-900 border-purple-300'
                              : 'bg-slate-100 text-slate-500 border-slate-200'
                          }`}
                          title="إضافة ملاحظة"
                        >
                          <StickyNote className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Mode-Specific Controls */}
                      <div className="flex items-center gap-2 w-full sm:w-auto justify-start sm:justify-end">
                        {/* Desktop Note button */}
                        <button
                          type="button"
                          onClick={() => {
                            if (isNoteOpen) {
                              setEditingNoteStudentId(null);
                            } else {
                              handleOpenNoteModal(student.id, studentNote);
                            }
                          }}
                          className={`hidden sm:flex p-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer shrink-0 ${
                            studentNote
                              ? 'bg-purple-100 text-purple-900 border-purple-300'
                              : 'bg-slate-50 hover:bg-slate-100 text-slate-500 border-slate-200'
                          }`}
                          title="إضافة/تعديل ملاحظة"
                        >
                          <StickyNote className="w-4 h-4" />
                        </button>

                        {activeMode === 'attendance' ? (
                          /* STRICTLY ATTENDANCE & ABSENCE BUTTONS */
                          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-2xl border border-slate-200 w-full sm:w-auto overflow-x-auto scrollbar-none shrink-0">
                            <button
                              type="button"
                              onClick={() => setStatus(student.id, 'present')}
                              className={`flex-1 sm:flex-initial min-w-[76px] sm:min-w-[88px] px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer active:scale-95 flex items-center justify-center gap-1.5 shrink-0 ${
                                status === 'present'
                                  ? 'bg-emerald-600 text-white shadow-md ring-2 ring-emerald-500'
                                  : 'bg-white text-emerald-800 border-2 border-emerald-300 hover:bg-emerald-50'
                              }`}
                            >
                              <span className="text-base sm:text-lg">✓</span>
                              <span>حاضر</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setStatus(student.id, 'absent')}
                              className={`flex-1 sm:flex-initial min-w-[76px] sm:min-w-[88px] px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer active:scale-95 flex items-center justify-center gap-1.5 shrink-0 ${
                                status === 'absent'
                                  ? 'bg-rose-600 text-white shadow-md ring-2 ring-rose-500'
                                  : 'bg-white text-rose-800 border-2 border-rose-300 hover:bg-rose-50'
                              }`}
                            >
                              <span className="text-base sm:text-lg">✕</span>
                              <span>غائب</span>
                            </button>

                            <div className="w-px h-7 bg-slate-300 mx-0.5 shrink-0" />

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => setStatus(student.id, 'late')}
                                className={`px-2.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap flex items-center gap-1 shrink-0 ${
                                  status === 'late'
                                    ? 'bg-amber-500 text-white shadow-sm ring-2 ring-amber-400'
                                    : 'bg-white text-amber-900 border border-amber-200 hover:bg-amber-50'
                                }`}
                                title="متأخر"
                              >
                                <span>⏱️</span>
                                <span>متأخر</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setStatus(student.id, 'excused')}
                                className={`px-2.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap flex items-center gap-1 shrink-0 ${
                                  status === 'excused'
                                    ? 'bg-purple-600 text-white shadow-sm ring-2 ring-purple-400'
                                    : 'bg-white text-purple-900 border border-purple-200 hover:bg-purple-50'
                                }`}
                                title="غياب بعذر"
                              >
                                <span>📄</span>
                                <span>بعذر</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setStatus(student.id, 'activity')}
                                className={`px-2.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap flex items-center gap-1 shrink-0 ${
                                  status === 'activity'
                                    ? 'bg-sky-600 text-white shadow-sm ring-2 ring-sky-400'
                                    : 'bg-white text-sky-900 border border-sky-200 hover:bg-sky-50'
                                }`}
                                title="نشاط / رحلة"
                              >
                                <span>🚌</span>
                                <span>نشاط</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          /* STRICTLY UNIFORM & GEAR CONTROLS */
                          <div className="flex items-center gap-1.5 flex-wrap w-full sm:w-auto">
                            {isNotInClass ? (
                              <span className="text-xs font-bold text-slate-400 px-3 py-2 bg-slate-100 rounded-xl w-full sm:w-auto text-center">
                                غير متواجد بالحصة
                              </span>
                            ) : (
                              <>
                                <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-2xl border border-slate-200 flex-1 sm:flex-initial">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      triggerHaptic(20);
                                      setStudentUniform(student.id, selectedClassId, selectedDate, true);
                                    }}
                                    className={`flex-1 sm:flex-initial min-w-[100px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer active:scale-95 flex items-center justify-center gap-1.5 whitespace-nowrap ${
                                      uniformState === true
                                        ? 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-500'
                                        : 'bg-white text-emerald-800 border border-emerald-300 hover:bg-emerald-50'
                                    }`}
                                  >
                                    <span>✓</span>
                                    <span>بالزي الرياضي</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      triggerHaptic(25);
                                      setStudentUniform(student.id, selectedClassId, selectedDate, false);
                                    }}
                                    className={`flex-1 sm:flex-initial min-w-[92px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer active:scale-95 flex items-center justify-center gap-1.5 whitespace-nowrap ${
                                      uniformState === false
                                        ? 'bg-purple-600 text-white shadow-sm ring-2 ring-purple-500'
                                        : 'bg-white text-purple-900 border border-purple-200 hover:bg-purple-50'
                                    }`}
                                  >
                                    <span>✕</span>
                                    <span>بدون زي</span>
                                  </button>
                                </div>

                                {/* Extra Custom Uniform/Gear Items */}
                                {extraCheckItems.map((item) => {
                                  const isChecked = log?.customChecks?.[item.id] === true;
                                  return (
                                    <button
                                      key={item.id}
                                      type="button"
                                      onClick={() => {
                                        triggerHaptic(20);
                                        toggleStudentCheckItem(
                                          student.id,
                                          selectedClassId,
                                          selectedDate,
                                          item.id
                                        );
                                      }}
                                      className={`px-2.5 py-2 rounded-xl text-xs font-black border transition-all cursor-pointer select-none flex items-center gap-1 active:scale-95 whitespace-nowrap ${
                                        isChecked
                                          ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                                          : 'bg-slate-50 hover:bg-slate-100 text-slate-500 border-slate-200'
                                      }`}
                                      title={`تبديل ${item.name}`}
                                    >
                                      <span>{isChecked ? '☑' : '☐'}</span>
                                      <span>{item.name}</span>
                                    </button>
                                  );
                                })}
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Inline Note Box Editor */}
                    {isNoteOpen && (
                      <div className="bg-slate-50 border border-indigo-200/80 rounded-2xl p-3 text-right space-y-2.5 animate-in fade-in duration-150">
                        <div className="flex items-center justify-between text-xs font-black text-slate-700">
                          <span>إضافة ملاحظة للطالب: {student.name}</span>
                          <button
                            type="button"
                            onClick={() => setEditingNoteStudentId(null)}
                            className="text-slate-400 hover:text-slate-600 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-bold text-slate-400">خيارات سريعة:</span>
                          {NOTE_PRESETS.map((p) => (
                            <button
                              key={p.text}
                              type="button"
                              onClick={() => handleQuickPresetNote(student.id, p.text)}
                              className="bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 text-slate-800 hover:text-indigo-900 text-[11px] font-extrabold px-2.5 py-1 rounded-xl transition-colors cursor-pointer"
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={tempNoteText}
                            onChange={(e) => setTempNoteText(e.target.value)}
                            placeholder="أكتب الملاحظة أو السبب هنا..."
                            className="flex-1 bg-white border border-slate-200 px-3 py-2 text-xs font-bold rounded-xl outline-none focus:border-indigo-500"
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSaveNote(student.id, tempNoteText);
                              }
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveNote(student.id, tempNoteText)}
                            className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl text-xs font-black cursor-pointer whitespace-nowrap"
                          >
                            حفظ الملاحظة
                          </button>
                          {studentNote && (
                            <button
                              type="button"
                              onClick={() => handleSaveNote(student.id, '')}
                              className="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-2.5 py-2 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap"
                              title="مسح الملاحظة"
                            >
                              مسح
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </>
      )}

      {/* MANAGE UNIFORM / GEAR ITEMS MODAL */}
      {showManageModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl p-5 max-w-md w-full space-y-4 text-right shadow-xl border border-slate-200 font-sans">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <button
                type="button"
                onClick={() => setShowManageModal(false)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                <ListChecks className="w-4 h-4 text-indigo-600" />
                <span>إدارة بنود اللباس والمتابعة الإضافية</span>
              </h3>
            </div>

            <form onSubmit={handleAddNewItem} className="flex gap-2">
              <input
                type="text"
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                placeholder="اسم البند الجديد (مثلاً: حذاء رياضي، كراسة...)"
                className="flex-1 bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-bold rounded-xl outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                className="bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة بند</span>
              </button>
            </form>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              <label className="text-xs font-black text-slate-500 block">البنود الحالية:</label>
              {attendanceCheckItems.length === 0 ? (
                <p className="text-xs text-slate-400 font-bold py-3 text-center bg-slate-50 rounded-xl">
                  لا توجد بنود متابعة إضافية
                </p>
              ) : (
                attendanceCheckItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-200"
                  >
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(item.id)}
                      className="text-rose-600 hover:text-rose-700 p-1.5 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer flex items-center gap-1 text-xs font-bold"
                      title="إلغاء / حذف هذا البند"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>حذف</span>
                    </button>
                    <span className="text-xs font-black text-slate-800">{item.name}</span>
                  </div>
                ))
              )}
            </div>

            <div className="pt-2 text-left border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowManageModal(false)}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black px-5 py-2 rounded-xl cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
