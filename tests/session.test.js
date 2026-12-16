import test from 'node:test';
import assert from 'node:assert/strict';
import { computerSessionKey, previousComputerSessionKey, previousPlayroomSessionKey, loadComputerSession } from '../computer/session.js';
import { computerRedirect, legacyPlayroomRedirect, legacyPlayroomPage } from '../scripts/legacy-playroom.mjs';

const storage = entries => { const data = new Map(Object.entries(entries).map(([key, value]) => [key, typeof value === 'string' ? value : JSON.stringify(value)])); return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }; };
const note = text => ({ app: 'notebook', title: 'Note', data: { path: '/Projects/note.txt', text, dirty: true } });

test('empty, malformed and unavailable storage still allow a fresh desktop', () => {
  for (const disk of [storage({}), storage({ [previousComputerSessionKey]: '{' }), { getItem() { throw Error('blocked'); } }]) {
    assert.deepEqual(loadComputerSession(disk), { stored: undefined, migrated: false });
  }
});

test('either old page can supply the first unified session without changing its backup', () => {
  for (const key of [previousComputerSessionKey, previousPlayroomSessionKey]) {
    const saved = { version: 1, settings: { theme: 'amber' }, windows: [note('unsaved')] };
    const disk = storage({ [key]: saved });
    const result = loadComputerSession(disk);
    assert.equal(result.migrated, true);
    assert.deepEqual(result.stored.settings, saved.settings);
    assert.deepEqual(result.stored.windows, saved.windows);
    assert.equal(disk.getItem(key), JSON.stringify(saved));
    assert.equal(disk.getItem(computerSessionKey), null);
  }
});

test('migration retains different drafts and merges folders/pieces while suppressing cross-page duplicates', () => {
  const computer = { version: 1, settings: { theme: 'blue' }, windows: [note('computer draft')], folders: [['Home', { x: 3, y: 4 }]], pieces: { orbit: { speed: 2 } } };
  const playroom = { version: 1, settings: { theme: 'paper' }, windows: [note('computer draft'), note('playroom draft')], folders: [['Home', { x: 9, y: 9 }], ['Projects', { x: 7, y: 8 }]], pieces: { orbit: { speed: 3 }, pads: { count: 2 } } };
  const disk = storage({ [previousComputerSessionKey]: computer, [previousPlayroomSessionKey]: playroom });
  const result = loadComputerSession(disk).stored;
  assert.deepEqual(result.windows.map(win => win.data.text), ['computer draft', 'playroom draft']);
  assert.deepEqual(result.settings, { theme: 'blue' });
  assert.deepEqual(Object.fromEntries(result.folders), { Home: { x: 3, y: 4 }, Projects: { x: 7, y: 8 } });
  assert.deepEqual(result.pieces, { orbit: { speed: 2 }, pads: { count: 2 } });
  assert.equal(disk.getItem(previousComputerSessionKey), JSON.stringify(computer));
  assert.equal(disk.getItem(previousPlayroomSessionKey), JSON.stringify(playroom));
});

test('old Playroom entry retains its preferences on the first migration', () => {
  const disk = storage({
    [previousComputerSessionKey]: { version: 1, settings: { theme: 'blue' }, windows: [note('computer')] },
    [previousPlayroomSessionKey]: { version: 1, settings: { theme: 'phosphor' }, windows: [note('playroom')] },
  });
  const result = loadComputerSession(disk, true).stored;
  assert.equal(result.settings.theme, 'phosphor');
  assert.deepEqual(result.windows.map(win => win.data.text), ['playroom', 'computer']);
});

test('a saved unified session wins over both old records on subsequent visits', () => {
  const saved = { version: 1, settings: { theme: 'amber' }, windows: [note('current draft')] };
  const disk = storage({ [computerSessionKey]: saved, [previousPlayroomSessionKey]: { version: 1, windows: [note('old')] } });
  assert.deepEqual(loadComputerSession(disk, true), { stored: saved, migrated: false });
});

test('invalid record shapes cannot prevent a valid legacy fallback', () => {
  const disk = storage({ [computerSessionKey]: [], [previousComputerSessionKey]: { version: 2 }, [previousPlayroomSessionKey]: { version: 1, windows: null, folders: 'bad', pieces: null } });
  assert.deepEqual(loadComputerSession(disk).stored.windows, []);
  assert.deepEqual(loadComputerSession(disk).stored.folders, []);
});

test('old URLs preserve query and fragment, resolve to Computer and respect other explicit app links', () => {
  assert.equal(computerRedirect('/playroom.html'), '/computer.html');
  assert.equal(computerRedirect('/playroom.html?from=saved#bookmark'), '/computer.html?from=saved#bookmark');
  assert.equal(computerRedirect('/playroom.html?app=draw'), '/computer.html?app=draw');
  assert.equal(computerRedirect('https://example.org/playroom.html'), '/computer.html');
  assert.equal(computerRedirect('/buffer.js/playroom.html?from=saved#bookmark'), '/buffer.js/computer.html?from=saved#bookmark');
  assert.equal(computerRedirect('https://example.org/buffer.js/playroom.html?app=draw'), '/buffer.js/computer.html?app=draw');
  assert.equal(computerRedirect('/buffer.js/playroom.html?app=playroom&renderer=webgl2#saved'), '/buffer.js/computer.html?renderer=webgl2#saved');
});

test('legacy aliases retain a configured project base in development and preview', () => {
  const plugin = legacyPlayroomRedirect();
  plugin.configResolved({ base: '/buffer.js/' });
  for (const hook of ['configureServer', 'configurePreviewServer']) {
    let middleware, code, headers, ended = false, next = false;
    plugin[hook]({ middlewares: { use(fn) { middleware = fn; } } });
    middleware({ url: '/buffer.js/playroom.html?app=draw#saved' }, {
      writeHead(value, fields) { code=value; headers=fields; }, end() { ended=true; }
    }, () => assert.fail('project alias must redirect'));
    assert.equal(code,302); assert.equal(headers.Location,'/buffer.js/computer.html?app=draw#saved'); assert.equal(ended,true);
    middleware({ url: '/other/playroom.html' }, {}, () => { next=true; }); assert.equal(next,true);
  }
});

test('development/preview aliases redirect while static output contains no second application', () => {
  const plugin = legacyPlayroomRedirect();
  for (const hook of ['configureServer', 'configurePreviewServer']) {
    let middleware;
    plugin[hook]({ middlewares: { use(fn) { middleware = fn; } } });
    let code, headers, ended = false, next = false;
    const response = { writeHead(value, fields) { code = value; headers = fields; }, end() { ended = true; } };
    middleware({ url: '/playroom.html?from=old' }, response, () => assert.fail('alias must redirect'));
    assert.equal(code, 302); assert.equal(headers.Location, '/computer.html?from=old'); assert.equal(ended, true);
    middleware({ url: '/computer.html' }, response, () => { next = true; }); assert.equal(next, true);
  }
  const assets = [];
  plugin.generateBundle.call({ emitFile(asset) { assets.push(asset); } });
  assert.equal(assets.length, 1); assert.equal(assets[0].fileName, 'playroom.html');
  assert.equal(assets[0].source, legacyPlayroomPage);
  assert.match(legacyPlayroomPage, /location.replace/);
  assert.doesNotMatch(legacyPlayroomPage, /id="stage"|computer\/main\.js/);
  assert.doesNotMatch(legacyPlayroomPage, /app=playroom/);
});
