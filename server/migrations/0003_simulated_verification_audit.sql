ALTER TABLE ingested_events
  ADD COLUMN verification_source TEXT
  CHECK (verification_source IS NULL OR verification_source IN ('MANUAL', 'DEVELOPMENT_AUTO'));
