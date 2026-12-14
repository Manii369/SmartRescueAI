CREATE TABLE IF NOT EXISTS safe_locations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('SHELTER', 'HOSPITAL', 'ASSEMBLY_POINT')),
  address TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  services TEXT NOT NULL DEFAULT '[]',
  capacity INTEGER CHECK (capacity IS NULL OR capacity >= 0),
  operational_status TEXT NOT NULL DEFAULT 'UNKNOWN'
    CHECK (operational_status IN ('OPEN', 'LIMITED', 'FULL', 'CLOSED', 'UNKNOWN')),
  latitude REAL NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude REAL NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  verification_status TEXT NOT NULL DEFAULT 'UNVERIFIED'
    CHECK (verification_status IN ('UNVERIFIED', 'VERIFIED')),
  created_by TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  verified_by TEXT,
  verified_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS safe_locations_public_idx
  ON safe_locations(verification_status, is_active, operational_status);

CREATE TABLE IF NOT EXISTS safe_location_history (
  id TEXT PRIMARY KEY,
  safe_location_id TEXT NOT NULL REFERENCES safe_locations(id),
  action TEXT NOT NULL CHECK (action IN ('CREATED', 'UPDATED', 'VERIFIED', 'DEACTIVATED')),
  changed_by TEXT NOT NULL,
  changed_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS safe_location_history_location_idx
  ON safe_location_history(safe_location_id, changed_at);
