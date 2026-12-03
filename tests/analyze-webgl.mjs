import {readFile,writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';

const input=process.argv[2]??'docs/webgl-benchmark';
const data=JSON.parse(gunzipSync(await readFile(input+'.raw.json.gz')));
const median=a=>{const s=[...a].filter(Number.isFinite).sort((a,b)=>a-b);return s.length?s[Math.floor(s.length/2)]:null;};
const percentile=(a,p)=>{const s=[...a].filter(Number.isFinite).sort((a,b)=>a-b);return s.length?s[Math.min(s.length-1,Math.floor(s.length*p))]:null;};
const duration=a=>({median:median(a),p95:percentile(a,.95)});
const groups=new Map();
for(const c of data.cases){
 const key=[c.view.width,c.view.height,c.view.dpr,c.workload,c.preset,c.font?.font,c.font?.weight].join(':');
 if(!groups.has(key))groups.set(key,{view:c.view,workload:c.workload,preset:c.preset,font:c.font,backends:{}});
 const group=groups.get(key);(group.backends[c.backend]??=[]).push(c);
}
function aggregate(cases){
 const result={rounds:cases.length,frames:cases.reduce((n,c)=>n+c.raw.frames,0)};
 for(const metric of ['renderer','cpu','compose','layout','model','intervals','eventAge','handlers']){
  const rounds=cases.map(c=>duration(c.raw[metric]??[]));
  result[metric]={median:median(rounds.map(r=>r.median)),p95:median(rounds.map(r=>r.p95)),roundMedians:rounds.map(r=>r.median),roundP95:rounds.map(r=>r.p95)};
 }
 const intervals=cases.flatMap(c=>c.raw.intervals??[]);
 result.over25Percent=100*intervals.filter(v=>v>25).length/Math.max(1,intervals.length);
 result.over50Percent=100*intervals.filter(v=>v>50).length/Math.max(1,intervals.length);
 result.observedFps=median(cases.map(c=>c.raw.frames*1000/c.raw.wallMs));
 result.switchMs=duration(cases.map(c=>c.switchMs));
 result.inputEvents=cases.map(c=>c.raw.inputEvents).filter(Number.isFinite);
 result.taskMsPerFrame=duration(cases.map(c=>c.metrics?c.metrics.TaskDuration*1000/c.raw.frames:null));
 result.uploadBytesPerFrame=median(cases.map(c=>c.raw.final?((c.raw.final.uploadBytes??0)-(c.raw.initial.uploadBytes??0))/c.raw.frames:null));
 result.uploadCallsPerFrame=median(cases.map(c=>c.raw.final?((c.raw.final.uploads??0)-(c.raw.initial.uploads??0))/c.raw.frames:null));
 result.atlasBuildsDuringSampling=cases.map(c=>c.raw.final?((c.raw.final.atlasBuilds??0)-(c.raw.initial.atlasBuilds??0)):null);
 result.memoryMiB=duration(cases.map(c=>c.raw.final?.memoryBytes/1048576));
 return result;
}
const results=[];
for(const group of groups.values()){
 const backends=Object.fromEntries(Object.entries(group.backends).map(([key,items])=>[key,aggregate(items)]));
 const a=backends.html??backends.baseline,b=backends.webgl2??backends.retained,comparison={};
 if(a&&b)for(const metric of ['renderer','cpu','compose','layout','model','intervals','eventAge','handlers']){
  comparison[metric]={};for(const field of ['median','p95']){
   const av=a[metric][field],bv=b[metric][field];comparison[metric][field]={deltaMs:av!==null&&bv!==null?bv-av:null,changePercent:av>0&&bv!==null?(bv/av-1)*100:null};
  }
 }
 results.push({...group,backends,comparison});
}
const report={environment:data.environment,aggregation:'Median of five per-round medians; p95 is the median of five per-round p95 values. Raw outliers and every round remain in the compressed sample file.',results,cold:data.cold,gpu:data.gpu.map(g=>({preset:g.preset,passes:Object.fromEntries(Object.entries(g.passes).map(([k,a])=>[k,duration(a)]))})),traces:data.traces,errors:data.errors};
await writeFile(input+'.summary.json',JSON.stringify(report,null,2));
const fmt=n=>n==null?'—':n.toFixed(2),pair=(g,b,key='renderer')=>`${fmt(g.backends[b]?.[key].median)} / ${fmt(g.backends[b]?.[key].p95)}`;
console.log('| Framebuffer / workload / treatment | HTML renderer median / p95 ms | WebGL median / p95 ms | Median change | HTML / WebGL rAF p95 ms |');
console.log('| --- | ---: | ---: | ---: | ---: |');
for(const g of results.filter(g=>g.backends.html&&g.backends.webgl2))console.log(`| ${g.view.width*g.view.dpr}×${g.view.height*g.view.dpr} / ${g.workload}${g.workload==='font-shuffle'?' '+g.font.font:''} / ${g.preset} | ${pair(g,'html')} | ${pair(g,'webgl2')} | ${fmt(g.comparison.renderer.median.changePercent)}% | ${fmt(g.backends.html.intervals.p95)} / ${fmt(g.backends.webgl2.intervals.p95)} |`);
