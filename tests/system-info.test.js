import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {collectBuildInfo,githubRepository} from '../scripts/build-info.mjs';
import {browserEnvironment,inspectBrowser,aboutText,copyableInfo,sourceLink,revisionLink,aboutRevisionFragments} from '../computer/system-info.js';
import {wrapHelp} from '../src/help.js';
const sha='a'.repeat(40);
const mac={userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36',platform:'MacIntel',maxTouchPoints:0};
test('build metadata reflects current Git state and never includes remote credentials',()=>{
 const root=mkdtempSync(join(tmpdir(),'buffer-build-info-'));writeFileSync(join(root,'package.json'),JSON.stringify({version:'1.2.3'}));let revision=sha;
 const git=args=>({'rev-parse HEAD':revision,'rev-parse --abbrev-ref HEAD':'codex/example','status --porcelain --untracked-files=no':' M computer/main.js','remote get-url origin':'https://user:secret@github.com/owner/repo.git?token=secret'}[args.join(' ')]);
 try {const a=collectBuildInfo({root,git});assert.equal(a.version,'1.2.3');assert.equal(a.revision,sha);assert.equal(a.dirty,true);assert.equal(a.repository,'https://github.com/owner/repo');assert.equal(JSON.stringify(a).includes('secret'),false);revision='b'.repeat(40);assert.equal(collectBuildInfo({root,git}).revision,revision);}
 finally {rmSync(root,{recursive:true});}
});
test('source archives without Git retain package version and report an unavailable revision',()=>{
 const root=mkdtempSync(join(tmpdir(),'buffer-build-info-'));writeFileSync(join(root,'package.json'),'{"version":"1.2.3"}');
 try {const build=collectBuildInfo({root,mode:'production',git:()=>{throw Error('no Git');},now:()=>new Date('2026-12-03T12:00:00Z')});assert.equal(build.revision,null);assert.equal(build.dirty,null);assert.equal(build.version,'1.2.3');assert.equal(build.builtAt,'2026-12-03T12:00:00.000Z');assert.equal(sourceLink(build),null);}
 finally {rmSync(root,{recursive:true});}
});
test('source links normalize SSH remotes and reject non-GitHub destinations',()=>{
 assert.equal(githubRepository('git@github.com:owner/repo.git'),'https://github.com/owner/repo');assert.equal(githubRepository('ssh://git@github.com/owner/repo.git'),'https://github.com/owner/repo');assert.equal(githubRepository('https://example.com/owner/repo'),null);
 const build={repository:'https://github.com/owner/repo',revision:sha};
 assert.equal(sourceLink(build),'https://github.com/owner/repo');assert.equal(revisionLink(build),'https://github.com/owner/repo/commit/'+sha);
 assert.equal(sourceLink({...build,revision:null}),build.repository);assert.equal(revisionLink({...build,revision:null}),null);
 assert.equal(sourceLink({repository:'javascript:alert(1)',revision:sha}),null);assert.equal(revisionLink({repository:'javascript:alert(1)',revision:sha}),null);
});
test('OS detection avoids frozen UA versions and recognizes desktop-mode iPads',()=>{
 assert.equal(browserEnvironment(mac).os,'macOS');assert.equal(browserEnvironment({...mac,maxTouchPoints:5}).os,'iPadOS');
 assert.equal(browserEnvironment({userAgent:'Mozilla/5.0 (Windows NT 10.0) Chrome/143.0.0.0 Edg/143.1',platform:'Win32'}).browser,'Microsoft Edge 143.1');
 assert.equal(browserEnvironment({userAgent:'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0'}).browser,'Firefox 140.0');
 assert.equal(browserEnvironment({userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/26.1 Safari/605.1.15'}).browser,'Safari 26.1');
 assert.equal(browserEnvironment({}).os,'Not reported');
});
test('client hints supply full versions, ignore GREASE brands and fall back when blocked',async()=>{
 let requested;const nav={...mac,userAgentData:{platform:'macOS',getHighEntropyValues:async hints=>{requested=hints;return{platform:'macOS',platformVersion:'26.5.1',fullVersionList:[{brand:'Not/A Brand',version:'999'},{brand:'Chromium',version:'143.1'},{brand:'Google Chrome',version:'143.2.3.4'}]};}}};
 const info=await inspectBrowser(nav);assert.deepEqual(requested,['platformVersion','fullVersionList']);assert.equal(info.os,'macOS 26.5.1');assert.equal(info.browser,'Google Chrome 143.2.3.4');
 nav.userAgentData.getHighEntropyValues=async()=>{throw Error('blocked');};assert.equal((await inspectBrowser(nav)).os,'macOS');
 assert.equal(browserEnvironment({platform:'Win32'},{platform:'Windows',platformVersion:'19.0.0'}).os,'Windows');
});
test('About text names the actual renderer and copies a complete, source-linked revision',()=>{
 const build={version:'1.2.3',revision:sha,branch:'codex/example',dirty:true,mode:'development',repository:'https://github.com/owner/repo'},env=browserEnvironment(mac);
 const text=aboutText(build,env,'html');assert.match(text,/Version 1.2.3/);assert.match(text,/\[#aaaaaaaaaa\] · local changes/);assert.match(text,/Renderer: HTML/);assert.match(text,/Operating system: macOS\n/);
 const copied=copyableInfo(build,env,'webgl2');assert.ok(copied.includes('Full revision: '+sha));assert.ok(copied.includes('https://github.com/owner/repo/commit/'+sha));assert.equal(text.includes('undefined'),false);
});
test('revision link fragments follow word wrapping at normal and tiny grid widths',()=>{
 const build={repository:'https://github.com/owner/repo',revision:sha,version:'1.2.3',dirty:true};
 const body=aboutText(build,browserEnvironment(mac),'webgl2');
 for(const width of [1,7,8,12,13,20,58]){
   const lines=wrapHelp(body,width),parts=aboutRevisionFragments(build,body,width);
   assert.equal(parts.map(p=>p.text).join(''),'[#aaaaaaaaaa]');
   for(const p of parts){assert.equal(lines[p.line].slice(p.x,p.x+p.text.length),p.text);assert.ok(p.x+p.text.length<=width);}
 }
 assert.deepEqual(aboutRevisionFragments({...build,revision:null},body,20),[]);
 assert.deepEqual(aboutRevisionFragments({...build,repository:null},body,20),[]);
});
