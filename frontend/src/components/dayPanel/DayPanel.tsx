import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import type { DayColor, DayDetails, Sentiment } from '../../types/models';
import styles from './DayPanel.module.css';

interface DayPanelProps {
    date: string;
    onDataChanged: () => void;
}

export function DayPanel({ date, onDataChanged }: DayPanelProps) {
    const [details, setDetails] = useState<DayDetails | null>(null);
    const [loading, setLoading] = useState(true);

    const [title, setTitle] = useState('');
    const [sentiment, setSentiment] = useState<Sentiment>('green');
    const [isAdding, setIsAdding] = useState(false);

    const [noteDraft, setNoteDraft] = useState('');
    const [savingNote, setSavingNote] = useState(false);

    async function loadDay() {
        setLoading(true);
        try {
            const data = await api.getDay(date);
            setDetails(data);
            setNoteDraft(data.note ?? '');
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadDay();
    }, [date]);

    async function handleAddMoment(e: React.SyntheticEvent<HTMLFormElement>) {
        e.preventDefault();
        const trimmed = title.trim();
        if (!trimmed || isAdding) return;

        setIsAdding(true);
        try {
            await api.addMoment(date, trimmed, sentiment);
            setTitle(''); // изчистваме само текста, sentiment остава какъвто е избран!
            await loadDay();
            onDataChanged();
        } finally {
            setIsAdding(false);
        }
    }

    async function handleDeleteMoment(momentId: string) {
        await api.deleteMoment(momentId);
        await loadDay();
        onDataChanged();
    }

    async function handleColorChange(manualColor: DayColor | null) {
        await api.patchDay(date, { manualColor });
        await loadDay();
        onDataChanged();
    }

    async function handleSaveNote() {
        setSavingNote(true);
        try {
            await api.patchDay(date, { note: noteDraft.trim() || null });
            await loadDay();
        } finally {
            setSavingNote(false);
        }
    }

    if (loading || !details) {
        return <aside className={styles.panel}>Зареждане на деня...</aside>;
    }

    const colorOptions: { label: string; value: DayColor | null }[] = [
        { label: 'Авто', value: null },
        { label: 'Зелен', value: 'green' },
        { label: 'Червен', value: 'red' },
        { label: 'Неутрален', value: 'neutral' },
    ];

    return (
        <aside className={styles.panel}>
            <h2 className={styles.dateTitle}>{date}</h2>

            <div className={styles.section}>
                <span className={styles.sectionLabel}>Цвят на деня:</span>
                <div className={styles.colorRow}>
                    {colorOptions.map((opt) => (
                        <button
                            key={opt.label}
                            type="button"
                            onClick={() => handleColorChange(opt.value)}
                            className={`${styles.colorBtn} ${details.manualColor === opt.value ? styles.activeColorBtn : ''
                                }`}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>
            </div>

            <form onSubmit={handleAddMoment} className={styles.addForm}>
                <input
                    type="text"
                    required
                    maxLength={255}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Какво се случи през деня?"
                    className={styles.input}
                />
                <div className={styles.addControls}>
                    <div className={styles.sentimentToggle}>
                        <button
                            type="button"
                            onClick={() => setSentiment('green')}
                            className={`${styles.sentimentBtn} ${sentiment === 'green' ? styles.activeGreen : ''
                                }`}
                        >
                            + Зелен
                        </button>
                        <button
                            type="button"
                            onClick={() => setSentiment('red')}
                            className={`${styles.sentimentBtn} ${sentiment === 'red' ? styles.activeRed : ''
                                }`}
                        >
                            - Червен
                        </button>
                    </div>

                    <button type="submit" disabled={isAdding} className={styles.addBtn}>
                        {isAdding ? '...' : 'Добави'}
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
                                className={`${styles.momentItem} ${m.sentiment === 'green' ? styles.momentGreen : styles.momentRed
                                    }`}
                            >
                                <span>{m.title}</span>
                                <button
                                    type="button"
                                    onClick={() => handleDeleteMoment(m.id)}
                                    className={styles.deleteBtn}
                                    title="Изтрий"
                                >
                                    ×
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            <div className={styles.section}>
                <span className={styles.sectionLabel}>Бележка за деня</span>
                <textarea
                    rows={3}
                    maxLength={1000}
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder="Кратко обобщение..."
                    className={styles.textarea}
                />
                <button
                    type="button"
                    onClick={handleSaveNote}
                    disabled={savingNote}
                    className={styles.saveNoteBtn}
                >
                    {savingNote ? 'Запис...' : 'Запази бележката'}
                </button>
            </div>
        </aside>
    );
}