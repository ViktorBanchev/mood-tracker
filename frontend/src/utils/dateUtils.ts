export const MONTH_NAMES = [
    'Януари', 'Февруари', 'Март', 'Април', 'Май', 'Юни',
    'Юли', 'Август', 'Септември', 'Октомври', 'Ноември', 'Декември',
];

export const WEEKDAY_NAMES = ['Пон', 'Вто', 'Сря', 'Чет', 'Пет', 'Съб', 'Нед'];

export function toDateStr(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

export function getTodayStr(): string {
    return toDateStr(new Date());
}

export function clampDateToYearMonth(
    targetYear: number,
    targetMonthIndex: number, // 0..11
    preferredDay: number
): string {
    const todayStr = getTodayStr();
    const maxDayInMonth = new Date(targetYear, targetMonthIndex + 1, 0).getDate();
    const safeDay = Math.min(preferredDay, maxDayInMonth);
    const candidate = `${targetYear}-${String(targetMonthIndex + 1).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;

    return candidate > todayStr ? todayStr : candidate;
}

export function buildYearWeeks(year: number): (string | null)[][] {
    const jan1 = new Date(year, 0, 1);
    const dec31 = new Date(year, 11, 31);
    const startOffset = (jan1.getDay() + 6) % 7;

    const weeks: (string | null)[][] = [];
    let currentWeek: (string | null)[] = Array(startOffset).fill(null);

    const cursor = new Date(jan1);
    while (cursor <= dec31) {
        currentWeek.push(toDateStr(cursor));
        if (currentWeek.length === 7) {
            weeks.push(currentWeek);
            currentWeek = [];
        }
        cursor.setDate(cursor.getDate() + 1);
    }

    if (currentWeek.length > 0) {
        while (currentWeek.length < 7) {
            currentWeek.push(null);
        }
        weeks.push(currentWeek);
    }

    return weeks;
}

export function buildMonthCells(year: number, monthIndex: number): (string | null)[] {
    const firstDay = new Date(year, monthIndex, 1);
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7;

    const cells: (string | null)[] = Array(startOffset).fill(null);
    for (let d = 1; d <= daysInMonth; d++) {
        cells.push(toDateStr(new Date(year, monthIndex, d)));
    }
    return cells;
}