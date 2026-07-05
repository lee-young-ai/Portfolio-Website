CREATE TABLE usage_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  ip_hash TEXT NOT NULL,
  message_length INTEGER NOT NULL,
  used_tool TEXT,
  rate_limited INTEGER NOT NULL DEFAULT 0,
  guardrail_blocked INTEGER NOT NULL DEFAULT 0
);
