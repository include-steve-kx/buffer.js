import {glyphProfile,CellColors,invalidateGlyphProfiles} from './cell-glyphs.js';
import {colorEmission,overColor} from './cell-emission.js';
import {emissionBytes,emissionTile,emissionPaths} from './svg-emission.js';
const ns='http://www.w3.org/2000/svg';let serial=0;
const node=(document,name,attrs={})=>{const e=document.createElementNS(ns,name);for(const[k,v]of Object.entries(attrs))e.setAttribute(k,String(v));return e;};

// Both inputs feed the existing SVG filter; neither creates a visible layer.
// Bitmap exports a small PNG. Vector updates live row paths and versions href
// explicitly, because WebKit otherwise caches an old same-document feImage.
export class SvgCellBloom {
  constructor(stage,presentation,source,method,onPublish,onFailure){
    this.stage=stage;this.presentation=presentation;this.source=source;this.method=method;this.onPublish=onPublish;this.onFailure=onFailure;
    this.document=stage.ownerDocument;this.id='cell-light-'+ ++serial;this.revision=0;this.epoch=0;this.version=0;this.urls=new Set();this.pairs=new Map();this.tiles=new Map();this.waiters=[];this.publications=[];
    this.stats={updates:0,frames:0,changedCells:0,inspectedCells:0,changedSamples:0,glyphRasterizations:0,modelCpuMs:0,encodeCpuMs:0,encodeWallMs:0,publishCpuMs:0,bridgeLatencyMs:0,maxBridgeLatencyMs:0,encodedBytes:0,pathWrites:0,pathCount:0,coalescedFrames:0,screenPixelReads:0,targetBuilds:0};
    try{
      this.colors=new CellColors(stage);
      if(method==='svg-bitmap'){
        this.canvas=this.document.createElement('canvas');this.context=this.canvas.getContext('2d',{willReadFrequently:true});
        if(!this.context||!this.canvas.toBlob)throw Error('Bitmap image export is unavailable.');
      }else{
        this.svg=node(this.document,'svg',{width:0,height:0,'aria-hidden':'true',focusable:'false'});this.svg.style.cssText='position:absolute;pointer-events:none';
        const defs=node(this.document,'defs');this.group=node(this.document,'g');defs.append(this.group);this.svg.append(defs);stage.append(this.svg);
      }
      this.fontLoaded=()=>{invalidateGlyphProfiles(this.document);this.revision++;this.syncCells();};this.document.fonts.addEventListener('loadingdone',this.fontLoaded);
    }catch(error){this.dispose();throw error;}
  }
  configure(config){this.config=config;return this.syncCells();}
  syncCells(changedRows=null){
    if(this.destroyed||!this.config)return false;const begin=performance.now();
    try{
      const s=this.source(),c=this.config;if(!s||s.buffer.width!==s.cols||s.buffer.height!==s.rows)return true;
      const width=Math.max(1,Math.ceil(c.width/s.cellWidth*4)),height=Math.max(1,Math.ceil(c.height/s.cellHeight*8));
      if(width*height>4e6)throw Error('The SVG light map exceeds the supported size.');
      const profileKey=[s.fontFamily,s.fontSize,s.fontWeight,s.cellWidth,s.cellHeight,s.dpr,this.revision].join('|');let force=false;
      if(profileKey!==this.profileKey){this.profileKey=profileKey;this.profile=glyphProfile(this.document,s,this.revision);this.tiles.clear();force=true;}
      const colorEpoch=this.stage.getAttribute('style')+'|'+this.stage.dataset.theme+'|'+this.presentation.style.backgroundColor;
      if(colorEpoch!==this.colorEpoch){this.colorEpoch=colorEpoch;this.colors.clear();this.pairs.clear();this.tiles.clear();this.underColor=this.colors.resolve(getComputedStyle(this.presentation).backgroundColor,'background-color');this.defaultForeground=getComputedStyle(this.stage).color;force=true;}
      if(c.settings.bloomThreshold!==this.threshold){this.threshold=c.settings.bloomThreshold;this.pairs.clear();this.tiles.clear();force=true;}
      const geometry=[width,height,s.cols,s.rows,s.gapX,s.gapY,s.cellWidth,s.cellHeight,s.menuInset,s.menuRowHeight,c.width,c.height].join(':');
      if(geometry!==this.geometry){
        this.geometry=geometry;this.width=width;this.height=height;this.pixels=new Uint8ClampedArray(width*height*4);this.records=new Array(s.cols*s.rows);
        this.xCells=Array.from({length:width},(_,x)=>{const p=(x+.5)/width*c.width-s.gapX;return p<0?-1:Math.floor(p/s.cellWidth);});
        this.xTiles=Array.from({length:width},(_,x)=>Math.max(0,Math.min(3,Math.floor((((x+.5)/width*c.width-s.gapX)/s.cellWidth%1)*4))));
        this.yCells=[];this.yTiles=[];this.rowSamples=Array.from({length:s.rows},()=>[]);
        for(let y=0;y<height;y++){
          const p=(y+.5)/height*c.height-s.gapY,cell=p<0?-1:p<s.menuRowHeight?0:1+Math.floor((p-s.menuRowHeight)/s.cellHeight),local=cell===0?(p-s.menuInset)/s.cellHeight:((p-s.menuRowHeight)/s.cellHeight)%1;
          this.yCells[y]=cell;this.yTiles[y]=local<0||local>=1?-1:Math.max(0,Math.min(7,Math.floor(local*8)));if(cell>=0&&cell<s.rows)this.rowSamples[cell].push(y);
        }
        if(this.canvas){this.canvas.width=width;this.canvas.height=height;this.image=new ImageData(this.pixels,width,height);}
        else{this.group.replaceChildren();this.scaleX=c.width/width;this.scaleY=c.height/height;this.rowPaths=Array.from({length:height},()=>new Map());this.rows=Array.from({length:height},(_,y)=>{const row=node(this.document,'g');this.group.append(row);return row;});this.stats.pathCount=0;}
        this.stats.targetBuilds++;force=true;
      }
      if(force){this.epoch++;this.pending=true;this.settle();}
      const dirty=new Set(force?Array.from({length:height},(_,y)=>y):[]),rows=force?Array.from({length:s.rows},(_,y)=>y):changedRows??[];
      for(const y of rows){
        if(y<0||y>=s.rows)continue;let changed=false;
        for(let x=0;x<s.cols;x++){
          const index=x+y*s.cols,p=s.buffer.b[y][x],fg=p.color||this.defaultForeground,bg=p.backgroundColor||'transparent',old=this.records[index];this.stats.inspectedCells++;
          if(!force&&old?.character===p.c&&old.fg===fg&&old.bg===bg)continue;const key=JSON.stringify([p.c,fg,bg]);this.stats.changedCells++;changed=true;
          const colorKey=JSON.stringify([fg,bg]);let pair=this.pairs.get(colorKey);
          if(!pair){const background=overColor(this.colors.resolve(bg,'background-color'),this.underColor),foreground=overColor(this.colors.resolve(fg),background);pair={front:colorEmission(foreground,this.threshold),back:colorEmission(background,this.threshold)};if(this.pairs.size>=4096)this.pairs.clear();this.pairs.set(colorKey,pair);}
          let tile=this.tiles.get(key);
          if(!tile){const before=this.profile.rasterizations,entry=this.profile.get(p.c);this.stats.glyphRasterizations+=this.profile.rasterizations-before;tile=emissionTile(pair.front,pair.back,entry.mask);if(this.tiles.size>=4096)this.tiles.clear();this.tiles.set(key,tile);}
          this.records[index]={character:p.c,fg,bg,tile,back:emissionBytes(pair.back,pair.back,0)};
        }
        if(changed)for(const sampleY of this.rowSamples[y])dirty.add(sampleY);
      }
      const under=emissionBytes(colorEmission(this.underColor,this.threshold),colorEmission(this.underColor,this.threshold),0),changedOutput=[];
      for(const y of dirty){let changed=false;const cy=this.yCells[y],ty=this.yTiles[y];
        for(let x=0;x<width;x++){
          const cx=this.xCells[x],record=cx>=0&&cx<s.cols&&cy>=0&&cy<s.rows?this.records[cx+cy*s.cols]:null,rgba=record?(ty<0?record.back:record.tile):under,offset=record&&ty>=0?(this.xTiles[x]+ty*4)*4:0,i=(x+y*width)*4;
          for(let k=0;k<4;k++)if(this.pixels[i+k]!==rgba[offset+k]){this.pixels[i+k]=rgba[offset+k];changed=true;this.stats.changedSamples++;}
        }
        if(changed||force)changedOutput.push(y);
      }
      this.stats.modelCpuMs+=performance.now()-begin;
      if(changedOutput.length){this.stats.updates++;this.version++;this.requestedAt=performance.now();this.pending=true;if(this.canvas)this.exportBitmap();else this.publishVector(changedOutput);}
      return true;
    }catch(error){this.fail(error.message);return false;}
  }
  publishVector(rows){
    const start=performance.now();
    for(const y of rows){const paths=emissionPaths(this.pixels,this.width,y,this.scaleX,this.scaleY),row=this.rows[y];this.stats.pathCount+=paths.size-row.childElementCount;
      if(this.stats.pathCount>100000)throw Error('The SVG light map contains too many color paths.');
      const previous=this.rowPaths[y];for(const[key,entry]of previous)if(!paths.has(key)){entry.element.remove();previous.delete(key);}
      for(const[key,d]of paths){let entry=previous.get(key);if(!entry){const[r,g,b,a]=key.split(',');entry={element:node(this.document,'path',{d,fill:`rgb(${r},${g},${b})`,'fill-opacity':Number(a)/255}),d};row.append(entry.element);previous.set(key,entry);this.stats.pathWrites++;}else if(entry.d!==d){entry.element.setAttribute('d',d);entry.d=d;this.stats.pathWrites++;}}
    }
    this.group.id=this.id+'-'+(this.version%2);this.href='#'+this.group.id;this.pending=false;this.onPublish(this.href);this.stats.publishCpuMs+=performance.now()-start;this.committed(this.requestedAt);
  }
  exportBitmap(){
    if(this.busy){this.stats.coalescedFrames++;return;}if(!this.pending||this.destroyed)return;
    this.busy=true;this.pending=false;const epoch=this.epoch,requestedAt=this.requestedAt,start=performance.now(),version=this.version;
    this.context.putImageData(this.image,0,0);const queued=performance.now();
    const finish=()=>{this.busy=false;if(this.pending&&!this.destroyed)this.exportBitmap();else this.settle();};
    this.canvas.toBlob(blob=>{
      if(this.destroyed){finish();return;}this.stats.encodeWallMs+=performance.now()-queued;
      if(!blob){this.fail('The bitmap light map could not be exported.');finish();return;}
      if(epoch!==this.epoch){finish();return;}
      const url=URL.createObjectURL(blob);this.urls.add(url);const image=this.document.createElement('img');this.loader=image;
      const cleanup=()=>{clearTimeout(timer);this.loadTimer=null;image.onload=image.onerror=null;if(this.loader===image)this.loader=null;};
      const timer=this.loadTimer=setTimeout(()=>{cleanup();this.revoke(url);this.fail('The bitmap light map took too long to load.');finish();},5000);
      image.onload=()=>{
        cleanup();if(this.destroyed||epoch!==this.epoch){this.revoke(url);finish();return;}
        try{const start=performance.now(),old=this.href;this.href=url;this.onPublish(url);this.stats.encodedBytes+=blob.size;this.stats.publishCpuMs+=performance.now()-start;this.committed(requestedAt,version,epoch);if(old)this.revoke(old);}catch(error){this.revoke(url);this.fail(error.message);}
        finish();
      };
      image.onerror=()=>{cleanup();this.revoke(url);this.fail('The bitmap light map could not be loaded.');finish();};image.src=url;
    },'image/png');this.stats.encodeCpuMs+=performance.now()-start;
  }
  committed(requestedAt,version=this.version,epoch=this.epoch){this.publishedVersion=version;this.publishedEpoch=epoch;this.stats.frames++;const elapsed=performance.now()-requestedAt;this.stats.bridgeLatencyMs+=elapsed;this.stats.maxBridgeLatencyMs=Math.max(this.stats.maxBridgeLatencyMs,elapsed);this.publications.push({at:performance.now(),ms:elapsed});if(this.publications.length>200)this.publications.shift();this.settle();}
  whenReady(){if(this.destroyed||this.publishedEpoch===this.epoch&&this.publishedVersion>=this.version)return Promise.resolve(!this.destroyed);return new Promise(resolve=>this.waiters.push({resolve,epoch:this.epoch,version:this.version}));}
  settle(){this.waiters=this.waiters.filter(w=>{if(this.destroyed||w.epoch<this.epoch){w.resolve(false);return false;}if(this.publishedEpoch===w.epoch&&this.publishedVersion>=w.version){w.resolve(true);return false;}return true;});}
  revoke(url){if(this.urls.delete(url))URL.revokeObjectURL(url);}
  fail(reason){if(this.destroyed)return;const callback=this.onFailure;this.dispose();callback(reason);}
  dispose(){if(this.destroyed)return;this.destroyed=true;this.epoch++;this.pending=false;clearTimeout(this.loadTimer);this.svg?.remove();this.colors?.dispose();if(this.fontLoaded)this.document.fonts.removeEventListener('loadingdone',this.fontLoaded);if(this.loader){this.loader.onload=this.loader.onerror=null;this.loader.src='';}for(const url of [...this.urls])this.revoke(url);this.settle();}
}
