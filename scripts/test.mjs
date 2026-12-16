import { spawn } from 'node:child_process';
import { statSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const repository = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const engines = ['chrome', 'webkit', 'firefox'];
const usage = `Select the tests that match the change:
  npm test -- tests/display.test.js --grep "bloom"
  npm run test:browser -- tests/bloom.browser.spec.js
  npm run test:production -- tests/bloom.browser.spec.js --project all

Options: --grep <pattern>, --project <chrome|webkit|firefox|all>, --plan
--plan prints commands without building or running tests.
Full suites require an explicit :all command; see docs/testing.md.`;

export function createTestPlan(mode, args, root = repository) {
  if (!['unit', 'browser', 'production'].includes(mode)) throw new Error('Unknown test mode.');
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: {
    grep: { type: 'string' }, project: { type: 'string' }, plan: { type: 'boolean' },
  } });
  if (!positionals.length) throw new Error('An explicit test file is required.');
  if (values.grep !== undefined) new RegExp(values.grep);
  if (mode === 'unit' && values.project) throw new Error('--project applies only to browser tests.');
  const project = values.project ?? 'chrome';
  if (![...engines, 'all'].includes(project)) throw new Error('Unknown browser project.');
  const files = [...new Set(positionals.map(file => relative(root, resolve(root, file)).replaceAll('\\', '/')))];
  const pattern = mode === 'unit' ? /^tests\/[\w.-]+\.test\.js$/ : /^tests\/[\w.-]+\.browser\.spec\.js$/;
  for (const file of files) {
    if (!pattern.test(file) || !statSync(resolve(root, file), { throwIfNoEntry: false })?.isFile()) {
      throw new Error(`Select an existing, exact ${mode === 'unit' ? '*.test.js' : '*.browser.spec.js'} file in tests/: ${file}`);
    }
  }
  const commands = [];
  if (mode === 'production') commands.push({ command: 'npm', args: ['run', 'build'] });
  if (mode === 'unit') {
    commands.push({ command: process.execPath, args: ['--test',
      ...(values.grep === undefined ? [] : [`--test-name-pattern=${values.grep}`]), ...files] });
  } else {
    commands.push({ command: process.execPath, args: [resolve(root, 'node_modules/@playwright/test/cli.js'), 'test',
      ...files.map(file => `(^|/)${file.replaceAll('.', '[.]')}$`),
      ...(project === 'all' ? engines : [project]).map(engine => `--project=${engine}`),
      ...(mode === 'production' ? ['--config=playwright.production.config.js'] : []),
      ...(values.grep === undefined ? [] : ['--grep', values.grep])] });
  }
  return { mode, files, ...(mode === 'unit' ? {} : { project }), preview: !!values.plan, root, commands };
}

function run(command, args, cwd) {
  return new Promise((done, reject) => {
    const child = spawn(command, args, { cwd, stdio: 'inherit', shell: false });
    child.once('error', reject);
    child.once('exit', code => done(code ?? 1));
  });
}

export async function executeTestPlan(plan, execute = run) {
  if (plan.preview) return 0;
  for (const { command, args } of plan.commands) {
    const code = await execute(command, args, plan.root);
    if (code !== 0) return code;
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    if (process.argv.includes('--help')) console.log(usage);
    else {
      const plan = createTestPlan(process.argv[2], process.argv.slice(3));
      if (plan.preview) console.log(JSON.stringify(plan, null, 2));
      else console.log(`Checking ${plan.files.join(', ')}${plan.project ? ` [${plan.project}]` : ''}`);
      process.exitCode = await executeTestPlan(plan);
    }
  } catch (error) {
    console.error(`${error.message}\n\n${usage}`);
    process.exitCode = 2;
  }
}
