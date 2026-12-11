import { ClassItem, PeriodTimeConfig, TimetableEntry } from '../types';

const ICS_DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatLocalICSDateTime(date: Date, timeStr: string): string {
  const [hStr, mStr] = (timeStr || '07:00').split(':');
  const h = parseInt(hStr, 10) || 0;
  const m = parseInt(mStr, 10) || 0;
  return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}T${pad2(h)}${pad2(m)}00`;
}

function formatUTCStamp(date: Date): string {
  return (
    date.getUTCFullYear() +
    pad2(date.getUTCMonth() + 1) +
    pad2(date.getUTCDate()) +
    'T' +
    pad2(date.getUTCHours()) +
    pad2(date.getUTCMinutes()) +
    pad2(date.getUTCSeconds()) +
    'Z'
  );
}

function getNextDateForWeekday(targetDayOfWeek: number): Date {
  const base = new Date();
  base.setHours(0, 0, 0, 0);
  const diff = (targetDayOfWeek - base.getDay() + 7) % 7;
  base.setDate(base.getDate() + diff);
  return base;
}

function escapeICSText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

export interface CompactCalendarEvent {
  d: number; // dayOfWeek 0..6
  p: number; // periodNumber
  c: string; // className
  s: string; // startTime HH:MM
  e: string; // endTime HH:MM
}

export function buildCompactCalendarPayload(
  timetable: TimetableEntry[],
  classes: ClassItem[],
  periodTimes: PeriodTimeConfig[],
  preClassMinutes: number = 5,
  schoolName: string = 'حصتي الرياضية'
): { count: number; encoded: string } {
  const validEntries = timetable.filter((t) => t.classId && t.classId.trim() !== '');
  const events: CompactCalendarEvent[] = [];

  validEntries.forEach((entry) => {
    const pConfig = periodTimes.find((p) => p.periodNumber === entry.periodNumber);
    if (!pConfig?.startTime || !pConfig?.endTime) return;
    const cls = classes.find((c) => c.id === entry.classId);
    events.push({
      d: entry.dayOfWeek,
      p: entry.periodNumber,
      c: cls ? cls.name : entry.classId,
      s: pConfig.startTime,
      e: pConfig.endTime,
    });
  });

  if (events.length === 0) return { count: 0, encoded: '' };

  const json = JSON.stringify({
    n: schoolName,
    pre: Math.max(1, preClassMinutes || 5),
    ev: events,
  });

  // UTF-8 safe base64url encoding
  const utf8Bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < utf8Bytes.length; i++) {
    bin += String.fromCharCode(utf8Bytes[i]);
  }
  const base64url = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return { count: events.length, encoded: base64url };
}

export function exportTimetableToICS(
  timetable: TimetableEntry[],
  classes: ClassItem[],
  periodTimes: PeriodTimeConfig[],
  preClassMinutes: number = 5,
  schoolName: string = 'حصتي الرياضية'
): number {
  const validEntries = timetable.filter((t) => t.classId && t.classId.trim() !== '');
  if (validEntries.length === 0) return 0;

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
  const isIOS =
    /iphone|ipad|ipod/.test(ua) ||
    (typeof document !== 'undefined' && ua.includes('mac') && 'ontouchend' in document);

  // On iOS Safari / Home Screen PWA, navigating directly to an inline text/calendar endpoint
  // opens Apple Calendar's native "Add All Events" sheet instead of saving to the Files app.
  if (isIOS) {
    const { count, encoded } = buildCompactCalendarPayload(
      timetable,
      classes,
      periodTimes,
      preClassMinutes,
      schoolName
    );
    if (count === 0) return 0;
    window.location.assign(`/api/calendar.ics?d=${encodeURIComponent(encoded)}`);
    return count;
  }

  const nowStamp = formatUTCStamp(new Date());
  const safePreMins = Math.max(1, preClassMinutes || 5);

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Hissati PE//School Timetable Alarms//AR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeICSText(`جدول حصص ${schoolName}`)}`,
  ];

  let count = 0;

  validEntries.forEach((entry, idx) => {
    const pConfig = periodTimes.find((p) => p.periodNumber === entry.periodNumber);
    if (!pConfig?.startTime || !pConfig?.endTime) return;

    const cls = classes.find((c) => c.id === entry.classId);
    const className = cls ? cls.name : entry.classId;
    const dayCode = ICS_DAYS[entry.dayOfWeek] || 'SU';
    const firstDate = getNextDateForWeekday(entry.dayOfWeek);

    const dtStart = formatLocalICSDateTime(firstDate, pConfig.startTime);
    const dtEnd = formatLocalICSDateTime(firstDate, pConfig.endTime);

    const summary = `حصة ${entry.periodNumber}: ${className}`;
    const description = `موعد حصة التربية البدنية - ${className} (الحصة ${entry.periodNumber})`;

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:hissati-d${entry.dayOfWeek}-p${entry.periodNumber}-${idx}@hissati.app`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART:${dtStart}`);
    lines.push(`DTEND:${dtEnd}`);
    lines.push(`RRULE:FREQ=WEEKLY;BYDAY=${dayCode}`);
    lines.push(`SUMMARY:${escapeICSText(summary)}`);
    lines.push(`DESCRIPTION:${escapeICSText(description)}`);
    lines.push('BEGIN:VALARM');
    lines.push('ACTION:DISPLAY');
    lines.push(`DESCRIPTION:${escapeICSText(`تستعد لحصة ${className} بعد ${safePreMins} دقائق`)}`);
    lines.push(`TRIGGER:-PT${safePreMins}M`);
    lines.push('END:VALARM');
    lines.push('BEGIN:VALARM');
    lines.push('ACTION:DISPLAY');
    lines.push(`DESCRIPTION:${escapeICSText(`حان الآن موعد حصة ${className}`)}`);
    lines.push('TRIGGER:PT0M');
    lines.push('END:VALARM');
    lines.push('END:VEVENT');

    count++;
  });

  lines.push('END:VCALENDAR');

  if (count === 0) return 0;

  const icsContent = lines.join('\r\n');
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'جدول_تنبيهات_الحصص.ics';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return count;
}
