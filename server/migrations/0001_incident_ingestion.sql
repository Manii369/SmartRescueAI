CREATE TABLE IF NOT EXISTS ingested_events (
  id TEXT PRIMARY KEY,
  idempotency_key TEXT NOT NULL UNIQUE,
  source_type TEXT NOT NULL CHECK (source_type IN ('CALL', 'SMS', 'REPORT')),
  content TEXT NOT NULL CHECK (length(content) BETWEEN 1 AND 100000),
  reported_location TEXT NOT NULL DEFAULT 'Unknown',
  latitude REAL CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
  longitude REAL CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
  received_at TEXT NOT NULL,
  is_simulated INTEGER NOT NULL DEFAULT 0 CHECK (is_simulated IN (0, 1)),
  created_by TEXT NOT NULL,
  processing_status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (processing_status IN ('PENDING', 'COMPLETED', 'FAILED')),
  emergency_category TEXT,
  severity TEXT CHECK (severity IS NULL OR severity IN ('Critical', 'High', 'Medium', 'Low')),
  people_affected INTEGER CHECK (people_affected IS NULL OR people_affected >= 0),
  extracted_details TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK ((latitude IS NULL) = (longitude IS NULL))
);

CREATE INDEX IF NOT EXISTS ingested_events_received_at_idx
  ON ingested_events(received_at DESC);
CREATE INDEX IF NOT EXISTS ingested_events_source_type_idx
  ON ingested_events(source_type);
CREATE INDEX IF NOT EXISTS ingested_events_simulated_idx
  ON ingested_events(is_simulated, received_at DESC);
