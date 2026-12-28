import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './api/client';
import { AuthForm } from './components/authForm/AuthForm';
import { DayPanel } from './components/dayPanel/DayPanel';
import { Heatmap } from './components/heatmap/Heatmap';
import { StatsPage } from './components/statsPage/StatsPage';
import { type DaySummary, type User } from './types/models';
import { getTodayStr } from './utils/dateUtils';

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  const [activeTab, setActiveTab] = useState<'calendar' | 'stats'>('calendar');
  const [year, setYear] = useState<number>(() => new Date().getFullYear());
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayStr());
  const [yearDays, setYearDays] = useState<DaySummary[]>([]);

  useEffect(() => {
    api
      .me()
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setCheckingAuth(false));
  }, []);

  const loadYearDays = useCallback(async () => {
    if (!user) return;
    const data = await api.getYearDays(year);
    setYearDays(data);
  }, [user, year]);

  useEffect(() => {
    loadYearDays();
  }, [loadYearDays]);

  const daysByDate = useMemo(
    () => Object.fromEntries(yearDays.map((d) => [d.date, d])),
    [yearDays]
  );

  const handleOptimisticDayUpdate = useCallback(
    (updatedSummary: DaySummary) => {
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
    setUser(null);
    setYearDays([]);
    setActiveTab('calendar');
  }

  function handleJumpToDate(date: string) {
    const targetYear = Number(date.slice(0, 4));
    if (targetYear !== year) {
      setYear(targetYear);
    }
    setSelectedDate(date);
    setActiveTab('calendar');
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
            onClick={() => setActiveTab('calendar')}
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
            onClick={() => setActiveTab('stats')}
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
              daysByDate={daysByDate}
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
            />

            <DayPanel
              date={selectedDate}
              summary={daysByDate[selectedDate]}
              onDataChanged={loadYearDays}
              onOptimisticDayUpdate={handleOptimisticDayUpdate}
            />
          </>
        ) : (
          <StatsPage onJumpToDate={handleJumpToDate} />
        )}
      </div>
    </div>
  );
}

export default App;