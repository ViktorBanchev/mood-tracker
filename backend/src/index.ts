import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import 'dotenv/config';
import {pool} from './db/pool.js';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(helmet());
app.use(cors());
app.use(express.json());

app.get('/api/health', async (req, res) => {
    await pool.query('SELECT 1');
    res.status(200).json({status: 'ok'});
});

app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});