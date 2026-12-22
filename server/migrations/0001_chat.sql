CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id TEXT NOT NULL,
  client_nonce TEXT NOT NULL,
  name TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (client_id, client_nonce)
);
CREATE INDEX IF NOT EXISTS chat_messages_created_at ON chat_messages(created_at);
CREATE TABLE IF NOT EXISTS chat_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  revision INTEGER NOT NULL DEFAULT 0,
  history_version INTEGER NOT NULL DEFAULT 0
);
INSERT OR IGNORE INTO chat_state(id) VALUES (1);
CREATE TRIGGER IF NOT EXISTS chat_messages_added AFTER INSERT ON chat_messages BEGIN
  UPDATE chat_state SET revision = revision + 1 WHERE id = 1;
END;
CREATE TRIGGER IF NOT EXISTS chat_messages_changed AFTER UPDATE ON chat_messages BEGIN
  UPDATE chat_state SET revision = revision + 1, history_version = history_version + 1 WHERE id = 1;
END;
-- Observe external database changes; the application exposes no deletion API.
CREATE TRIGGER IF NOT EXISTS chat_messages_removed AFTER DELETE ON chat_messages BEGIN
  UPDATE chat_state SET revision = revision + 1, history_version = history_version + 1 WHERE id = 1;
END;
