import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const repository = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function githubRepository(remote) {
  try {
    const url = new URL(String(remote).replace(/^git@github\.com:/,'https://github.com/'));
    const path = url.pathname.replace(/\.git\/?$/, '').replace(/\/$/, '');
    if (url.hostname !== 'github.com' || !/^\/[\w.-]+\/[\w.-]+$/.test(path)) return null;
    return 'https://github.com' + path; // Never expose remote credentials or query strings.
  } catch { return null; }
}
export function collectBuildInfo({ root = repository, mode = 'development', git, now = () => new Date() } = {}) {
  const run = git ?? (args => execFileSync('git', args, { cwd:root, encoding:'utf8', timeout:1500, maxBuffer:65536, stdio:['ignore','pipe','ignore'] }).trim());
  const read = args => { try { return run(args); } catch { return null; } };
  let version = 'unavailable';
  try { const value=JSON.parse(readFileSync(resolve(root,'package.json'),'utf8')).version; if(typeof value==='string' && /^[\w.+-]{1,64}$/.test(value))version=value; } catch {}
  const revision = read(['rev-parse','HEAD']), status = read(['status','--porcelain','--untracked-files=no']);
  return { version, revision:/^[a-f\d]{40,64}$/i.test(revision??'')?revision:null,
    branch:read(['rev-parse','--abbrev-ref','HEAD']), dirty:status===null?null:!!status,
    repository:githubRepository(read(['remote','get-url','origin'])), mode,
    builtAt:mode==='production'?now().toISOString():null };
}

export function buildInfoPlugin() {
  return {
    name:'buffer-build-info',
    configureServer(server) {
      server.middlewares.use('/__buffer/build-info',(request,response,next)=>{
        if(request.method!=='GET'){next();return;}
        response.setHeader('Content-Type','application/json; charset=utf-8');response.setHeader('Cache-Control','no-store');
        response.end(JSON.stringify(collectBuildInfo()));
      });
    },
  };
}
