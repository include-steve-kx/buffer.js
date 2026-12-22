import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2), chatOnly = args.includes('--chat-only');
const port = Number(process.env.CHAT_DEV_PORT ?? 8787);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('CHAT_DEV_PORT must be from 1024 to 65535.');
const wrangler = resolve(root, 'node_modules/wrangler/bin/wrangler.js');
const state = process.env.CHAT_STATE_DIR ? ['--persist-to', resolve(process.env.CHAT_STATE_DIR)] : [];
const children = new Set();
let stopping = false;
const env = { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: 'true' };
function launch(file, arguments_) {
  const child = spawn(process.execPath, [file, ...arguments_], { cwd: root, stdio: 'inherit', env });
  children.add(child); child.once('exit', () => children.delete(child)); return child;
}
function shutdown(code = 0) {
  if (stopping) return; stopping = true;
  for (const child of children) child.kill('SIGTERM');
  const timer = setTimeout(() => process.exit(code), 2000); timer.unref();
  Promise.all([...children].map(child => new Promise(resolve => child.once('exit', resolve)))).then(() => process.exit(code));
}
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => shutdown());
async function health() {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/chat/health`, { signal: AbortSignal.timeout(600) });
    if (response.ok && (await response.json()).service === 'buffer-os-chat') return true;
    throw Error(`Port ${port} is already serving another app. Choose CHAT_DEV_PORT.`);
  } catch (error) { if (error.message.startsWith('Port ')) throw error; return false; }
}
try {
  if (!await health()) {
    const migration = launch(wrangler, ['d1', 'migrations', 'apply', 'CHAT_DB', '--local', ...state]);
    const result = await new Promise((resolve, reject) => { migration.once('error', reject); migration.once('exit', resolve); });
    if (result !== 0) throw Error('Local chat database could not be initialized.');
    const backend = launch(wrangler, ['dev', '--ip', '127.0.0.1', '--port', String(port), '--infer-origin-from-routes=false', '--assets', 'public', ...state]);
    let exited = false; backend.once('exit', () => { exited = true; if (!stopping) shutdown(1); });
    const deadline = Date.now() + 30_000;
    while (!await health()) {
      if (exited || Date.now() > deadline) throw Error('Local chat service did not start.');
      await new Promise(resolve => setTimeout(resolve, 250));
    }
  }
  if (!chatOnly) {
    const vite = launch(resolve(root, 'node_modules/vite/bin/vite.js'), ['--host', '127.0.0.1', '--port', '5180', '--strictPort', ...args.filter(arg => arg !== '--chat-only')]);
    vite.once('error', error => { console.error(error.message); shutdown(1); }); vite.once('exit', code => shutdown(code ?? 1));
  } else if (!children.size) { console.log(`Chat is already running on ${port}.`); process.exit(0); }
} catch (error) { console.error(error.message); shutdown(1); }
