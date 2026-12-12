import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import { AssessmentItem, ClassItem, Student } from '../types';

export function normalizeArabicDigits(text: string): string {
  return text
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
}

export function normalizeArabicForMatch(text?: string | null): string {
  if (!text) return '';
  return normalizeArabicDigits(String(text))
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // remove tashkeel & tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function parseArabicScore(raw: unknown): number | undefined {
  if (raw === null || raw === undefined) return undefined;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : undefined;
  }
  const cleaned = normalizeArabicDigits(String(raw))
    .replace(/٫/g, '.')
    .replace(/,/g, '.')
    .replace(/%/g, '')
    .trim();

  if (!cleaned || cleaned === '-' || cleaned === '--') return undefined;
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return undefined;

  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? num : undefined;
}

function decodeBufferWithArabicFallback(buffer: ArrayBuffer): string {
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
  // If replacement characters appear, fallback to Windows-1256 (common in legacy Arabic Excel CSV/HTML exports)
  if (utf8.includes('\uFFFD')) {
    try {
      return new TextDecoder('windows-1256').decode(buffer);
    } catch {
      return utf8;
    }
  }
  return utf8;
}

export function downloadGradesTemplateExcel(
  activeClass: ClassItem | undefined,
  classStudents: Student[],
  assessments: AssessmentItem[],
  grades: Record<string, Record<string, number>>
) {
  const rows = classStudents.map((st, idx) => {
    const stGrades = grades[st.id] || {};
    const row: Record<string, string | number> = {
      '#': idx + 1,
      'رقم الطالب': st.nationalId || '',
      'اسم الطالب': st.name,
    };
    assessments.forEach((ass) => {
      const header = `${ass.name} (${ass.maxScore})`;
      row[header] = stGrades[ass.id] ?? '';
    });
    return row;
  });

  if (rows.length === 0) {
    const sampleRow: Record<string, string | number> = {
      '#': 1,
      'رقم الطالب': '1001',
      'اسم الطالب': 'أحمد محمد العتيبي',
    };
    assessments.forEach((ass) => {
      sampleRow[`${ass.name} (${ass.maxScore})`] = ass.maxScore;
    });
    rows.push(sampleRow);
  }

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 16 },
    { wch: 28 },
    ...assessments.map(() => ({ wch: 18 })),
  ];

  const wb = XLSX.utils.book_new();
  const safeSheetName = (activeClass?.name || 'الدرجات').replace(/[\\/?*[\]:]/g, ' ').slice(0, 28);
  XLSX.utils.book_append_sheet(wb, ws, safeSheetName || 'الدرجات');
  const fileClassName = (activeClass?.name || 'الفصل').replace(/[\\/:*?"<>|]/g, '_');
  XLSX.writeFile(wb, `كشف_درجات_${fileClassName}.xlsx`);
}

export interface ParsedRawGradesSheet {
  headers: string[];
  dataRows: unknown[][];
  suggestedNameCol: number;
  suggestedIdCol: number;
  suggestedClassCol: number;
}

export interface GradeColumnMapping {
  colIndex: number;
  header: string;
  action: 'existing' | 'new' | 'ignore';
  assessmentId: string;
  newName: string;
  newMaxScore: number;
}

export interface GradePreviewRow {
  rowIndex: number;
  rawName: string;
  rawId: string;
  rawClass: string;
  matchedStudentId: string | null;
  matchMethod: 'id' | 'exact_name' | 'partial_name' | 'manual' | 'none';
  scoresByCol: Record<number, number | undefined>;
}

const IGNORED_HEADER_KEYWORDS = [
  '#',
  'م',
  'ت',
  'تسلسل',
  'الرقم التسلسلي',
  'مجموع',
  'المجموع',
  'اجمالي',
  'الاجمالي',
  'نسبه',
  'النسبه',
  'تقدير',
  'التقدير',
  'ملاحظات',
  'ملاحظه',
  'total',
  'sum',
  'average',
  'avg',
  'percent',
  'rank',
  'notes',
];

function extractTitleAndMaxScore(header: string): { cleanName: string; maxScore?: number } {
  const normalized = normalizeArabicDigits(header).trim();
  const parenMatch = normalized.match(/^(.+?)\s*[(\[（]\s*(\d+(?:\.\d+)?)\s*[)\]）]\s*$/);
  if (parenMatch) {
    return {
      cleanName: parenMatch[1].trim(),
      maxScore: parseFloat(parenMatch[2]),
    };
  }
  const slashMatch = normalized.match(/^(.+?)\s*\/\s*(\d+(?:\.\d+)?)\s*$/);
  if (slashMatch) {
    return {
      cleanName: slashMatch[1].trim(),
      maxScore: parseFloat(slashMatch[2]),
    };
  }
  return { cleanName: header.trim() };
}

export async function parseRawGradesSheet(file: File): Promise<ParsedRawGradesSheet> {
  let rawRows: unknown[][] = [];
  const fileName = file.name.toLowerCase();
  const arrayBuffer = await file.arrayBuffer();

  if (fileName.endsWith('.csv') || fileName.endsWith('.tsv') || fileName.endsWith('.txt')) {
    const text = decodeBufferWithArabicFallback(arrayBuffer);
    const parsed = Papa.parse(text, { header: false, skipEmptyLines: true });
    rawRows = parsed.data as unknown[][];
  } else {
    // Check if the .xls/.xlsx file is actually an HTML/XML table (common in Saudi Noor system exports)
    const headBytes = new Uint8Array(arrayBuffer.slice(0, 512));
    const headStr = new TextDecoder('utf-8', { fatal: false }).decode(headBytes).trim().toLowerCase();
    const isHtmlOrXml =
      headStr.startsWith('<html') ||
      headStr.startsWith('<!doctype') ||
      headStr.startsWith('<table') ||
      headStr.includes('<table') ||
      headStr.startsWith('<?xml');

    if (isHtmlOrXml) {
      const text = decodeBufferWithArabicFallback(arrayBuffer);
      const workbook = XLSX.read(text, { type: 'string' });
      const firstSheet = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheet];
      rawRows = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as unknown[][];
    } else {
      const workbook = XLSX.read(arrayBuffer, { type: 'array' });
      const firstSheet = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheet];
      rawRows = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as unknown[][];
    }
  }

  // Filter completely blank rows
  const nonEmptyRows = rawRows.filter(
    (r) => Array.isArray(r) && r.some((cell) => String(cell ?? '').trim() !== '')
  );

  if (nonEmptyRows.length < 2) {
    throw new Error('الملف فارغ أو لا يحتوي على صفوف بيانات كافية');
  }

  // Detect header row among first 10 rows
  let headerRowIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < Math.min(10, nonEmptyRows.length - 1); i++) {
    const row = nonEmptyRows[i];
    const nonEmptyCount = row.filter((c) => String(c ?? '').trim() !== '').length;
    const rowNorm = row.map((c) => normalizeArabicForMatch(String(c ?? ''))).join(' ');
    let score = nonEmptyCount >= 2 ? 1 : 0;
    if (
      rowNorm.includes('اسم') ||
      rowNorm.includes('طالب') ||
      rowNorm.includes('name') ||
      rowNorm.includes('student')
    ) {
      score += 5;
    }
    if (
      rowNorm.includes('رقم') ||
      rowNorm.includes('هويه') ||
      rowNorm.includes('سجل') ||
      rowNorm.includes('درج') ||
      rowNorm.includes('اختبار') ||
      rowNorm.includes('واجب') ||
      rowNorm.includes('مشارك') ||
      rowNorm.includes('لياق')
    ) {
      score += 3;
    }
    if (score > bestScore) {
      bestScore = score;
      headerRowIdx = i;
    }
  }

  const headerRowRaw = nonEmptyRows[headerRowIdx];
  const maxCols = Math.max(
    headerRowRaw.length,
    ...nonEmptyRows.slice(headerRowIdx + 1).map((r) => r.length)
  );

  const headers: string[] = [];
  for (let c = 0; c < maxCols; c++) {
    const cellText = String(headerRowRaw[c] ?? '').trim();
    headers.push(cellText || `عمود ${c + 1}`);
  }

  let suggestedNameCol = -1;
  let suggestedIdCol = -1;
  let suggestedClassCol = -1;

  headers.forEach((h, idx) => {
    const norm = normalizeArabicForMatch(h);
    if (!norm) return;

    if (
      suggestedNameCol === -1 &&
      (norm.includes('اسم الطالب') ||
        norm.includes('الاسم') ||
        norm === 'اسم' ||
        norm.includes('student name') ||
        norm === 'name')
    ) {
      suggestedNameCol = idx;
      return;
    }

    if (
      suggestedIdCol === -1 &&
      (norm.includes('رقم الطالب') ||
        norm.includes('السجل المدني') ||
        norm.includes('رقم الهويه') ||
        norm.includes('الهويه') ||
        norm.includes('student id') ||
        norm.includes('student number') ||
        norm === 'id' ||
        norm === 'الرقم')
    ) {
      suggestedIdCol = idx;
      return;
    }

    if (
      suggestedClassCol === -1 &&
      (norm.includes('الفصل') ||
        norm.includes('الصف') ||
        norm.includes('الشعبه') ||
        norm === 'فصل' ||
        norm === 'صف' ||
        norm === 'class')
    ) {
      suggestedClassCol = idx;
    }
  });

  // Fallback heuristics if no explicit header matched name column
  if (suggestedNameCol === -1) {
    const sampleRows = nonEmptyRows.slice(headerRowIdx + 1, headerRowIdx + 8);
    for (let c = 0; c < maxCols; c++) {
      if (c === suggestedIdCol || c === suggestedClassCol) continue;
      const hasArabicText = sampleRows.some((r) => {
        const val = String(r[c] ?? '').trim();
        return val.length >= 3 && /[\u0600-\u06FFa-zA-Z]/.test(val) && parseArabicScore(val) === undefined;
      });
      if (hasArabicText) {
        suggestedNameCol = c;
        break;
      }
    }
  }

  const dataRows = nonEmptyRows.slice(headerRowIdx + 1);

  return {
    headers,
    dataRows,
    suggestedNameCol,
    suggestedIdCol,
    suggestedClassCol,
  };
}

export function suggestGradeColumnMappings(
  headers: string[],
  nameCol: number,
  idCol: number,
  classCol: number,
  assessments: AssessmentItem[],
  dataRows: unknown[][] = []
): GradeColumnMapping[] {
  const initialMappings = headers.map((header, colIndex): GradeColumnMapping => {
    if (colIndex === nameCol || colIndex === idCol || colIndex === classCol) {
      return {
        colIndex,
        header,
        action: 'ignore',
        assessmentId: '',
        newName: header,
        newMaxScore: 10,
      };
    }

    const { cleanName, maxScore } = extractTitleAndMaxScore(header);
    const normClean = normalizeArabicForMatch(cleanName);

    const isIgnored =
      !normClean ||
      IGNORED_HEADER_KEYWORDS.some((kw) => normClean === kw || normClean.startsWith(`${kw} `));

    // Check if column actually contains numeric scores in sample rows
    const sampleVals = dataRows.slice(0, 15).map((r) => r[colIndex]);
    const nonEmptySamples = sampleVals.filter((v) => String(v ?? '').trim() !== '');
    const numericSamples = nonEmptySamples.filter((v) => parseArabicScore(v) !== undefined);
    const looksMostlyText = nonEmptySamples.length >= 2 && numericSamples.length === 0;

    if (isIgnored || looksMostlyText) {
      return {
        colIndex,
        header,
        action: 'ignore',
        assessmentId: '',
        newName: cleanName || header,
        newMaxScore: maxScore || 10,
      };
    }

    // Try matching existing assessment
    const exactMatch = assessments.find(
      (a) => normalizeArabicForMatch(a.name) === normClean
    );
    if (exactMatch) {
      return {
        colIndex,
        header,
        action: 'existing',
        assessmentId: exactMatch.id,
        newName: cleanName,
        newMaxScore: exactMatch.maxScore,
      };
    }

    const partialMatch = assessments.find((a) => {
      const aNorm = normalizeArabicForMatch(a.name);
      return aNorm.length >= 2 && (normClean.includes(aNorm) || aNorm.includes(normClean));
    });
    if (partialMatch) {
      return {
        colIndex,
        header,
        action: 'existing',
        assessmentId: partialMatch.id,
        newName: cleanName,
        newMaxScore: partialMatch.maxScore,
      };
    }

    return {
      colIndex,
      header,
      action: assessments.length > 0 && normClean === 'الدرجه' ? 'existing' : 'new',
      assessmentId: assessments[0]?.id || '',
      newName: cleanName || header,
      newMaxScore: maxScore && maxScore > 0 ? maxScore : 10,
    };
  });

  // If ALL non-identifier columns got ignored (e.g., file only had "المجموع" as the score column),
  // un-ignore the first numeric column so the user gets immediate grades ready to place!
  const hasAnyActive = initialMappings.some((m) => m.action !== 'ignore');
  if (!hasAnyActive) {
    const fallbackCol = initialMappings.find((m) => {
      if (m.colIndex === nameCol || m.colIndex === idCol || m.colIndex === classCol) return false;
      const norm = normalizeArabicForMatch(m.header);
      if (norm === '#' || norm === 'م' || norm === 'ت' || norm === 'تسلسل') return false;
      return dataRows.some((r) => parseArabicScore(r[m.colIndex]) !== undefined);
    });
    if (fallbackCol) {
      fallbackCol.action = assessments.length > 0 ? 'existing' : 'new';
      fallbackCol.assessmentId = assessments[0]?.id || '';
    }
  }

  return initialMappings;
}

export function buildGradePreviewRows(
  dataRows: unknown[][],
  nameCol: number,
  idCol: number,
  classCol: number,
  mappings: GradeColumnMapping[],
  candidateStudents: Student[]
): GradePreviewRow[] {
  const activeCols = mappings.filter((m) => m.action !== 'ignore');

  const byId = new Map<string, Student>();
  const byNormName = new Map<string, Student[]>();

  candidateStudents.forEach((st) => {
    if (st.nationalId && st.nationalId.trim()) {
      byId.set(normalizeArabicDigits(st.nationalId.trim()), st);
    }
    const normName = normalizeArabicForMatch(st.name);
    if (normName) {
      const list = byNormName.get(normName) || [];
      list.push(st);
      byNormName.set(normName, list);
    }
  });

  const rows: GradePreviewRow[] = [];

  dataRows.forEach((rawRow, idx) => {
    const rawName = nameCol >= 0 ? String(rawRow[nameCol] ?? '').trim() : '';
    const rawId = idCol >= 0 ? normalizeArabicDigits(String(rawRow[idCol] ?? '').trim()) : '';
    const rawClass = classCol >= 0 ? String(rawRow[classCol] ?? '').trim() : '';

    const scoresByCol: Record<number, number | undefined> = {};
    let hasAnyScore = false;
    activeCols.forEach((col) => {
      const val = parseArabicScore(rawRow[col.colIndex]);
      scoresByCol[col.colIndex] = val;
      if (val !== undefined) hasAnyScore = true;
    });

    if (!rawName && !rawId && !hasAnyScore) return;
    const normRowName = normalizeArabicForMatch(rawName);
    if (
      IGNORED_HEADER_KEYWORDS.some((kw) => normRowName === kw) ||
      normRowName.startsWith('المجموع') ||
      normRowName.startsWith('المتوسط')
    ) {
      return;
    }

    let matchedStudentId: string | null = null;
    let matchMethod: GradePreviewRow['matchMethod'] = 'none';

    if (rawId && byId.has(rawId)) {
      matchedStudentId = byId.get(rawId)!.id;
      matchMethod = 'id';
    } else if (normRowName && byNormName.has(normRowName)) {
      const matches = byNormName.get(normRowName)!;
      matchedStudentId = matches[0].id;
      matchMethod = 'exact_name';
    } else if (normRowName && normRowName.length >= 3) {
      const tokens = normRowName.split(' ').filter((t) => t.length >= 2);
      const partialMatches = candidateStudents.filter((st) => {
        const stNorm = normalizeArabicForMatch(st.name);
        if (stNorm.includes(normRowName) || normRowName.includes(stNorm)) return true;
        return tokens.length >= 2 && tokens.every((t) => stNorm.includes(t));
      });
      if (partialMatches.length === 1) {
        matchedStudentId = partialMatches[0].id;
        matchMethod = 'partial_name';
      }
    }

    rows.push({
      rowIndex: idx + 1,
      rawName,
      rawId,
      rawClass,
      matchedStudentId,
      matchMethod,
      scoresByCol,
    });
  });

  return rows;
}
