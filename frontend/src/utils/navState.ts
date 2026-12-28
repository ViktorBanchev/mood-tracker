import { getTodayStr } from './dateUtils';
import { shiftDateStr } from './statsUtils';

export type ActiveTab = 'calendar' | 'stats';
export type CalendarView = 'year' | 'month';
export type PeriodPreset = '7d' | '30d' | 'month' | 'year' | 'all' | 'custom';

export interface StatsFilterState {
    preset: PeriodPreset;
    selectedYear: number;
    selectedMonthYear: number;
    selectedMonth: number; // 0..11
    customFrom: string;
    customTo: string;
}

export interface AppNavState {
    activeTab: ActiveTab;
    year: number;
    selectedDate: string;
    calendarView: CalendarView;
    calendarMonth: number; // 0..11
    statsFilter: StatsFilterState;
    scrollY?: number;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;
const VALID_PRESETS = new Set<PeriodPreset>([
    '7d',
    '30d',
    'month',
    'year',
    'all',
    'custom',
]);

export function createDefaultStatsFilter(today = getTodayStr()): StatsFilterState {
    const currentYear = Number(today.slice(0, 4));
    const currentMonth = Number(today.slice(5, 7)) - 1;
    return {
        preset: '30d',
        selectedYear: currentYear,
        selectedMonthYear: currentYear,
        selectedMonth: currentMonth,
        customFrom: shiftDateStr(today, -29),
        customTo: today,
    };
}

export function createDefaultNavState(): AppNavState {
    const today = getTodayStr();
    const currentYear = Number(today.slice(0, 4));
    const currentMonth = Number(today.slice(5, 7)) - 1;
    return {
        activeTab: 'calendar',
        year: currentYear,
        selectedDate: today,
        calendarView: 'year',
        calendarMonth: currentMonth,
        statsFilter: createDefaultStatsFilter(today),
        scrollY: 0,
    };
}

function isValidAppNavState(val: unknown): val is AppNavState {
    if (!val || typeof val !== 'object') return false;
    const s = val as Record<string, unknown>;
    return (
        (s.activeTab === 'calendar' || s.activeTab === 'stats') &&
        typeof s.year === 'number' &&
        typeof s.selectedDate === 'string' &&
        (s.calendarView === 'year' || s.calendarView === 'month') &&
        typeof s.calendarMonth === 'number' &&
        typeof s.statsFilter === 'object' &&
        s.statsFilter !== null
    );
}

export function readInitialNavState(): AppNavState {
    if (typeof window === 'undefined') {
        return createDefaultNavState();
    }

    if (isValidAppNavState(window.history.state)) {
        return window.history.state;
    }

    return parseNavStateFromSearch(window.location.search);
}

export function parseNavStateFromSearch(search: string): AppNavState {
    const defaults = createDefaultNavState();
    const today = getTodayStr();
    const currentYear = Number(today.slice(0, 4));
    const currentMonth = Number(today.slice(5, 7)) - 1;

    const params = new URLSearchParams(search);

    const activeTab: ActiveTab = params.get('tab') === 'stats' ? 'stats' : 'calendar';
    const calendarView: CalendarView = params.get('view') === 'month' ? 'month' : 'year';

    let selectedDate = defaults.selectedDate;
    const rawDate = params.get('date');
    if (rawDate && DATE_RE.test(rawDate)) {
        selectedDate = rawDate > today ? today : rawDate;
    }

    let year = Number(selectedDate.slice(0, 4));
    let calendarMonth = Number(selectedDate.slice(5, 7)) - 1;

    const rawMonth = params.get('month');
    if (rawMonth && MONTH_RE.test(rawMonth)) {
        const mYear = Number(rawMonth.slice(0, 4));
        const mIdx = Number(rawMonth.slice(5, 7)) - 1;
        if (
            mYear >= 1970 &&
            mYear <= currentYear &&
            mIdx >= 0 &&
            mIdx <= 11 &&
            (mYear < currentYear || mIdx <= currentMonth)
        ) {
            year = mYear;
            calendarMonth = mIdx;
        }
    }

    const statsFilter = createDefaultStatsFilter(today);
    const rawPreset = params.get('preset') as PeriodPreset | null;
    if (rawPreset && VALID_PRESETS.has(rawPreset)) {
        statsFilter.preset = rawPreset;
    }

    const rawSy = Number(params.get('sy'));
    if (Number.isInteger(rawSy) && rawSy >= 1970 && rawSy <= currentYear) {
        statsFilter.selectedYear = rawSy;
    }

    const rawSm = params.get('sm');
    if (rawSm && MONTH_RE.test(rawSm)) {
        const smYear = Number(rawSm.slice(0, 4));
        const smIdx = Number(rawSm.slice(5, 7)) - 1;
        if (
            smYear >= 1970 &&
            smYear <= currentYear &&
            smIdx >= 0 &&
            smIdx <= 11 &&
            (smYear < currentYear || smIdx <= currentMonth)
        ) {
            statsFilter.selectedMonthYear = smYear;
            statsFilter.selectedMonth = smIdx;
        }
    }

    const rawFrom = params.get('from');
    const rawTo = params.get('to');
    if (rawFrom && DATE_RE.test(rawFrom) && rawTo && DATE_RE.test(rawTo)) {
        const safeTo = rawTo > today ? today : rawTo;
        const safeFrom = rawFrom > safeTo ? safeTo : rawFrom;
        statsFilter.customFrom = safeFrom;
        statsFilter.customTo = safeTo;
    }

    return {
        activeTab,
        year,
        selectedDate,
        calendarView,
        calendarMonth,
        statsFilter,
        scrollY: 0,
    };
}

export function buildUrlFromNavState(state: AppNavState): string {
    const today = getTodayStr();
    const params = new URLSearchParams();

    if (state.activeTab === 'stats') {
        params.set('tab', 'stats');
        const { statsFilter } = state;
        if (statsFilter.preset !== '30d') {
            params.set('preset', statsFilter.preset);
        }
        if (statsFilter.preset === 'month') {
            const mm = String(statsFilter.selectedMonth + 1).padStart(2, '0');
            params.set('sm', `${statsFilter.selectedMonthYear}-${mm}`);
        } else if (statsFilter.preset === 'year') {
            params.set('sy', String(statsFilter.selectedYear));
        } else if (statsFilter.preset === 'custom') {
            params.set('from', statsFilter.customFrom);
            params.set('to', statsFilter.customTo);
        }
    } else {
        if (state.calendarView === 'month') {
            params.set('view', 'month');
            const mm = String(state.calendarMonth + 1).padStart(2, '0');
            params.set('month', `${state.year}-${mm}`);
        }
        if (state.selectedDate !== today) {
            params.set('date', state.selectedDate);
        }
    }

    const qs = params.toString();
    const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
    return qs ? `${pathname}?${qs}` : pathname;
}

export function resolvePopState(eventState: unknown): AppNavState {
    if (isValidAppNavState(eventState)) {
        return eventState;
    }
    return parseNavStateFromSearch(window.location.search);
}
