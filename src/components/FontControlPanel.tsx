import React, { useEffect, useState } from 'react';
import { Type, Minus, Plus, RotateCcw, Check } from 'lucide-react';
import {
  DEFAULT_FONT_FAMILY,
  DEFAULT_FONT_PX,
  FONT_FAMILY_OPTIONS,
  FONT_SIZE_PRESETS,
  FontFamilyId,
  FontPreferences,
  MAX_FONT_PX,
  MIN_FONT_PX,
  loadFontPreferences,
  saveFontPreferences,
  subscribeFontPreferences,
} from '../utils/fontPreferences';

interface FontControlPanelProps {
  onClose?: () => void;
}

export const FontControlPanel: React.FC<FontControlPanelProps> = ({ onClose }) => {
  const [prefs, setPrefs] = useState<FontPreferences>(() => loadFontPreferences());

  useEffect(() => {
    return subscribeFontPreferences((updated) => {
      setPrefs(updated);
    });
  }, []);

  const updateFamily = (family: FontFamilyId) => {
    const next = { ...prefs, family };
    setPrefs(next);
    saveFontPreferences(next);
  };

  const updatePx = (px: number) => {
    const clamped = Math.max(MIN_FONT_PX, Math.min(MAX_FONT_PX, Math.round(px * 2) / 2));
    const next = { ...prefs, px: clamped };
    setPrefs(next);
    saveFontPreferences(next);
  };

  const handleReset = () => {
    const next = { family: DEFAULT_FONT_FAMILY, px: DEFAULT_FONT_PX };
    setPrefs(next);
    saveFontPreferences(next);
  };

  return (
    <div className="space-y-4 font-sans" dir="rtl">
      {/* Live Preview Box */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-1">
        <div className="flex items-center justify-between text-xs text-slate-500 font-bold">
          <span>معاينة مباشرة للخط والحجم</span>
          <span className="tabular-nums text-indigo-700 font-bold" dir="ltr">
            {prefs.px} px
          </span>
        </div>
        <p className="text-base font-bold text-slate-900">
          أهلاً بك — الحصة الأولى: الصف الأول ثانوي (التربية البدنية)
        </p>
        <p className="text-xs text-slate-600">
          تم تحضير 24 طالباً بنجاح، نسبة الالتزام بالزي الرياضي 96%.
        </p>
      </div>

      {/* Font Size Slider & Presets */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <Type className="w-4 h-4 text-emerald-600" />
            <span>حجم الخط</span>
          </span>
          <button
            type="button"
            onClick={handleReset}
            className="text-xs font-bold text-slate-500 hover:text-indigo-600 flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>الافتراضي</span>
          </button>
        </div>

        {/* Stepper + Slider */}
        <div className="flex items-center gap-2.5 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => updatePx(prefs.px - 0.5)}
            disabled={prefs.px <= MIN_FONT_PX}
            className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer shrink-0"
            title="تصغير الخط"
          >
            <Minus className="w-4 h-4" />
          </button>

          <input
            type="range"
            min={MIN_FONT_PX}
            max={MAX_FONT_PX}
            step={0.5}
            value={prefs.px}
            onChange={(e) => updatePx(parseFloat(e.target.value))}
            className="flex-1 accent-emerald-600 cursor-pointer"
          />

          <button
            type="button"
            onClick={() => updatePx(prefs.px + 0.5)}
            disabled={prefs.px >= MAX_FONT_PX}
            className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer shrink-0"
            title="تكبير الخط"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Preset Chips */}
        <div className="grid grid-cols-4 gap-2">
          {FONT_SIZE_PRESETS.map((preset) => {
            const isActive = Math.abs(prefs.px - preset.px) < 0.3;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => updatePx(preset.px)}
                className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  isActive
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Font Family Selector */}
      <div className="space-y-2">
        <span className="text-xs font-bold text-slate-800 block">نوع الخط</span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {FONT_FAMILY_OPTIONS.map((opt) => {
            const isSelected = prefs.family === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => updateFamily(opt.id)}
                style={{ fontFamily: opt.cssValue }}
                className={`p-3 rounded-xl border text-right flex items-center justify-between gap-2 transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-indigo-50 border-indigo-500 ring-1 ring-indigo-500 text-indigo-950'
                    : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-800'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate">{opt.label}</div>
                  <div className="text-xs text-slate-500 truncate">{opt.subtitle}</div>
                </div>
                {isSelected && <Check className="w-4 h-4 text-indigo-600 shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>

      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold cursor-pointer transition-colors"
        >
          حفظ وإغلاق
        </button>
      )}
    </div>
  );
};
