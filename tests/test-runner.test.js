import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createTestPlan, executeTestPlan } from '../scripts/test.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const cli = (...args) => spawnSync(process.execPath, ['scripts/test.mjs', ...args], { cwd: root, encoding: 'utf8' });
const bloom = 'tests/bloom.browser.spec.js';

test('unscoped commands fail before starting a build or test process', () => {
  for (const mode of ['unit', 'browser', 'production']) {
    const result = cli(mode);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /explicit test file/);
    assert.equal(result.stdout, '');
  }
});

test('directories, wildcards, missing files and wrong test kinds cannot expand the scope', () => {
  for (const target of ['tests', '.', 'tests/*.browser.spec.js', 'tests/not-present.browser.spec.js', 'tests/display.test.js', '../outside.browser.spec.js']) {
    assert.throws(() => createTestPlan('browser', [target]));
  }
  assert.throws(() => createTestPlan('unit', [bloom]));
  assert.throws(() => createTestPlan('browser', [bloom, '.']));
});

test('unit selection forwards only the requested file and name filter', () => {
  const plan = createTestPlan('unit', ['tests/test-runner.test.js', '--grep', 'scope']);
  assert.deepEqual(plan.commands, [{ command: process.execPath, args: ['--test', '--test-name-pattern=scope', 'tests/test-runner.test.js'] }]);
  assert.equal(plan.project, undefined);
});

test('browser selection defaults to one engine and matches an exact file', () => {
  const plan = createTestPlan('browser', [bloom, bloom, '--grep', 'halo']);
  assert.deepEqual(plan.files, [bloom]);
  assert.equal(plan.commands.length, 1);
  const args = plan.commands[0].args;
  assert.deepEqual(args.slice(1), ['test', '(^|/)tests/bloom[.]browser[.]spec[.]js$', '--project=chrome', '--grep', 'halo']);
  const selection = new RegExp(args[2]);
  assert.ok(selection.test(`${root}${bloom}`));
  assert.equal(selection.test(`${root}tests/not-bloom.browser.spec.js`), false);
  assert.equal(selection.test(`${root}${bloom}.extra`), false);
});

test('other engines and production builds require explicit selection', () => {
  assert.ok(createTestPlan('browser', [bloom, '--project=webkit']).commands[0].args.includes('--project=webkit'));
  const plan = createTestPlan('production', [bloom, '--project', 'all']);
  assert.deepEqual(plan.commands[0], { command: 'npm', args: ['run', 'build'] });
  assert.deepEqual(plan.commands[1].args.filter(arg => arg.startsWith('--project=')), ['--project=chrome', '--project=webkit', '--project=firefox']);
  assert.ok(plan.commands[1].args.includes('--config=playwright.production.config.js'));
});

test('invalid options fail instead of silently falling back to a broad run', () => {
  for (const args of [[bloom, '--project', 'unknown'], [bloom, '--workers', '8'], [bloom, '--grep', '['], [bloom, '--grep']]) {
    assert.throws(() => createTestPlan('browser', args));
  }
  assert.throws(() => createTestPlan('unit', ['tests/test-runner.test.js', '--project', 'all']));
  assert.throws(() => createTestPlan('unknown', [bloom]));
});

test('plan and help modes never build or run tests', async () => {
  const result = cli('production', bloom, '--plan');
  assert.equal(result.status, 0, result.stderr);
  const plan = JSON.parse(result.stdout);
  assert.equal(plan.preview, true);
  assert.equal(await executeTestPlan(plan, () => assert.fail('dry runs must not execute')), 0);
  const help = cli('browser', '--help');
  assert.equal(help.status, 0);
  assert.match(help.stdout, /Select the tests/);
});

test('execution stops on failure without retries or starting the browser after a failed build', async () => {
  const plan = createTestPlan('production', [bloom]);
  const calls = [];
  const code = await executeTestPlan(plan, async (...args) => { calls.push(args); return 7; });
  assert.equal(code, 7);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'npm');
  const success = [];
  assert.equal(await executeTestPlan(plan, async command => { success.push(command); return 0; }), 0);
  assert.deepEqual(success, ['npm', process.execPath]);
});
