import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api/client';
import { AuthForm } from './components/authForm/AuthForm';
import { DayPanel } from './components/dayPanel/DayPanel';
import { Heatmap } from './components/heatmap/Heatmap';
import { StatsPage } from './components/statsPage/StatsPage';
import { type DaySummary, type User } from './types/models';
import {
  type ActiveTab,
  type AppNavState,
  buildUrlFromNavState,
  type CalendarView,
  createDefaultNavState,
  readInitialNavState,
  resolvePopState,
  type StatsFilterState,
} from './utils/navState';

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  const initialNav = useMemo(() => readInitialNavState(), []);

  const [activeTab, setActiveTab] = useState<ActiveTab>(initialNav.activeTab);
  const [year, setYear] = useState<number>(initialNav.year);
  const [selectedDate, setSelectedDate] = useState<string>(initialNav.selectedDate);
  const [calendarView, setCalendarView] = useState<CalendarView>(initialNav.calendarView);
  const [calendarMonth, setCalendarMonth] = useState<number>(initialNav.calendarMonth);
  const [statsFilter, setStatsFilter] = useState<StatsFilterState>(initialNav.statsFilter);

  const [yearDays, setYearDays] = useState<DaySummary[]>([]);
  const [statsCache, setStatsCache] = useState<Record<string, DaySummary[]>>({});

  const skipNextReplaceRef = useRef(false);

  const currentNavState: AppNavState = useMemo(
    () => ({
      activeTab,
      year,
      selectedDate,
      calendarView,
      calendarMonth,
      statsFilter,
    }),
    [activeTab, year, selectedDate, calendarView, calendarMonth, statsFilter]
  );

  useEffect(() => {
    api
      .me()
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setCheckingAuth(false));
  }, []);

  // Синхронизиране на промени вътре в текущия таб чрез replaceState
  useEffect(() => {
    if (!user) return;
    if (skipNextReplaceRef.current) {
      skipNextReplaceRef.current = false;
      return;
    }
    const existingScrollY =
      typeof window.history.state?.scrollY === 'number'
        ? window.history.state.scrollY
        : window.scrollY;
    const stateWithScroll: AppNavState = {
      ...currentNavState,
      scrollY: existingScrollY,
    };
    window.history.replaceState(
      stateWithScroll,
      '',
      buildUrlFromNavState(stateWithScroll)
    );
  }, [user, currentNavState]);

  // Слушане за браузърните бутони Назад / Напред
  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }

    function handlePopState(e: PopStateEvent) {
      const restored = resolvePopState(e.state);
      skipNextReplaceRef.current = true;

      setActiveTab(restored.activeTab);
      if (restored.activeTab === 'calendar') {
        setYear(restored.year);
        setSelectedDate(restored.selectedDate);
        setCalendarView(restored.calendarView);
        setCalendarMonth(restored.calendarMonth);
      } else {
        setStatsFilter(restored.statsFilter);
      }

      const targetScrollY = restored.scrollY ?? 0;
      requestAnimationFrame(() => {
        window.scrollTo({ top: targetScrollY, behavior: 'auto' });
      });
    }

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const loadYearDays = useCallback(async () => {
    if (!user) return;
    const data = await api.getYearDays(year);
    setYearDays(data);
  }, [user, year]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    api.getYearDays(year).then((data) => {
      if (active) setYearDays(data);
    });
    return () => {
      active = false;
    };
  }, [user, year]);

  const handleStatsCacheUpdate = useCallback((key: string, data: DaySummary[]) => {
    setStatsCache((prev) => ({ ...prev, [key]: data }));
  }, []);

  const handleDayDataChanged = useCallback(() => {
    setStatsCache({});
    loadYearDays();
  }, [loadYearDays]);

  const daysByDate = useMemo(
    () => Object.fromEntries(yearDays.map((d) => [d.date, d])),
    [yearDays]
  );

  const handleOptimisticDayUpdate = useCallback(
    (updatedSummary: DaySummary) => {
      setStatsCache({});
      setYearDays((prev) => {
        const isEmptyDay =
          updatedSummary.greenCount === 0 &&
          updatedSummary.redCount === 0 &&
          updatedSummary.manualColor === null;

        if (isEmptyDay) {
          return prev.filter((d) => d.date !== updatedSummary.date);
        }

        const exists = prev.some((d) => d.date === updatedSummary.date);
        if (!exists) return [...prev, updatedSummary];
        return prev.map((d) =>
          d.date === updatedSummary.date ? updatedSummary : d
        );
      });
    },
    []
  );

  async function handleLogout() {
    await api.logout();
    setStatsCache({});
    const defaults = createDefaultNavState();
    setUser(null);
    setYearDays([]);
    setActiveTab(defaults.activeTab);
    setYear(defaults.year);
    setSelectedDate(defaults.selectedDate);
    setCalendarView(defaults.calendarView);
    setCalendarMonth(defaults.calendarMonth);
    setStatsFilter(defaults.statsFilter);
    window.history.replaceState(defaults, '', buildUrlFromNavState(defaults));
  }

  function handleTabChange(nextTab: ActiveTab) {
    if (nextTab === currentNavState.activeTab) return;

    const savedCurrent: AppNavState = {
      ...currentNavState,
      scrollY: window.scrollY,
    };
    window.history.replaceState(
      savedCurrent,
      '',
      buildUrlFromNavState(savedCurrent)
    );

    const nextState: AppNavState = {
      ...currentNavState,
      activeTab: nextTab,
      scrollY: 0,
    };
    skipNextReplaceRef.current = true;
    window.history.pushState(nextState, '', buildUrlFromNavState(nextState));
    setActiveTab(nextTab);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function handleJumpToDate(date: string) {
    const savedCurrent: AppNavState = {
      ...currentNavState,
      scrollY: window.scrollY,
    };
    window.history.replaceState(
      savedCurrent,
      '',
      buildUrlFromNavState(savedCurrent)
    );

    const targetYear = Number(date.slice(0, 4));
    const targetMonth = Number(date.slice(5, 7)) - 1;

    const nextState: AppNavState = {
      ...currentNavState,
      activeTab: 'calendar',
      year: targetYear,
      calendarMonth: targetMonth,
      selectedDate: date,
      scrollY: 0,
    };

    skipNextReplaceRef.current = true;
    window.history.pushState(nextState, '', buildUrlFromNavState(nextState));

    if (targetYear !== year) {
      setYear(targetYear);
    }
    setCalendarMonth(targetMonth);
    setSelectedDate(date);
    setActiveTab('calendar');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  if (checkingAuth) {
    return (
      <div
        style={{
          minHeight: '100svh',
          display: 'grid',
          placeItems: 'center',
          backgroundColor: 'var(--surface)',
          color: 'var(--on-surface-variant)',
        }}
      >
        Зареждане...
      </div>
    );
  }

  if (!user) {
    return <AuthForm onSuccess={setUser} />;
  }

  return (
    <div
      style={{
        minHeight: '100svh',
        backgroundColor: 'var(--surface)',
        color: 'var(--on-surface)',
        padding: '16px',
      }}
    >
      <div
        style={{
          maxWidth: '480px',
          margin: '0 auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        <header
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
            padding: '2px 4px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span
              style={{
                width: '10px',
                height: '10px',
                borderRadius: '9999px',
                backgroundColor: 'var(--secondary)',
                flexShrink: 0,
              }}
            />
            <h1
              style={{
                margin: 0,
                fontFamily: 'var(--font-display)',
                fontSize: '20px',
                fontWeight: 600,
                color: 'var(--on-surface)',
                letterSpacing: '-0.2px',
              }}
            >
              Moment Tracker
            </h1>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span
              style={{
                color: 'var(--on-surface-variant)',
                fontSize: '13px',
                maxWidth: '135px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {user.email}
            </span>
            <button
              onClick={handleLogout}
              style={{
                backgroundColor: 'var(--surface-container)',
                border: 'none',
                color: 'var(--on-surface)',
                borderRadius: '9999px',
                minHeight: '32px',
                padding: '4px 12px',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Изход
            </button>
          </div>
        </header>

        <nav
          aria-label="Навигация"
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            backgroundColor: 'var(--surface-container)',
            borderRadius: '9999px',
            padding: '3px',
            gap: '3px',
          }}
        >
          <button
            type="button"
            onClick={() => handleTabChange('calendar')}
            style={{
              background: activeTab === 'calendar' ? 'var(--primary)' : 'none',
              color: activeTab === 'calendar' ? 'var(--on-primary)' : 'var(--on-surface-variant)',
              border: 'none',
              borderRadius: '9999px',
              minHeight: '36px',
              fontSize: '14px',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'background-color 120ms ease-out, color 120ms ease-out',
            }}
          >
            Календар
          </button>
          <button
            type="button"
            onClick={() => handleTabChange('stats')}
            style={{
              background: activeTab === 'stats' ? 'var(--primary)' : 'none',
              color: activeTab === 'stats' ? 'var(--on-primary)' : 'var(--on-surface-variant)',
              border: 'none',
              borderRadius: '9999px',
              minHeight: '36px',
              fontSize: '14px',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'background-color 120ms ease-out, color 120ms ease-out',
            }}
          >
            Преглед
          </button>
        </nav>

        {activeTab === 'calendar' ? (
          <>
            <Heatmap
              year={year}
              onYearChange={setYear}
              view={calendarView}
              onViewChange={setCalendarView}
              month={calendarMonth}
              onMonthChange={setCalendarMonth}
              daysByDate={daysByDate}
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
            />

            <DayPanel
              date={selectedDate}
              summary={daysByDate[selectedDate]}
              onDataChanged={handleDayDataChanged}
              onOptimisticDayUpdate={handleOptimisticDayUpdate}
            />
          </>
        ) : (
          <StatsPage
            filter={statsFilter}
            onFilterChange={setStatsFilter}
            cache={statsCache}
            onCacheUpdate={handleStatsCacheUpdate}
            onJumpToDate={handleJumpToDate}
          />
        )}
      </div>
    </div>
  );
}

export default App;
