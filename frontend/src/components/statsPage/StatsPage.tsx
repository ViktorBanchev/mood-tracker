import { useEffect, useMemo, useState } from 'react';
import { api } from '../../api/client';
import type { DaySummary } from '../../types/models';
import { getTodayStr, MONTH_NAMES, toDateStr } from '../../utils/dateUtils';
import type { PeriodPreset, StatsFilterState } from '../../utils/navState';
import {
    computePeriodStats,
    formatCompactDate,
    formatShortDate,
    isTrackedDay,
    shiftDateStr,
    type StreakInfo,
} from '../../utils/statsUtils';
import styles from './StatsPage.module.css';

interface StatsPageProps {
    filter: StatsFilterState;
    onFilterChange: (updater: (prev: StatsFilterState) => StatsFilterState) => void;
    cache: Record<string, DaySummary[]>;
    onCacheUpdate: (key: string, data: DaySummary[]) => void;
    onJumpToDate: (date: string) => void;
}

const PRESET_OPTIONS: { value: PeriodPreset; label: string }[] = [
    { value: '7d', label: '7 дни' },
    { value: '30d', label: '30 дни' },
    { value: 'month', label: 'Месец' },
    { value: 'year', label: 'Година' },
    { value: 'all', label: 'Всичко' },
    { value: 'custom', label: 'Период' },
];

function pluralDays(n: number): string {
    return n === 1 ? 'ден' : 'дни';
}

function formatStreakRange(streak: StreakInfo): string | null {
    if (streak.length === 0 || !streak.startDate || !streak.endDate) return null;
    if (streak.startDate === streak.endDate) {
        return formatCompactDate(streak.startDate);
    }
    return `${formatCompactDate(streak.startDate)} – ${formatCompactDate(streak.endDate)}`;
}

export function StatsPage({
    filter,
    onFilterChange,
    cache,
    onCacheUpdate,
    onJumpToDate,
}: StatsPageProps) {
    const today = getTodayStr();
    const currentYear = Number(today.slice(0, 4));
    const currentMonth = Number(today.slice(5, 7)) - 1;

    const {
        preset,
        selectedYear,
        selectedMonthYear,
        selectedMonth,
        customFrom,
        customTo,
    } = filter;

    const resolvedRange = useMemo(() => {
        switch (preset) {
            case '7d':
                return { from: shiftDateStr(today, -6), to: today, isAll: false };
            case '30d':
                return { from: shiftDateStr(today, -29), to: today, isAll: false };
            case 'month': {
                const start = `${selectedMonthYear}-${String(selectedMonth + 1).padStart(2, '0')}-01`;
                const lastDayOfMonth = toDateStr(
                    new Date(selectedMonthYear, selectedMonth + 1, 0)
                );
                const end = lastDayOfMonth > today ? today : lastDayOfMonth;
                return { from: start, to: end, isAll: false };
            }
            case 'year': {
                const start = `${selectedYear}-01-01`;
                const dec31 = `${selectedYear}-12-31`;
                const end = dec31 > today ? today : dec31;
                return { from: start, to: end, isAll: false };
            }
            case 'custom': {
                const safeTo = customTo > today ? today : customTo;
                const safeFrom = customFrom > safeTo ? safeTo : customFrom;
                return { from: safeFrom, to: safeTo, isAll: false };
            }
            case 'all':
                return { from: today, to: today, isAll: true };
        }
    }, [preset, today, selectedYear, selectedMonthYear, selectedMonth, customFrom, customTo]);

    const currentCacheKey = resolvedRange.isAll
        ? 'all'
        : `${resolvedRange.from}..${resolvedRange.to}`;

    const hasCached = Object.prototype.hasOwnProperty.call(cache, currentCacheKey);
    const days = useMemo(
        () => (hasCached ? cache[currentCacheKey] : []),
        [hasCached, cache, currentCacheKey]
    );
    const [errorKey, setErrorKey] = useState<string | null>(null);

    const error =
        errorKey === currentCacheKey
            ? 'Неуспешно зареждане на статистиката.'
            : null;
    const loading = !hasCached && error === null;

    useEffect(() => {
        let active = true;

        const requestPromise = resolvedRange.isAll
            ? api.getAllDays()
            : api.getDaysRange(resolvedRange.from, resolvedRange.to);

        requestPromise
            .then((data) => {
                if (!active) return;
                setErrorKey((prev) => (prev === currentCacheKey ? null : prev));
                onCacheUpdate(currentCacheKey, data);
            })
            .catch(() => {
                if (!active) return;
                setErrorKey(currentCacheKey);
            });

        return () => {
            active = false;
        };
    }, [resolvedRange, currentCacheKey, onCacheUpdate]);

    const effectiveBounds = useMemo(() => {
        if (!resolvedRange.isAll) {
            return { start: resolvedRange.from, end: resolvedRange.to };
        }
        const tracked = days.filter((d) => isTrackedDay(d) && d.date <= today);
        if (tracked.length === 0) {
            return { start: today, end: today };
        }
        const firstDate = tracked[0].date;
        return { start: firstDate, end: today };
    }, [resolvedRange, days, today]);

    const stats = useMemo(
        () => computePeriodStats(days, effectiveBounds.start, effectiveBounds.end),
        [days, effectiveBounds.start, effectiveBounds.end]
    );

    function handleMonthStep(delta: -1 | 1) {
        let targetYear = selectedMonthYear;
        let targetMonth = selectedMonth + delta;
        if (targetMonth < 0) {
            targetYear -= 1;
            targetMonth = 11;
        } else if (targetMonth > 11) {
            targetYear += 1;
            targetMonth = 0;
        }
        if (
            targetYear > currentYear ||
            (targetYear === currentYear && targetMonth > currentMonth)
        ) {
            return;
        }
        onFilterChange((prev) => ({
            ...prev,
            selectedMonthYear: targetYear,
            selectedMonth: targetMonth,
        }));
    }

    function handleYearStep(delta: -1 | 1) {
        const nextYear = selectedYear + delta;
        if (nextYear > currentYear) return;
        onFilterChange((prev) => ({
            ...prev,
            selectedYear: nextYear,
        }));
    }

    const isNextMonthDisabled =
        selectedMonthYear > currentYear ||
        (selectedMonthYear === currentYear && selectedMonth >= currentMonth);
    const isNextYearDisabled = selectedYear >= currentYear;

    const greenRatioLabel = useMemo(() => {
        if (stats.totalMoments === 0) return null;
        if (stats.redMoments === 0) return '100% зелени';
        if (stats.greenMoments === 0) return '100% червени';
        const ratio = (stats.greenMoments / stats.redMoments).toFixed(1);
        return `${ratio} : 1`;
    }, [stats.totalMoments, stats.greenMoments, stats.redMoments]);

    const greenStreakRange = formatStreakRange(stats.longestGreenStreak);
    const nonRedStreakRange = formatStreakRange(stats.longestNonRedStreak);
    const loggingStreakRange = formatStreakRange(stats.longestLoggingStreak);

    const endsToday = stats.endDate === today;

    return (
        <div className={styles.page}>
            {/* 1. Избор на период */}
            <section className={styles.card}>
                <div className={styles.cardHeader}>
                    <h2 className={styles.cardTitle}>Преглед на периода</h2>
                    <span className={styles.daysCountPill}>
                        {stats.totalCalendarDays} {pluralDays(stats.totalCalendarDays)}
                    </span>
                </div>

                <div className={styles.presetGrid} role="tablist" aria-label="Избор на период">
                    {PRESET_OPTIONS.map((opt) => (
                        <button
                            key={opt.value}
                            type="button"
                            role="tab"
                            aria-selected={preset === opt.value}
                            onClick={() =>
                                onFilterChange((prev) => ({ ...prev, preset: opt.value }))
                            }
                            className={`${styles.presetBtn} ${preset === opt.value ? styles.activePresetBtn : ''}`}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>

                {preset === 'month' && (
                    <div className={styles.stepperRow}>
                        <button
                            type="button"
                            className={styles.navBtn}
                            onClick={() => handleMonthStep(-1)}
                            aria-label="Предишен месец"
                        >
                            ‹
                        </button>
                        <span className={styles.stepperTitle}>
                            {MONTH_NAMES[selectedMonth]} {selectedMonthYear}
                        </span>
                        <button
                            type="button"
                            className={styles.navBtn}
                            disabled={isNextMonthDisabled}
                            onClick={() => handleMonthStep(1)}
                            aria-label="Следващ месец"
                        >
                            ›
                        </button>
                    </div>
                )}

                {preset === 'year' && (
                    <div className={styles.stepperRow}>
                        <button
                            type="button"
                            className={styles.navBtn}
                            onClick={() => handleYearStep(-1)}
                            aria-label="Предишна година"
                        >
                            ‹
                        </button>
                        <span className={styles.stepperTitle}>{selectedYear}</span>
                        <button
                            type="button"
                            className={styles.navBtn}
                            disabled={isNextYearDisabled}
                            onClick={() => handleYearStep(1)}
                            aria-label="Следваща година"
                        >
                            ›
                        </button>
                    </div>
                )}

                {preset === 'custom' && (
                    <div className={styles.customRangeRow}>
                        <label className={styles.dateField}>
                            <span className={styles.dateFieldLabel}>От</span>
                            <input
                                type="date"
                                value={customFrom}
                                max={customTo < today ? customTo : today}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    if (!val) return;
                                    onFilterChange((prev) => ({
                                        ...prev,
                                        customFrom: val,
                                        customTo: val > prev.customTo ? val : prev.customTo,
                                    }));
                                }}
                                className={styles.dateInput}
                            />
                        </label>
                        <label className={styles.dateField}>
                            <span className={styles.dateFieldLabel}>До</span>
                            <input
                                type="date"
                                value={customTo}
                                min={customFrom}
                                max={today}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    if (!val) return;
                                    const clamped = val > today ? today : val;
                                    onFilterChange((prev) => ({
                                        ...prev,
                                        customTo: clamped,
                                        customFrom:
                                            clamped < prev.customFrom
                                                ? clamped
                                                : prev.customFrom,
                                    }));
                                }}
                                className={styles.dateInput}
                            />
                        </label>
                    </div>
                )}

                <div className={styles.rangeSubtitle}>
                    <span>
                        {formatShortDate(stats.startDate)} – {formatShortDate(stats.endDate)}
                    </span>
                    <span>
                        Записани {stats.trackedDays} от {stats.totalCalendarDays} ({stats.coveragePct}%)
                    </span>
                </div>
            </section>

            {error && (
                <section className={styles.card}>
                    <p className={styles.errorText}>{error}</p>
                </section>
            )}

            {loading && stats.trackedDays === 0 ? (
                <section className={styles.card}>
                    <p className={styles.muted}>Зареждане на статистиката...</p>
                </section>
            ) : stats.trackedDays === 0 ? (
                <section className={styles.card}>
                    <div className={styles.emptyState}>
                        <p className={styles.emptyTitle}>Няма записани дни за този период</p>
                        <p className={styles.muted}>
                            Избери друг период или добави моменти в календара, за да видиш своята статистика.
                        </p>
                    </div>
                </section>
            ) : (
                <>
                    {/* 2. Разпределение по цветове */}
                    <section className={styles.card}>
                        <div className={styles.cardHeader}>
                            <h3 className={styles.sectionTitle}>Разпределение по дни</h3>
                            {stats.verdict && (
                                <span
                                    className={`${styles.verdictPill} ${
                                        stats.verdict.tone === 'green'
                                            ? styles.verdictGreen
                                            : stats.verdict.tone === 'red'
                                                ? styles.verdictRed
                                                : styles.verdictNeutral
                                    }`}
                                >
                                    {stats.verdict.title}
                                </span>
                            )}
                        </div>

                        <div
                            className={styles.stackedBar}
                            role="img"
                            aria-label={`Зелени ${stats.greenPct}%, Неутрални ${stats.neutralPct}%, Червени ${stats.redPct}%`}
                        >
                            {stats.greenDays > 0 && (
                                <div
                                    className={`${styles.barSegment} ${styles.barGreen}`}
                                    style={{
                                        width: `${(stats.greenDays / stats.trackedDays) * 100}%`,
                                    }}
                                />
                            )}
                            {stats.neutralDays > 0 && (
                                <div
                                    className={`${styles.barSegment} ${styles.barNeutral}`}
                                    style={{
                                        width: `${(stats.neutralDays / stats.trackedDays) * 100}%`,
                                    }}
                                />
                            )}
                            {stats.redDays > 0 && (
                                <div
                                    className={`${styles.barSegment} ${styles.barRed}`}
                                    style={{
                                        width: `${(stats.redDays / stats.trackedDays) * 100}%`,
                                    }}
                                />
                            )}
                        </div>

                        <div className={styles.colorTiles}>
                            <div className={`${styles.colorTile} ${styles.tileGreen}`}>
                                <div className={styles.tileTop}>
                                    <span className={`${styles.dot} ${styles.dotGreen}`} />
                                    <span className={styles.tileLabel}>Зелени</span>
                                </div>
                                <div className={styles.tileValue}>{stats.greenDays}</div>
                                <div className={styles.tilePct}>{stats.greenPct}%</div>
                            </div>

                            <div className={`${styles.colorTile} ${styles.tileNeutral}`}>
                                <div className={styles.tileTop}>
                                    <span className={`${styles.dot} ${styles.dotNeutral}`} />
                                    <span className={styles.tileLabel}>Неутрални</span>
                                </div>
                                <div className={styles.tileValue}>{stats.neutralDays}</div>
                                <div className={styles.tilePct}>{stats.neutralPct}%</div>
                            </div>

                            <div className={`${styles.colorTile} ${styles.tileRed}`}>
                                <div className={styles.tileTop}>
                                    <span className={`${styles.dot} ${styles.dotRed}`} />
                                    <span className={styles.tileLabel}>Червени</span>
                                </div>
                                <div className={styles.tileValue}>{stats.redDays}</div>
                                <div className={styles.tilePct}>{stats.redPct}%</div>
                            </div>
                        </div>

                        {/* Мини хронологична карта на периода */}
                        {stats.timeline.length <= 120 && (
                            <div className={styles.timelineBlock}>
                                <span className={styles.subLabel}>Хронология на периода</span>
                                <div className={styles.timelineDots}>
                                    {stats.timeline.map((item) => (
                                        <button
                                            key={item.date}
                                            type="button"
                                            title={
                                                item.status === 'empty'
                                                    ? `${item.date} — без запис`
                                                    : `${item.date} • +${item.greenCount} / -${item.redCount}`
                                            }
                                            onClick={() => onJumpToDate(item.date)}
                                            className={`${styles.timelineDot} ${
                                                item.status === 'green'
                                                    ? styles.dotBgGreen
                                                    : item.status === 'red'
                                                        ? styles.dotBgRed
                                                        : item.status === 'neutral'
                                                            ? styles.dotBgNeutral
                                                            : styles.dotBgEmpty
                                            }`}
                                            aria-label={`Отвори ${item.date}`}
                                        />
                                    ))}
                                </div>
                            </div>
                        )}
                    </section>

                    {/* 3. Серии (Streaks) */}
                    <section className={styles.card}>
                        <div className={styles.cardHeader}>
                            <h3 className={styles.sectionTitle}>Серии</h3>
                            {endsToday && (stats.currentGreenStreak > 0 || stats.currentNonRedStreak > 0) && (
                                <span className={styles.activeStreakPill}>
                                    {stats.currentGreenStreak > 0
                                        ? `Активна зелена: ${stats.currentGreenStreak} ${pluralDays(stats.currentGreenStreak)}`
                                        : `Без червен: ${stats.currentNonRedStreak} ${pluralDays(stats.currentNonRedStreak)}`}
                                </span>
                            )}
                        </div>

                        <div className={styles.streakGrid}>
                            <div className={`${styles.streakCard} ${styles.streakCardGreen}`}>
                                <span className={styles.streakLabel}>Най-дълга зелена серия</span>
                                <div className={styles.streakValueRow}>
                                    <span className={styles.streakNumber}>
                                        {stats.longestGreenStreak.length}
                                    </span>
                                    <span className={styles.streakUnit}>
                                        {pluralDays(stats.longestGreenStreak.length)}
                                    </span>
                                </div>
                                <span className={styles.streakRange}>
                                    {greenStreakRange ?? 'Няма серия'}
                                </span>
                            </div>

                            <div className={`${styles.streakCard} ${styles.streakCardNonRed}`}>
                                <span className={styles.streakLabel}>Най-дълга без червен</span>
                                <div className={styles.streakValueRow}>
                                    <span className={styles.streakNumber}>
                                        {stats.longestNonRedStreak.length}
                                    </span>
                                    <span className={styles.streakUnit}>
                                        {pluralDays(stats.longestNonRedStreak.length)}
                                    </span>
                                </div>
                                <span className={styles.streakRange}>
                                    {nonRedStreakRange ?? 'Няма серия'}
                                </span>
                            </div>
                        </div>

                        <div className={styles.streakFooterRow}>
                            <div className={styles.miniMetric}>
                                <span className={styles.miniMetricLabel}>Поредни записани дни</span>
                                <span className={styles.miniMetricValue}>
                                    {stats.longestLoggingStreak.length}{' '}
                                    {pluralDays(stats.longestLoggingStreak.length)}
                                    {loggingStreakRange ? ` (${loggingStreakRange})` : ''}
                                </span>
                            </div>
                        </div>
                    </section>

                    {/* 4. Моменти */}
                    <section className={styles.card}>
                        <div className={styles.cardHeader}>
                            <h3 className={styles.sectionTitle}>Моменти</h3>
                            {greenRatioLabel && (
                                <span className={styles.ratioPill}>
                                    Съотношение {greenRatioLabel}
                                </span>
                            )}
                        </div>

                        <div className={styles.momentsTopRow}>
                            <div className={styles.momentBigStat}>
                                <span className={styles.momentBigNumber}>{stats.totalMoments}</span>
                                <span className={styles.momentBigLabel}>общо моменти</span>
                            </div>
                            <div className={styles.momentBigStat}>
                                <span className={styles.momentBigNumber}>
                                    {stats.avgMomentsPerTrackedDay}
                                </span>
                                <span className={styles.momentBigLabel}>средно на ден</span>
                            </div>
                        </div>

                        {stats.totalMoments > 0 && (
                            <>
                                <div className={styles.stackedBarThin}>
                                    {stats.greenMoments > 0 && (
                                        <div
                                            className={`${styles.barSegment} ${styles.barGreen}`}
                                            style={{
                                                width: `${(stats.greenMoments / stats.totalMoments) * 100}%`,
                                            }}
                                        />
                                    )}
                                    {stats.redMoments > 0 && (
                                        <div
                                            className={`${styles.barSegment} ${styles.barRed}`}
                                            style={{
                                                width: `${(stats.redMoments / stats.totalMoments) * 100}%`,
                                            }}
                                        />
                                    )}
                                </div>

                                <div className={styles.momentPills}>
                                    <span className={styles.statPillGreen}>
                                        <span className={`${styles.dot} ${styles.dotGreen}`} />+
                                        {stats.greenMoments} зелени ({stats.greenMomentsPct}%)
                                    </span>
                                    <span className={styles.statPillRed}>
                                        <span className={`${styles.dot} ${styles.dotRed}`} />-
                                        {stats.redMoments} червени ({stats.redMomentsPct}%)
                                    </span>
                                </div>
                            </>
                        )}
                    </section>

                    {/* 5. По дни от седмицата */}
                    <section className={styles.card}>
                        <div className={styles.cardHeader}>
                            <h3 className={styles.sectionTitle}>По дни от седмицата</h3>
                            <span className={styles.subLabel}>% зелени</span>
                        </div>

                        <div className={styles.weekdayChart}>
                            {stats.weekdayStats.map((w) => {
                                const greenH = w.total > 0 ? (w.green / w.total) * 100 : 0;
                                const neutralH = w.total > 0 ? (w.neutral / w.total) * 100 : 0;
                                const redH = w.total > 0 ? (w.red / w.total) * 100 : 0;

                                return (
                                    <div
                                        key={w.label}
                                        className={styles.weekdayCol}
                                        title={
                                            w.total === 0
                                                ? `${w.label} — няма записи`
                                                : `${w.label}: ${w.green} зелени, ${w.neutral} неутрални, ${w.red} червени`
                                        }
                                    >
                                        <span className={styles.weekdayPct}>
                                            {w.total > 0 ? `${w.greenPct}%` : '—'}
                                        </span>
                                        <div className={styles.weekdayTrack}>
                                            {w.total > 0 && (
                                                <div className={styles.weekdayFill}>
                                                    {redH > 0 && (
                                                        <div
                                                            className={styles.barRed}
                                                            style={{ height: `${redH}%` }}
                                                        />
                                                    )}
                                                    {neutralH > 0 && (
                                                        <div
                                                            className={styles.barNeutral}
                                                            style={{ height: `${neutralH}%` }}
                                                        />
                                                    )}
                                                    {greenH > 0 && (
                                                        <div
                                                            className={styles.barGreen}
                                                            style={{ height: `${greenH}%` }}
                                                        />
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                        <span className={styles.weekdayName}>{w.label}</span>
                                    </div>
                                );
                            })}
                        </div>

                        {(stats.bestWeekday || stats.toughestWeekday) && (
                            <div className={styles.weekdayBadges}>
                                {stats.bestWeekday && (
                                    <span className={styles.statPillGreen}>
                                        Най-зелен: {stats.bestWeekday.label} ({stats.bestWeekday.greenPct}%)
                                    </span>
                                )}
                                {stats.toughestWeekday && (
                                    <span className={styles.statPillRed}>
                                        Най-труден: {stats.toughestWeekday.label}
                                    </span>
                                )}
                            </div>
                        )}
                    </section>

                    {/* 6. Рекорди и акценти */}
                    {(stats.greenestDay ||
                        stats.mostActiveDay ||
                        stats.reddestDay ||
                        stats.bestMonth) && (
                        <section className={styles.card}>
                            <div className={styles.cardHeader}>
                                <h3 className={styles.sectionTitle}>Акценти за периода</h3>
                            </div>

                            <div className={styles.highlightsList}>
                                {stats.greenestDay && (
                                    <button
                                        type="button"
                                        className={styles.highlightRow}
                                        onClick={() => onJumpToDate(stats.greenestDay!.date)}
                                    >
                                        <div className={styles.highlightLeft}>
                                            <span className={`${styles.dot} ${styles.dotGreen}`} />
                                            <span className={styles.highlightLabel}>Най-зелен ден</span>
                                        </div>
                                        <div className={styles.highlightRight}>
                                            <span className={styles.highlightBadgeGreen}>
                                                +{stats.greenestDay.greenCount}
                                            </span>
                                            <span className={styles.highlightDate}>
                                                {formatShortDate(stats.greenestDay.date)}
                                            </span>
                                            <span className={styles.chevron}>›</span>
                                        </div>
                                    </button>
                                )}

                                {stats.mostActiveDay && (
                                    <button
                                        type="button"
                                        className={styles.highlightRow}
                                        onClick={() => onJumpToDate(stats.mostActiveDay!.date)}
                                    >
                                        <div className={styles.highlightLeft}>
                                            <span className={`${styles.dot} ${styles.dotPrimary}`} />
                                            <span className={styles.highlightLabel}>Най-активен ден</span>
                                        </div>
                                        <div className={styles.highlightRight}>
                                            <span className={styles.highlightBadgeNeutral}>
                                                {stats.mostActiveDay.greenCount +
                                                    stats.mostActiveDay.redCount}{' '}
                                                мом.
                                            </span>
                                            <span className={styles.highlightDate}>
                                                {formatShortDate(stats.mostActiveDay.date)}
                                            </span>
                                            <span className={styles.chevron}>›</span>
                                        </div>
                                    </button>
                                )}

                                {stats.reddestDay && (
                                    <button
                                        type="button"
                                        className={styles.highlightRow}
                                        onClick={() => onJumpToDate(stats.reddestDay!.date)}
                                    >
                                        <div className={styles.highlightLeft}>
                                            <span className={`${styles.dot} ${styles.dotRed}`} />
                                            <span className={styles.highlightLabel}>Най-напрегнат ден</span>
                                        </div>
                                        <div className={styles.highlightRight}>
                                            <span className={styles.highlightBadgeRed}>
                                                -{stats.reddestDay.redCount}
                                            </span>
                                            <span className={styles.highlightDate}>
                                                {formatShortDate(stats.reddestDay.date)}
                                            </span>
                                            <span className={styles.chevron}>›</span>
                                        </div>
                                    </button>
                                )}

                                {stats.bestMonth && (
                                    <div className={styles.highlightRowStatic}>
                                        <div className={styles.highlightLeft}>
                                            <span className={`${styles.dot} ${styles.dotGreen}`} />
                                            <span className={styles.highlightLabel}>Най-добър месец</span>
                                        </div>
                                        <div className={styles.highlightRight}>
                                            <span className={styles.highlightBadgeGreen}>
                                                {stats.bestMonth.greenPct}% зелени
                                            </span>
                                            <span className={styles.highlightMonth}>
                                                {stats.bestMonth.label}
                                            </span>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </section>
                    )}
                </>
            )}
        </div>
    );
}
