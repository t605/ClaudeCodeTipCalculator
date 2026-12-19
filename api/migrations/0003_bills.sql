-- Saved bills. The server calculates and stores the amounts; each bill belongs to one user.
CREATE TABLE bills (
  id               TEXT PRIMARY KEY,
  owner            TEXT NOT NULL,
  bill             REAL NOT NULL CHECK (bill > 0),
  tip_percent      REAL NOT NULL CHECK (tip_percent BETWEEN 0 AND 100),
  people           INTEGER NOT NULL CHECK (people BETWEEN 1 AND 5),
  currency         TEXT NOT NULL REFERENCES currencies (code),
  note             TEXT,
  tip_amount       REAL NOT NULL,
  total            REAL NOT NULL,
  tip_per_person   REAL NOT NULL,
  total_per_person REAL NOT NULL,
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX bills_by_owner ON bills (owner, created_at DESC);
