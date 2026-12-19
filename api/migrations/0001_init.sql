-- Currencies the API knows. The site's eight are added by 0002_seed.sql.
CREATE TABLE currencies (
  code              TEXT PRIMARY KEY CHECK (length(code) = 3 AND code = upper(code)),
  name              TEXT NOT NULL,
  decimals          INTEGER NOT NULL CHECK (decimals BETWEEN 0 AND 3),
  decimal_separator TEXT NOT NULL,
  group_separator   TEXT NOT NULL,
  enabled           INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  is_default        INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
