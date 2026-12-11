import { useCallback, useEffect, useRef, useState } from 'react';
import {
  TimetableEntry,
  ClassItem,
  TeacherSettings,
  PeriodTimeConfig,
  NotificationSettings,
} from '../types';
import {
  DEFAULT_PERIOD_TIMES,
  DEFAULT_NOTIFICATION_SETTINGS,
} from '../data/initialData';
import {
  attachAutoAudioUnlocker,
  triggerFullPeriodAlert,
  unlockAudioAndSpeech,
  playSchoolBellSound,
  speakArabicAnnouncement,
} from '../utils/notificationSound';

export interface ActivePeriodAlert {
  id: string;
  title: string;
  message: string;
  type: 'start' | 'end' | 'pre';
  classId: string;
  className: string;
  periodNumber: number;
  triggeredAt: string;
}

function timeToMinutes(timeStr: string): number {
  if (!timeStr) return 0;
  const [h, m] = timeStr.split(':').map((v) => parseInt(v, 10) || 0);
  return h * 60 + m;
}

function getLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isWithinCatchupWindow(currentMin: number, targetMin: number, windowMins = 2): boolean {
  return currentMin >= targetMin && currentMin <= targetMin + windowMins;
}

const STORAGE_KEY = 'hissati_triggered_alerts_v1';

export function usePeriodNotifier(
  timetable: TimetableEntry[],
  classes: ClassItem[],
  settings: TeacherSettings,
  showToast: (msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void
) {
  const triggeredKeysRef = useRef<Set<string>>(new Set());
  const [activeAlert, setActiveAlert] = useState<ActivePeriodAlert | null>(null);
  const [audioWasBlocked, setAudioWasBlocked] = useState(false);

  // Hydrate previously triggered alerts for today from sessionStorage
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as string[];
        const todayPrefix = getLocalDateKey(new Date());
        triggeredKeysRef.current = new Set(parsed.filter((k) => k.startsWith(todayPrefix)));
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // Automatically unlock Web Audio API on first user tap/click/key
  useEffect(() => {
    return attachAutoAudioUnlocker();
  }, []);

  // Flash browser tab title while an alert is active
  useEffect(() => {
    if (!activeAlert) return;
    const originalTitle = document.title;
    let toggle = false;
    const interval = setInterval(() => {
      toggle = !toggle;
      document.title = toggle ? `🔔 ${activeAlert.className} — تنبيه الحصة!` : originalTitle;
    }, 1100);

    return () => {
      clearInterval(interval);
      document.title = originalTitle;
    };
  }, [activeAlert]);

  const dismissActiveAlert = useCallback(() => {
    setActiveAlert(null);
    setAudioWasBlocked(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }, []);

  const replayActiveAlertSound = useCallback(async () => {
    if (!activeAlert) return;
    await unlockAudioAndSpeech();
    const played = await playSchoolBellSound(activeAlert.type);
    if (played) {
      setAudioWasBlocked(false);
    }
    if (settings.notifications?.enableTTS ?? true) {
      speakArabicAnnouncement(`${activeAlert.title}. ${activeAlert.message}`);
    }
  }, [activeAlert, settings.notifications?.enableTTS]);

  useEffect(() => {
    const periodTimes: PeriodTimeConfig[] =
      settings.periodTimes && settings.periodTimes.length > 0
        ? settings.periodTimes
        : DEFAULT_PERIOD_TIMES;

    const notifSettings: NotificationSettings = {
      ...DEFAULT_NOTIFICATION_SETTINGS,
      ...(settings.notifications || {}),
    };

    if (!notifSettings.enableAlerts) return;

    const persistKey = (key: string) => {
      triggeredKeysRef.current.add(key);
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(triggeredKeysRef.current)));
      } catch {
        // ignore
      }
    };

    const fireAlert = async (
      key: string,
      title: string,
      message: string,
      alertType: 'start' | 'end' | 'pre',
      toastType: 'info' | 'success' | 'warning',
      entry: TimetableEntry,
      className: string
    ) => {
      persistKey(key);
      const nowTime = new Date().toLocaleTimeString('ar-SA', {
        hour: '2-digit',
        minute: '2-digit',
      });

      setActiveAlert({
        id: key,
        title,
        message,
        type: alertType,
        classId: entry.classId,
        className,
        periodNumber: entry.periodNumber,
        triggeredAt: nowTime,
      });

      showToast(message, toastType);

      const res = await triggerFullPeriodAlert(title, message, alertType, {
        enableSound: notifSettings.enableSound,
        enableTTS: notifSettings.enableTTS,
        enableBrowser: notifSettings.enableBrowserNotifications,
      });

      if (notifSettings.enableSound && !res.soundPlayed) {
        setAudioWasBlocked(true);
      } else {
        setAudioWasBlocked(false);
      }
    };

    const checkSchedule = () => {
      const now = new Date();
      const currentDay = now.getDay();
      const currentMin = now.getHours() * 60 + now.getMinutes();
      const dateStr = getLocalDateKey(now);

      const todayEntries = timetable.filter(
        (t) => t.dayOfWeek === currentDay && t.classId && t.classId.trim() !== ''
      );

      for (const entry of todayEntries) {
        const pConfig = periodTimes.find((p) => p.periodNumber === entry.periodNumber);
        if (!pConfig) continue;

        const classItem = classes.find((c) => c.id === entry.classId);
        const className = classItem ? classItem.name : 'فصل غير محدد';

        const startMin = timeToMinutes(pConfig.startTime);
        const endMin = timeToMinutes(pConfig.endTime);
        const preMinutes = notifSettings.preClassMinutes || 5;

        // 1. Class Start Bell (checked before pre-class so exact start wins if windows overlap)
        if (notifSettings.enableClassStartBell && isWithinCatchupWindow(currentMin, startMin, 2)) {
          const key = `${dateStr}-p${entry.periodNumber}-start`;
          if (!triggeredKeysRef.current.has(key)) {
            void fireAlert(
              key,
              `جرس بداية الحصة ${entry.periodNumber}`,
              `حان الآن موعد حصة: ${className}`,
              'start',
              'success',
              entry,
              className
            );
            continue;
          }
        }

        // 2. Pre-Class Alert
        if (
          notifSettings.enablePreClassAlert &&
          isWithinCatchupWindow(currentMin, startMin - preMinutes, 1)
        ) {
          const key = `${dateStr}-p${entry.periodNumber}-prestart`;
          if (!triggeredKeysRef.current.has(key)) {
            void fireAlert(
              key,
              `تنبيه قرب بداية الحصة ${entry.periodNumber}`,
              `متبقي ${preMinutes} دقائق على بداية حصة: ${className} (${pConfig.startTime})`,
              'pre',
              'info',
              entry,
              className
            );
          }
        }

        // 3. Class End Bell
        if (notifSettings.enableClassEndBell && isWithinCatchupWindow(currentMin, endMin, 2)) {
          const key = `${dateStr}-p${entry.periodNumber}-end`;
          if (!triggeredKeysRef.current.has(key)) {
            void fireAlert(
              key,
              `جرس نهاية الحصة ${entry.periodNumber}`,
              `انتهت الآن الحصة ${entry.periodNumber} (${className})`,
              'end',
              'info',
              entry,
              className
            );
            continue;
          }
        }

        // 4. Pre-End Alert (5 mins before end)
        if (notifSettings.enablePreEndAlert && isWithinCatchupWindow(currentMin, endMin - 5, 1)) {
          const key = `${dateStr}-p${entry.periodNumber}-preend`;
          if (!triggeredKeysRef.current.has(key)) {
            void fireAlert(
              key,
              `تنبيه قرب نهاية الحصة ${entry.periodNumber}`,
              `متبقي 5 دقائق على نهاية حصة: ${className}`,
              'pre',
              'warning',
              entry,
              className
            );
          }
        }
      }
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkSchedule();
      }
    };

    checkSchedule();
    const interval = setInterval(checkSchedule, 10000);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [timetable, classes, settings, showToast]);

  return {
    activeAlert,
    audioWasBlocked,
    dismissActiveAlert,
    replayActiveAlertSound,
  };
}
