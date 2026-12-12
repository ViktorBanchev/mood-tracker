import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './api/client';
import { AuthForm } from './components/authForm/AuthForm';
import { DayPanel } from './components/dayPanel/DayPanel';
import { Heatmap } from './components/heatmap/Heatmap';
import { type DaySummary, type User } from './types/models';
import { getTodayStr } from './utils/dateUtils';

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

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

  async function handleLogout() {
    await api.logout();
    setUser(null);
    setYearDays([]);
  }

  if (checkingAuth) {
    return <div style={{ color: '#e6edf3', padding: '2rem' }}>Зареждане...</div>;
  }

  if (!user) {
    return <AuthForm onSuccess={setUser} />;
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        backgroundColor: '#0d1117',
        color: '#e6edf3',
        padding: '0.75rem',
      }}
    >
      <div style={{ maxWidth: '1100px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
          <h1 style={{ margin: 0, fontSize: '1.15rem' }}>Moment Tracker</h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span
              style={{
                color: '#8b949e',
                fontSize: '0.85rem',
                maxWidth: '150px',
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
                background: '#21262d',
                border: '1px solid #30363d',
                color: '#e6edf3',
                borderRadius: '8px',
                minHeight: '36px',
                padding: '0.35rem 0.75rem',
                cursor: 'pointer',
              }}
            >
              Изход
            </button>
          </div>
        </header>

        <Heatmap
          year={year}
          onYearChange={setYear}
          daysByDate={daysByDate}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
        />

        <DayPanel date={selectedDate} onDataChanged={loadYearDays} />
      </div>
    </div>
  );
}

export default App;