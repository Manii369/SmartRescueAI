ALTER TABLE ingested_events
  ADD COLUMN verification_status TEXT NOT NULL DEFAULT 'UNVERIFIED'
  CHECK (verification_status IN ('UNVERIFIED', 'VERIFIED'));

ALTER TABLE ingested_events ADD COLUMN verified_by TEXT;
ALTER TABLE ingested_events ADD COLUMN verified_at TEXT;
