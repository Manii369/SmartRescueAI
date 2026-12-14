CREATE TABLE IF NOT EXISTS rescue_assignments (
  id TEXT PRIMARY KEY,
  incident_id TEXT NOT NULL REFERENCES incidents(id),
  vehicle_id TEXT NOT NULL REFERENCES vehicles(id),
  team_name TEXT NOT NULL,
  driver_user_id TEXT,
  status TEXT NOT NULL CHECK (
    status IN ('RECOMMENDED', 'ASSIGNED', 'ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'COMPLETED')
  ),
  rationale TEXT NOT NULL,
  recommended_by TEXT NOT NULL,
  assigned_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS rescue_assignments_driver_status_idx
  ON rescue_assignments(driver_user_id, status);
CREATE INDEX IF NOT EXISTS rescue_assignments_incident_status_idx
  ON rescue_assignments(incident_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS rescue_assignments_active_vehicle_idx
  ON rescue_assignments(vehicle_id)
  WHERE status IN ('ASSIGNED', 'ACCEPTED', 'EN_ROUTE', 'ARRIVED');

CREATE TABLE IF NOT EXISTS rescue_assignment_history (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL REFERENCES rescue_assignments(id),
  previous_status TEXT,
  next_status TEXT NOT NULL,
  changed_by TEXT NOT NULL,
  changed_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS rescue_assignment_history_assignment_idx
  ON rescue_assignment_history(assignment_id, changed_at);
