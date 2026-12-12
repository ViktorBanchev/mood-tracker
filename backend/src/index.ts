import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import 'dotenv/config';
import { pool } from './db/pool.js';
import { authRouter } from './routes/auth.js';
import cookieParser from 'cookie-parser';
import { daysRouter } from './routes/days.js';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(helmet());
app.use(cors({origin: 'http://localhost:5173', credentials: true}));
app.use(cookieParser())
app.use(express.json());

app.get('/api/health', async (req, res) => {
    await pool.query('SELECT 1');
    res.status(200).json({ status: 'ok' });
});

app.use('/api/auth', authRouter);
app.use('/api/days', daysRouter);

app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});