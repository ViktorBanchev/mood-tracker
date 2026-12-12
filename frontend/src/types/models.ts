export type Sentiment = 'green' | 'red';
export type DayColor = 'green' | 'red' | 'neutral';

export interface User {
    id: string;
    email: string;
}

export interface Moment {
    id: string;
    title: string;
    sentiment: Sentiment;
    createdAt: string;
}

export interface DaySummary {
    id: string;
    date: string;
    manualColor: DayColor | null;
    greenCount: number;
    redCount: number;
    resolvedColor: DayColor;
}

export interface DayDetails {
    id?: string;
    date: string;
    manualColor: DayColor | null;
    note: string | null;
    moments: Moment[];
}