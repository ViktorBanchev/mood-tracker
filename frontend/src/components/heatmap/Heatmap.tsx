import { useEffect, useMemo, useRef } from 'react';
import { type DaySummary } from '../../types/models';
import {
    buildMonthCells,
    buildYearWeeks,
    clampDateToYearMonth,
    getTodayStr,
    MONTH_NAMES,
    WEEKDAY_NAMES,
} from '../../utils/dateUtils';
import type { CalendarView } from '../../utils/navState';
import styles from './Heatmap.module.css';

interface HeatmapProps {
    year: number;
    onYearChange: (year: number) => void;
    view: CalendarView;
    onViewChange: (view: CalendarView) => void;
    month: number;
    onMonthChange: (month: number) => void;
    daysByDate: Record<string, DaySummary>;
    selectedDate: string;
    onSelectDate: (date: string) => void;
}

const SHORT_MONTHS = [
    'Яну', 'Фев', 'Мар', 'Апр', 'Май', 'Юни',
    'Юли', 'Авг', 'Сеп', 'Окт', 'Ное', 'Дек',
];

export function Heatmap({
    year,
    onYearChange,
    view,
    onViewChange,
    month,
    onMonthChange,
    daysByDate,
    selectedDate,
    onSelectDate,
}: HeatmapProps) {
    const scrollContainerRef = useRef<HTMLDivElement | null>(null);
    const targetCellRef = useRef<HTMLButtonElement | null>(null);

    const today = getTodayStr();
    const currentYear = Number(today.slice(0, 4));
    const currentMonth = Number(today.slice(5, 7)) - 1;

    const yearWeeks = useMemo(() => buildYearWeeks(year), [year]);
    const monthCells = useMemo(() => buildMonthCells(year, month), [year, month]);

    // Намираме над коя колона да изпишем името на всеки месец
    const monthMarkers = useMemo(() => {
        const seen = new Set<number>();
        return yearWeeks.map((week) => {
            const firstValidDate = week.find((d) => d !== null);
            if (!firstValidDate) return '';
            const mIdx = Number(firstValidDate.slice(5, 7)) - 1;
            if (!seen.has(mIdx)) {
                seen.add(mIdx);
                return SHORT_MONTHS[mIdx];
            }
            return '';
        });
    }, [yearWeeks]);

    // Автоматично скролване на годишната графа до днешния / избрания ден
    useEffect(() => {
        if (view !== 'year') return;

        const frameId = requestAnimationFrame(() => {
            const container = scrollContainerRef.current;
            const cell = targetCellRef.current;
            if (!container || !cell) return;

            const containerRect = container.getBoundingClientRect();
            const cellRect = cell.getBoundingClientRect();

            const offsetInsideContainer =
                cellRect.left - containerRect.left + container.scrollLeft;

            const targetLeft =
                offsetInsideContainer - container.clientWidth / 2 + cellRect.width / 2;

            container.scrollTo({
                left: Math.max(0, targetLeft),
                behavior: 'auto',
            });
        });

        return () => cancelAnimationFrame(frameId);
    }, [view, year]);

    const stats = useMemo(() => {
        const prefix = view === 'year' ? `${year}-` : `${year}-${String(month + 1).padStart(2, '0')}-`;
        let green = 0;
        let red = 0;
        for (const day of Object.values(daysByDate)) {
            if (!day.date.startsWith(prefix)) continue;
            if (day.resolvedColor === 'green') green++;
            if (day.resolvedColor === 'red') red++;
        }
        return { green, red };
    }, [daysByDate, view, year, month]);

    function handleYearStep(newYear: number) {
        if (newYear > currentYear) return;
        onYearChange(newYear);

        if (newYear === currentYear) {
            onMonthChange(currentMonth);
            onSelectDate(today);
        } else {
            const currentSelectedDay = Number(selectedDate.slice(8, 10));
            onSelectDate(clampDateToYearMonth(newYear, month, currentSelectedDay));
        }
    }

    function handleMonthStep(delta: -1 | 1) {
        let targetYear = year;
        let targetMonth = month + delta;

        if (targetMonth < 0) {
            targetYear -= 1;
            targetMonth = 11;
        } else if (targetMonth > 11) {
            targetYear += 1;
            targetMonth = 0;
        }

        if (targetYear > currentYear || (targetYear === currentYear && targetMonth > currentMonth)) {
            return;
        }

        if (targetYear !== year) {
            onYearChange(targetYear);
        }
        onMonthChange(targetMonth);

        if (targetYear === currentYear && targetMonth === currentMonth) {
            onSelectDate(today);
        } else {
            const currentSelectedDay = Number(selectedDate.slice(8, 10));
            onSelectDate(clampDateToYearMonth(targetYear, targetMonth, currentSelectedDay));
        }
    }

    function getCellColorClass(dateStr: string) {
        const summary = daysByDate[dateStr];
        if (!summary) return styles.empty;
        if (summary.resolvedColor === 'green') return styles.green;
        if (summary.resolvedColor === 'red') return styles.red;
        return styles.neutral;
    }

    function getTooltip(dateStr: string, isFuture: boolean) {
        if (isFuture) return `${dateStr} — бъдещ ден`;
        const summary = daysByDate[dateStr];
        if (!summary) return `${dateStr} — няма записи`;
        return `${dateStr} • +${summary.greenCount} зелени / -${summary.redCount} червени`;
    }

    const isNextYearDisabled = year >= currentYear;
    const isNextMonthDisabled =
        year > currentYear || (year === currentYear && month >= currentMonth);

    // Кой ден да центрираме при хоризонталния скрол
    const scrollTargetDate = selectedDate.startsWith(`${year}-`)
        ? selectedDate
        : year === currentYear
            ? today
            : `${year}-01-01`;

    return (
        <section className={styles.container}>
            <div className={styles.toolbar}>
                <div className={styles.controlsGroup}>
                    <button
                        type="button"
                        className={styles.navBtn}
                        onClick={() => handleYearStep(year - 1)}
                        aria-label="Предишна година"
                    >
                        ‹
                    </button>
                    <span className={styles.yearLabel}>{year}</span>
                    <button
                        type="button"
                        className={styles.navBtn}
                        disabled={isNextYearDisabled}
                        onClick={() => handleYearStep(year + 1)}
                        aria-label="Следваща година"
                    >
                        ›
                    </button>
                </div>

                <div className={styles.viewToggle}>
                    <button
                        type="button"
                        className={`${styles.toggleBtn} ${view === 'year' ? styles.activeToggle : ''}`}
                        onClick={() => onViewChange('year')}
                    >
                        Година
                    </button>
                    <button
                        type="button"
                        className={`${styles.toggleBtn} ${view === 'month' ? styles.activeToggle : ''}`}
                        onClick={() => {
                            onMonthChange(Number(selectedDate.slice(5, 7)) - 1);
                            onViewChange('month');
                        }}
                    >
                        Месец
                    </button>
                </div>

                <div className={styles.stats}>
                    <span className={styles.statGreen}>
                        <span className={styles.statDotGreen} />
                        {stats.green} {stats.green === 1 ? 'зелен' : 'зелени'}
                    </span>
                    <span className={styles.statRed}>
                        <span className={styles.statDotRed} />
                        {stats.red} {stats.red === 1 ? 'червен' : 'червени'}
                    </span>
                </div>
            </div>

            {view === 'year' ? (
                <div ref={scrollContainerRef} className={styles.yearScroll}>
                    <div className={styles.yearGrid}>
                        <div className={styles.weekdayCol}>
                            <span className={styles.monthSpacer} />
                            {WEEKDAY_NAMES.map((day, idx) => (
                                <span key={day} className={styles.weekdayLabel}>
                                    {idx % 2 === 0 ? day : ''}
                                </span>
                            ))}
                        </div>

                        {yearWeeks.map((week, wIdx) => (
                            <div key={wIdx} className={styles.weekCol}>
                                <span className={styles.monthMarker}>{monthMarkers[wIdx]}</span>
                                {week.map((dateStr, dIdx) => {
                                    if (!dateStr) {
                                        return <span key={`empty-${wIdx}-${dIdx}`} className={styles.spacer} />;
                                    }
                                    const isFuture = dateStr > today;
                                    const isScrollTarget = dateStr === scrollTargetDate;
                                    return (
                                        <button
                                            key={dateStr}
                                            ref={isScrollTarget ? targetCellRef : undefined}
                                            type="button"
                                            disabled={isFuture}
                                            title={getTooltip(dateStr, isFuture)}
                                            onClick={() => onSelectDate(dateStr)}
                                            className={[
                                                styles.cell,
                                                getCellColorClass(dateStr),
                                                isFuture ? styles.future : '',
                                                dateStr === selectedDate ? styles.selected : '',
                                                dateStr === today ? styles.today : '',
                                            ].join(' ')}
                                        />
                                    );
                                })}
                            </div>
                        ))}
                    </div>
                </div>
            ) : (
                <div className={styles.monthWrapper}>
                    <div className={styles.monthHeader}>
                        <button
                            type="button"
                            className={styles.navBtn}
                            onClick={() => handleMonthStep(-1)}
                        >
                            ‹
                        </button>
                        <h3 className={styles.monthTitle}>
                            {MONTH_NAMES[month]} {year}
                        </h3>
                        <button
                            type="button"
                            className={styles.navBtn}
                            disabled={isNextMonthDisabled}
                            onClick={() => handleMonthStep(1)}
                        >
                            ›
                        </button>
                    </div>

                    <div className={styles.monthGrid}>
                        {WEEKDAY_NAMES.map((d) => (
                            <div key={d} className={styles.monthWeekday}>
                                {d}
                            </div>
                        ))}

                        {monthCells.map((dateStr, idx) => {
                            if (!dateStr) {
                                return <div key={`m-empty-${idx}`} />;
                            }
                            const dayNum = Number(dateStr.slice(-2));
                            const isFuture = dateStr > today;
                            return (
                                <button
                                    key={dateStr}
                                    type="button"
                                    disabled={isFuture}
                                    title={getTooltip(dateStr, isFuture)}
                                    onClick={() => onSelectDate(dateStr)}
                                    className={[
                                        styles.monthCell,
                                        getCellColorClass(dateStr),
                                        isFuture ? styles.future : '',
                                        dateStr === selectedDate ? styles.selected : '',
                                        dateStr === today ? styles.today : '',
                                    ].join(' ')}
                                >
                                    {dayNum}
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}
        </section>
    );
}