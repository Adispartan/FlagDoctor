-- Scan reports uploaded by the CLI or produced by the API. The full ScanReport
-- (findings, diagnostics and the flag dependency map) is kept as JSONB; the
-- summary columns exist so history/dashboards never have to parse it.
CREATE TABLE IF NOT EXISTS scans (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
  created_by uuid REFERENCES users(id) ON DELETE RESTRICT,
  kind text NOT NULL CHECK (kind IN ('scan','graph','analyze')),
  source text NOT NULL CHECK (source IN ('cli','web')),
  environment text NOT NULL,
  status text NOT NULL CHECK (status IN ('completed','partial','failed')),
  repository text,
  commit_sha text,
  flag_count integer NOT NULL DEFAULT 0,
  errors integer NOT NULL DEFAULT 0,
  warnings integer NOT NULL DEFAULT 0,
  info integer NOT NULL DEFAULT 0,
  total integer NOT NULL DEFAULT 0,
  scanned_files integer NOT NULL DEFAULT 0,
  skipped_files integer NOT NULL DEFAULT 0,
  report jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS scans_project_created_idx ON scans (project_id, created_at DESC);
