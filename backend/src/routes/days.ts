import { Router } from "express";
import { z } from 'zod';
import { pool } from "../db/pool.js";
import { AuthRequest, requireAuth } from "../middleware/auth.js";
import { DayDetails, DaySummary, DaySummaryRow, Moment } from "../types/models.js";

export const daysRouter = Router();

daysRouter.use(requireAuth)

const dateParamSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format must be YYYY-MM-DD');
const uuuidParamSchema = z.uuid('Invalid moment ID');

const createMomentSchema = z.object({
    title: z.string().min(1).max(255),
    sentiment: z.enum(['green', 'red']),
});

export type createMomentInput = z.infer<typeof createMomentSchema>;

const patchDaySchema = z.object({
    manualColor: z.enum(['green', 'red', 'neutral']).nullable().optional(),
    note: z.string().max(1000).nullable().optional()
});

export type PatchDayInput = z.infer<typeof patchDaySchema>;

daysRouter.get('/', async (req: AuthRequest, res) => {
    const isAll = req.query.all === 'true';
    const rawFrom = typeof req.query.from === 'string' ? req.query.from : undefined;
    const rawTo = typeof req.query.to === 'string' ? req.query.to : undefined;

    let queryText: string;
    let queryParams: (string | undefined)[];

    if (isAll) {
        queryText = `
    SELECT
      d.id,
      d.date,
      d.manual_color AS "manualColor",
      COUNT(m.id) FILTER (WHERE m.sentiment = 'green')::int AS "greenCount",
      COUNT(m.id) FILTER (WHERE m.sentiment = 'red')::int AS "redCount"
    FROM days d
    LEFT JOIN moments m ON m.day_id = d.id
    WHERE d.user_id = $1
    GROUP BY d.id
    ORDER BY d.date ASC
    `;
        queryParams = [req.userId];
    } else if (rawFrom || rawTo) {
        const parsedFrom = dateParamSchema.safeParse(rawFrom);
        const parsedTo = dateParamSchema.safeParse(rawTo);
        if (!parsedFrom.success || !parsedTo.success) {
            return res.status(400).json({ error: 'Invalid from/to date format' });
        }
        if (parsedFrom.data > parsedTo.data) {
            return res.status(400).json({ error: 'from date must be <= to date' });
        }
        queryText = `
    SELECT
      d.id,
      d.date,
      d.manual_color AS "manualColor",
      COUNT(m.id) FILTER (WHERE m.sentiment = 'green')::int AS "greenCount",
      COUNT(m.id) FILTER (WHERE m.sentiment = 'red')::int AS "redCount"
    FROM days d
    LEFT JOIN moments m ON m.day_id = d.id
    WHERE d.user_id = $1 AND d.date BETWEEN $2 AND $3
    GROUP BY d.id
    ORDER BY d.date ASC
    `;
        queryParams = [req.userId, parsedFrom.data, parsedTo.data];
    } else {
        const year = Number(req.query.year) || new Date().getFullYear();
        const startDate = `${year}-01-01`;
        const endDate = `${year}-12-31`;
        queryText = `
    SELECT
      d.id,
      d.date,
      d.manual_color AS "manualColor",
      COUNT(m.id) FILTER (WHERE m.sentiment = 'green')::int AS "greenCount",
      COUNT(m.id) FILTER (WHERE m.sentiment = 'red')::int AS "redCount"
    FROM days d
    LEFT JOIN moments m ON m.day_id = d.id
    WHERE d.user_id = $1 AND d.date BETWEEN $2 AND $3
    GROUP BY d.id
    ORDER BY d.date ASC
    `;
        queryParams = [req.userId, startDate, endDate];
    }

    const result = await pool.query<DaySummaryRow>(queryText, queryParams);

    const days: DaySummary[] = result.rows.map((row) => {
        let resolvedColor: 'green' | 'red' | 'neutral' = 'neutral';

        if (row.manualColor) {
            resolvedColor = row.manualColor;
        } else if (row.greenCount > row.redCount) {
            resolvedColor = 'green';
        } else if (row.greenCount < row.redCount) {
            resolvedColor = 'red';
        }

        return { ...row, resolvedColor };
    });

    res.json(days);
});

daysRouter.get('/:date', async (req: AuthRequest, res) => {
    const parsedDate = dateParamSchema.safeParse(req.params.date);
    if (!parsedDate.success) {
        return res.status(400).json({ error: 'Invalid date format' });
    }

    const dayRes = await pool.query<Omit<DayDetails, 'moments'>>(
        'SELECT id, date, manual_color AS "manualColor", note FROM days WHERE user_id = $1 AND date = $2',
        [req.userId, parsedDate.data]
    );

    const day = dayRes.rows[0];
    if (!day) {
        return res.json({ date: parsedDate.data, manualColor: null, note: null, moments: [] });
    }

    const momentsRes = await pool.query<Moment>(
        'SELECT id, title, sentiment, created_at AS "createdAt" FROM moments WHERE day_id = $1 ORDER BY created_at ASC',
        [day.id]
    );

    const response: DayDetails = { ...day, moments: momentsRes.rows }
    res.json(response);
})

daysRouter.post('/:date/moments', async (req: AuthRequest, res) => {
    const parsedDate = dateParamSchema.safeParse(req.params.date);
    const parsedBody = createMomentSchema.safeParse(req.body);

    if (!parsedDate.success || !parsedBody.success) {
        return res.status(400).json({ error: 'Invalid input' });
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        const dayRes = await client.query<{ id: string }>(
            `
            INSERT INTO days (user_id, date)
            VALUES($1, $2)
            ON CONFLICT (user_id, date) DO UPDATE SET date = EXCLUDED.date
            RETURNING id
            `,
            [req.userId, parsedDate.data]
        );

        const dayId = dayRes.rows[0].id;

        const momentRes = await client.query<Moment>(
            `
            INSERT INTO moments (day_id, title, sentiment)
            VALUES ($1, $2, $3)
            RETURNING id, title, sentiment, created_at AS "createdAt"
            `,
            [dayId, parsedBody.data.title, parsedBody.data.sentiment]
        );

        await client.query('COMMIT');
        res.status(201).json(momentRes.rows[0]);
    } catch (err: any) {
        await client.query('ROLLBACK')
        throw err;
    } finally {
        client.release();
    }
});

daysRouter.delete('/moments/:momentId', async (req: AuthRequest, res) => {
    const parsedId = uuuidParamSchema.safeParse(req.params.momentId);
    if (!parsedId.success) {
        return res.status(400).json({ error: 'Invalid moment ID' });
    }

    const result = await pool.query(
        `
    DELETE FROM moments m
    USING days d
    WHERE m.day_id = d.id AND m.id = $1 AND d.user_id = $2
    `,
        [parsedId.data, req.userId]
    );

    if (result.rowCount === 0) {
        return res.status(404).json({ error: 'Moment not found' });
    }

    res.sendStatus(204);
});

daysRouter.patch('/:date', async (req: AuthRequest, res) => {
    const parsedDate = dateParamSchema.safeParse(req.params.date);
    const parsedBody = patchDaySchema.safeParse(req.body);

    if (!parsedDate.success || !parsedBody.success) {
        return res.status(400).json({ error: 'Invalid input' });
    }

    const hasManualColor = Object.prototype.hasOwnProperty.call(parsedBody.data, 'manualColor');
    const hasNote = Object.prototype.hasOwnProperty.call(parsedBody.data, 'note');

    const result = await pool.query<Omit<DayDetails, 'moments'>>(
        `
    INSERT INTO days (user_id, date, manual_color, note)
    VALUES ($1, $2, $3, $4)
    ON CONFLICT (user_id, date)
    DO UPDATE SET
      manual_color = CASE WHEN $5 THEN $3 ELSE days.manual_color END,
      note = CASE WHEN $6 THEN $4 ELSE days.note END
    RETURNING id, date, manual_color AS "manualColor", note
    `,
        [
            req.userId,
            parsedDate.data,
            parsedBody.data.manualColor ?? null,
            parsedBody.data.note ?? null,
            hasManualColor,
            hasNote,
        ]
    );

    res.json(result.rows[0]);
});