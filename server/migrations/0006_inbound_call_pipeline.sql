CREATE TABLE IF NOT EXISTS inbound_calls (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  provider_call_id TEXT NOT NULL,
  call_status TEXT NOT NULL CHECK (call_status IN ('IN_PROGRESS', 'COMPLETED', 'FAILED', 'CANCELLED')),
  transcription_status TEXT NOT NULL CHECK (transcription_status IN ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED')),
  language TEXT,
  transcript_id TEXT REFERENCES transcripts(id),
  incident_event_id TEXT REFERENCES ingested_events(id),
  failure_code TEXT,
  occurred_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(provider, provider_call_id)
);

CREATE INDEX IF NOT EXISTS inbound_calls_updated_at_idx
  ON inbound_calls(updated_at DESC);

CREATE TABLE IF NOT EXISTS inbound_call_webhook_events (
  event_id TEXT PRIMARY KEY,
  call_id TEXT NOT NULL REFERENCES inbound_calls(id),
  event_type TEXT NOT NULL,
  received_at TEXT NOT NULL
);
