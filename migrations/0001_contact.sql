CREATE TABLE shipsite_contact_messages (id TEXT PRIMARY KEY, email TEXT NOT NULL, message TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE contact_limits (source TEXT NOT NULL, hour INTEGER NOT NULL, attempts INTEGER NOT NULL, PRIMARY KEY (source,hour));
