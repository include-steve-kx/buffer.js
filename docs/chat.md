# Public Chat

Open **Chat** in the bottom Dock or Launcher. Each browser receives a guest name; edit **Name** and press Enter or choose Set to rename yourself. No account or password is needed for the room. Nicknames are not unique or verified identities.

Enter sends; Shift+Enter adds a line. Messages allow 1,000 Unicode codepoints, 4,096 UTF-8 bytes and 12 lines. Right-click a message to copy its text. Scroll back, use Older/Newer for saved pages, and choose Latest to follow the live conversation again. Retry reconnects or retries unconfirmed messages using their original IDs.

Messages are public and stored on the server, rather than in the browser's virtual disk. The browser remembers its nickname and unfinished draft. Changing a nickname affects future messages; older messages retain their original author name. Connection interruptions keep the current draft, and pending messages are retried after reconnection without creating duplicate records. Pending messages are held in memory until acknowledged; reloads preserve the draft and confirmed history, not an unconfirmed send queue.

## Architecture

- The existing character-grid renderer draws the entire app, using either WebGL2 or the HTML fallback. Invisible browser inputs retain keyboard, clipboard and IME behavior.
- A single Cloudflare Durable Object coordinates WebSocket connections for the public room. Its hibernation API keeps connections alive while the object sleeps.
- Heartbeats detect silent connections and trigger a retry. Cloudflare answers them without waking the room from hibernation.
- Cloudflare D1 stores messages, with a unique `(client_id, client_nonce)` key. A message is committed before the server acknowledges or broadcasts it.
- The newest 50 messages arrive on connection. HTTP keyset pagination loads older pages; the live browser cache holds at most 500 messages. Reconnecting replaces that cache with a fresh server snapshot.
- Database history revisions are checked every 15 seconds while someone is connected. External database changes replace clients' cached history and invalidate stale page requests. The room stops polling when it is empty.
- Browser identities are random local UUIDs, not authentication or authorization. The room has no administrative interface, credentials, management endpoints or cleanup scripts.

The primary site, legacy hostname and GitHub Pages mirror share this room. The mirror connects to the primary site's API; custom-domain visitors use same-origin requests. Static assets bypass the Worker application except for `/api/chat/*`.

## Development

Use Node.js 24 and run `npm ci`, then `npm run dev`. This initializes a separate **local** database, starts the Worker at `127.0.0.1:8787`, and proxies HTTP/WebSocket requests through Vite. Production data is never used by the development server. Stop the command to stop both owned processes.

Set `CHAT_DEV_PORT` to change the backend port or `CHAT_STATE_DIR` to select another local state directory. `npm run dev:chat` runs only the local backend; a Vite preview can use that backend through the same proxy. `wrangler.jsonc` declares the D1 and Durable Object bindings; `server/migrations/` contains the database schema. Database provisioning is required when deploying a separate fork.

Focused checks:

```sh
npm test -- tests/chat.test.js
npm run test:browser -- tests/chat.browser.spec.js
```

The unit tests use Node's SQLite implementation. Browser tests start their own local Worker and database, exercise two independent guests, and never post to the public room.

## Limits

The room permits 512 simultaneous sockets. Initial burst limits are 30 joins/minute per IP, 120 application frames/minute per IP, 60 sends/minute per IP, and 10 sends/10 seconds per guest. Shared networks share IP allowances. Rate-limited sends remain visible as unconfirmed and can be retried. These limits are basic abuse resistance, not a substitute for monitoring a public service.

Messages and pagination are bounded, SQL parameters are bound, foreign browser origins are rejected, and user content is rendered as literal character data. No IP address is written to chat records or returned to visitors. Private rate counters use hashed network addresses; hashes are not a guarantee of anonymity.

Cloudflare plan quotas still apply. An insert also updates its indexes and the history revision, so a message consumes more than one database row write. There is no guaranteed user/message capacity or automatic history expiry. The single-room design can be expanded later if measured traffic requires it.
