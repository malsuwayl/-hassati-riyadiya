export type FontFamilyId = 'ibm' | 'tajawal' | 'readex' | 'cairo' | 'system';

export interface FontFamilyOption {
  id: FontFamilyId;
  label: string;
  subtitle: string;
  cssValue: string;
}

export const FONT_FAMILY_OPTIONS: FontFamilyOption[] = [
  {
    id: 'ibm',
    label: 'خط IBM العربي',
    subtitle: 'واضح ومريح للعين (الافتراضي)',
    cssValue: "'IBM Plex Sans Arabic', 'Tajawal', system-ui, sans-serif",
  },
  {
    id: 'tajawal',
    label: 'خط تجوال (Tajawal)',
    subtitle: 'عصري وسميك وسهل القراءة',
    cssValue: "'Tajawal', 'IBM Plex Sans Arabic', system-ui, sans-serif",
  },
  {
    id: 'readex',
    label: 'خط ريدكس (Readex Pro)',
    subtitle: 'حروف متناسقة وعريضة',
    cssValue: "'Readex Pro', 'IBM Plex Sans Arabic', system-ui, sans-serif",
  },
  {
    id: 'cairo',
    label: 'خط القاهرة (Cairo)',
    subtitle: 'الخط الكلاسيكي المعروف',
    cssValue: "'Cairo', 'IBM Plex Sans Arabic', system-ui, sans-serif",
  },
  {
    id: 'system',
    label: 'خط الآيفون / الجهاز',
    subtitle: 'الخط الرسمي للنظام',
    cssValue: "-apple-system, BlinkMacSystemFont, system-ui, sans-serif",
  },
];

export const FONT_SIZE_PRESETS = [
  { id: 'small', label: 'صغير', px: 15 },
  { id: 'medium', label: 'متوسط', px: 16.5 },
  { id: 'large', label: 'كبير', px: 18 },
  { id: 'xlarge', label: 'كبير جداً', px: 20 },
] as const;

export const MIN_FONT_PX = 14;
export const MAX_FONT_PX = 22;
export const DEFAULT_FONT_FAMILY: FontFamilyId = 'ibm';
export const DEFAULT_FONT_PX = 18;

const STORAGE_FAMILY_KEY = 'pe_font_family';
const STORAGE_PX_KEY = 'pe_font_px';
const LEGACY_SCALE_KEY = 'pe_font_size';

export interface FontPreferences {
  family: FontFamilyId;
  px: number;
}

const listeners = new Set<(prefs: FontPreferences) => void>();

export function loadFontPreferences(): FontPreferences {
  if (typeof window === 'undefined') {
    return { family: DEFAULT_FONT_FAMILY, px: DEFAULT_FONT_PX };
  }
  try {
    const savedFamily = localStorage.getItem(STORAGE_FAMILY_KEY) as FontFamilyId | null;
    const validFamily = FONT_FAMILY_OPTIONS.some((o) => o.id === savedFamily)
      ? (savedFamily as FontFamilyId)
      : DEFAULT_FONT_FAMILY;

    let px = DEFAULT_FONT_PX;
    const savedPx = localStorage.getItem(STORAGE_PX_KEY);
    if (savedPx) {
      const parsed = parseFloat(savedPx);
      if (!Number.isNaN(parsed) && parsed >= MIN_FONT_PX && parsed <= MAX_FONT_PX) {
        px = parsed;
      }
    } else {
      const legacy = localStorage.getItem(LEGACY_SCALE_KEY);
      if (legacy === 'normal') px = 16.5;
      else if (legacy === 'large') px = 18;
      else if (legacy === 'xlarge') px = 20;
    }

    return { family: validFamily, px };
  } catch {
    return { family: DEFAULT_FONT_FAMILY, px: DEFAULT_FONT_PX };
  }
}

export function applyFontPreferences(prefs: FontPreferences) {
  if (typeof document === 'undefined') return;
  const option =
    FONT_FAMILY_OPTIONS.find((o) => o.id === prefs.family) || FONT_FAMILY_OPTIONS[0];
  const root = document.documentElement;
  root.style.setProperty('--app-font-family', option.cssValue);
  root.style.setProperty('--app-font-px', `${prefs.px}px`);
}

export function saveFontPreferences(prefs: FontPreferences) {
  applyFontPreferences(prefs);
  try {
    localStorage.setItem(STORAGE_FAMILY_KEY, prefs.family);
    localStorage.setItem(STORAGE_PX_KEY, String(prefs.px));
  } catch {
    // ignore
  }
  listeners.forEach((cb) => {
    try {
      cb(prefs);
    } catch {
      // ignore
    }
  });
}

export function subscribeFontPreferences(
  cb: (prefs: FontPreferences) => void
): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
