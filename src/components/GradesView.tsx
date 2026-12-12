import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Plus, Trash2, FileText, Upload, Pin } from 'lucide-react';
import { generateGradesPDFReport } from '../utils/pdfExport';
import { ImportGradesModal } from './ImportGradesModal';

export const GradesView: React.FC = () => {
  const {
    classes,
    students,
    selectedClassId,
    setSelectedClassId,
    assessments,
    grades,
    addAssessmentItem,
    deleteAssessmentItem,
    setStudentGradeScore,
    triggerHaptic,
    setSelectedStudentId,
    settings,
    showToast,
  } = useApp();

  const [isAddingAssessment, setIsAddingAssessment] = useState(false);
  const [newAssName, setNewAssName] = useState('');
  const [newAssMax, setNewAssMax] = useState('10');
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  const activeClass = classes.find((c) => c.id === selectedClassId) || classes[0];
  const classStudents = students.filter((s) => s.classId === selectedClassId);

  const handleExportGradesPDF = async () => {
    if (!activeClass) return;
    setIsExportingPDF(true);
    showToast('جاري إنشاء تقرير كشف الدرجات PDF...', 'info');
    try {
      await generateGradesPDFReport(
        activeClass,
        classStudents,
        assessments,
        grades,
        settings
      );
      showToast('تم تحميل تقرير كشف الدرجات PDF بنجاح 📄', 'success');
    } catch (err) {
      console.error(err);
      showToast('حدث خطأ أثناء إنشاء التقرير', 'error');
    } finally {
      setIsExportingPDF(false);
    }
  };

  const handleCreateAssessment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAssName.trim()) return;
    const maxScore = parseFloat(newAssMax) || 10;
    addAssessmentItem(newAssName, maxScore);
    setNewAssName('');
    setNewAssMax('10');
    setIsAddingAssessment(false);
  };

  const handleDeleteAssessment = (id: string, name: string) => {
    if (window.confirm(`هل أنت متأكد من إلغاء/حذف بند الدرجات "${name}"؟`)) {
      triggerHaptic(30);
      deleteAssessmentItem(id);
    }
  };

  const totalMaxScore = assessments.reduce((sum, a) => sum + a.maxScore, 0);

  return (
    <div className="max-w-4xl mx-auto px-3 py-3 font-sans space-y-3">
      {/* Top Header */}
      <div className="bg-white rounded-xl p-3 border border-zinc-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <label className="text-xs font-black text-zinc-600">الفصل:</label>
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="bg-zinc-50 border border-zinc-200 text-zinc-900 font-extrabold text-xs rounded-lg px-2.5 py-1.5 outline-none"
          >
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(20);
              setIsImportModalOpen(true);
            }}
            className="bg-amber-600 hover:bg-amber-700 text-white px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-sm transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>استيراد من ملف</span>
          </button>

          <button
            type="button"
            onClick={handleExportGradesPDF}
            disabled={isExportingPDF}
            className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-sm transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{isExportingPDF ? 'جاري التحميل...' : 'تقرير الدرجات PDF'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(20);
              setIsAddingAssessment(!isAddingAssessment);
            }}
            className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>إضافة بند تقييم</span>
          </button>
        </div>
      </div>

      {/* Add Assessment Inline Form */}
      {isAddingAssessment && (
        <form
          onSubmit={handleCreateAssessment}
          className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 space-y-2 text-right"
        >
          <h3 className="text-xs font-black text-emerald-950">إضافة بند درجات جديد</h3>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] font-extrabold text-zinc-600 block mb-1">اسم البند</label>
              <input
                type="text"
                placeholder="مثال: الواجبات"
                value={newAssName}
                onChange={(e) => setNewAssName(e.target.value)}
                className="w-full bg-white border border-zinc-200 text-xs font-bold rounded-lg px-2.5 py-1.5 outline-none"
                required
              />
            </div>
            <div>
              <label className="text-[10px] font-extrabold text-zinc-600 block mb-1">الدرجة العظمى</label>
              <input
                type="number"
                min="1"
                max="100"
                value={newAssMax}
                onChange={(e) => setNewAssMax(e.target.value)}
                className="w-full bg-white border border-zinc-200 text-xs font-bold rounded-lg px-2.5 py-1.5 outline-none"
                required
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsAddingAssessment(false)}
              className="px-3 py-1 bg-zinc-200 text-zinc-700 rounded-lg text-xs font-bold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-4 py-1 bg-emerald-600 text-white rounded-lg text-xs font-black cursor-pointer"
            >
              حفظ
            </button>
          </div>
        </form>
      )}

      {/* Spreadsheet Table with Sticky Student Name Column & Sticky Header */}
      <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden shadow-2xs">
        <div className="overflow-auto max-h-[calc(100vh-230px)] min-h-[320px] relative">
          <table className="w-full text-right border-separate border-spacing-0 min-w-[520px]">
            <thead>
              <tr className="text-zinc-800 text-xs font-black">
                <th className="sticky top-0 right-0 z-30 p-2.5 w-[152px] min-w-[152px] max-w-[152px] sm:w-[204px] sm:min-w-[204px] sm:max-w-[204px] bg-zinc-100 border-b border-l-2 border-l-zinc-300 border-zinc-200 text-right shadow-[-4px_0_6px_-2px_rgba(0,0,0,0.06)]">
                  <div className="flex items-center gap-1.5">
                    <Pin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>اسم الطالب</span>
                  </div>
                </th>
                {assessments.map((ass) => (
                  <th
                    key={ass.id}
                    className="sticky top-0 z-20 p-2 text-center bg-zinc-100 border-b border-l border-zinc-200 min-w-[104px] group"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => handleDeleteAssessment(ass.id, ass.name)}
                        className="text-zinc-400 hover:text-rose-600 p-0.5 rounded transition-colors cursor-pointer shrink-0"
                        title="إلغاء/حذف هذا البند"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <div className="text-center flex-1">
                        <span>{ass.name}</span>
                        <span className="text-[10px] font-bold text-zinc-500 block tabular-nums">({ass.maxScore})</span>
                      </div>
                    </div>
                  </th>
                ))}
                <th className="sticky top-0 z-20 p-2.5 text-center bg-emerald-50 text-emerald-950 font-black min-w-[90px] border-b border-zinc-200 tabular-nums">
                  المجموع ({totalMaxScore})
                </th>
              </tr>
            </thead>

            <tbody className="text-xs font-bold text-zinc-800">
              {classStudents.length === 0 ? (
                <tr>
                  <td
                    colSpan={assessments.length + 2}
                    className="p-8 text-center text-zinc-400 font-bold"
                  >
                    لا يوجد طلاب في هذا الفصل
                  </td>
                </tr>
              ) : (
                classStudents.map((st, idx) => {
                  const studentScores = grades[st.id] || {};
                  let studentTotal = 0;

                  assessments.forEach((ass) => {
                    const score = studentScores[ass.id];
                    if (score !== undefined && !isNaN(score)) {
                      studentTotal += score;
                    }
                  });

                  return (
                    <tr key={st.id} className="group hover:bg-zinc-50 transition-colors">
                      <td className="sticky right-0 z-10 p-2 w-[152px] min-w-[152px] max-w-[152px] sm:w-[204px] sm:min-w-[204px] sm:max-w-[204px] border-b border-l-2 border-l-zinc-300 border-zinc-200 bg-white group-hover:bg-zinc-50 transition-colors shadow-[-4px_0_6px_-2px_rgba(0,0,0,0.06)]">
                        <button
                          type="button"
                          onClick={() => setSelectedStudentId(st.id)}
                          className="flex items-center gap-1.5 w-[136px] sm:w-[188px] overflow-hidden text-right cursor-pointer group/btn"
                          title={st.name}
                        >
                          <span className="w-5 text-center text-[11px] font-black text-zinc-400 tabular-nums shrink-0">
                            {idx + 1}
                          </span>
                          <span className="font-extrabold text-zinc-900 group-hover/btn:text-emerald-700 truncate block min-w-0 flex-1">
                            {st.name}
                          </span>
                        </button>
                      </td>

                      {assessments.map((ass) => {
                        const score = studentScores[ass.id] ?? '';
                        return (
                          <td key={ass.id} className="p-1.5 text-center border-b border-l border-zinc-100">
                            <input
                              type="number"
                              min="0"
                              max={ass.maxScore}
                              step="0.5"
                              value={score}
                              placeholder="-"
                              onChange={(e) => {
                                const val = e.target.value === '' ? undefined : parseFloat(e.target.value);
                                setStudentGradeScore(st.id, ass.id, val);
                              }}
                              className="w-16 text-center font-extrabold text-xs py-1 bg-zinc-50 border border-zinc-200 rounded-lg focus:border-emerald-600 outline-none tabular-nums"
                            />
                          </td>
                        );
                      })}

                      <td className="p-2 text-center bg-emerald-50/40 text-emerald-950 font-black border-b border-zinc-100 tabular-nums">
                        {studentTotal}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ImportGradesModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        defaultClassId={selectedClassId}
      />
    </div>
  );
};

