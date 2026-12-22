import { chatLimits } from '../shared/chat-protocol.js';
const columns = 'id, client_id, client_nonce, name, body, created_at';
export const publicMessage = row => ({ id: row.id, clientId: row.client_id, nonce: row.client_nonce, name: row.name, body: row.body, createdAt: row.created_at });
export class ChatStore {
  constructor(db) { this.db = db; }
  async state() {
    const state = await this.db.prepare('SELECT revision, history_version FROM chat_state WHERE id = 1').first();
    if (!state) throw Error('Chat schema unavailable.');
    return { revision: state.revision, historyVersion: state.history_version };
  }
  async history(before = null, limit = chatLimits.page) {
    const query = before === null
      ? this.db.prepare(`SELECT ${columns} FROM chat_messages ORDER BY id DESC LIMIT ?`).bind(limit + 1)
      : this.db.prepare(`SELECT ${columns} FROM chat_messages WHERE id < ? ORDER BY id DESC LIMIT ?`).bind(before, limit + 1);
    const [meta, page] = await this.db.batch([this.db.prepare('SELECT revision, history_version FROM chat_state WHERE id = 1'), query]);
    const state = meta.results[0]; if (!state) throw Error('Chat schema unavailable.');
    const more = page.results.length > limit, messages = page.results.slice(0, limit).reverse().map(publicMessage);
    return { messages, more, before: messages[0]?.id ?? null, revision: state.revision, historyVersion: state.history_version };
  }
  async append({ clientId, nonce, name, body }, now) {
    const [insert, found, meta] = await this.db.batch([
      this.db.prepare('INSERT INTO chat_messages(client_id, client_nonce, name, body, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(client_id, client_nonce) DO NOTHING').bind(clientId, nonce, name, body, now),
      this.db.prepare(`SELECT ${columns} FROM chat_messages WHERE client_id = ? AND client_nonce = ?`).bind(clientId, nonce),
      this.db.prepare('SELECT revision, history_version FROM chat_state WHERE id = 1'),
    ]);
    const row = found.results[0], state = meta.results[0];
    if (!row || !state) throw Error('Message was not committed.');
    return { message: publicMessage(row), inserted: insert.meta.changes > 0, revision: state.revision, historyVersion: state.history_version };
  }
}
