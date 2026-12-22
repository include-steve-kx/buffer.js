import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultPreferences, upgradeIdleDefaults, idleDefaultsRevision } from '../src/preferences.js';

test('one-minute dim default promotes only the previous default without resetting saved work', () => {
  assert.equal(defaultPreferences().idleSeconds, 60); assert.equal(defaultPreferences().countdownSeconds, 10);
  const notebook = { app: 'notebook', data: { text: 'unsaved', dirty: true } };
  const source = { version: 1, settings: { idleSeconds: 15, theme: 'orchid', characterSize: 20, display: { bloomAmount: .6 } }, windows: [notebook, { app: 'settings', data: { idleSeconds: '15', countdownSeconds: '42' } }], folders: [['Home', { x: 7, y: 3 }]] };
  const result = upgradeIdleDefaults(source);
  assert.equal(result.settings.idleSeconds, 60); assert.equal(source.settings.idleSeconds, 15);
  assert.equal(result.idleDefaultsRevision, idleDefaultsRevision);
  assert.equal(result.settings.theme, 'orchid'); assert.equal(result.settings.characterSize, 20); assert.equal(result.settings.display, source.settings.display);
  assert.equal(result.windows[0], notebook); assert.equal(result.windows[1].data.idleSeconds, '60'); assert.equal(result.windows[1].data.countdownSeconds, '42'); assert.equal(result.folders, source.folders);
});
test('custom delays and a later explicit fifteen-second choice remain unchanged', () => {
  const custom = { version: 1, settings: { idleSeconds: 90 }, windows: [] };
  const first = upgradeIdleDefaults(custom); assert.equal(first.settings, custom.settings); assert.equal(first.windows, custom.windows);
  const intentional = { ...first, settings: { idleSeconds: 15 } }; assert.equal(upgradeIdleDefaults(intentional), intentional);
  assert.equal(upgradeIdleDefaults(undefined), undefined); assert.equal(upgradeIdleDefaults(null), null);
});
