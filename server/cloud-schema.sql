CREATE SCHEMA IF NOT EXISTS neurodrive;
REVOKE ALL ON SCHEMA neurodrive FROM PUBLIC;
CREATE TABLE IF NOT EXISTS neurodrive.players (
  id BIGSERIAL PRIMARY KEY,
  username TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  coins INTEGER NOT NULL DEFAULT 500 CHECK(coins >= 0),
  equipped TEXT NOT NULL DEFAULT 'original',
  last_bonus BIGINT NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS players_name ON neurodrive.players(lower(username));
CREATE TABLE IF NOT EXISTS neurodrive.drift_records (
  player_id BIGINT REFERENCES neurodrive.players(id) ON DELETE CASCADE,
  track TEXT NOT NULL CHECK(track IN ('serra','veloz','tecnico','arena')),
  score INTEGER NOT NULL CHECK(score > 0), combo INTEGER NOT NULL CHECK(combo >= 0 AND combo <= score),
  setup TEXT NOT NULL CHECK(setup IN ('stable','loose')), achieved BIGINT NOT NULL,
  PRIMARY KEY(player_id,track)
);
ALTER TABLE neurodrive.players ADD COLUMN IF NOT EXISTS nickname TEXT;
ALTER TABLE neurodrive.players ADD COLUMN IF NOT EXISTS driver_design JSONB;
ALTER TABLE neurodrive.players ADD COLUMN IF NOT EXISTS customization JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE neurodrive.players ADD COLUMN IF NOT EXISTS driver_number INTEGER NOT NULL DEFAULT 0 CHECK(driver_number BETWEEN 0 AND 99);
ALTER TABLE neurodrive.players ADD COLUMN IF NOT EXISTS avatar TEXT;
ALTER TABLE neurodrive.players ADD COLUMN IF NOT EXISTS tutorial_complete BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE IF NOT EXISTS neurodrive.inventory (
  player_id BIGINT REFERENCES neurodrive.players(id) ON DELETE CASCADE,
  skin TEXT NOT NULL, PRIMARY KEY(player_id, skin)
);
CREATE TABLE IF NOT EXISTS neurodrive.sessions (
  token_hash TEXT PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES neurodrive.players(id) ON DELETE CASCADE,
  expires BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS neurodrive.results (
  id TEXT NOT NULL, player_id BIGINT REFERENCES neurodrive.players(id) ON DELETE CASCADE,
  reward INTEGER NOT NULL CHECK(reward >= 0), place INTEGER NOT NULL,
  finished BIGINT NOT NULL, PRIMARY KEY(id, player_id)
);
CREATE TABLE IF NOT EXISTS neurodrive.auth_limits (
  key TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires BIGINT NOT NULL
);
-- Keep the full payout for retries and exclude one-time bonuses from daily earnings.
ALTER TABLE neurodrive.results ADD COLUMN IF NOT EXISTS bonus INTEGER NOT NULL DEFAULT 0 CHECK(bonus BETWEEN 0 AND reward);
ALTER TABLE neurodrive.results ADD COLUMN IF NOT EXISTS track TEXT;
ALTER TABLE neurodrive.results ADD COLUMN IF NOT EXISTS best_lap DOUBLE PRECISION;
ALTER TABLE neurodrive.results ADD COLUMN IF NOT EXISTS pole BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE IF NOT EXISTS neurodrive.record_seasons (
  id TEXT PRIMARY KEY, name TEXT NOT NULL
);
-- Keep the season ID to preserve existing records and achievements.
INSERT INTO neurodrive.record_seasons VALUES('beta-1', 'Temporada de estreia · 2.0') ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name;
CREATE TABLE IF NOT EXISTS neurodrive.lap_records (
  season TEXT NOT NULL REFERENCES neurodrive.record_seasons(id),
  track TEXT NOT NULL CHECK(track IN ('serra','veloz','tecnico')),
  player_id BIGINT NOT NULL REFERENCES neurodrive.players(id) ON DELETE CASCADE,
  milliseconds INTEGER NOT NULL CHECK(milliseconds BETWEEN 1000 AND 1800000),
  achieved BIGINT NOT NULL, skin TEXT NOT NULL,
  PRIMARY KEY(season,track,player_id)
);
CREATE INDEX IF NOT EXISTS lap_records_ranking ON neurodrive.lap_records(track,season,milliseconds,achieved,player_id);
ALTER TABLE neurodrive.record_seasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE neurodrive.lap_records ENABLE ROW LEVEL SECURITY;
CREATE TABLE IF NOT EXISTS neurodrive.achievements (
  player_id BIGINT NOT NULL REFERENCES neurodrive.players(id) ON DELETE CASCADE,
  code TEXT NOT NULL CHECK(code IN ('first_win','first_podium','record_holder')),
  achieved BIGINT NOT NULL, track TEXT, season TEXT,
  PRIMARY KEY(player_id,code)
);
ALTER TABLE neurodrive.achievements ENABLE ROW LEVEL SECURITY;
-- Existing results have reliable dates for wins/podiums, but not past circuit leaders.
INSERT INTO neurodrive.achievements(player_id,code,achieved)
SELECT player_id,'first_win',min(finished) FROM neurodrive.results WHERE place=1 GROUP BY player_id
ON CONFLICT DO NOTHING;
INSERT INTO neurodrive.achievements(player_id,code,achieved)
SELECT player_id,'first_podium',min(finished) FROM neurodrive.results WHERE place BETWEEN 1 AND 3 GROUP BY player_id
ON CONFLICT DO NOTHING;
ALTER TABLE neurodrive.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE neurodrive.inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE neurodrive.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE neurodrive.results ENABLE ROW LEVEL SECURITY;
ALTER TABLE neurodrive.auth_limits ENABLE ROW LEVEL SECURITY;
CREATE TABLE IF NOT EXISTS neurodrive.progression (
  player_id BIGINT NOT NULL REFERENCES neurodrive.players(id) ON DELETE CASCADE,
  code TEXT NOT NULL, progress INTEGER NOT NULL DEFAULT 0, achieved BIGINT,
  PRIMARY KEY(player_id,code)
);
ALTER TABLE neurodrive.progression ENABLE ROW LEVEL SECURITY;

-- Expand circuit checks on existing installations without touching saved records.
ALTER TABLE neurodrive.drift_records DROP CONSTRAINT IF EXISTS drift_records_track_check;
ALTER TABLE neurodrive.drift_records ADD CONSTRAINT drift_records_track_check CHECK(track IN ('serra','veloz','tecnico','arena','urbano','costa','canion','boreal'));
ALTER TABLE neurodrive.lap_records DROP CONSTRAINT IF EXISTS lap_records_track_check;
ALTER TABLE neurodrive.lap_records ADD CONSTRAINT lap_records_track_check CHECK(track IN ('serra','veloz','tecnico','urbano','costa','canion','boreal'));

CREATE TABLE IF NOT EXISTS neurodrive.championships(id TEXT PRIMARY KEY, owner TEXT NOT NULL, state JSONB NOT NULL, updated BIGINT NOT NULL);
CREATE INDEX IF NOT EXISTS championships_owner_idx ON neurodrive.championships(owner,updated DESC);

-- Unknown creation dates belong to pre-existing accounts: do not restart onboarding.
ALTER TABLE neurodrive.players ADD COLUMN IF NOT EXISTS created_at BIGINT NOT NULL DEFAULT 0;
ALTER TABLE neurodrive.players ADD COLUMN IF NOT EXISTS workshop JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Apply grants after all tables have been created. The backend connects directly.
ALTER TABLE neurodrive.drift_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE neurodrive.championships ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA neurodrive FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA neurodrive FROM PUBLIC;
DO $permissions$
DECLARE
  api_role text;
BEGIN
  FOR api_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated')
  LOOP
    EXECUTE format('REVOKE ALL ON SCHEMA neurodrive FROM %I', api_role);
    EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA neurodrive FROM %I', api_role);
    EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA neurodrive FROM %I', api_role);
  END LOOP;
END
$permissions$;
CREATE INDEX IF NOT EXISTS sessions_by_player ON neurodrive.sessions(player_id);
CREATE INDEX IF NOT EXISTS sessions_by_expiry ON neurodrive.sessions(expires);
CREATE INDEX IF NOT EXISTS auth_limits_by_expiry ON neurodrive.auth_limits(expires);
