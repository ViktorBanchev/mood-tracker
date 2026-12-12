import {
    startTransition,
    useCallback,
    useEffect,
    useOptimistic,
    useRef,
    useState,
} from 'react';
import { api } from '../../api/client';
import type { DayColor, DayDetails, DaySummary } from '../../types/models';
import { getTodayStr } from '../../utils/dateUtils';
import styles from './DayPanel.module.css';

interface DayPanelProps {
    date: string;
    summary?: DaySummary;
    onDataChanged: () => void;
    onOptimisticDayUpdate: (summary: DaySummary) => void;
}

const COLOR_OPTIONS: { value: DayColor | null; label: string }[] = [
    { value: null, label: 'Авто' },
    { value: 'green', label: 'Зелен' },
    { value: 'red', label: 'Червен' },
    { value: 'neutral', label: 'Неутрален' },
];

type OptimisticAction =
    | {
        type: 'add';
        moment: {
            id: string;
            title: string;
            sentiment: 'green' | 'red';
            createdAt: string;
        };
    }
    | { type: 'delete'; id: string }
    | { type: 'color'; manualColor: DayColor | null }
    | { type: 'note'; note: string | null };

export function DayPanel({
    date,
    onDataChanged,
    onOptimisticDayUpdate,
    summary,
}: DayPanelProps) {
    const [details, setDetails] = useState<DayDetails | null>(null);
    const [loading, setLoading] = useState(false);

    const [sentiment, setSentiment] = useState<'green' | 'red'>('green');
    const [noteDraft, setNoteDraft] = useState('');
    const [noteStatus, setNoteStatus] = useState<'idle' | 'saving' | 'saved'>('idle');

    const formRef = useRef<HTMLFormElement>(null);
    const dayCacheRef = useRef(new Map<string, DayDetails>());
    const isToday = date === getTodayStr();

    const [optimisticDetails, applyOptimistic] = useOptimistic<
        DayDetails | null,
        OptimisticAction
    >(details, (current, action) => {
        if (!current) return null;

        switch (action.type) {
            case 'add':
                return {
                    ...current,
                    moments: [...current.moments, action.moment],
                };
            case 'delete':
                return {
                    ...current,
                    moments: current.moments.filter((m) => m.id !== action.id),
                };
            case 'color':
                return {
                    ...current,
                    manualColor: action.manualColor,
                };
            case 'note':
                return {
                    ...current,
                    note: action.note,
                };
        }
    });

    // Хелпър за синхронно обновяване и на state-а, и на кеша в паметта
    const updateDetailsAndCache = useCallback(
        (updater: (prev: DayDetails) => DayDetails) => {
            setDetails((prev) => {
                if (!prev) return prev;
                const next = updater(prev);
                dayCacheRef.current.set(next.date, next);
                return next;
            });
        },
        []
    );

    function emitOptimisticSummary(
        moments: DayDetails['moments'],
        manualColor: DayColor | null
    ) {
        const greenCount = moments.filter((m) => m.sentiment === 'green').length;
        const redCount = moments.filter((m) => m.sentiment === 'red').length;

        let resolvedColor: DayColor = 'neutral';
        if (manualColor) {
            resolvedColor = manualColor;
        } else if (greenCount > redCount) {
            resolvedColor = 'green';
        } else if (redCount > greenCount) {
            resolvedColor = 'red';
        }

        onOptimisticDayUpdate({
            id: details?.id ?? `temp-day-${date}`,
            date,
            greenCount,
            redCount,
            manualColor,
            resolvedColor,
        });
    }

    // 1. Зареждане с моментален cache hit (0 ms при повторно отваряне на дата)
    useEffect(() => {
        let active = true;
        setNoteStatus('idle');

        const cached = dayCacheRef.current.get(date);
        if (cached) {
            setDetails(cached);
            setNoteDraft(cached.note ?? '');
            setLoading(false);
        } else if (!summary) {
            // Денят няма запис в календара -> показваме празен ден мигновено (0 ms),
            // докато getDay() провери във фонов режим дали има само бележка
            const emptyPlaceholder: DayDetails = {
                id: `temp-day-${date}`,
                date,
                manualColor: null,
                note: null,
                moments: [],
            };
            setDetails(emptyPlaceholder);
            setNoteDraft('');
            setLoading(false);
        } else {
            // Денят има моменти в календара, но още не е кеширан -> чистим стария ден
            setDetails(null);
            setNoteDraft('');
            setLoading(true);
        }

        api
            .getDay(date)
            .then((data) => {
                if (!active) return;
                dayCacheRef.current.set(date, data);
                setDetails(data);
                setNoteDraft(data.note ?? '');
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [date]);

    // 2. Споделена функция за запазване на бележката (използва се от auto-save и бутона)
    const persistNote = useCallback(
        (targetDate: string, currentDetails: DayDetails, rawDraft: string) => {
            const trimmedNote = rawDraft.trim() ? rawDraft : null;
            if ((currentDetails.note ?? null) === trimmedNote) return;

            setNoteStatus('saving');
            startTransition(async () => {
                applyOptimistic({ type: 'note', note: trimmedNote });
                try {
                    await api.patchDay(targetDate, {
                        manualColor: currentDetails.manualColor,
                        note: trimmedNote,
                    });
                    updateDetailsAndCache((prev) => ({ ...prev, note: trimmedNote }));
                    setNoteStatus('saved');
                    setTimeout(() => {
                        setNoteStatus((curr) => (curr === 'saved' ? 'idle' : curr));
                    }, 1500);
                    onDataChanged();
                } catch {
                    setNoteStatus('idle');
                }
            });
        },
        [onDataChanged, updateDetailsAndCache]
    );

    // 3. Debounced Auto-save (800 ms след спиране на писането)
    useEffect(() => {
        if (!details || details.date !== date) return;

        const currentSaved = details.note ?? '';
        const normalizedDraft = noteDraft.trim() ? noteDraft : '';
        if (currentSaved === normalizedDraft) return;

        const timerId = window.setTimeout(() => {
            persistNote(date, details, noteDraft);
        }, 800);

        return () => window.clearTimeout(timerId);
    }, [noteDraft, date, details, persistNote]);

    // 4. React 19 <form action={...}> за добавяне на момент
    async function addMomentAction(formData: FormData) {
        const cleanTitle = String(formData.get('title') ?? '').trim();
        if (!cleanTitle || !details) return;

        const tempMoment = {
            id: `temp-${crypto.randomUUID()}`,
            title: cleanTitle,
            sentiment,
            createdAt: new Date().toISOString(),
        };

        const nextMoments = [...details.moments, tempMoment];

        applyOptimistic({ type: 'add', moment: tempMoment });
        emitOptimisticSummary(nextMoments, details.manualColor);
        formRef.current?.reset();

        try {
            const created = await api.addMoment(date, cleanTitle, sentiment);

            if (created && 'id' in created) {
                updateDetailsAndCache((prev) => ({
                    ...prev,
                    moments: [...prev.moments, created],
                }));
            } else {
                const fresh = await api.getDay(date);
                dayCacheRef.current.set(date, fresh);
                setDetails(fresh);
            }

            onDataChanged();
        } catch {
            onDataChanged();
        }
    }

    // 5. Оптимистично триене на момент
    function handleDeleteMoment(id: string) {
        if (!details || id.startsWith('temp-')) return;
        const nextMoments = details.moments.filter((m) => m.id !== id);

        startTransition(async () => {
            applyOptimistic({ type: 'delete', id });
            emitOptimisticSummary(nextMoments, details.manualColor);
            try {
                await api.deleteMoment(id);
                updateDetailsAndCache((prev) => ({
                    ...prev,
                    moments: prev.moments.filter((m) => m.id !== id),
                }));
            } finally {
                onDataChanged();
            }
        });
    }

    // 6. Оптимистична смяна на цвета на деня
    function handleColorChange(manualColor: DayColor | null) {
        if (!details || details.manualColor === manualColor) return;

        startTransition(async () => {
            applyOptimistic({ type: 'color', manualColor });
            emitOptimisticSummary(details.moments, manualColor);
            try {
                await api.patchDay(date, {
                    manualColor,
                    note: details.note,
                });
                updateDetailsAndCache((prev) => ({ ...prev, manualColor }));
            } finally {
                onDataChanged();
            }
        });
    }

    return (
        <aside className={styles.panel}>
            <div className={styles.headerRow}>
                <h2 className={styles.dateTitle}>{date}</h2>
                {isToday && <span className={styles.todayPill}>Днес</span>}
            </div>

            {loading && !optimisticDetails ? (
                <p className={styles.muted}>Зареждане на деня...</p>
            ) : !optimisticDetails ? null : (
                <>
                    <div className={styles.section}>
                        <span className={styles.sectionLabel}>Цвят на деня</span>
                        <div className={styles.colorRow}>
                            {COLOR_OPTIONS.map((opt) => {
                                const isSelected = optimisticDetails.manualColor === opt.value;
                                return (
                                    <button
                                        key={opt.label}
                                        type="button"
                                        onClick={() => handleColorChange(opt.value)}
                                        className={`${styles.colorBtn} ${isSelected ? styles.activeColorBtn : ''}`}
                                    >
                                        {opt.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <form ref={formRef} action={addMomentAction} className={styles.addForm}>
                        <input
                            name="title"
                            type="text"
                            required
                            placeholder="Какво се случи през деня?"
                            maxLength={255}
                            className={styles.input}
                        />
                        <div className={styles.addControls}>
                            <div
                                className={styles.sentimentToggle}
                                role="group"
                                aria-label="Тип момент"
                            >
                                <button
                                    type="button"
                                    onClick={() => setSentiment('green')}
                                    className={`${styles.sentimentBtn} ${sentiment === 'green' ? styles.activeGreen : ''}`}
                                >
                                    + Зелен
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setSentiment('red')}
                                    className={`${styles.sentimentBtn} ${sentiment === 'red' ? styles.activeRed : ''}`}
                                >
                                    - Червен
                                </button>
                            </div>
                            <button type="submit" className={styles.addBtn}>
                                Добави
                            </button>
                        </div>
                    </form>

                    <div className={styles.section}>
                        <span className={styles.sectionLabel}>
                            Моменти ({optimisticDetails.moments.length})
                        </span>
                        {optimisticDetails.moments.length === 0 ? (
                            <p className={styles.muted}>Няма записани моменти за този ден.</p>
                        ) : (
                            <ul className={styles.momentList}>
                                {optimisticDetails.moments.map((m) => (
                                    <li
                                        key={m.id}
                                        className={`${styles.momentItem} ${m.sentiment === 'green'
                                            ? styles.momentGreen
                                            : styles.momentRed
                                            }`}
                                    >
                                        <div className={styles.momentContent}>
                                            <span
                                                className={`${styles.momentDot} ${m.sentiment === 'green'
                                                    ? styles.dotGreen
                                                    : styles.dotRed
                                                    }`}
                                            />
                                            <span>{m.title}</span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => handleDeleteMoment(m.id)}
                                            className={styles.deleteBtn}
                                            aria-label="Изтрий момент"
                                        >
                                            ×
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>

                    <hr className={styles.divider} />

                    <div className={styles.section}>
                        <label htmlFor="day-note" className={styles.sectionLabel}>
                            Бележка за деня
                        </label>
                        <textarea
                            id="day-note"
                            rows={3}
                            value={noteDraft}
                            onChange={(e) => {
                                setNoteDraft(e.target.value);
                                if (noteStatus === 'saved') setNoteStatus('idle');
                            }}
                            placeholder="Кратко обобщение..."
                            className={styles.textarea}
                        />
                        <button
                            type="button"
                            onClick={() => details && persistNote(date, details, noteDraft)}
                            disabled={noteStatus === 'saving'}
                            className={styles.saveNoteBtn}
                        >
                            {noteStatus === 'saving'
                                ? 'Запазване...'
                                : noteStatus === 'saved'
                                    ? 'Запазено ✓'
                                    : 'Запази бележката'}
                        </button>
                    </div>
                </>
            )}
        </aside>
    );
}