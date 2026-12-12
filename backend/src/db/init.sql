CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS days (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    date DATE NOT NULL,
    manual_color VARCHAR(10) CHECK (
        manual_color IN ('green', 'red', 'neutral')
    ),
    note TEXT,
    UNIQUE (user_id, date)
);

CREATE TABLE IF NOT EXISTS moments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    day_id UUID NOT NULL REFERENCES days (id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    sentiment VARCHAR(10) NOT NULL CHECK (sentiment IN ('green', 'red')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_days_user_date ON days (user_id, date);

CREATE INDEX IF NOT EXISTS idx_moments_day_id ON moments (day_id);