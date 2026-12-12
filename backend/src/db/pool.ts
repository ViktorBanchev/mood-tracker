import { Pool } from "pg";
import 'dotenv/config'

export const pool = new Pool({
    connectionString: process.env.DATABASE_URL
});

import pg from 'pg';
pg.types.setTypeParser(1082, (val) => val);