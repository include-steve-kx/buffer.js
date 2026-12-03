import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto, pbkdf2Sync } from "node:crypto";
import { Buffer as NodeBuffer } from "node:buffer";
import { LocalAccount, readAccount, accountStorageKey, passwordIterations } from "../computer/account.js";

test("local account derives an independent PBKDF2 fixture, persists no plaintext and verifies exact credentials", async () => {
  const values = new Map(), storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  const account = new LocalAccount({ storage, crypto: webcrypto });
  assert.equal(await account.verify("admin", ""), true);
  await account.change({ username: "steve", password: "tést password ", replacePassword: true });
  const serialized = values.get(accountStorageKey), record = readAccount(serialized);
  assert.ok(!serialized.includes("tést password"));
  assert.equal(record.verifier.hash, pbkdf2Sync("tést password ", NodeBuffer.from(record.verifier.salt, "hex"), passwordIterations, 32, "sha256").toString("hex"));
  const restored = new LocalAccount({ storage, crypto: webcrypto });
  assert.equal(await restored.verify("steve", "tést password "), true);
  assert.equal(await restored.verify("admin", "tést password "), false);
  assert.equal(await restored.verify("steve", "tést password"), false);
  const before = serialized;
  await assert.rejects(restored.change({ username: "other", currentPassword: "wrong" }), /incorrect/);
  assert.equal(values.get(accountStorageKey), before);
  await restored.change({ username: "steve", currentPassword: "tést password ", replacePassword: true });
  assert.equal(restored.hasPassword, false); assert.equal(await restored.verify("steve", ""), true);
});

test("account writes are atomic on storage failure, invalid input and cross-page replacement", async () => {
  const values = new Map(), storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  const account = new LocalAccount({ storage, crypto: webcrypto });
  for (const value of ["", "a\nb", "a".repeat(33)]) await assert.rejects(account.change({ username: value }));
  assert.equal(account.username, "admin");
  storage.setItem = () => { throw Error("storage full"); };
  await assert.rejects(account.change({ username: "new" }), /storage full/); assert.equal(account.username, "admin");
  const before = account.record;
  assert.throws(() => account.reload('{"version":1,"username":"new","verifier":{}}'));
  assert.equal(account.record, before);
  account.reload(JSON.stringify({ version: 1, username: "other", verifier: null }));
  assert.equal(account.username, "other");
  const pending = account.change({ username: "pending" });
  account.reload(JSON.stringify({ version: 1, username: "latest", verifier: null }));
  await assert.rejects(pending, /changed in another page/);
  assert.equal(account.username, "latest"); account.dispose();
});
