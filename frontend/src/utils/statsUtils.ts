import type { DaySummary } from '../types/models';
import { getTodayStr, MONTH_NAMES, toDateStr, WEEKDAY_NAMES } from './dateUtils';

export interface StreakInfo {
    length: number;
    startDate: string | null;
    endDate: string | null;
}

export interface WeekdayStat {
    weekdayIndex: number; // 0 = Пон .. 6 = Нед
    label: string;
    green: number;
    neutral: number;
    red: number;
    total: number;
    greenPct: number;
}

export interface MonthStat {
    key: string; // YYYY-MM
    label: string;
    green: number;
    neutral: number;
    red: number;
    total: number;
    greenPct: number;
}

export interface TimelineDay {
    date: string;
    status: 'green' | 'neutral' | 'red' | 'empty';
    greenCount: number;
    redCount: number;
}

export interface PeriodStats {
    startDate: string;
    endDate: string;
    totalCalendarDays: number;
    trackedDays: number;
    untrackedDays: number;
    coveragePct: number;

    greenDays: number;
    neutralDays: number;
    redDays: number;

    greenPct: number;
    neutralPct: number;
    redPct: number;

    totalMoments: number;
    greenMoments: number;
    redMoments: number;
    greenMomentsPct: number;
    redMomentsPct: number;
    avgMomentsPerTrackedDay: number;

    longestGreenStreak: StreakInfo;
    longestNonRedStreak: StreakInfo;
    longestLoggingStreak: StreakInfo;
    currentGreenStreak: number;
    currentNonRedStreak: number;

    weekdayStats: WeekdayStat[];
    bestWeekday: WeekdayStat | null;
    toughestWeekday: WeekdayStat | null;

    bestMonth: MonthStat | null;
    spansMultipleMonths: boolean;

    mostActiveDay: DaySummary | null;
    greenestDay: DaySummary | null;
    reddestDay: DaySummary | null;

    verdict: {
        title: string;
        tone: 'green' | 'neutral' | 'red';
    } | null;

    timeline: TimelineDay[];
}

export function parseLocalDate(dateStr: string): Date {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d);
}

export function shiftDateStr(dateStr: string, deltaDays: number): string {
    const d = parseLocalDate(dateStr);
    d.setDate(d.getDate() + deltaDays);
    return toDateStr(d);
}

export function formatShortDate(dateStr: string): string {
    const [y, m, d] = dateStr.split('-');
    return `${d}.${m}.${y}`;
}

export function formatCompactDate(dateStr: string): string {
    const [, m, d] = dateStr.split('-');
    return `${d}.${m}`;
}

export function isTrackedDay(day: DaySummary | undefined): day is DaySummary {
    if (!day) return false;
    return day.manualColor !== null || day.greenCount > 0 || day.redCount > 0;
}

function enumerateDates(startDate: string, endDate: string): string[] {
    if (startDate > endDate) return [];
    const dates: string[] = [];
    const cursor = parseLocalDate(startDate);
    const end = parseLocalDate(endDate);

    while (cursor <= end) {
        dates.push(toDateStr(cursor));
        cursor.setDate(cursor.getDate() + 1);
    }
    return dates;
}

function computeStreak(
    dates: string[],
    predicate: (dateStr: string) => boolean
): StreakInfo {
    let bestLen = 0;
    let bestStart: string | null = null;
    let bestEnd: string | null = null;

    let curLen = 0;
    let curStart: string | null = null;

    for (const dateStr of dates) {
        if (predicate(dateStr)) {
            if (curLen === 0) curStart = dateStr;
            curLen += 1;
            if (curLen > bestLen) {
                bestLen = curLen;
                bestStart = curStart;
                bestEnd = dateStr;
            }
        } else {
            curLen = 0;
            curStart = null;
        }
    }

    return { length: bestLen, startDate: bestStart, endDate: bestEnd };
}

function computeTrailingStreak(
    dates: string[],
    predicate: (dateStr: string) => boolean,
    allowSkipLastIfEmpty: boolean,
    isTracked: (dateStr: string) => boolean
): number {
    if (dates.length === 0) return 0;

    let idx = dates.length - 1;
    if (allowSkipLastIfEmpty && !isTracked(dates[idx])) {
        idx -= 1;
    }

    let count = 0;
    while (idx >= 0 && predicate(dates[idx])) {
        count += 1;
        idx -= 1;
    }
    return count;
}

export function computePeriodStats(
    days: DaySummary[],
    rawStartDate: string,
    rawEndDate: string
): PeriodStats {
    const today = getTodayStr();
    const endDate = rawEndDate > today ? today : rawEndDate;
    const startDate = rawStartDate > endDate ? endDate : rawStartDate;

    const byDate = new Map<string, DaySummary>();
    for (const d of days) {
        if (d.date >= startDate && d.date <= endDate && isTrackedDay(d)) {
            byDate.set(d.date, d);
        }
    }

    const allDates = enumerateDates(startDate, endDate);
    const totalCalendarDays = allDates.length;

    let greenDays = 0;
    let neutralDays = 0;
    let redDays = 0;

    let greenMoments = 0;
    let redMoments = 0;

    let mostActiveDay: DaySummary | null = null;
    let greenestDay: DaySummary | null = null;
    let reddestDay: DaySummary | null = null;

    const weekdayBuckets: WeekdayStat[] = WEEKDAY_NAMES.map((label, idx) => ({
        weekdayIndex: idx,
        label,
        green: 0,
        neutral: 0,
        red: 0,
        total: 0,
        greenPct: 0,
    }));

    const monthMap = new Map<string, MonthStat>();
    const timeline: TimelineDay[] = [];

    for (const dateStr of allDates) {
        const summary = byDate.get(dateStr);
        if (!summary) {
            timeline.push({
                date: dateStr,
                status: 'empty',
                greenCount: 0,
                redCount: 0,
            });
            continue;
        }

        const color = summary.resolvedColor;
        timeline.push({
            date: dateStr,
            status: color,
            greenCount: summary.greenCount,
            redCount: summary.redCount,
        });

        if (color === 'green') greenDays += 1;
        else if (color === 'red') redDays += 1;
        else neutralDays += 1;

        greenMoments += summary.greenCount;
        redMoments += summary.redCount;

        const dayTotalMoments = summary.greenCount + summary.redCount;
        if (
            dayTotalMoments > 0 &&
            (!mostActiveDay ||
                dayTotalMoments > mostActiveDay.greenCount + mostActiveDay.redCount)
        ) {
            mostActiveDay = summary;
        }
        if (
            summary.greenCount > 0 &&
            (!greenestDay || summary.greenCount > greenestDay.greenCount)
        ) {
            greenestDay = summary;
        }
        if (
            summary.redCount > 0 &&
            (!reddestDay || summary.redCount > reddestDay.redCount)
        ) {
            reddestDay = summary;
        }

        const localDate = parseLocalDate(dateStr);
        const weekdayIdx = (localDate.getDay() + 6) % 7;
        const wBucket = weekdayBuckets[weekdayIdx];
        wBucket.total += 1;
        if (color === 'green') wBucket.green += 1;
        else if (color === 'red') wBucket.red += 1;
        else wBucket.neutral += 1;

        const monthKey = dateStr.slice(0, 7);
        let mBucket = monthMap.get(monthKey);
        if (!mBucket) {
            const mYear = Number(dateStr.slice(0, 4));
            const mIdx = Number(dateStr.slice(5, 7)) - 1;
            mBucket = {
                key: monthKey,
                label: `${MONTH_NAMES[mIdx]} ${mYear}`,
                green: 0,
                neutral: 0,
                red: 0,
                total: 0,
                greenPct: 0,
            };
            monthMap.set(monthKey, mBucket);
        }
        mBucket.total += 1;
        if (color === 'green') mBucket.green += 1;
        else if (color === 'red') mBucket.red += 1;
        else mBucket.neutral += 1;
    }

    const trackedDays = greenDays + neutralDays + redDays;
    const untrackedDays = Math.max(0, totalCalendarDays - trackedDays);
    const coveragePct =
        totalCalendarDays > 0 ? Math.round((trackedDays / totalCalendarDays) * 100) : 0;

    const greenPct = trackedDays > 0 ? Math.round((greenDays / trackedDays) * 100) : 0;
    const redPct = trackedDays > 0 ? Math.round((redDays / trackedDays) * 100) : 0;
    const neutralPct =
        trackedDays > 0 ? Math.max(0, 100 - greenPct - redPct) : 0;

    const totalMoments = greenMoments + redMoments;
    const greenMomentsPct =
        totalMoments > 0 ? Math.round((greenMoments / totalMoments) * 100) : 0;
    const redMomentsPct = totalMoments > 0 ? 100 - greenMomentsPct : 0;
    const avgMomentsPerTrackedDay =
        trackedDays > 0 ? Math.round((totalMoments / trackedDays) * 10) / 10 : 0;

    const isGreen = (d: string) => byDate.get(d)?.resolvedColor === 'green';
    const isNonRed = (d: string) => {
        const s = byDate.get(d);
        return s !== undefined && s.resolvedColor !== 'red';
    };
    const isLogged = (d: string) => byDate.has(d);

    const longestGreenStreak = computeStreak(allDates, isGreen);
    const longestNonRedStreak = computeStreak(allDates, isNonRed);
    const longestLoggingStreak = computeStreak(allDates, isLogged);

    const endsToday = endDate === today;
    const currentGreenStreak = computeTrailingStreak(
        allDates,
        isGreen,
        endsToday,
        isLogged
    );
    const currentNonRedStreak = computeTrailingStreak(
        allDates,
        isNonRed,
        endsToday,
        isLogged
    );

    let bestWeekday: WeekdayStat | null = null;
    let toughestWeekday: WeekdayStat | null = null;

    const getNetScore = (s: { green: number; red: number; total: number }) =>
        s.total > 0 ? (s.green - s.red) / s.total : 0;

    for (const w of weekdayBuckets) {
        w.greenPct = w.total > 0 ? Math.round((w.green / w.total) * 100) : 0;
        if (w.total > 0) {
            if (!bestWeekday) {
                bestWeekday = w;
            } else {
                const wNet = getNetScore(w);
                const bNet = getNetScore(bestWeekday);
                if (
                    w.greenPct > bestWeekday.greenPct ||
                    (w.greenPct === bestWeekday.greenPct && wNet > bNet) ||
                    (w.greenPct === bestWeekday.greenPct &&
                        wNet === bNet &&
                        w.green > bestWeekday.green)
                ) {
                    bestWeekday = w;
                }
            }
        }
    }

    for (const w of weekdayBuckets) {
        if (w.red === 0 || w === bestWeekday) continue;
        if (!toughestWeekday) {
            toughestWeekday = w;
            continue;
        }
        const wNet = getNetScore(w);
        const tNet = getNetScore(toughestWeekday);
        const wRedRate = w.red / w.total;
        const tRedRate = toughestWeekday.red / toughestWeekday.total;
        const wGreenRate = w.green / w.total;
        const tGreenRate = toughestWeekday.green / toughestWeekday.total;

        if (
            wNet < tNet ||
            (wNet === tNet && wRedRate > tRedRate) ||
            (wNet === tNet && wRedRate === tRedRate && wGreenRate < tGreenRate) ||
            (wNet === tNet &&
                wRedRate === tRedRate &&
                wGreenRate === tGreenRate &&
                w.red > toughestWeekday.red)
        ) {
            toughestWeekday = w;
        }
    }

    const MIN_DAYS_FOR_BEST_MONTH = 5;
    const spansMultipleMonths = startDate.slice(0, 7) !== endDate.slice(0, 7);
    let bestMonth: MonthStat | null = null;
    if (spansMultipleMonths) {
        const eligibleMonths: MonthStat[] = [];
        for (const m of monthMap.values()) {
            m.greenPct = m.total > 0 ? Math.round((m.green / m.total) * 100) : 0;
            if (m.total >= MIN_DAYS_FOR_BEST_MONTH) {
                eligibleMonths.push(m);
            }
        }
        if (eligibleMonths.length >= 2) {
            for (const m of eligibleMonths) {
                if (!bestMonth) {
                    bestMonth = m;
                    continue;
                }
                const mNet = getNetScore(m);
                const bNet = getNetScore(bestMonth);
                if (
                    m.greenPct > bestMonth.greenPct ||
                    (m.greenPct === bestMonth.greenPct && mNet > bNet) ||
                    (m.greenPct === bestMonth.greenPct &&
                        mNet === bNet &&
                        m.green > bestMonth.green)
                ) {
                    bestMonth = m;
                }
            }
        }
    }

    let verdict: PeriodStats['verdict'] = null;
    if (trackedDays > 0) {
        if (greenPct >= 65) {
            verdict = { title: 'Преобладаващо зелен период', tone: 'green' };
        } else if (greenPct > redPct && greenPct >= 40) {
            verdict = { title: 'Позитивен баланс', tone: 'green' };
        } else if (redPct >= 50) {
            verdict = { title: 'Предизвикателен период', tone: 'red' };
        } else {
            verdict = { title: 'Балансиран период', tone: 'neutral' };
        }
    }

    return {
        startDate,
        endDate,
        totalCalendarDays,
        trackedDays,
        untrackedDays,
        coveragePct,
        greenDays,
        neutralDays,
        redDays,
        greenPct,
        neutralPct,
        redPct,
        totalMoments,
        greenMoments,
        redMoments,
        greenMomentsPct,
        redMomentsPct,
        avgMomentsPerTrackedDay,
        longestGreenStreak,
        longestNonRedStreak,
        longestLoggingStreak,
        currentGreenStreak,
        currentNonRedStreak,
        weekdayStats: weekdayBuckets,
        bestWeekday,
        toughestWeekday,
        bestMonth,
        spansMultipleMonths,
        mostActiveDay,
        greenestDay,
        reddestDay,
        verdict,
        timeline,
    };
}
