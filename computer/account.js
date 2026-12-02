export const accountStorageKey = "buffer-computer-account-v1";
export const passwordIterations = 600_000;
const emptyAccount = () => ({ version: 1, username: "admin", verifier: null });
const hex = bytes => [...new Uint8Array(bytes)].map(n => n.toString(16).padStart(2, "0")).join("");
const unhex = value => Uint8Array.from(value.match(/../g), byte => parseInt(byte, 16));

export function accountUsername(value) {
  if (typeof value !== "string" || !/^[\x20-\x7e]{1,32}$/.test(value.trim())) throw Error("Use a username of 1–32 ASCII characters.");
  return value.trim();
}
function validatePassword(value) {
  if (typeof value !== "string" || value.length > 128 || /[\r\n]/.test(value)) throw Error("Use a password of up to 128 characters on one line.");
}
export function readAccount(serialized) {
  if (serialized === null || serialized === undefined) return emptyAccount();
  if (typeof serialized !== "string" || serialized.length > 2048) throw Error("Invalid account settings.");
  const data = JSON.parse(serialized), v = data?.verifier;
  if (data?.version !== 1 || accountUsername(data.username) !== data.username || v !== null && (!v || v.algorithm !== "PBKDF2-SHA256" || v.iterations !== passwordIterations || !/^[a-f0-9]{32}$/.test(v.salt) || !/^[a-f0-9]{64}$/.test(v.hash))) throw Error("Invalid account settings.");
  return { version: 1, username: data.username, verifier: v === null ? null : { algorithm: v.algorithm, iterations: v.iterations, salt: v.salt, hash: v.hash } };
}
function browserStorage() { try { return globalThis.localStorage ?? null; } catch { return null; } }

// A local simulated-computer lock. It does not protect the site's storage from
// someone with browser/devtools access. Only a salted verifier is persisted.
export class LocalAccount {
  constructor({ storage = browserStorage(), crypto = globalThis.crypto } = {}) {
    this.storage = storage; this.crypto = crypto; this.revision = 0; this.sequence = 0;
    this.pending = false; this.disposed = false; this.error = ""; this.record = emptyAccount();
    try { this.record = readAccount(storage?.getItem(accountStorageKey)); }
    catch { this.error = "Account settings could not be read. Using admin without a password."; }
  }
  get username() { return this.record.username; }
  get hasPassword() { return !!this.record.verifier; }
  reload(serialized) {
    const record = readAccount(serialized);
    this.record = record; this.revision++; this.sequence++; this.pending = false;
  }
  async derive(password, salt) {
    if (!this.crypto?.subtle) throw Error("Password support needs HTTPS or localhost in a compatible browser.");
    const key = await this.crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
    return hex(await this.crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: passwordIterations, hash: "SHA-256" }, key, 256));
  }
  async verify(username, password) {
    validatePassword(password);
    const record = this.record, revision = this.revision;
    if (username.trim() !== record.username) return false;
    if (!record.verifier) return password === "";
    const hash = await this.derive(password, unhex(record.verifier.salt));
    if (this.disposed || this.record !== record || this.revision !== revision) return false;
    let difference = 0;
    for (let i = 0; i < hash.length; i++) difference |= hash.charCodeAt(i) ^ record.verifier.hash.charCodeAt(i);
    return difference === 0;
  }
  async change({ username, currentPassword = "", password = "", replacePassword = false }) {
    username = accountUsername(username); validatePassword(currentPassword); validatePassword(password);
    if (this.disposed || this.pending) throw Error("Account settings are already saving or closed.");
    this.pending = true;
    const sequence = ++this.sequence, record = this.record;
    try {
      if (!await this.verify(record.username, currentPassword)) throw Error("Current password is incorrect.");
      let verifier = record.verifier;
      if (replacePassword) {
        if (!password) verifier = null;
        else {
          if (!this.crypto?.getRandomValues) throw Error("Password support is unavailable in this browser.");
          const salt = this.crypto.getRandomValues(new Uint8Array(16));
          verifier = { algorithm: "PBKDF2-SHA256", iterations: passwordIterations, salt: hex(salt), hash: await this.derive(password, salt) };
        }
      }
      if (this.disposed || sequence !== this.sequence || record !== this.record) throw Error("Account changed in another page. Try again.");
      if (!this.storage) throw Error("Account settings could not be saved in this browser.");
      const next = { version: 1, username, verifier };
      this.storage.setItem(accountStorageKey, JSON.stringify(next));
      this.record = next; this.revision++;
      return next;
    } finally { if (sequence === this.sequence) this.pending = false; }
  }
  dispose() { this.disposed = true; this.sequence++; this.pending = false; }
}
