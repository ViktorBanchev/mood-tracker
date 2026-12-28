import type { DayDetails, DaySummary, Moment, DayColor, Sentiment, User } from "../types/models";

async function request<T>(url: string, option: RequestInit = {}): Promise<T> {
    const res = await fetch(url, {
        ...option,
        credentials: 'include',
        headers: {
            'Content-Type': 'application/json',
            ...option.headers,
        }
    });

    if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Request failed (${res.status}`);
    }

    if (res.status == 204) {
        return undefined as T;
    }

    return res.json() as Promise<T>;
}

export const api = {
    me: () => request<{ user: User }>('/api/auth/me'),
    login: (email: string, password: string) =>
        request<{ user: User }>('/api/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password })
        }),
    register: (email: string, password: string) =>
        request<{ user: User }>('/api/auth/register', {
            method: 'POST',
            body: JSON.stringify({ email, password })
        }),
    logout: () => request<void>('/api/auth/logout', { method: 'POST' }),

    getYearDays: (year: number) => request<DaySummary[]>(`/api/days?year=${year}`),
    getDaysRange: (from: string, to: string) =>
        request<DaySummary[]>(`/api/days?from=${from}&to=${to}`),
    getAllDays: () => request<DaySummary[]>('/api/days?all=true'),
    getDay: (date: string) => request<DayDetails>(`/api/days/${date}`),
    addMoment: (date: string, title: string, sentiment: Sentiment) =>
        request<Moment>(`/api/days/${date}/moments`, {
            method: 'POST',
            body: JSON.stringify({ title, sentiment }),
        }),
    deleteMoment: (momentId: string) =>
        request<void>(`/api/days/moments/${momentId}`, { method: 'DELETE' }),
    patchDay: (date: string, payload: { manualColor?: DayColor | null; note?: string | null }) =>
        request<Omit<DayDetails, 'moments'>>(`/api/days/${date}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
        }),
}