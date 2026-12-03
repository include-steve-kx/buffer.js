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
const invalidMeasurements=data.cases.filter(c=>c.backend==='webgl2'&&(!Number.isFinite(c.raw.final?.memoryBytes)||Math.abs(c.raw.final.frames-c.raw.initial.frames-c.raw.renderer.length)>2)).map(c=>({view:c.view,workload:c.workload,preset:c.preset,round:c.round}));
const report={environment:data.environment,aggregation:'Median of five per-round medians; p95 is the median of five per-round p95 values. Raw outliers and every round remain in the compressed sample file.',results,cold:data.cold,gpu:data.gpu.map(g=>({preset:g.preset,passes:Object.fromEntries(Object.entries(g.passes).map(([k,a])=>[k,duration(a)]))})),traces:data.traces,invalidMeasurements,errors:data.errors};
await writeFile(input+'.summary.json',JSON.stringify(report,null,2));
const fmt=n=>n==null?'—':n.toFixed(2),pair=(g,b,key='renderer')=>`${fmt(g.backends[b]?.[key].median)} / ${fmt(g.backends[b]?.[key].p95)}`;
console.log('| Framebuffer / workload / treatment | HTML renderer median / p95 ms | WebGL median / p95 ms | Median / p95 change | HTML / WebGL rAF p95 ms |');
console.log('| --- | ---: | ---: | ---: | ---: |');
for(const g of results.filter(g=>g.backends.html&&g.backends.webgl2))console.log(`| ${g.view.width*g.view.dpr}×${g.view.height*g.view.dpr} / ${g.workload}${g.workload==='font-shuffle'?' '+g.font.font:''} / ${g.preset} | ${pair(g,'html')} | ${pair(g,'webgl2')} | ${fmt(g.comparison.renderer.median.changePercent)}% / ${fmt(g.comparison.renderer.p95.changePercent)}% | ${fmt(g.backends.html.intervals.p95)} / ${fmt(g.backends.webgl2.intervals.p95)} |`);

// A separate appendix keeps every condition inspectable without turning the
// narrative report into hundreds of rows. It contains no inferred GPU costs.
let appendix=`# Complete WebGL backend measurements\n\nSource: \`${data.environment.sourceCommit}\`. ${data.cases.length} measured cases. Invalid WebGL counter/fallback audits: ${invalidMeasurements.length}.\n\n${report.aggregation}\n\nPositive percentage changes mean WebGL costs more; the starting-revision table instead compares retained HTML with starting HTML. Renderer CPU is Buffer.draw work; browser layout/paint and GPU execution are separate. Frame intervals are browser scheduling evidence.\n\n`;
function table(title,heads,rows){appendix+=`## ${title}\n\n| ${heads.join(' | ')} |\n| ${heads.map(()=> '---').join(' | ')} |\n${rows.map(r=>'| '+r.join(' | ')+' |').join('\n')}\n\n`;}
const label=g=>`${g.view.width*g.view.dpr}×${g.view.height*g.view.dpr} / ${g.workload}${g.workload==='font-shuffle'?' '+g.font.font:''} / ${g.preset}`;
const metricPair=(b,key)=>`${fmt(b[key].median)} / ${fmt(b[key].p95)}`;
const paired=results.filter(g=>g.backends.html&&g.backends.webgl2);
table('Renderer CPU, every condition',['Framebuffer / workload / treatment','HTML median / p95 ms','WebGL median / p95 ms','Median / p95 change'],paired.map(g=>[label(g),pair(g,'html'),pair(g,'webgl2'),`${fmt(g.comparison.renderer.median.changePercent)}% / ${fmt(g.comparison.renderer.p95.changePercent)}%`]));
table('Explicit render and layout CPU',['Condition','HTML median / p95 ms','WebGL median / p95 ms','HTML / WebGL composition median ms','HTML / WebGL model-step median ms'],paired.filter(g=>g.workload!=='pointer'&&['off','default'].includes(g.preset)).map(g=>[label(g),metricPair(g.backends.html,'cpu'),metricPair(g.backends.webgl2,'cpu'),`${fmt(g.backends.html.compose.median)} / ${fmt(g.backends.webgl2.compose.median)}`,`${fmt(g.backends.html.model.median)} / ${fmt(g.backends.webgl2.model.median)}`]));
table('Frame cadence, every condition',['Condition','HTML / WebGL observed frames/s','HTML / WebGL interval p95 ms','HTML / WebGL intervals >25ms %'],paired.map(g=>[label(g),`${fmt(g.backends.html.observedFps)} / ${fmt(g.backends.webgl2.observedFps)}`,`${fmt(g.backends.html.intervals.p95)} / ${fmt(g.backends.webgl2.intervals.p95)}`,`${fmt(g.backends.html.over25Percent)} / ${fmt(g.backends.webgl2.over25Percent)}`]));
table('Pointer responsiveness',['Condition','HTML event-to-render median / p95 ms','WebGL event-to-render median / p95 ms','HTML / WebGL handler p95 ms'],paired.filter(g=>g.workload==='pointer').map(g=>[label(g),metricPair(g.backends.html,'eventAge'),metricPair(g.backends.webgl2,'eventAge'),`${fmt(g.backends.html.handlers.p95)} / ${fmt(g.backends.webgl2.handlers.p95)}`]));
table('Browser main-thread work during timed periods',['Condition','HTML ms / frame','WebGL ms / frame','Change'],paired.filter(g=>['off','default'].includes(g.preset)&&g.backends.html.taskMsPerFrame.median!==null).map(g=>{const a=g.backends.html.taskMsPerFrame.median,b=g.backends.webgl2.taskMsPerFrame.median;return[label(g),fmt(a),fmt(b),fmt((b/a-1)*100)+'%'];}));
appendix+='Main-thread entries are the median of five period-mean CDP TaskDuration values divided by observed frames. They include script, browser work and harness overhead; they are not per-frame p95 values or hardware GPU time.\n\n';
table('GPU cell uploads and estimated allocations',['Condition','Bytes / frame','Calls / frame','Memory MiB median / p95','Atlas commits during samples'],paired.filter(g=>['off','default'].includes(g.preset)).map(g=>{const b=g.backends.webgl2;return[label(g),fmt(b.uploadBytesPerFrame),fmt(b.uploadCallsPerFrame),`${fmt(b.memoryMiB.median)} / ${fmt(b.memoryMiB.p95)}`,String(Math.max(...b.atlasBuildsDuringSampling))];}));
table('Retained HTML against starting revision',['Condition','Starting renderer median / p95 ms','Retained renderer median / p95 ms','Renderer median / p95 change','Starting / retained render CPU median ms'],results.filter(g=>g.backends.baseline&&g.backends.retained).map(g=>[label(g),pair(g,'baseline'),pair(g,'retained'),`${fmt(g.comparison.renderer.median.changePercent)}% / ${fmt(g.comparison.renderer.p95.changePercent)}%`,`${fmt(g.backends.baseline.cpu.median)} / ${fmt(g.backends.retained.cpu.median)}`]));
table('Startup in fresh browser contexts',['Backend','App available median / p95 ms','Renderer ready median / p95 ms','Initial atlas CPU median / p95 ms'],['html','webgl2'].filter(b=>data.cold.some(c=>c.backend===b)).map(b=>{const c=data.cold.filter(c=>c.backend===b),a=duration(c.map(x=>x.startupMs)),r=duration(c.map(x=>x.readyMs)),atlas=duration(c.map(x=>x.initialInfo?.diagnostics?.atlasBuildCpuMs));return[b,`${fmt(a.median)} / ${fmt(a.p95)}`,`${fmt(r.median)} / ${fmt(r.p95)}`,`${fmt(atlas.median)} / ${fmt(atlas.p95)}`];}));
table('Font changes in fresh contexts',['Backend / font','Median / p95 ms'],['html','webgl2'].flatMap(b=>['iosevka-fixed','victor-mono-italic','ibm-plex-mono'].map(font=>{const t=duration(data.cold.filter(c=>c.backend===b).flatMap(c=>c.fontChanges.filter(f=>f.font===font).map(f=>f.ms)));return[b+' / '+font,`${fmt(t.median)} / ${fmt(t.p95)}`];})));
table('Asynchronous GPU queries at 4K',['Treatment','Glyphs','Fisheye','Extraction','Blur X','Blur Y','Output'],report.gpu.map(g=>[g.preset,...['glyphs','fisheye','bright','blurX','blurY','output'].map(k=>g.passes[k]?`${fmt(g.passes[k].median)} / ${fmt(g.passes[k].p95)}`:'—')]));
appendix+='GPU entries are median / p95 hardware query milliseconds where the extension is available. A dash means no pass or no supported timing; it is not a zero-cost measurement. Never add CPU submission and GPU query durations as serial frame time.\n\n';
table('Separate browser traces at 4K',['Workload / backend','Paint','RasterTask','Layout','UpdateLayoutTree','GPUTask'],data.traces.map(t=>[t.workload+' / '+t.backend,...['Paint','RasterTask','Layout','UpdateLayoutTree','GPUTask'].map(k=>fmt(t.summary[k]?.totalThreadWallMs/Math.max(1,t.observed.frames)))]));
appendix+='Trace entries are summed event thread-wall work per observed frame, not hardware GPU times. Categories may overlap or run in parallel. Trace summaries and frame distributions are in the raw data.\n';
await writeFile(input+'-tables.md',appendix);
if(invalidMeasurements.length){console.error('Invalid WebGL samples require isolated repetition:',invalidMeasurements);process.exitCode=1;}
