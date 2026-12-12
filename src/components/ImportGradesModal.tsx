import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload,
  FileSpreadsheet,
  Download,
  X,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Columns3,
  Users,
  RotateCcw,
  UserPlus,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  GradeColumnMapping,
  GradePreviewRow,
  ParsedRawGradesSheet,
  buildGradePreviewRows,
  downloadGradesTemplateExcel,
  parseRawGradesSheet,
  suggestGradeColumnMappings,
} from '../utils/gradesImport';

interface ImportGradesModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultClassId?: string;
}

export const ImportGradesModal: React.FC<ImportGradesModalProps> = ({
  isOpen,
  onClose,
  defaultClassId,
}) => {
  const {
    classes,
    students,
    assessments,
    grades,
    importGradesBatch,
    setSelectedClassId,
    setActiveTab,
    triggerHaptic,
    showToast,
  } = useApp();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [scopeMode, setScopeMode] = useState<'class' | 'all'>('class');
  const [targetClassId, setTargetClassId] = useState<string>(
    defaultClassId || classes[0]?.id || ''
  );

  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [rawSheet, setRawSheet] = useState<ParsedRawGradesSheet | null>(null);
  const [fileName, setFileName] = useState<string>('');

  const [nameCol, setNameCol] = useState<number>(-1);
  const [idCol, setIdCol] = useState<number>(-1);
  const [mappings, setMappings] = useState<GradeColumnMapping[]>([]);
  const [manualMatchOverrides, setManualMatchOverrides] = useState<Record<number, string>>({});
  const [autoCreateMissingStudents, setAutoCreateMissingStudents] = useState(true);
  const [clampToMax, setClampToMax] = useState(true);

  useEffect(() => {
    if (isOpen) {
      setTargetClassId(defaultClassId || classes[0]?.id || '');
    }
  }, [isOpen, defaultClassId, classes]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const activeClass = classes.find((c) => c.id === targetClassId) || classes[0];

  const candidateStudents = useMemo(() => {
    if (scopeMode === 'class' && targetClassId) {
      return students.filter((s) => s.classId === targetClassId);
    }
    return students;
  }, [scopeMode, targetClassId, students]);

  const previewRows: GradePreviewRow[] = useMemo(() => {
    if (!rawSheet) return [];
    const baseRows = buildGradePreviewRows(
      rawSheet.dataRows,
      nameCol,
      idCol,
      rawSheet.suggestedClassCol,
      mappings,
      candidateStudents
    );
    return baseRows.map((row) => {
      const overrideId = manualMatchOverrides[row.rowIndex];
      if (overrideId !== undefined) {
        return {
          ...row,
          matchedStudentId: overrideId || null,
          matchMethod: overrideId ? 'manual' : 'none',
        };
      }
      return row;
    });
  }, [rawSheet, nameCol, idCol, mappings, candidateStudents, manualMatchOverrides]);

  const activeMappings = useMemo(
    () => mappings.filter((m) => m.action !== 'ignore'),
    [mappings]
  );

  const summary = useMemo(() => {
    let matchedStudentsCount = 0;
    let newStudentsCount = 0;
    let unmatchedRowsCount = 0;
    let totalScoresCount = 0;

    previewRows.forEach((row) => {
      const canAutoAdd = autoCreateMissingStudents && Boolean(row.rawName.trim());
      if (row.matchedStudentId) {
        matchedStudentsCount++;
        activeMappings.forEach((m) => {
          if (row.scoresByCol[m.colIndex] !== undefined) {
            totalScoresCount++;
          }
        });
      } else if (canAutoAdd) {
        newStudentsCount++;
        activeMappings.forEach((m) => {
          if (row.scoresByCol[m.colIndex] !== undefined) {
            totalScoresCount++;
          }
        });
      } else {
        unmatchedRowsCount++;
      }
    });

    return {
      totalRows: previewRows.length,
      matchedStudentsCount,
      newStudentsCount,
      unmatchedRowsCount,
      totalScoresCount,
    };
  }, [previewRows, activeMappings, autoCreateMissingStudents]);

  if (!isOpen) return null;

  const handleReset = () => {
    setRawSheet(null);
    setFileName('');
    setParseError(null);
    setMappings([]);
    setManualMatchOverrides({});
  };

  const handleFilePicked = async (file: File) => {
    triggerHaptic(20);
    setIsParsing(true);
    setParseError(null);
    setFileName(file.name);
    setManualMatchOverrides({});

    try {
      const parsed = await parseRawGradesSheet(file);
      setRawSheet(parsed);
      setNameCol(parsed.suggestedNameCol);
      setIdCol(parsed.suggestedIdCol);
      const suggested = suggestGradeColumnMappings(
        parsed.headers,
        parsed.suggestedNameCol,
        parsed.suggestedIdCol,
        parsed.suggestedClassCol,
        assessments,
        parsed.dataRows
      );
      setMappings(suggested);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'تعذر قراءة الملف. تأكد من صيغته.';
      setParseError(msg);
      setRawSheet(null);
    } finally {
      setIsParsing(false);
    }
  };

  const handleIdentifierColChange = (newNameCol: number, newIdCol: number) => {
    setNameCol(newNameCol);
    setIdCol(newIdCol);
    setManualMatchOverrides({});
    if (rawSheet) {
      setMappings((prev) =>
        prev.map((m) => {
          if (m.colIndex === newNameCol || m.colIndex === newIdCol) {
            return { ...m, action: 'ignore' };
          }
          return m;
        })
      );
    }
  };

  const updateMapping = (colIndex: number, updates: Partial<GradeColumnMapping>) => {
    setMappings((prev) =>
      prev.map((m) => (m.colIndex === colIndex ? { ...m, ...updates } : m))
    );
  };

  const handleConfirmImport = () => {
    if (activeMappings.length === 0) {
      showToast('اختر عمود درجات واحداً على الأقل للاستيراد', 'warning');
      return;
    }
    if (summary.totalScoresCount === 0 && summary.newStudentsCount === 0) {
      showToast('لم يتم العثور على بيانات درجات صالحة للاستيراد', 'warning');
      return;
    }

    const newAssessmentsToCreate: Array<{ tempId: string; name: string; maxScore: number }> = [];
    const colToAssessmentId = new Map<number, string>();
    const colToMaxScore = new Map<number, number>();

    activeMappings.forEach((m) => {
      if (m.action === 'existing' && m.assessmentId) {
        const existingAss = assessments.find((a) => a.id === m.assessmentId);
        colToAssessmentId.set(m.colIndex, m.assessmentId);
        colToMaxScore.set(m.colIndex, existingAss?.maxScore || 100);
      } else if (m.action === 'new') {
        const tempId = `__NEW_ASS_${m.colIndex}__`;
        const safeName = m.newName.trim() || m.header;
        const safeMax = m.newMaxScore > 0 ? m.newMaxScore : 10;
        newAssessmentsToCreate.push({
          tempId,
          name: safeName,
          maxScore: safeMax,
        });
        colToAssessmentId.set(m.colIndex, tempId);
        colToMaxScore.set(m.colIndex, safeMax);
      }
    });

    const newStudentsToCreate: Array<{
      tempId: string;
      name: string;
      nationalId?: string;
      classId?: string;
      className?: string;
    }> = [];
    const updates: Array<{ studentId: string; assessmentId: string; score: number }> = [];

    previewRows.forEach((row) => {
      let studentId = row.matchedStudentId;

      if (!studentId && autoCreateMissingStudents && row.rawName.trim()) {
        const tempStudentId = `__NEW_ST_${row.rowIndex}__`;
        newStudentsToCreate.push({
          tempId: tempStudentId,
          name: row.rawName.trim(),
          nationalId: row.rawId || undefined,
          classId: scopeMode === 'class' ? targetClassId || classes[0]?.id : undefined,
          className: scopeMode === 'all' && row.rawClass ? row.rawClass : undefined,
        });
        studentId = tempStudentId;
      }

      if (!studentId) return;

      activeMappings.forEach((m) => {
        let score = row.scoresByCol[m.colIndex];
        if (score === undefined) return;
        const maxAllowed = colToMaxScore.get(m.colIndex) ?? 100;
        if (score < 0) score = 0;
        if (clampToMax && score > maxAllowed) {
          score = maxAllowed;
        }
        const assessmentId = colToAssessmentId.get(m.colIndex);
        if (assessmentId) {
          updates.push({
            studentId: studentId!,
            assessmentId,
            score,
          });
        }
      });
    });

    triggerHaptic(35);
    importGradesBatch(updates, newAssessmentsToCreate, newStudentsToCreate);

    if (targetClassId) {
      setSelectedClassId(targetClassId);
    }
    setActiveTab('grades');
    handleReset();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto font-sans"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-3xl border border-slate-200 max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/80">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5 text-emerald-700" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                استيراد البيانات ووضعها في خانة الدرجات
              </h2>
              <p className="text-xs font-medium text-slate-500">
                رفع ملف Excel أو CSV (بما في ذلك كشوفات نور) وإدراج الدرجات مباشرة في جدول الدرجات
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* Student Match Scope Bar */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-indigo-600" />
                <span>الفصل المستهدف:</span>
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setScopeMode('class');
                    setManualMatchOverrides({});
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    scopeMode === 'class'
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  الفصل المحدد فقط
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScopeMode('all');
                    setManualMatchOverrides({});
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    scopeMode === 'all'
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  جميع الفصول
                </button>
              </div>
            </div>

            {scopeMode === 'class' && (
              <div className="flex items-center gap-2">
                <label className="text-xs font-bold text-slate-600 shrink-0">الفصل:</label>
                <select
                  value={targetClassId}
                  onChange={(e) => {
                    setTargetClassId(e.target.value);
                    setManualMatchOverrides({});
                  }}
                  className="flex-1 bg-white border border-slate-200 text-xs font-bold text-slate-900 rounded-xl px-3 py-2 outline-none focus:border-indigo-500"
                >
                  {classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name} ({students.filter((s) => s.classId === cls.id).length} طالب)
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Step 1: Upload & Template Download */}
          {!rawSheet && !isParsing && (
            <div className="space-y-4">
              {/* Download pre-filled Excel template for this class */}
              <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <h3 className="text-xs font-bold text-emerald-950">
                    تحميل قالب Excel جاهز بأسماء الطلاب
                  </h3>
                  <p className="text-xs text-emerald-800">
                    أو ارفع أي ملف خارجي جاهز لديك مباشرة من المربع أدناه.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(15);
                    const clsSt = targetClassId
                      ? students.filter((s) => s.classId === targetClassId)
                      : students;
                    downloadGradesTemplateExcel(activeClass, clsSt, assessments, grades);
                    showToast('تم تحميل كشف الدرجات الجاهز بنجاح 📥', 'success');
                  }}
                  className="bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer transition-colors"
                >
                  <Download className="w-4 h-4 text-emerald-700" />
                  <span>تحميل كشف {activeClass?.name || 'الفصل'} (.xlsx)</span>
                </button>
              </div>

              {/* File Dropzone */}
              <div
                onDrop={(e) => {
                  e.preventDefault();
                  if (e.dataTransfer.files?.[0]) {
                    void handleFilePicked(e.dataTransfer.files[0]);
                  }
                }}
                onDragOver={(e) => e.preventDefault()}
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-indigo-200 hover:border-indigo-500 bg-slate-50/60 hover:bg-indigo-50/40 rounded-3xl p-8 text-center cursor-pointer transition-all group"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,.tsv,.txt"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      void handleFilePicked(e.target.files[0]);
                    }
                    e.target.value = '';
                  }}
                />
                <div className="w-14 h-14 rounded-2xl bg-indigo-100 group-hover:bg-indigo-200 text-indigo-600 flex items-center justify-center mx-auto mb-3 transition-colors">
                  <Upload className="w-7 h-7" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 mb-1">
                  اسحب الملف الخارجي هنا أو اضغط لاختياره من جهازك
                </h3>
                <p className="text-xs text-slate-500 font-medium">
                  يدعم ملفات Excel (.xlsx, .xls) وكشوفات نور وملفات CSV
                </p>
              </div>

              {parseError && (
                <div className="bg-rose-50 border border-rose-200 rounded-2xl p-3.5 text-xs font-bold text-rose-800 flex items-center gap-2">
                  <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                  <span>{parseError}</span>
                </div>
              )}
            </div>
          )}

          {/* Parsing Spinner */}
          {isParsing && (
            <div className="py-12 text-center space-y-3">
              <div className="w-10 h-10 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs font-bold text-slate-700">
                جاري قراءة الملف ومطابقة الأسماء وأعمدة الدرجات...
              </p>
            </div>
          )}

          {/* Step 2: Column Mapping & Preview */}
          {rawSheet && !isParsing && (
            <div className="space-y-4">
              {/* Top File Info & Reset */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-indigo-50/70 border border-indigo-200 rounded-2xl px-3.5 py-2.5">
                <div className="text-xs font-bold text-indigo-950 truncate">
                  الملف المحدد: <span dir="ltr">{fileName}</span>
                </div>
                <button
                  type="button"
                  onClick={handleReset}
                  className="text-xs font-bold text-indigo-700 hover:text-indigo-900 flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>اختيار ملف آخر</span>
                </button>
              </div>

              {/* Identifier Columns Picker */}
              <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
                <span className="text-xs font-bold text-slate-800 block">
                  أعمدة التعرف على الطالب في الملف:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div>
                    <label className="text-xs font-bold text-slate-600 block mb-1">
                      عمود اسم الطالب
                    </label>
                    <select
                      value={nameCol}
                      onChange={(e) =>
                        handleIdentifierColChange(parseInt(e.target.value, 10), idCol)
                      }
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 font-bold text-slate-900 outline-none"
                    >
                      <option value={-1}>-- غير محدد --</option>
                      {rawSheet.headers.map((h, idx) => (
                        <option key={idx} value={idx}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-600 block mb-1">
                      عمود رقم الطالب / الهوية (اختياري)
                    </label>
                    <select
                      value={idCol}
                      onChange={(e) =>
                        handleIdentifierColChange(nameCol, parseInt(e.target.value, 10))
                      }
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 font-bold text-slate-900 outline-none"
                    >
                      <option value={-1}>-- غير محدد --</option>
                      {rawSheet.headers.map((h, idx) => (
                        <option key={idx} value={idx}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Grade Columns Mapping */}
              <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Columns3 className="w-4 h-4 text-emerald-600" />
                    <span>توجيه أعمدة الملف إلى خانة الدرجات ({activeMappings.length} مفعّلة)</span>
                  </span>
                </div>

                <div className="space-y-2 max-h-52 overflow-y-auto pr-0.5">
                  {mappings
                    .filter(
                      (m) =>
                        m.colIndex !== nameCol &&
                        m.colIndex !== idCol &&
                        m.colIndex !== rawSheet.suggestedClassCol
                    )
                    .map((m) => (
                      <div
                        key={m.colIndex}
                        className={`p-2.5 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center gap-2 ${
                          m.action === 'ignore'
                            ? 'bg-slate-50 border-slate-200 opacity-70'
                            : 'bg-emerald-50/40 border-emerald-200'
                        }`}
                      >
                        <div className="font-bold text-slate-900 sm:w-36 truncate" title={m.header}>
                          {m.header}
                        </div>

                        <select
                          value={m.action}
                          onChange={(e) =>
                            updateMapping(m.colIndex, {
                              action: e.target.value as GradeColumnMapping['action'],
                              assessmentId:
                                e.target.value === 'existing'
                                  ? m.assessmentId || assessments[0]?.id || ''
                                  : m.assessmentId,
                            })
                          }
                          className="bg-white border border-slate-200 rounded-lg px-2 py-1.5 font-bold text-slate-800 outline-none"
                        >
                          <option value="existing">وضع في خانة تقييم حالية</option>
                          <option value="new">إضافة عمود درجات جديد</option>
                          <option value="ignore">تجاهل العمود</option>
                        </select>

                        {m.action === 'existing' && (
                          <select
                            value={m.assessmentId}
                            onChange={(e) =>
                              updateMapping(m.colIndex, { assessmentId: e.target.value })
                            }
                            className="flex-1 bg-white border border-emerald-300 rounded-lg px-2 py-1.5 font-bold text-emerald-950 outline-none"
                          >
                            {assessments.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.name} (من {a.maxScore})
                              </option>
                            ))}
                          </select>
                        )}

                        {m.action === 'new' && (
                          <div className="flex-1 flex items-center gap-1.5">
                            <input
                              type="text"
                              value={m.newName}
                              onChange={(e) =>
                                updateMapping(m.colIndex, { newName: e.target.value })
                              }
                              placeholder="اسم العمود في الدرجات"
                              className="flex-1 bg-white border border-indigo-300 rounded-lg px-2 py-1.5 font-bold text-slate-900 outline-none"
                            />
                            <input
                              type="number"
                              min="1"
                              max="200"
                              value={m.newMaxScore}
                              onChange={(e) =>
                                updateMapping(m.colIndex, {
                                  newMaxScore: parseFloat(e.target.value) || 10,
                                })
                              }
                              title="الدرجة العظمى"
                              className="w-16 bg-white border border-indigo-300 rounded-lg px-2 py-1.5 text-center font-bold text-slate-900 outline-none"
                            />
                          </div>
                        )}
                      </div>
                    ))}
                </div>
              </div>

              {/* Summary Strip */}
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5">
                  <span className="text-xs font-bold text-emerald-800 block">طلاب مطابقين</span>
                  <span className="text-base font-bold text-emerald-950 tabular-nums">
                    {summary.matchedStudentsCount}
                  </span>
                </div>
                <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-2.5">
                  <span className="text-xs font-bold text-indigo-800 block">
                    {autoCreateMissingStudents ? 'سيُضافون تلقائياً' : 'غير مطابقين'}
                  </span>
                  <span className="text-base font-bold text-indigo-950 tabular-nums">
                    {autoCreateMissingStudents
                      ? summary.newStudentsCount
                      : summary.unmatchedRowsCount}
                  </span>
                </div>
                <div className="bg-sky-50 border border-sky-200 rounded-xl p-2.5">
                  <span className="text-xs font-bold text-sky-800 block">إجمالي الدرجات</span>
                  <span className="text-base font-bold text-sky-950 tabular-nums">
                    {summary.totalScoresCount}
                  </span>
                </div>
              </div>

              {/* Preview Table */}
              <div className="border border-slate-200 rounded-2xl overflow-x-auto max-h-60 overflow-y-auto">
                <table className="w-full text-right text-xs border-collapse min-w-[520px]">
                  <thead className="bg-slate-100 text-slate-700 font-bold sticky top-0 z-10 border-b border-slate-200">
                    <tr>
                      <th className="p-2.5">#</th>
                      <th className="p-2.5">الاسم في الملف</th>
                      <th className="p-2.5">الحالة / المطابقة</th>
                      {activeMappings.map((m) => (
                        <th key={m.colIndex} className="p-2.5 text-center">
                          {m.action === 'new'
                            ? m.newName
                            : assessments.find((a) => a.id === m.assessmentId)?.name || m.header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewRows.map((row) => {
                      const matchedStudent = row.matchedStudentId
                        ? students.find((s) => s.id === row.matchedStudentId)
                        : null;
                      const willAutoCreate =
                        !matchedStudent &&
                        autoCreateMissingStudents &&
                        Boolean(row.rawName.trim());

                      return (
                        <tr
                          key={row.rowIndex}
                          className={
                            matchedStudent
                              ? 'hover:bg-slate-50'
                              : willAutoCreate
                              ? 'bg-indigo-50/35'
                              : 'bg-amber-50/40'
                          }
                        >
                          <td className="p-2 text-slate-400 tabular-nums">{row.rowIndex}</td>
                          <td className="p-2 font-bold text-slate-900">
                            <div>{row.rawName || '-'}</div>
                            {row.rawId && (
                              <div className="text-xs text-slate-500 font-normal" dir="ltr">
                                {row.rawId}
                              </div>
                            )}
                          </td>
                          <td className="p-2">
                            {matchedStudent && row.matchMethod !== 'manual' ? (
                              <span className="inline-flex items-center gap-1 text-emerald-800 font-bold">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <span>{matchedStudent.name}</span>
                              </span>
                            ) : willAutoCreate ? (
                              <div className="flex flex-col gap-1">
                                <span className="inline-flex items-center gap-1 text-indigo-800 font-bold">
                                  <UserPlus className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                                  <span>سيُضاف تلقائياً للفصل</span>
                                </span>
                                {candidateStudents.length > 0 && (
                                  <select
                                    value={row.matchedStudentId || ''}
                                    onChange={(e) =>
                                      setManualMatchOverrides((prev) => ({
                                        ...prev,
                                        [row.rowIndex]: e.target.value,
                                      }))
                                    }
                                    className="bg-white border border-indigo-200 rounded-lg px-2 py-0.5 text-xs text-slate-700 outline-none max-w-[180px]"
                                  >
                                    <option value="">أو اختر طالباً موجوداً...</option>
                                    {candidateStudents.map((st) => (
                                      <option key={st.id} value={st.id}>
                                        {st.name}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                {!matchedStudent && (
                                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                )}
                                <select
                                  value={row.matchedStudentId || ''}
                                  onChange={(e) =>
                                    setManualMatchOverrides((prev) => ({
                                      ...prev,
                                      [row.rowIndex]: e.target.value,
                                    }))
                                  }
                                  className="bg-white border border-amber-300 rounded-lg px-2 py-1 text-xs font-bold text-slate-800 outline-none max-w-[180px]"
                                >
                                  <option value="">-- اختر الطالب يدوياً --</option>
                                  {candidateStudents.map((st) => (
                                    <option key={st.id} value={st.id}>
                                      {st.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}
                          </td>
                          {activeMappings.map((m) => {
                            const val = row.scoresByCol[m.colIndex];
                            return (
                              <td
                                key={m.colIndex}
                                className="p-2 text-center font-bold text-slate-900 tabular-nums"
                              >
                                {val !== undefined ? val : '-'}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Options */}
              <div className="space-y-2 bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs font-bold text-slate-700">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoCreateMissingStudents}
                    onChange={(e) => setAutoCreateMissingStudents(e.target.checked)}
                    className="w-4 h-4 accent-indigo-600 rounded"
                  />
                  <span>إضافة الطلاب غير المسجلين تلقائياً إلى الفصل وحفظ درجاتهم مباشرة</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={clampToMax}
                    onChange={(e) => setClampToMax(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                  <span>عدم تجاوز الدرجة العظمى للبند (ضبط أي درجة أعلى للحد الأقصى تلقائياً)</span>
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl text-xs font-bold cursor-pointer transition-colors"
          >
            إلغاء
          </button>

          {rawSheet && (
            <button
              type="button"
              onClick={handleConfirmImport}
              disabled={summary.totalScoresCount === 0 && summary.newStudentsCount === 0}
              className={`px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                summary.totalScoresCount > 0 || summary.newStudentsCount > 0
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                  : 'bg-slate-300 text-slate-500 cursor-not-allowed'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>اعتماد ووضع ({summary.totalScoresCount}) درجة في الدرجات</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
