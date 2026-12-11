import {wrapHelp} from '../src/help.js';
const text = (value, max=160) => typeof value==='string'?value.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,max):'';
export const compiledBuildInfo = typeof __BUFFER_BUILD__==='undefined' ? {version:'unavailable',revision:null,branch:null,repository:null,mode:'unknown',dirty:null,builtAt:null} : __BUFFER_BUILD__;
const brands = ['Microsoft Edge','Opera','Brave','Google Chrome','Chromium'];
function product(list) {
  if(!Array.isArray(list))return null;
  for(const name of brands){const item=list.find(x=>x?.brand===name);if(item)return {name,version:text(item.version,64)};}return null;
}
export function browserEnvironment(nav = globalThis.navigator ?? {}, hints = {}) {
  const ua=text(nav.userAgent,1024),platform=text(hints.platform||nav.userAgentData?.platform||nav.platform,80);
  let os='Not reported';
  if(/iPad/.test(ua)||/Mac/.test(platform)&&nav.maxTouchPoints>1)os='iPadOS';
  else if(/iPhone|iPod/.test(ua))os='iOS';
  else if(/Android/i.test(platform+' '+ua))os='Android';
  else if(/CrOS|Chrome OS/i.test(platform+' '+ua))os='ChromeOS';
  else if(/Win/i.test(platform+' '+ua))os='Windows';
  else if(/Mac/i.test(platform+' '+ua))os='macOS';
  else if(/Linux/i.test(platform+' '+ua))os='Linux';
  let browser='Not reported';
  const tests=[[/Edg(?:A|iOS)?\/([\d.]+)/,'Microsoft Edge'],[/OPR\/([\d.]+)/,'Opera'],[/(?:Firefox|FxiOS)\/([\d.]+)/,'Firefox'],[/(?:Chrome|CriOS|Chromium)\/([\d.]+)/,'Chrome'],[/Version\/([\d.]+).*Safari/,'Safari']];
  for(const [pattern,name] of tests){const match=pattern.exec(ua);if(match){browser=name+' '+match[1];break;}}
  const precise=product(hints.fullVersionList),low=product(nav.userAgentData?.brands);
  if(precise)browser=precise.name+' '+precise.version;
  else if(browser==='Not reported'&&low)browser=low.name+' '+low.version;
  const platformVersion=text(hints.platformVersion,64);
  // UA strings often freeze macOS/Windows versions. Do not present those as the real OS version.
  const osVersion=['macOS','Android','ChromeOS'].includes(os)?platformVersion:'';
  return {os:os+(osVersion?' '+osVersion:''),browser,platformVersion:osVersion?'':platformVersion};
}
export async function inspectBrowser(nav = globalThis.navigator ?? {}) {
  if(!nav.userAgentData?.getHighEntropyValues)return browserEnvironment(nav);
  let timer;
  try {
    const hints=await Promise.race([Promise.resolve(nav.userAgentData.getHighEntropyValues(['platformVersion','fullVersionList'])).catch(()=>({})),new Promise(resolve=>{timer=setTimeout(()=>resolve({}),800);})]);
    return browserEnvironment(nav,hints);
  } catch { return browserEnvironment(nav); }
  finally {clearTimeout(timer);}
}
export async function currentBuildInfo() {
  if(!import.meta.env?.DEV)return compiledBuildInfo;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),1500);
  try {const response=await fetch('/__buffer/build-info',{cache:'no-store',signal:controller.signal});if(!response.ok)return compiledBuildInfo;
    const value=await response.json();return value&&typeof value.version==='string'?value:compiledBuildInfo;
  } catch {return compiledBuildInfo;} finally {clearTimeout(timer);}
}
export function sourceLink(build) {
  if(!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(build.repository??''))return null;
  return build.repository;
}
export function revisionLink(build) {
  const repository=sourceLink(build);
  return repository&&/^[a-f\d]{40,64}$/i.test(build.revision??'')?repository+'/commit/'+build.revision:null;
}
// Locate every visible piece of the revision button, including a hash that
// wraps across very narrow grids. These are cell positions, never DOM links.
export function aboutRevisionFragments(build, body, width) {
  if(!revisionLink(build))return [];
  const token='[#'+build.revision.slice(0,10)+']',paragraphs=body.split('\n');
  const index=paragraphs.findIndex(line=>line.startsWith('Revision '));if(index<0)return [];
  const first=index?wrapHelp(paragraphs.slice(0,index).join('\n'),width).length:0;
  const lines=wrapHelp(paragraphs[index],width),result=[];let consumed=0;
  for(let i=0;i<lines.length&&consumed<token.length;i++){
    const x=consumed?0:lines[i].indexOf('[');if(x<0)continue;
    const part=lines[i].slice(x,x+token.length-consumed);
    if(part!==token.slice(consumed,consumed+part.length))return [];
    result.push({line:first+i,x,text:part});consumed+=part.length;
  }
  return consumed===token.length?result:[];
}
export function aboutText(build,environment,renderer) {
  const hash=/^[a-f\d]{40,64}$/i.test(build.revision??'')?'#'+build.revision.slice(0,10):null;
  const revision=hash?(revisionLink(build)?'['+hash+']':hash):'Unavailable';
  const lines=['buffer.js','Version '+text(build.version,64),'Revision '+revision+(build.dirty===true?' · local changes':''),
    ...(build.branch?['Branch '+text(build.branch,80)]:[]),'Build '+(build.mode==='development'?'Development':build.mode==='production'?'Production':'Unspecified'),'',
    'A programmable character desktop with apps, a virtual filesystem, drawing tools and live text experiments.','',
    'Operating system: '+environment.os,'Browser: '+environment.browser,
    ...(environment.platformVersion?['Reported platform version: '+environment.platformVersion]:[]),
    'Renderer: '+(renderer==='webgl2'?'WebGL2':renderer==='html'?'HTML':'Unavailable'),'',
    'Windows, menus, apps and graphics share one character grid.','System details are reported by the browser.'];
  return lines.join('\n');
}
export function copyableInfo(build,environment,renderer) {
  return aboutText(build,environment,renderer)+(build.revision?'\n\nFull revision: '+text(build.revision,64):'')+(sourceLink(build)?'\nSource: '+sourceLink(build):'')+(revisionLink(build)?'\nRevision URL: '+revisionLink(build):'');
}
