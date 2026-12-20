import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudRain,
  CloudSnow,
  Copy,
  ExternalLink,
  Flame,
  Link2,
  MapPin,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Sun,
  Upload,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import type { CanvasObject, TodoTask } from '../../types/anywhere';
import { useAppState } from '../../state/AppStateContext';
import { getMonthlyWallpaper, MONTHLY_WALLPAPERS } from '../../data/monthlyWallpapers';
import { CLOCK_DARK_GRADIENTS, STREAK_COLORS } from '../../data/themes';
import { useResolvedMediaUrl } from '../../hooks/useResolvedMediaUrl';
import { SharedTodoList } from '../SharedTodoList';
import { playGentleCompletionChime } from '../../utils/soundChime';
import {
  connectGoogleCalendarAndTasks,
  deleteGoogleTask,
  fetchGoogleTasks,
  fetchIcsCalendarData,
  fetchOpenMeteoWeatherWeb,
  geocodeOpenMeteoWeb,
  getGoogleOAuthTargetHint,
  parseIcsCalendarData,
  pushGoogleTask,
  syncGoogleMonthEvents,
} from '../../utils/webNetService';

export type ClockAlignment8 =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'center-left'
  | 'center'
  | 'center-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export const COUNTDOWN_GRADIENTS = [
  { id: 'indigo-violet', name: 'Midnight Indigo', css: 'linear-gradient(135deg, #312e81 0%, #7c3aed 100%)' },
  { id: 'sunset-coral', name: 'Sunset Coral', css: 'linear-gradient(135deg, #f97316 0%, #ec4899 100%)' },
  { id: 'ocean-breeze', name: 'Ocean Breeze', css: 'linear-gradient(135deg, #0284c7 0%, #14b8a6 100%)' },
  { id: 'emerald-pine', name: 'Forest Moss', css: 'linear-gradient(135deg, #065f46 0%, #10b981 100%)' },
  { id: 'amber-glow', name: 'Amber Glow', css: 'linear-gradient(135deg, #b45309 0%, #f59e0b 100%)' },
  { id: 'berry-twilight', name: 'Berry Twilight', css: 'linear-gradient(135deg, #831843 0%, #6366f1 100%)' },
  { id: 'rose-peach', name: 'Warm Rose', css: 'linear-gradient(135deg, #e11d48 0%, #fb923c 100%)' },
  { id: 'slate-graphite', name: 'Obsidian Slate', css: 'linear-gradient(135deg, #0f172a 0%, #334155 100%)' },
];

/* ---------------- 1. LANDSCAPE / DIGITAL CLOCK (8-DIRECTION ALIGNMENT) ---------------- */
export const LandscapeClockWidget: React.FC<{ obj: CanvasObject; interactive?: boolean }> = ({
  obj,
}) => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const cfg = obj.widgetConfig || {};
  const rawAlign = String(cfg.align || 'bottom-left');
  const align: ClockAlignment8 = (
    rawAlign === 'left'
      ? 'bottom-left'
      : rawAlign === 'right'
      ? 'bottom-right'
      : rawAlign
  ) as ClockAlignment8;
  const use24Hour = Boolean(cfg.use24Hour);

  const localResolved = useResolvedMediaUrl(cfg.wallpaperSource === 'local' ? cfg.localPath : '');
  const gradientBg = useMemo(() => {
    if (cfg.wallpaperSource === 'gradient' || !cfg.wallpaperSource || cfg.wallpaperSource === 'monthly') {
      const found = CLOCK_DARK_GRADIENTS.find((g) => g.id === cfg.gradientId);
      if (found) return found.css;
      if (cfg.wallpaperSource === 'monthly' && cfg.monthlyKey) {
        const idx = Math.max(0, (parseInt(String(cfg.monthlyKey), 10) || 1) - 1) % CLOCK_DARK_GRADIENTS.length;
        return CLOCK_DARK_GRADIENTS[idx].css;
      }
      return CLOCK_DARK_GRADIENTS[0].css;
    }
    return '';
  }, [cfg.wallpaperSource, cfg.gradientId, cfg.monthlyKey]);

  const wallpaperUrl = useMemo(() => {
    if (cfg.wallpaperSource === 'local' && localResolved) return localResolved;
    if (cfg.wallpaperSource === 'url' && cfg.imageUrl) return cfg.imageUrl;
    return '';
  }, [cfg.wallpaperSource, localResolved, cfg.imageUrl]);

  const timeStr = now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: !use24Hour,
  });
  const dateStr = now.toLocaleDateString([], {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div className={`ad-landscape-clock dir-${align}`}>
      <div
        className="ad-landscape-bg"
        style={
          wallpaperUrl
            ? { backgroundImage: `url("${wallpaperUrl}")`, backgroundPosition: 'center center' }
            : { background: gradientBg || CLOCK_DARK_GRADIENTS[0].css }
        }
      />
      <div className="ad-landscape-scrim" />
      <div className="ad-landscape-content">
        <div className="ad-landscape-time">{timeStr}</div>
        <div className="ad-landscape-date">{dateStr}</div>
      </div>
    </div>
  );
};

/* ---------------- 2. ANALOG CLOCK (NUMBERS 1..12 + 1s DISCRETE TICK) ---------------- */
export const AnalogClockWidget: React.FC<{ obj: CanvasObject }> = ({ obj }) => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    // Sync closely to top of each second so the discrete second hand ticks cleanly
    const id = window.setInterval(() => setNow(new Date()), 200);
    return () => window.clearInterval(id);
  }, []);

  const cfg = obj.widgetConfig || {};
  const showSeconds = cfg.showSeconds !== false;
  const showDateWindow = cfg.showDateWindow !== false;

  const sec = now.getSeconds(); // Discrete integer seconds -> ticks second by second!
  const min = now.getMinutes() + sec / 60;
  const hr = (now.getHours() % 12) + min / 60;

  const weekday = now.toLocaleDateString([], { weekday: 'short' }).toUpperCase();
  const dayNum = now.getDate();

  return (
    <div className="ad-analog-clock-wrap">
      <svg viewBox="0 0 220 220" className="ad-analog-svg">
        <defs>
          <filter id={`ac-shadow-${obj.id}`} x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow dx="0" dy="4" stdDeviation="6" floodOpacity="0.16" />
          </filter>
        </defs>
        <circle
          cx="110"
          cy="110"
          r="98"
          className="ad-analog-face"
          filter={`url(#ac-shadow-${obj.id})`}
        />
        <circle cx="110" cy="110" r="92" className="ad-analog-rim" />

        {Array.from({ length: 60 }).map((_, i) => {
          const angle = (i * 6 * Math.PI) / 180;
          const isHour = i % 5 === 0;
          const r1 = isHour ? 83 : 86;
          const r2 = 90;
          return (
            <line
              key={i}
              x1={110 + r1 * Math.sin(angle)}
              y1={110 - r1 * Math.cos(angle)}
              x2={110 + r2 * Math.sin(angle)}
              y2={110 - r2 * Math.cos(angle)}
              className={isHour ? 'ad-analog-tick-hour' : 'ad-analog-tick-min'}
            />
          );
        })}

        {/* Clock Numbers 1..12 */}
        {Array.from({ length: 12 }).map((_, idx) => {
          const num = idx + 1;
          const angle = (num * 30 * Math.PI) / 180;
          const r = 70;
          const x = 110 + r * Math.sin(angle);
          const y = 110 - r * Math.cos(angle);
          return (
            <text
              key={num}
              x={x}
              y={y}
              textAnchor="middle"
              dominantBaseline="central"
              className="ad-analog-number"
            >
              {num}
            </text>
          );
        })}

        {/* Weekday / date window centered vertically on the right side of the dial */}
        {showDateWindow && (
          <g transform="translate(132, 100)">
            <rect x="0" y="0" width="38" height="20" rx="5" className="ad-analog-date-box" />
            <text x="19" y="13.5" textAnchor="middle" className="ad-analog-date-text">
              {weekday} {dayNum}
            </text>
          </g>
        )}

        {/* Hour hand */}
        <line
          x1="110"
          y1="118"
          x2="110"
          y2="62"
          strokeWidth="5"
          strokeLinecap="round"
          className="ad-analog-hand-hour"
          transform={`rotate(${hr * 30} 110 110)`}
        />
        {/* Minute hand */}
        <line
          x1="110"
          y1="120"
          x2="110"
          y2="42"
          strokeWidth="3.5"
          strokeLinecap="round"
          className="ad-analog-hand-min"
          transform={`rotate(${min * 6} 110 110)`}
        />
        {/* Second hand: discrete 6° per second tick */}
        {showSeconds && (
          <line
            x1="110"
            y1="128"
            x2="110"
            y2="34"
            strokeWidth="1.6"
            strokeLinecap="round"
            className="ad-analog-hand-sec"
            transform={`rotate(${sec * 6} 110 110)`}
          />
        )}
        <circle cx="110" cy="110" r="4.5" className="ad-analog-pivot" />
      </svg>
    </div>
  );
};

/* ---------------- 3. DIGITAL TIMER ---------------- */
export const DigitalTimerWidget: React.FC<{ obj: CanvasObject }> = ({ obj }) => {
  const { activeSpace, updateObject } = useAppState();
  const cfg = obj.widgetConfig || {};
  const durationSec = Math.max(10, Number(cfg.durationSeconds ?? 300));
  const chimeEnabled = cfg.chimeEnabled !== false;

  const [remaining, setRemaining] = useState(durationSec);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) setRemaining(durationSec);
  }, [durationSec]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          setRunning(false);
          if (chimeEnabled) playGentleCompletionChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, chimeEnabled]);

  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  const hrs = Math.floor(mins / 60);
  const display =
    hrs > 0
      ? `${String(hrs).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
      : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  return (
    <div className="ad-widget-card ad-timer-widget">
      <div className="ad-widget-head">
        <span className="ad-widget-title">Digital Timer</span>
        <button
          type="button"
          className="ad-icon-ghost-btn"
          title={chimeEnabled ? 'Chime enabled (6s)' : 'Chime muted'}
          onClick={() =>
            updateObject(activeSpace.id, obj.id, {
              widgetConfig: { ...cfg, chimeEnabled: !chimeEnabled },
            })
          }
        >
          {chimeEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
        </button>
      </div>
      <div className="ad-timer-center">
        <div className="ad-timer-digits">{display}</div>
        <div className="ad-timer-controls">
          <button
            type="button"
            className="ad-btn-primary"
            onClick={() => {
              if (remaining === 0) setRemaining(durationSec);
              setRunning((r) => !r);
            }}
          >
            {running ? <Pause size={14} /> : <Play size={14} />}
            <span>{running ? 'Pause' : 'Start'}</span>
          </button>
          <button
            type="button"
            className="ad-btn-ghost"
            onClick={() => {
              setRunning(false);
              setRemaining(durationSec);
            }}
            title="Reset"
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};

/* ---------------- 4. POMODORO ---------------- */
export const PomodoroWidget: React.FC<{ obj: CanvasObject }> = ({ obj }) => {
  const { activeSpace, updateObject } = useAppState();
  const cfg = obj.widgetConfig || {};
  const focusMin = Math.max(1, Number(cfg.focusMinutes ?? 25));
  const breakMin = Math.max(1, Number(cfg.breakMinutes ?? 5));
  const completedSessions = Number(cfg.completedSessions ?? 0);

  const [phase, setPhase] = useState<'focus' | 'break'>('focus');
  const [remaining, setRemaining] = useState(focusMin * 60);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) {
      setRemaining((phase === 'focus' ? focusMin : breakMin) * 60);
    }
  }, [focusMin, breakMin, phase]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          setRunning(false);
          playGentleCompletionChime();
          if (phase === 'focus') {
            updateObject(activeSpace.id, obj.id, {
              widgetConfig: { ...cfg, completedSessions: completedSessions + 1 },
            });
            setPhase('break');
            return breakMin * 60;
          } else {
            setPhase('focus');
            return focusMin * 60;
          }
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, phase, focusMin, breakMin, completedSessions, activeSpace.id, obj.id, cfg, updateObject]);

  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;

  return (
    <div className="ad-widget-card ad-pomodoro-widget">
      <div className="ad-widget-head">
        <div className="ad-pomo-tabs">
          <button
            type="button"
            className={`ad-pill-tab ${phase === 'focus' ? 'active' : ''}`}
            onClick={() => {
              setRunning(false);
              setPhase('focus');
            }}
          >
            Focus {focusMin}m
          </button>
          <button
            type="button"
            className={`ad-pill-tab ${phase === 'break' ? 'active' : ''}`}
            onClick={() => {
              setRunning(false);
              setPhase('break');
            }}
          >
            Break {breakMin}m
          </button>
        </div>
        <span className="ad-badge" title="Completed focus sessions">
          🍅 {completedSessions}
        </span>
      </div>

      <div className="ad-timer-center">
        <div className="ad-timer-digits">
          {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
        </div>
        <div className="ad-timer-controls">
          <button type="button" className="ad-btn-primary" onClick={() => setRunning((r) => !r)}>
            {running ? <Pause size={14} /> : <Play size={14} />}
            <span>{running ? 'Pause' : 'Start'}</span>
          </button>
          <button
            type="button"
            className="ad-btn-ghost"
            onClick={() => {
              setRunning(false);
              setRemaining((phase === 'focus' ? focusMin : breakMin) * 60);
            }}
            title="Reset"
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};

/* ---------------- 5. COUNTDOWN (PREDEFINED GRADIENTS ONLY) ---------------- */
export const CountdownWidget: React.FC<{ obj: CanvasObject }> = ({ obj }) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const cfg = obj.widgetConfig || {};
  const eventName = cfg.eventName || 'Launch Day';
  const eventIcon = cfg.eventIcon || '✨';
  const defaultTarget = new Date(new Date().getFullYear() + 1, 0, 1, 0, 0, 0).toISOString().slice(0, 16);
  const targetStr = cfg.targetDateTime || defaultTarget;
  const targetMs = new Date(targetStr).getTime();
  const diffMs = Math.max(0, targetMs - now);

  const oneDayMs = 24 * 60 * 60 * 1000;
  const isFinalDay = diffMs < oneDayMs;
  const daysRemaining = Math.ceil(diffMs / oneDayMs);
  const hrs = Math.floor(diffMs / 3600000);
  const mins = Math.floor((diffMs % 3600000) / 60000);
  const secs = Math.floor((diffMs % 60000) / 1000);

  const grad =
    COUNTDOWN_GRADIENTS.find((g) => g.id === cfg.gradientId)?.css ||
    cfg.backgroundColor ||
    COUNTDOWN_GRADIENTS[0].css;

  return (
    <div className="ad-widget-card ad-countdown-widget" style={{ background: grad }}>
      <div className="ad-countdown-body">
        <div className="ad-countdown-label">
          <span>{eventIcon}</span>
          <span>{eventName}</span>
        </div>
        {diffMs === 0 ? (
          <div className="ad-countdown-value">Arrived!</div>
        ) : !isFinalDay ? (
          <div className="ad-countdown-days">
            <span className="ad-countdown-big">{daysRemaining}</span>
            <span className="ad-countdown-unit">{daysRemaining === 1 ? 'day left' : 'days left'}</span>
          </div>
        ) : (
          <div className="ad-countdown-hms">
            {String(hrs).padStart(2, '0')}:{String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
          </div>
        )}
      </div>
    </div>
  );
};

/* ---------------- 6. CALENDAR (CLASSIC TABLETOP SPIRAL DESK CALENDAR + EASY GOOGLE SYNC) ---------------- */
export const CalendarWidget: React.FC = () => {
  const {
    state,
    setDateTasks,
    mergeCalendarTasks,
    updateGoogleCalendar,
    launchTarget,
  } = useAppState();
  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedKey, setSelectedKey] = useState(() => {
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
      today.getDate()
    ).padStart(2, '0')}`;
  });
  const [googlePanelOpen, setGooglePanelOpen] = useState(false);
  const [connectTab, setConnectTab] = useState<'oauth' | 'ical'>(
    state.googleCalendar.icalUrl && !state.googleCalendar.clientId ? 'ical' : 'oauth'
  );
  const [clientIdInput, setClientIdInput] = useState(state.googleCalendar.clientId || '');
  const [icalUrlInput, setIcalUrlInput] = useState(state.googleCalendar.icalUrl || '');
  const [originCopied, setOriginCopied] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [syncNote, setSyncNote] = useState('');
  const [yearPickerOpen, setYearPickerOpen] = useState(false);
  const [yearPageStart, setYearPageStart] = useState(() => Math.floor(today.getFullYear() / 12) * 12);
  const yearPickerRef = useRef<HTMLDivElement | null>(null);
  const taskSyncTimersRef = useRef<Record<string, number>>({});
  const latestTasksRef = useRef<Record<string, TodoTask[]>>(state.calendarTasks);
  latestTasksRef.current = state.calendarTasks;

  useEffect(() => {
    if (!yearPickerOpen) return;
    const onPointerDown = (ev: PointerEvent) => {
      if (yearPickerRef.current && !yearPickerRef.current.contains(ev.target as Node)) {
        setYearPickerOpen(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setYearPickerOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [yearPickerOpen]);

  const artwork = MONTHLY_WALLPAPERS[viewMonth];
  const monthName = new Date(viewYear, viewMonth, 1).toLocaleDateString([], { month: 'long' });
  const isCurrentMonthView =
    viewYear === today.getFullYear() && viewMonth === today.getMonth();

  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const shiftMonth = (delta: number) => {
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  const jumpToToday = () => {
    const t = new Date();
    setViewYear(t.getFullYear());
    setViewMonth(t.getMonth());
    setSelectedKey(
      `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(
        t.getDate()
      ).padStart(2, '0')}`
    );
  };

  const gCal = state.googleCalendar;
  const hasValidToken = Boolean(gCal.accessToken && (!gCal.expiresAt || gCal.expiresAt > Date.now()));
  const hasIcalFeed = Boolean(gCal.icalUrl);
  const isConnected = hasValidToken || hasIcalFeed;

  const runSync = async (tokenOverride?: string) => {
    const token = tokenOverride || gCal.accessToken;
    if (!token && gCal.icalUrl) {
      setSyncing(true);
      setSyncError('');
      setSyncNote('');
      try {
        const parsed = await fetchIcsCalendarData(gCal.icalUrl);
        const evCount = Object.values(parsed.events).reduce((s, arr) => s + arr.length, 0);
        const taskCount = Object.values(parsed.tasks).reduce((s, arr) => s + arr.length, 0);
        updateGoogleCalendar({
          events: { ...gCal.events, ...parsed.events },
          lastSyncedAt: Date.now(),
        });
        if (taskCount > 0) mergeCalendarTasks(parsed.tasks);
        setSyncNote(
          taskCount > 0
            ? `Synced ${evCount} events & ${taskCount} tasks`
            : `Synced ${evCount} events (.ics feeds are Events-only; use Google Sign-In for 2-way Tasks)`
        );
      } catch (err: any) {
        setSyncError(err?.message || 'iCal feed sync failed (try exporting .ics file)');
      } finally {
        setSyncing(false);
      }
      return;
    }
    if (!token) return;
    setSyncing(true);
    setSyncError('');
    setSyncNote('');
    try {
      const [eventsMap, tasksMap] = await Promise.all([
        syncGoogleMonthEvents(token, viewYear, viewMonth),
        fetchGoogleTasks(token),
      ]);
      updateGoogleCalendar({
        events: { ...gCal.events, ...eventsMap },
        lastSyncedAt: Date.now(),
      });
      mergeCalendarTasks(tasksMap);
      const evCount = Object.values(eventsMap).reduce((s, arr) => s + arr.length, 0);
      const taskCount = Object.values(tasksMap).reduce((s, arr) => s + arr.length, 0);
      setSyncNote(`Synced ${evCount} events & ${taskCount} Google Tasks`);
    } catch (err: any) {
      setSyncError(err?.message || 'Sync failed');
    } finally {
      setSyncing(false);
    }
  };

  const handleConnectGoogle = async () => {
    if (!clientIdInput.trim()) {
      setSyncError('Paste a Google OAuth Client ID, or switch to the Quick .ics / Link tab.');
      return;
    }
    setSyncing(true);
    setSyncError('');
    try {
      updateGoogleCalendar({ clientId: clientIdInput.trim() });
      const res = await connectGoogleCalendarAndTasks(clientIdInput.trim());
      updateGoogleCalendar({
        clientId: clientIdInput.trim(),
        accessToken: res.accessToken,
        expiresAt: res.expiresAt,
        userEmail: res.email,
      });
      await runSync(res.accessToken);
      setGooglePanelOpen(false);
    } catch (err: any) {
      setSyncError(err?.message || 'Google sign-in failed');
    } finally {
      setSyncing(false);
    }
  };

  const handleConnectIcal = async () => {
    const trimmed = icalUrlInput.trim();
    if (!trimmed) {
      setSyncError('Paste your Google Calendar Secret iCal URL first.');
      return;
    }
    setSyncing(true);
    setSyncError('');
    setSyncNote('');
    try {
      const parsed = await fetchIcsCalendarData(trimmed);
      const evCount = Object.values(parsed.events).reduce((s, arr) => s + arr.length, 0);
      const taskCount = Object.values(parsed.tasks).reduce((s, arr) => s + arr.length, 0);
      updateGoogleCalendar({
        icalUrl: trimmed,
        events: { ...gCal.events, ...parsed.events },
        lastSyncedAt: Date.now(),
      });
      if (taskCount > 0) mergeCalendarTasks(parsed.tasks);
      setSyncNote(
        taskCount > 0
          ? `Synced ${evCount} events & ${taskCount} tasks`
          : `Synced ${evCount} events (.ics feeds are Events-only; use Google Sign-In for 2-way Tasks)`
      );
      if (evCount > 0 || taskCount > 0) setGooglePanelOpen(false);
    } catch (err: any) {
      setSyncError(err?.message || 'Failed to load iCal link');
    } finally {
      setSyncing(false);
    }
  };

  const handleImportIcsFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseIcsCalendarData(text);
      const evCount = Object.values(parsed.events).reduce((sum, arr) => sum + arr.length, 0);
      const taskCount = Object.values(parsed.tasks).reduce((sum, arr) => sum + arr.length, 0);
      if (evCount === 0 && taskCount === 0) {
        setSyncError('No calendar events or tasks found in that .ics file.');
        return;
      }
      updateGoogleCalendar({
        events: { ...gCal.events, ...parsed.events },
        lastSyncedAt: Date.now(),
      });
      if (taskCount > 0) mergeCalendarTasks(parsed.tasks);
      setSyncError('');
      setSyncNote(`Imported ${evCount} events${taskCount ? ` & ${taskCount} tasks` : ''}`);
      setGooglePanelOpen(false);
    } catch {
      setSyncError('Could not read .ics file.');
    } finally {
      e.target.value = '';
    }
  };

  const disconnectGoogle = () => {
    updateGoogleCalendar({
      accessToken: undefined,
      expiresAt: undefined,
      userEmail: undefined,
      icalUrl: undefined,
    });
    setIcalUrlInput('');
    setSyncError('');
    setSyncNote('');
  };

  const selectedTasks = state.calendarTasks[selectedKey] ?? [];
  const selectedEvents = gCal.events[selectedKey] ?? [];

  const handleTasksChange = (next: TodoTask[]) => {
    const prevTasks = selectedTasks;
    const dateForSync = selectedKey;
    setDateTasks(dateForSync, next);

    if (!hasValidToken || !gCal.accessToken) return;
    const token = gCal.accessToken;
    const prevMap = new Map(prevTasks.map((t) => [t.id, t]));
    const nextIds = new Set(next.map((t) => t.id));

    // Delete removed tasks from Google Tasks
    for (const prev of prevTasks) {
      if (!nextIds.has(prev.id) && prev.googleTaskId) {
        if (taskSyncTimersRef.current[prev.id]) {
          window.clearTimeout(taskSyncTimersRef.current[prev.id]);
          delete taskSyncTimersRef.current[prev.id];
        }
        void deleteGoogleTask(token, prev.googleTaskId);
      }
    }

    // Create or update added/modified tasks (debounced cleanly per task so typing doesn't duplicate)
    for (const task of next) {
      const prev = prevMap.get(task.id);
      if (!prev || prev.completed !== task.completed || prev.text !== task.text) {
        if (!task.text.trim()) continue;
        const immediate = !prev || prev.completed !== task.completed;
        if (taskSyncTimersRef.current[task.id]) {
          window.clearTimeout(taskSyncTimersRef.current[task.id]);
        }
        const runPush = async () => {
          delete taskSyncTimersRef.current[task.id];
          const currentList = latestTasksRef.current[dateForSync] ?? next;
          const liveTask = currentList.find((item) => item.id === task.id) || task;
          if (!liveTask.text.trim()) return;
          const gid = await pushGoogleTask(
            token,
            liveTask.text,
            dateForSync,
            liveTask.completed,
            liveTask.googleTaskId
          ).catch(() => liveTask.googleTaskId);
          if (gid && gid !== liveTask.googleTaskId) {
            const refreshed = latestTasksRef.current[dateForSync] ?? currentList;
            setDateTasks(
              dateForSync,
              refreshed.map((n) => (n.id === liveTask.id ? { ...n, googleTaskId: gid } : n))
            );
          }
        };
        if (immediate) {
          void runPush();
        } else {
          taskSyncTimersRef.current[task.id] = window.setTimeout(() => void runPush(), 420);
        }
      }
    }
  };

  return (
    <div className="ad-widget-card ad-calendar-widget ad-tabletop-calendar">
      {/* Classic Twin-Wire Spiral Binding Mounted on the Very Top */}
      <div className="ad-cal-spiral-spine" aria-hidden="true">
        {Array.from({ length: 10 }).map((_, idx) => (
          <div key={idx} className="ad-cal-spiral-coil">
            <span className="ad-cal-spiral-wire" />
            <span className="ad-cal-spiral-hole" />
          </div>
        ))}
      </div>

      {/* Top Monthly Watercolor Header Page */}
      <div
        className="ad-calendar-banner ad-cal-easel-top"
        style={{ backgroundImage: `url("${artwork.dataUrl}")` }}
      >
        <div className="ad-cal-top-bar">
          <div className="ad-cal-year-wrap" ref={yearPickerRef}>
            <button
              type="button"
              className={`ad-cal-year-pill ${yearPickerOpen ? 'is-open' : ''}`}
              onClick={() => {
                setYearPageStart(Math.floor(viewYear / 12) * 12);
                setYearPickerOpen((v) => !v);
              }}
              aria-haspopup="listbox"
              aria-expanded={yearPickerOpen}
              aria-label={`Select year (${viewYear})`}
              title="Select year"
            >
              {viewYear}
            </button>
            {yearPickerOpen && (
              <div className="ad-cal-year-popover" role="listbox" aria-label="Choose year">
                <div className="ad-cal-year-pop-head">
                  <button
                    type="button"
                    className="ad-cal-year-nav"
                    onClick={() => setYearPageStart((y) => y - 12)}
                    aria-label="Previous years"
                  >
                    <ChevronLeft size={12} />
                  </button>
                  <span>
                    {yearPageStart}–{yearPageStart + 11}
                  </span>
                  <button
                    type="button"
                    className="ad-cal-year-nav"
                    onClick={() => setYearPageStart((y) => y + 12)}
                    aria-label="Next years"
                  >
                    <ChevronRight size={12} />
                  </button>
                </div>
                <div className="ad-cal-year-grid">
                  {Array.from({ length: 12 }, (_, idx) => {
                    const y = yearPageStart + idx;
                    const selected = y === viewYear;
                    const current = y === today.getFullYear();
                    return (
                      <button
                        key={y}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        className={`ad-cal-year-opt ${selected ? 'is-selected' : ''} ${
                          current ? 'is-current' : ''
                        }`}
                        onClick={() => {
                          setViewYear(y);
                          setYearPickerOpen(false);
                        }}
                      >
                        {y}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          <div className="ad-head-actions">
            {!isCurrentMonthView && (
              <button
                type="button"
                className="ad-cal-pill-btn"
                onClick={jumpToToday}
                title="Jump to current month"
              >
                Today
              </button>
            )}
            <button
              type="button"
              className={`ad-cal-pill-btn ${isConnected ? 'is-connected' : ''}`}
              onClick={() => setGooglePanelOpen((v) => !v)}
              title={
                hasValidToken
                  ? `Connected: ${gCal.userEmail || 'Google Calendar & Tasks'}`
                  : hasIcalFeed
                  ? 'Synced via Google iCal feed'
                  : 'Connect Google Calendar & Tasks'
              }
            >
              <CalendarCheck size={11} />
              <span>{hasValidToken ? 'Google Synced' : hasIcalFeed ? 'iCal Linked' : 'Google Sync'}</span>
            </button>
            {isConnected && (
              <button
                type="button"
                className="ad-cal-arrow"
                onClick={() => runSync()}
                title="Sync now"
                aria-label="Sync Google Calendar"
              >
                <RefreshCw size={11} className={syncing ? 'ad-spin' : ''} />
              </button>
            )}
          </div>
        </div>

        <div className="ad-calendar-header">
          <button
            type="button"
            className="ad-cal-arrow"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
          >
            <ChevronLeft size={15} />
          </button>
          <div className="ad-cal-title-block">
            <span className="ad-cal-month">{monthName}</span>
          </div>
          <button
            type="button"
            className="ad-cal-arrow"
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>

      {/* Easy Google Calendar Connection Drawer */}
      {googlePanelOpen && (
        <div className="ad-gcal-sync-drawer">
          <div className="ad-inline-between">
            <strong>Connect Google Calendar</strong>
            <div className="ad-head-actions">
              <button
                type="button"
                className="ad-an-mini-pill"
                onClick={() => launchTarget('https://calendar.google.com')}
                title="Open Google Calendar in browser"
              >
                <ExternalLink size={10} /> Open
              </button>
              <button
                type="button"
                className="ad-an-mini-pill"
                onClick={() => setGooglePanelOpen(false)}
                aria-label="Close Google Calendar panel"
              >
                <X size={11} />
              </button>
            </div>
          </div>

          <div className="ad-gcal-mode-tabs">
            <button
              type="button"
              className={connectTab === 'oauth' ? 'active' : ''}
              onClick={() => {
                setConnectTab('oauth');
                setSyncError('');
              }}
            >
              Google Sign-In
            </button>
            <button
              type="button"
              className={connectTab === 'ical' ? 'active' : ''}
              onClick={() => {
                setConnectTab('ical');
                setSyncError('');
              }}
            >
              Quick .ics / Link
            </button>
          </div>

          {connectTab === 'oauth' ? (
            <>
              {(() => {
                const oauthHint = getGoogleOAuthTargetHint();
                return (
                  <div className="ad-gcal-helper-row">
                    <span>
                      {oauthHint.isExtension
                        ? 'Allow Authorized Redirect URI in Google Cloud & paste Client ID:'
                        : 'Syncs Google Calendar events + 2-way Google Tasks. Allow origin & enter Client ID:'}
                    </span>
                    <button
                      type="button"
                      className="ad-an-mini-pill"
                      onClick={() => {
                        void navigator.clipboard?.writeText(oauthHint.value);
                        setOriginCopied(true);
                        window.setTimeout(() => setOriginCopied(false), 1800);
                      }}
                      title={oauthHint.value}
                    >
                      {originCopied ? <Check size={10} /> : <Copy size={10} />}
                      <span>{originCopied ? 'Copied!' : oauthHint.label}</span>
                    </button>
                    <button
                      type="button"
                      className="ad-an-mini-pill"
                      onClick={() => launchTarget('https://console.cloud.google.com/apis/credentials')}
                    >
                      Console
                    </button>
                  </div>
                );
              })()}
              <input
                type="text"
                placeholder="Paste xxxxx.apps.googleusercontent.com"
                value={clientIdInput}
                onChange={(e) => setClientIdInput(e.target.value)}
              />
              {syncError && <div className="ad-gcal-err">{syncError}</div>}
              <div className="ad-inspector-actions">
                <button
                  type="button"
                  className="ad-btn-primary"
                  onClick={handleConnectGoogle}
                  disabled={syncing}
                >
                  {hasValidToken ? 'Reconnect Google' : 'Sign in with Google'}
                </button>
                {isConnected && (
                  <button type="button" className="ad-btn-ghost" onClick={disconnectGoogle}>
                    Disconnect
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="ad-gcal-helper-row">
                <span>
                  Paste Google Calendar Secret iCal URL (Events-only feed) or import a .ics file:
                </span>
              </div>
              <input
                type="text"
                placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"
                value={icalUrlInput}
                onChange={(e) => setIcalUrlInput(e.target.value)}
              />
              {syncError && <div className="ad-gcal-err">{syncError}</div>}
              {syncNote && <div className="ad-gcal-note">{syncNote}</div>}
              <div className="ad-inspector-actions">
                <button
                  type="button"
                  className="ad-btn-primary"
                  onClick={handleConnectIcal}
                  disabled={syncing}
                >
                  <Link2 size={12} /> Sync iCal Link
                </button>
                <label className="ad-btn-ghost ad-gcal-file-btn">
                  <Upload size={12} /> Import .ics
                  <input type="file" accept=".ics,text/calendar" hidden onChange={handleImportIcsFile} />
                </label>
                {isConnected && (
                  <button type="button" className="ad-btn-ghost" onClick={disconnectGoogle}>
                    Unlink
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Lower Tabletop Desk Sheet */}
      <div className="ad-calendar-body ad-cal-desk-sheet">
        <div className="ad-cal-static-top">
          <div className="ad-cal-weekdays">
            {['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map((d, i) => (
              <span key={i} className={i === 0 || i === 6 ? 'is-weekend' : ''}>
                {d}
              </span>
            ))}
          </div>
          <div className="ad-cal-grid">
            {Array.from({ length: firstDayOfWeek }).map((_, i) => (
              <span key={`empty-${i}`} className="ad-cal-empty" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const key = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(
                2,
                '0'
              )}`;
              const taskCount = state.calendarTasks[key]?.length ?? 0;
              const eventCount = gCal.events[key]?.length ?? 0;
              const isSelected = key === selectedKey;
              const isToday =
                viewYear === today.getFullYear() &&
                viewMonth === today.getMonth() &&
                day === today.getDate();
              const col = (firstDayOfWeek + idx) % 7;
              const isWeekend = col === 0 || col === 6;

              return (
                <button
                  key={key}
                  type="button"
                  className={`ad-cal-day ${isSelected ? 'selected' : ''} ${isToday ? 'today' : ''} ${
                    isWeekend ? 'is-weekend' : ''
                  }`}
                  onClick={() => setSelectedKey(key)}
                >
                  <span className="ad-cal-day-num">{day}</span>
                  {(taskCount > 0 || eventCount > 0) && (
                    <span className="ad-cal-dots-row">
                      {eventCount > 0 && <span className="ad-cal-dot has-event" title={`${eventCount} event(s)`} />}
                      {taskCount > 0 && <span className="ad-cal-dot has-task" title={`${taskCount} task(s)`} />}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="ad-cal-agenda">
          <div className="ad-cal-agenda-title">
            <span>Tasks · {selectedKey}</span>
            {selectedEvents.length > 0 && (
              <span className="ad-badge">{selectedEvents.length} events</span>
            )}
          </div>
          <div className="ad-cal-tasks-scroll">
            {syncNote && !googlePanelOpen && <div className="ad-gcal-note">{syncNote}</div>}

            {selectedEvents.length > 0 && (
              <div className="ad-gcal-events-list">
                {selectedEvents.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    className="ad-gcal-event-pill"
                    onClick={() => ev.htmlLink && launchTarget(ev.htmlLink)}
                  >
                    <span className="ad-gcal-ev-time">{ev.timeLabel}</span>
                    <span className="ad-truncate">{ev.summary}</span>
                    {ev.htmlLink && <ExternalLink size={10} />}
                  </button>
                ))}
              </div>
            )}

            <SharedTodoList
              compact
              tasks={selectedTasks}
              onChange={handleTasksChange}
              placeholder="Add synced task (Tab to indent)..."
            />
          </div>
        </div>
      </div>
    </div>
  );
};

/* ---------------- 7. STREAK TRACKER (FUTURE DATES NON-CLICKABLE) ---------------- */
export const StreakTrackerWidget: React.FC<{ obj: CanvasObject }> = ({ obj }) => {
  const { activeSpace, updateObject } = useAppState();
  const cfg = obj.widgetConfig || {};
  const habitName = cfg.habitName || 'Daily Focus';
  const colorHex = cfg.colorHex || STREAK_COLORS[0].hex;
  const completedDates: string[] = cfg.completedDates || [];
  const completedSet = useMemo(() => new Set(completedDates), [completedDates]);

  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
    today.getDate()
  ).padStart(2, '0')}`;
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDay = new Date(viewYear, viewMonth, 1).getDay();

  const currentStreak = useMemo(() => {
    let streak = 0;
    const cursor = new Date();
    const fmt = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (!completedSet.has(fmt(cursor))) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (completedSet.has(fmt(cursor))) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }, [completedSet]);

  const toggleDate = (key: string) => {
    // Future dates cannot be clicked until the day arrives!
    if (key > todayKey) return;
    const next = completedSet.has(key)
      ? completedDates.filter((d) => d !== key)
      : [...completedDates, key];
    updateObject(activeSpace.id, obj.id, {
      widgetConfig: { ...cfg, completedDates: next },
    });
  };

  const shiftMonth = (delta: number) => {
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  return (
    <div className="ad-widget-card ad-streak-widget">
      <div className="ad-widget-head">
        <span className="ad-widget-title">{habitName}</span>
        <div className="ad-head-actions">
          <button type="button" className="ad-icon-ghost-btn" onClick={() => shiftMonth(-1)}>
            <ChevronLeft size={13} />
          </button>
          <span className="ad-streak-month">
            {new Date(viewYear, viewMonth, 1).toLocaleDateString([], { month: 'short', year: '2-digit' })}
          </span>
          <button type="button" className="ad-icon-ghost-btn" onClick={() => shiftMonth(1)}>
            <ChevronRight size={13} />
          </button>
        </div>
      </div>

      <div className="ad-streak-layout">
        <div className="ad-streak-calendar">
          <div className="ad-streak-weekdays">
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
              <span key={i}>{d}</span>
            ))}
          </div>
          <div className="ad-streak-grid">
            {Array.from({ length: firstDay }).map((_, i) => (
              <span key={`e-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const key = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const done = completedSet.has(key);
              const isFuture = key > todayKey;
              return (
                <button
                  key={key}
                  type="button"
                  disabled={isFuture}
                  title={isFuture ? `Locked until ${key}` : `Toggle ${key}`}
                  className={`ad-streak-cell ${done ? 'done' : ''} ${isFuture ? 'is-future' : ''}`}
                  style={done ? { backgroundColor: colorHex, color: '#fff', borderColor: colorHex } : undefined}
                  onClick={() => toggleDate(key)}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>

        <div className="ad-streak-sidebar">
          <div className="ad-streak-flame" style={{ color: colorHex }}>
            <Flame size={22} />
          </div>
          <div className="ad-streak-count">{currentStreak}</div>
          <div className="ad-streak-sub">day streak</div>
        </div>
      </div>
    </div>
  );
};

/* ---------------- 8. WEATHER (OPEN-METEO) ---------------- */
function describeWeatherCode(code: number): { label: string; Icon: React.FC<any> } {
  if (code === 0) return { label: 'Clear sky', Icon: Sun };
  if (code <= 3) return { label: 'Partly cloudy', Icon: Cloud };
  if (code <= 48) return { label: 'Foggy', Icon: Cloud };
  if (code <= 67 || (code >= 80 && code <= 82)) return { label: 'Rain', Icon: CloudRain };
  if ((code >= 71 && code <= 77) || code >= 85) return { label: 'Snow', Icon: CloudSnow };
  return { label: 'Showers', Icon: CloudRain };
}

export const WeatherWidget: React.FC<{ obj: CanvasObject }> = ({ obj }) => {
  const { activeSpace, updateObject } = useAppState();
  const cfg = obj.widgetConfig || {};
  const cityName = cfg.cityName || 'Bengaluru';
  const lat = Number(cfg.lat ?? 12.9716);
  const lon = Number(cfg.lon ?? 77.5946);

  const [weather, setWeather] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [cityQuery, setCityQuery] = useState('');
  const [cityResults, setCityResults] = useState<any[]>([]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchOpenMeteoWeatherWeb(lat, lon)
      .then((data) => {
        if (!cancelled) setWeather(data);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [lat, lon]);

  const handleCitySearch = async (q: string) => {
    setCityQuery(q);
    if (q.trim().length < 2) {
      setCityResults([]);
      return;
    }
    const res = await geocodeOpenMeteoWeb(q);
    setCityResults(Array.isArray(res) ? res : []);
  };

  const current = weather?.current;
  const info = describeWeatherCode(Number(current?.weather_code ?? 0));
  const WeatherIcon = info.Icon;

  return (
    <div className="ad-widget-card ad-weather-widget">
      <div className="ad-widget-head">
        <button
          type="button"
          className="ad-weather-city-btn"
          onClick={() => setSearching((s) => !s)}
          title="Change location"
        >
          <MapPin size={13} />
          <span>{cityName}</span>
        </button>
        <span className="ad-badge">Open-Meteo</span>
      </div>

      {searching && (
        <div className="ad-weather-search-box">
          <div className="ad-launcher-search">
            <Search size={13} />
            <input
              type="text"
              placeholder="Search city..."
              value={cityQuery}
              onChange={(e) => handleCitySearch(e.target.value)}
            />
          </div>
          {cityResults.length > 0 && (
            <div className="ad-weather-city-list">
              {cityResults.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    updateObject(activeSpace.id, obj.id, {
                      widgetConfig: {
                        ...cfg,
                        cityName: `${c.name}${c.country_code ? `, ${c.country_code}` : ''}`,
                        lat: c.latitude,
                        lon: c.longitude,
                      },
                    });
                    setSearching(false);
                    setCityResults([]);
                  }}
                >
                  {c.name}, {c.admin1 || ''} {c.country_code || ''}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {loading && !current ? (
        <div className="ad-empty-hint">Loading weather...</div>
      ) : current ? (
        <div className="ad-weather-main">
          <div className="ad-weather-temp-row">
            <WeatherIcon size={32} className="ad-weather-icon" />
            <div className="ad-weather-temp">{Math.round(current.temperature_2m)}°C</div>
            <div className="ad-weather-desc">
              <div>{info.label}</div>
              <div className="ad-weather-sub">Feels {Math.round(current.apparent_temperature)}°</div>
            </div>
          </div>
          <div className="ad-weather-meta">
            <span>Humidity {current.relative_humidity_2m}%</span>
            <span>
              <Wind size={11} /> {Math.round(current.wind_speed_10m)} km/h
            </span>
          </div>
        </div>
      ) : (
        <div className="ad-empty-hint">Unable to reach Open-Meteo</div>
      )}
    </div>
  );
};
