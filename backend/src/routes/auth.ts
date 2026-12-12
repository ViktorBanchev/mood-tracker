import { Router } from "express";
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { email, z } from 'zod';
import { pool } from "../db/pool.js";
import { AuthRequest, requireAuth } from "../middleware/auth.js";

export const authRouter = Router();

const authSchema = z.object({
    email: z.email(),
    password: z.string().min(6),
});

authRouter.post('/register', async (req, res) => {
    const parsed = authSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ error: z.treeifyError(parsed.error) });
    }

    const { email, password } = parsed.data;
    const passwordHash = await bcrypt.hash(password, 10);

    try {
        const result = await pool.query<{ id: string, email: string }>(
            'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email',
            [email.toLocaleLowerCase(), passwordHash]
        );

        const user = result.rows[0];
        const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET!, { expiresIn: '7d' });
        res.cookie('token', token, {
            httpOnly: true,
            sameSite: 'lax',
            secure: process.env.NODE_ENV === 'production',
            maxAge: 7 * 24 * 60 * 60 * 1000
        })
        res.status(201).json({ user })
    } catch (err: any) {
        if (err.code === '23505') {
            return res.status(409).json({ error: 'Email already registered' })
        }
        throw err;
    }
});

authRouter.post('/login', async (req, res) => {
    const parsed = authSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ error: z.treeifyError(parsed.error) });
    }

    const { email, password } = parsed.data;

    const result = await pool.query<{ id: string; email: string; password_hash: string }>(
        'SELECT id, email, password_hash FROM users WHERE email = $1',
        [email.toLowerCase()]
    );

    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
        return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET!, { expiresIn: '7d' });
    res.cookie('token', token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        maxAge: 7 * 24 * 60 * 60 * 1000
    })
    res.json({ user: { id: user.id, email: user.email } });
});

authRouter.post('/logout', (_req, res) => {
    res.clearCookie('token');
    res.sendStatus(204);
})

authRouter.get('/me', requireAuth, async (req: AuthRequest, res) => {
    const result = await pool.query<{ id: string, email: string }>(
        'SELECT id, email FROM users WHERE id = $1',
        [req.userId]
    );

    const user = result.rows[0];
    if (!user) {
        return res.status(401).json({ error: 'User not found' })
    }

    res.json({ user })
})