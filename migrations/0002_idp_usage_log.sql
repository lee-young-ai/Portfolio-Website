CREATE TABLE idp_usage_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  ip_hash TEXT NOT NULL,
  doc_source TEXT NOT NULL,
  avg_confidence REAL,
  validation_passed INTEGER NOT NULL DEFAULT 0,
  rate_limited INTEGER NOT NULL DEFAULT 0,
  guardrail_blocked INTEGER NOT NULL DEFAULT 0
);
