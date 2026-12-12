import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../../api/client';
import type { DayColor, DayDetails } from '../../types/models';
import { getTodayStr } from '../../utils/dateUtils';
import styles from './DayPanel.module.css';

interface DayPanelProps {
    date: string;
    onDataChanged: () => void;
}

const COLOR_OPTIONS: { value: DayColor | null; label: string }[] = [
    { value: null, label: 'Авто' },
    { value: 'green', label: 'Зелен' },
    { value: 'red', label: 'Червен' },
    { value: 'neutral', label: 'Неутрален' },
];

export function DayPanel({ date, onDataChanged }: DayPanelProps) {
    const [details, setDetails] = useState<DayDetails | null>(null);
    const [loading, setLoading] = useState(false);

    const [title, setTitle] = useState('');
    const [sentiment, setSentiment] = useState<'green' | 'red'>('green');
    const [submitting, setSubmitting] = useState(false);

    const [note, setNote] = useState('');
    const [savingNote, setSavingNote] = useState(false);

    const isToday = date === getTodayStr();

    useEffect(() => {
        let active = true;
        setLoading(true);
        api
            .getDay(date)
            .then((data) => {
                if (!active) return;
                setDetails(data);
                setNote(data.note ?? '');
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [date]);

    const handleAddMoment = async (e: FormEvent) => {
        e.preventDefault();
        if (!title.trim() || submitting) return;
        setSubmitting(true);
        try {
            await api.addMoment(date, title.trim(), sentiment);
            setTitle('');
            const updated = await api.getDay(date);
            setDetails(updated);
            onDataChanged();
        } finally {
            setSubmitting(false);
        }
    };

    const handleDeleteMoment = async (id: string) => {
        await api.deleteMoment(id);
        const updated = await api.getDay(date);
        setDetails(updated);
        onDataChanged();
    };

    const handleColorChange = async (manualColor: DayColor | null) => {
        if (!details) return;
        await api.patchDay(date, {
            manualColor: manualColor,
            note: details.note,
        });
        const updated = await api.getDay(date);
        setDetails(updated);
        onDataChanged();
    };

    const handleSaveNote = async () => {
        if (!details || savingNote) return;
        setSavingNote(true);
        try {
            await api.patchDay(date, {
                manualColor: details.manualColor,
                note: note.trim() ? note : null,
            });
            const updated = await api.getDay(date);
            setDetails(updated);
            onDataChanged();
        } finally {
            setSavingNote(false);
        }
    };

    return (
        <aside className={styles.panel}>
            <div className={styles.headerRow}>
                <h2 className={styles.dateTitle}>{date}</h2>
                {isToday && <span className={styles.todayPill}>Днес</span>}
            </div>

            {loading || !details ? (
                <p className={styles.muted}>Зареждане на деня...</p>
            ) : (
                <>
                    <div className={styles.section}>
                        <span className={styles.sectionLabel}>Цвят на деня</span>
                        <div className={styles.colorRow}>
                            {COLOR_OPTIONS.map((opt) => {
                                const isSelected = details.manualColor === opt.value;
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

                    <form onSubmit={handleAddMoment} className={styles.addForm}>
                        <input
                            type="text"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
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
                            <button
                                type="submit"
                                disabled={submitting || !title.trim()}
                                className={styles.addBtn}
                            >
                                Добави
                            </button>
                        </div>
                    </form>

                    <div className={styles.section}>
                        <span className={styles.sectionLabel}>
                            Моменти ({details.moments.length})
                        </span>
                        {details.moments.length === 0 ? (
                            <p className={styles.muted}>Няма записани моменти за този ден.</p>
                        ) : (
                            <ul className={styles.momentList}>
                                {details.moments.map((m) => (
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
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            placeholder="Кратко обобщение..."
                            className={styles.textarea}
                        />
                        <button
                            type="button"
                            onClick={handleSaveNote}
                            disabled={savingNote}
                            className={styles.saveNoteBtn}
                        >
                            {savingNote ? 'Запазване...' : 'Запази бележката'}
                        </button>
                    </div>
                </>
            )}
        </aside>
    );
}