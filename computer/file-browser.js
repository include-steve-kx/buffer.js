import { normalizePath, parentPath, fileName, validateName, splitName } from './filesystem.js';
import { scrollPane } from '../playground/scrollbars.js';
const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
export const formatBytes = n => n < 1024 ? n+' B' : n < 1048576 ? (n/1024).toFixed(1)+' KiB' : (n/1048576).toFixed(2)+' MiB';
const join = (folder,name) => normalizePath(validateName(name),folder);
const places = fs => [['Disk','/'],...['Home','Projects','Examples'].filter(n=>fs.stat('/'+n)?.type==='dir').map(n=>[n,'/'+n]),['Desktop',fs.desktopPath]];
export class FilePicker {
  constructor(s) { this.s=s; }
  open(options) {
    const fs=this.s.fs, path=normalizePath(options.path ?? '/Home/Untitled.txt');
    let folder=normalizePath(options.folder ?? parentPath(path),'/'); while(fs.stat(folder)?.type!=='dir' || fs.isTrash(folder)) { if(folder==='/') { folder='/'; break; } folder=parentPath(folder); }
    return new Promise(resolve=>{
      const d={kind:'file-picker',title:options.title ?? (options.mode==='open'?'Open file':options.mode==='folder'?'Choose folder':'Save file'),mode:'save',defaultExtension:options.extension?undefined:splitName(fileName(path))[1],name:fileName(path),folder,location:folder,query:'',scroll:0,selected:null,history:[folder],historyIndex:0,...options,resolve,folder,folderId:fs.stat(folder)?.id,location:folder,settled:false};
      d.onDismiss=current=>{if(!current.settled){current.settled=true;resolve(null);}};
      this.s.show(d); this.s.focus(d.mode==='save'?'dialog-filename':'dialog-location');
    });
  }
  navigate(d,path,{history=true}={}) {
    const p=normalizePath(path,d.folder); if(this.s.fs.stat(p)?.type!=='dir') throw Error('Choose an existing folder.');
    if(this.s.fs.isTrash(p)) throw Error('Restore items from Trash before opening or saving them.');
    d.folder=d.location=p; d.folderId=this.s.fs.stat(p).id; d.query=''; d.selected=null; d.scroll=0; d.conflict=null; d.error='';
    if(history && d.history[d.historyIndex]!==p) { d.history=d.history.slice(0,d.historyIndex+1); d.history.push(p); d.historyIndex++; }
    this.s.changed();
  }
  travel(d,step) { d.historyIndex=clamp(d.historyIndex+step,0,d.history.length-1); this.navigate(d,d.history[d.historyIndex],{history:false}); }
  entries(d) { return this.s.fs.list(d.folder,{hidden:!!d.hidden,query:d.query}).filter(e=>!e.system && (d.mode!=='folder'||e.type==='dir') && (!d.extension || e.type==='dir' || e.name.toLowerCase().endsWith(d.extension.toLowerCase()))); }
  select(d,e) { d.selected=e.id; if(e.type==='file')d.name=e.name; d.conflict=null; d.error=''; this.s.changed(); }
  openEntry(d,e) { if(e.type==='dir')this.navigate(d,e.path); else {this.select(d,e);return this.submit(d);} }
  async newFolder(d,collision) {
    if(d.busy)return;d.busy=true;
    try { const name=validateName(d.newName ?? 'Untitled folder'), p=await this.s.fs.mkdir(join(d.folder,name),{expectedParentId:d.folderId,collision});d.newFolder=false;this.navigate(d,p); }
    catch(e) {d.error=e.message;if(e.code==='EXISTS'){d.conflict={kind:'folder',path:join(d.folder,d.newName),type:e.conflicts?.[0]?.existingType};this.s.setFocus('dialog-keep-both');}} finally {d.busy=false;this.s.changed();}
  }

  async submit(d,choice) {
    if(d.busy || d.settled)return;
    d.busy=true; d.error=''; this.s.changed();
    try {
      let path;
      if(d.mode==='folder') {const selected=this.s.fs.findById(d.selected);path=selected?.type==='dir'&&parentPath(selected.path)===d.folder?selected.path:d.folder;if(this.s.fs.stat(path)?.type!=='dir'||this.s.fs.isTrash(path))throw Error('Choose an existing folder outside Trash.');}
      else if(d.mode==='open') {
        const e=this.s.fs.findById(d.selected); if(!e || parentPath(e.path)!==d.folder)throw Error('Select a file to open.');
        if(e.type==='dir'){this.navigate(d,e.path);return;} path=e.path;
      } else {
        let name=validateName(d.name); if(d.extension && !name.toLowerCase().endsWith(d.extension))name+=d.extension;
        else if(d.defaultExtension && !name.includes('.'))name+=d.defaultExtension;
        d.name=name; path=join(d.folder,name); const e=this.s.fs.stat(path);
        if(e && !choice) {d.conflict={path,id:e.id,version:e.version,type:e.type};this.s.setFocus('dialog-keep-both');d.error=e.type==='dir'?'A folder uses this name. Keep both or choose another name.':'This file exists. Replace keeps the previous file in Trash.';return;}
        if(choice==='replace') {
          const c=d.conflict; if(!c || c.path!==path || c.type!=='file')throw Error('Review the selected filename before replacing it.');
          path=await this.s.fs.write(path,d.content,{expectedId:c.id,expectedVersion:c.version,backup:true,createdAt:d.createdAt,expectedParentId:d.folderId});
        } else path=await this.s.fs.write(path,d.content,{createOnly:true,collision:choice==='keep-both'?'keep-both':undefined,createdAt:d.createdAt,expectedParentId:d.folderId});
      }
      d.settled=true; this.s.dismiss(d); d.resolve(path);
    } catch(e) {
      d.error=e.message; d.conflict=null;
      if(e.code==='EXISTS' && e.conflicts?.[0]) {const c=e.conflicts[0];d.conflict={path:c.to,id:c.id,version:c.version,type:c.existingType};this.s.setFocus('dialog-keep-both');}
    }
    finally {d.busy=false;this.s.changed();}
  }
  key(d,e,editing) {
    if(e.isComposing)return false;
    if(d.conflict){if(e.key==='Escape'){e.preventDefault();this.backFromConflict(d);return true;}if(['Enter','Tab'].includes(e.key))return false;e.preventDefault();return true;}
    if(e.key==='Enter' && !editing && this.s.focusId?.startsWith('dialog-file-')) {e.preventDefault();const item=this.entries(d).find(e=>e.id===d.selected);if(item)this.s.guard(()=>this.openEntry(d,item));return true;}
    if(e.altKey && ['ArrowLeft','ArrowRight','ArrowUp'].includes(e.key)) {
      e.preventDefault(); this.s.guard(()=>e.key==='ArrowUp'?this.navigate(d,parentPath(d.folder)):this.travel(d,e.key==='ArrowLeft'?-1:1));return true;
    }
    if(!editing && ['ArrowUp','ArrowDown','Home','End','PageUp','PageDown'].includes(e.key)) {
      e.preventDefault(); const list=this.entries(d), old=list.findIndex(x=>x.id===d.selected), step=e.key.startsWith('Page')?(d.page??5):1;
      const i=e.key==='Home'?0:e.key==='End'?list.length-1:clamp(old+(e.key.endsWith('Up')?-step:step),0,list.length-1);
      if(list[i]){this.select(d,list[i]);this.s.setFocus('dialog-file-'+i);d.scroll=clamp(i-(i<d.scroll?0:(d.page??5)-1),0,list.length);this.s.changed();}return true;
    }
    return false;
  }
  paint(d,ui,screen) {
    const s=this.s, fs=s.fs, width=Math.min(82,screen.cols-2), height=Math.min(30,screen.rows-3), x=Math.max(0,Math.floor((screen.cols-width)/2)), y=Math.max(1,Math.floor((screen.rows-height)/2));
    ui.regions=[];ui.region('modal-backdrop',d.title,0,0,screen.cols,screen.rows,null,{block:true});
    if(width<34 || height<17) {ui.overlayText(1,2,'Enlarge the window to choose files.',screen.cols-2);ui.button('dialog-cancel','Cancel',1,Math.max(3,screen.rows-2),Math.min(10,screen.cols-2),()=>s.dismiss(d));return;}
    ui.box(x,y,width,height,d.title); const button=(id,label,bx,by,bw,fn,opts={})=>ui.button('dialog-'+id,label,bx,by,bw,()=>s.guard(fn),{disabled:d.busy,...opts});
    const input=(id,label,value,bx,by,bw,fn,submit)=>{const r=ui.input('dialog-'+id,label,value,bx,by,bw,fn);if(r)Object.assign(r,{dialogId:d.id,disabled:d.busy,submit:submit??(()=>this.submit(d))});};
    button('back','<',x+2,y+2,5,()=>this.travel(d,-1),{disabled:d.busy||d.historyIndex===0,tooltip:'Previous folder. Alt+Left.'});
    if(width>=44)button('forward','>',x+8,y+2,5,()=>this.travel(d,1),{disabled:d.busy||d.historyIndex===d.history.length-1});
    button('up','Up',x+(width>=44?14:8),y+2,6,()=>this.navigate(d,parentPath(d.folder)),{disabled:d.busy||d.folder==='/'});
    button('new-folder','New folder',x+(width>=44?21:15),y+2,14,()=>{d.newFolder=true;d.newName='Untitled folder';d.conflict=null;s.focus('dialog-folder-name');});
    if(width>=55)button('hidden',d.hidden?'Hide dotfiles':'Show dotfiles',x+width-20,y+2,18,()=>{d.hidden=!d.hidden;s.changed();});
    input('location','Folder location',d.location,x+2,y+4,width-4,v=>{d.location=v;s.changed();},()=>this.navigate(d,d.location));
    const sidebar=width>=58?15:0, lx=x+2+sidebar, ly=y+7, lh=height-14, lw=width-4-sidebar;
    if(sidebar) {ui.text(x+2,y+6,'PLACES');places(fs).forEach(([label,p],i)=>button('place-'+i,label,x+2,ly+i*2,13,()=>this.navigate(d,p),{bare:true,active:d.folder===p}));}
    input('filter','Filter files',d.query,lx,y+6,lw,v=>{d.query=v;d.scroll=0;s.changed();});
    if(!d.query && ui.focus!=='dialog-filter')ui.text(lx+1,y+6,'Filter files…',ui.theme.ink,ui.theme.panel,lw-2);
    const list=this.entries(d); d.page=lh;
    scrollPane(ui,'dialog-files-scroll','Choose a file',{x:lx,y:ly,width:lw,height:lh},{primary:true,horizontal:false,measure:()=>({width:lw,height:list.length}),get:()=>d.scroll,set:(_,v)=>d.scroll=v},(view,offset)=>{
      list.slice(offset.y,offset.y+view.height).forEach((e,i)=>button('file-'+(i+offset.y),(e.type==='dir'?'+ ':'  ')+e.name,view.x,view.y+i,view.width,()=>this.select(d,e),{bare:true,active:e.id===d.selected,open:()=>s.guard(()=>this.openEntry(d,e)),fileEntry:e}));
      if(!list.length)ui.text(view.x,view.y,'No matching files.',undefined,undefined,view.width);
    });
    const fy=y+height-6;
    if(d.newFolder) {input('folder-name','New folder name',d.newName,x+2,fy,width-17,v=>{d.newName=v;d.error='';s.changed();},()=>this.newFolder(d));button('create-folder','Create',x+width-13,fy,11,()=>this.newFolder(d));}
    else if(d.mode==='save') {ui.text(x+2,fy,'Name');input('filename','File name',d.name,x+7,fy,width-9,v=>{d.name=v;d.conflict=null;d.error='';s.changed();});}
    else ui.text(x+2,fy,d.mode==='folder'?(list.find(e=>e.id===d.selected)?.path??d.folder):(list.find(e=>e.id===d.selected)?.name??'Select a file.'),undefined,undefined,width-4);
    if(d.error)ui.wrap(x+2,fy+1,d.error,width-4,2);else ui.text(x+2,fy+1,d.mode==='save'?(d.extension?'Format: '+d.extension:'Saved on this browser’s virtual disk.'):(list.length+' items'),undefined,undefined,width-4);
    const by=y+height-2;
    button('cancel','Cancel',x+width-25,by,11,()=>s.dismiss(d));button('accept',d.busy?'Saving':d.mode==='folder'?'Choose':d.mode==='open'?'Open':'Save',x+width-13,by,11,()=>this.submit(d),{disabled:d.busy||d.newFolder});
    if(d.conflict)this.paintConflict(d,ui,screen);
  }
  backFromConflict(d) {d.conflict=null;d.error='';this.s.setFocus(d.newFolder?'dialog-folder-name':'dialog-filename');this.s.changed();}
  paintConflict(d,ui,screen) {
    const w=Math.min(62,screen.cols-2),h=12,x=Math.floor((screen.cols-w)/2),y=Math.max(1,Math.floor((screen.rows-h)/2)),s=this.s;
    ui.regions=[];ui.region('modal-backdrop','Filename conflict',0,0,screen.cols,screen.rows,null,{block:true});ui.box(x,y,w,h,'Name already exists');
    ui.wrap(x+2,y+2,'“'+fileName(d.conflict.path)+'” already exists in this folder. Keep both gives the new item a different name. Replacement moves the existing file to Trash.',w-4,5);
    const by=y+h-2,split=w<42;
    ui.button('dialog-keep-both','Keep both',x+2,by-(split?1:0),13,()=>s.guard(()=>d.conflict.kind==='folder'?this.newFolder(d,'keep-both'):this.submit(d,'keep-both')),{disabled:d.busy});
    ui.button('dialog-replace','Replace',x+16,by-(split?1:0),11,()=>s.guard(()=>this.submit(d,'replace')),{disabled:d.busy||d.conflict.kind==='folder'||d.conflict.type!=='file'});
    ui.button('dialog-cancel','Cancel',x+w-13,by,11,()=>this.backFromConflict(d),{disabled:d.busy});
  }
}
export class FileManager {
  constructor(s) {this.s=s;this.clipboard=null;}
  selected(win) {const d=win.data, fs=this.s.fs;return (d.selection??(d.selected?[fs.stat(d.selected)?.id]:[])).map(id=>fs.findById(id)).filter(e=>e&&parentPath(e.path)===d.path);}
  select(win,e,event={}) {
    const d=win.data, list=this.list(win), current=this.selected(win).map(e=>e.id);
    if(event.shiftKey && d.anchor) {let a=list.findIndex(i=>i.id===d.anchor),b=list.findIndex(i=>i.id===e.id);if(a<0)a=b;d.selection=list.slice(Math.min(a,b),Math.max(a,b)+1).map(i=>i.id);}
    else if(event.metaKey||event.ctrlKey)d.selection=current.includes(e.id)?current.filter(id=>id!==e.id):[...current,e.id];
    else d.selection=[e.id];
    if(!event.shiftKey)d.anchor=e.id;d.selected=e.path;this.s.changed();
  }
  list(win) {const d=win.data;return this.s.fs.list(d.path,{hidden:!!d.hidden||this.s.fs.isTrash(d.path),query:d.query??'',sort:d.sort??'name',descending:!!d.descending});}
  navigate(win,path,{history=true}={}) {
    const d=win.data,p=normalizePath(path,d.path);if(this.s.fs.stat(p)?.type!=='dir')throw Error('Folder no longer exists.');
    d.history??=[d.path]; d.historyIndex??=d.history.length-1;
    if(history && d.path!==p){d.history=d.history.slice(0,d.historyIndex+1);d.history.push(p);d.historyIndex++;}
    d.path=p; d.location=p; d.selected=null;d.selection=[];d.scroll=d.scrollX=0;d.query='';this.s.changed();this.s.persist();
  }
  travel(win,step) {const d=win.data;d.historyIndex=clamp((d.historyIndex??0)+step,0,(d.history?.length??1)-1);this.navigate(win,d.history?.[d.historyIndex]??d.path,{history:false});}
  open(win,e=this.selected(win)[0]) {if(!e)return;if(win.desktop)return this.s.openPath(e.path);if(e.type==='dir')this.navigate(win,e.path);else if(this.s.fs.isTrash(e.path))this.info(win);else this.s.openPath(e.path);}
  create(win,type) {
    const s=this.s,d=win.data;if(s.fs.isTrash(d.path))return;
    const folderId=s.fs.stat(d.path)?.id;
    const initial=type==='dir'?'Untitled folder':type==='js'?'untitled.js':'untitled.txt';
    s.prompt(type==='dir'?'New folder':'New file','Name',initial,async name=>{
      const folder=s.fs.findById(folderId);if(folder?.type!=='dir')throw Error('The destination folder no longer exists.');const path=join(folder.path,name);
      const result=await this.collision(options=>type==='dir'?s.fs.mkdir(path,{...options,expectedParentId:folderId}):s.fs.write(path,type==='js'?'console.log("Hello");\n':'',{...options,createOnly:options.collision!=='replace',backup:options.collision==='replace',expectedId:options.collision==='replace'?options.expectedTargets?.[path]?.id:undefined,expectedVersion:options.collision==='replace'?options.expectedTargets?.[path]?.version:undefined,expectedParentId:folderId}));
      if(result){const e=s.fs.stat(result);d.selection=[e.id];d.selected=result;s.changed();}
    });
  }
  rename(win) {
    const s=this.s,e=this.selected(win)[0];if(!e||e.system||s.fs.isTrash(e.path))return;
    s.prompt('Rename','Name',fileName(e.path),async name=>{const current=s.fs.findById(e.id);if(!current||s.fs.isTrash(current.path))throw Error('Item no longer exists here.');const p=join(parentPath(current.path),name);if(p===current.path)return;const move=async()=>{const renamed=await this.collision(options=>s.fs.rename({id:e.id},name,options));if(renamed)win.data.selected=renamed;s.changed();};if(splitName(fileName(current.path))[1]!==splitName(name)[1] && splitName(fileName(current.path))[1])s.confirm('Change filename extension?','The extension affects which app opens this file. Its contents will stay the same.',move);else await move();});
  }
  clipboardSet(win,cut=false) {
    const selected=this.selected(win);if(!selected.length)return;
    if(selected.some(e=>e.system||this.s.fs.isTrash(e.path)))throw Error('Restore items from Trash before copying or moving them.');
    this.clipboard={cut,items:selected.map(e=>({id:e.id})),names:selected.map(e=>fileName(e.path))};this.s.message((cut?'Cut ':'Copied ')+selected.length+' item'+(selected.length===1?'':'s')+'.');
  }
  async collision(operation) {
    try{return await operation({});}catch(e){if(e.code!=='EXISTS')throw e;
      return new Promise(resolve=>{
        const canReplace=e.conflicts?.every(c=>c.sourceType==='file'&&c.existingType==='file'&&!c.inBatch&&!c.sameItem);
        this.s.show({kind:'file-conflict',title:'Duplicate names',text:e.message+' Keep both gives copies new names. Replaced files move to Trash.',conflict:e,canReplace,
          applyChoice:async choice=>{try {const value=await operation({collision:choice,expectedTargets:e.targets});resolve(value);}catch(next){if(next.code==='EXISTS'&&choice==='replace')throw Error('A destination changed. Cancel and try the operation again to review the latest files.');throw next;}},onDismiss:()=>resolve(null)});
      });
    }
  }
  async paste(win) {
    const c=this.clipboard;if(!c)return;const dest=this.s.fs.stat(win.data.path);if(!dest)throw Error('Destination folder no longer exists.');const folder=()=>{const e=this.s.fs.findById(dest.id);if(!e)throw Error('Destination folder no longer exists.');return e.path;};const result=await this.collision(opts=>this.s.fs.transfer(c.items,folder(),{...opts,move:c.cut,expectedParentId:dest.id}));
    if(result){if(c.cut&&this.clipboard===c)this.clipboard=null;win.data.selection=result.map(p=>this.s.fs.stat(p).id);win.data.selected=result[0]??null;this.s.changed();}
  }
  async move(win) {const refs=this.selected(win).map(e=>({id:e.id}));if(!refs.length)return;const folder=await this.s.pick({mode:'folder',title:'Move items',folder:win.data.path});if(folder){const id=this.s.fs.stat(folder)?.id;await this.collision(opts=>this.s.fs.transfer(refs,this.s.fs.findById(id)?.path??folder,{...opts,move:true,expectedParentId:id}));}}
  async duplicate(win) {const paths=await this.s.fs.duplicate(this.selected(win).map(e=>({id:e.id})));win.data.selection=paths.map(p=>this.s.fs.stat(p).id);win.data.selected=paths[0];this.s.changed();}
  trash(win) {
    const refs=this.selected(win).filter(e=>!e.system).map(e=>({id:e.id}));if(!refs.length)return;
    if(this.s.fs.isTrash(win.data.path))this.s.confirm('Delete permanently?','These '+refs.length+' item(s) cannot be recovered. File undo history will be cleared.',()=>this.s.fs.deleteMany(refs));
    else return this.s.fs.trash(refs);
  }
  async restore(win) {
    const refs=this.selected(win).map(e=>({id:e.id}));if(!refs.length)return;
    try {return await this.collision(opts=>this.s.fs.restoreTrash(refs,opts));}
    catch(e){if(e.code!=='NO_PARENT')throw e;const folder=await this.s.pick({mode:'folder',title:'Original folder is missing — restore to',folder:'/Home'});if(folder){const id=this.s.fs.stat(folder)?.id;return this.collision(opts=>this.s.fs.restoreTrash(refs,{...opts,folder:this.s.fs.findById(id)?.path??folder,expectedParentId:id}));}}
  }
  empty() {this.s.confirm('Empty Trash?','Permanently delete every item in Trash. This cannot be undone. File undo history will be cleared.',()=>this.s.fs.emptyTrash());}
  info(win) {
    const selected=this.selected(win);if(selected.length>1){const infos=selected.map(e=>this.s.fs.info(e.path));this.s.showHelp('Selection information',selected.length+' items\nTotal contents: '+formatBytes(infos.reduce((n,e)=>n+e.size,0))+'\n\n'+infos.map(e=>this.s.fs.displayPath(e.path)+' — '+formatBytes(e.size)).join('\n'));return;}
    const e=selected[0]??this.s.fs.stat(win.data.path);if(!e)return;const i=this.s.fs.info(e.path??win.data.path);
    this.s.showHelp('File information',i.name+'\n\nKind: '+(i.type==='dir'?'Folder':'Text file')+'\nLocation: '+this.s.fs.displayPath(i.path)+'\nSize: '+formatBytes(i.size)+(i.type==='dir'?'\nContains: '+i.files+' files, '+i.folders+' folders':'')+'\nCreated: '+new Date(i.created).toLocaleString()+'\nModified: '+new Date(i.modified).toLocaleString()+(i.originalPath?'\nOriginal location: '+i.originalPath+'\nDeleted: '+new Date(i.deletedAt).toLocaleString():'')+'\n\nNames are case-sensitive. Files stay in this browser; Export creates a local download.');
  }
  menu(win) {
    const trash=this.s.fs.isTrash(win.data.path), selected=this.selected(win), valid=selected.length>0&&!selected.some(e=>e.system),removable=valid&&!selected.some(e=>this.s.fs.desktopPath===e.path||this.s.fs.desktopPath.startsWith(e.path+'/'));
    return [{label:'Open',disabled:selected.length!==1,action:()=>this.open(win)},
      ...(trash?[{label:'Restore',disabled:!valid,action:()=>this.restore(win)},{label:'Delete permanently…',disabled:!valid,action:()=>this.trash(win)},{label:'Empty Trash…',action:()=>this.empty()}]:[
        {label:'New',children:[{label:'Folder',action:()=>this.create(win,'dir')},{label:'Text file',action:()=>this.create(win,'txt')},{label:'JavaScript file',action:()=>this.create(win,'js')}]},
        {label:'Cut',shortcut:'Ctrl+X',disabled:!valid,action:()=>this.clipboardSet(win,true)},{label:'Copy',shortcut:'Ctrl+C',disabled:!valid,action:()=>this.clipboardSet(win)},
        {label:'Paste',shortcut:'Ctrl+V',disabled:!this.clipboard,action:()=>this.paste(win)},{label:'Duplicate',shortcut:'Ctrl+D',disabled:!valid,action:()=>this.duplicate(win)},
        {label:'Rename',shortcut:'F2',disabled:!valid||selected.length!==1,action:()=>this.rename(win)},{label:'Move to…',disabled:!valid,action:()=>this.move(win)},{label:'Move to Trash',disabled:!removable,action:()=>this.trash(win)}]),
      {separator:true},{label:'Get info',shortcut:'Ctrl+I',action:()=>this.info(win)},
      ...(!trash?[{label:'Import text files…',action:()=>this.s.importFiles(win.data.path)},{label:'Export file',disabled:selected.length!==1||selected[0]?.type!=='file',action:()=>this.s.download(fileName(selected[0].path),this.s.fs.read(selected[0].path))}]:[]),
      {label:'Undo '+(this.s.fs.undoStack.at(-1)?.label??''),disabled:!this.s.fs.canUndo,action:()=>this.s.fs.undo()},{label:'Redo '+(this.s.fs.redoStack.at(-1)?.label??''),disabled:!this.s.fs.canRedo,action:()=>this.s.fs.redo()}];
  }
  key(win,e) {
    const d=win.data,mod=e.metaKey||e.ctrlKey,key=e.key.toLowerCase(),s=this.s;
    const actions=mod?{a:()=>{d.selection=this.list(win).map(e=>e.id);s.changed();},c:()=>this.clipboardSet(win),x:()=>this.clipboardSet(win,true),v:()=>this.paste(win),d:()=>this.duplicate(win),i:()=>this.info(win),z:()=>e.shiftKey?s.fs.redo():s.fs.undo(),y:()=>s.fs.redo()}:{};
    if(actions[key]){e.preventDefault();s.guard(actions[key]);return true;}
    if(e.altKey && ['ArrowLeft','ArrowRight','ArrowUp'].includes(e.key)){e.preventDefault();s.guard(()=>e.key==='ArrowUp'?this.navigate(win,parentPath(d.path)):this.travel(win,e.key==='ArrowLeft'?-1:1));return true;}
    if(e.key==='F2'){e.preventDefault();this.rename(win);return true;}
    if(['Delete','Backspace'].includes(e.key)){e.preventDefault();s.guard(()=>this.trash(win));return true;}
    if(['ArrowUp','ArrowDown','Home','End','PageUp','PageDown'].includes(e.key)) {
      e.preventDefault();const list=this.list(win),old=list.findIndex(i=>i.path===d.selected),step=e.key.startsWith('Page')?(d.page??5):1;
      const i=e.key==='Home'?0:e.key==='End'?list.length-1:clamp(old+(e.key.endsWith('Up')?-step:step),0,list.length-1);
      if(list[i]){this.select(win,list[i],e);d.scroll=clamp(i-(i<d.scroll?0:(d.page??5)-1),0,list.length);}return true;
    }
    if(e.key==='Enter'){e.preventDefault();s.guard(()=>this.open(win));return true;}return false;
  }
}
export function renderFiles(ctx,win,ui,r) {
  const f=ctx.files,d=win.data,fs=ctx.fs;if(fs.stat(d.path)?.type!=='dir')d.path=fs.stat('/Home')?.type==='dir'?'/Home':'/';
  d.history??=[d.path];d.historyIndex??=0;d.location??=d.path;const trash=fs.isTrash(d.path),button=(key,label,x,y,w,fn,opts={})=>ui.button(win.id+'-'+key,label,x,y,w,()=>ctx.guard(fn),opts);
  button('back','<',r.x,r.y,5,()=>f.travel(win,-1),{disabled:d.historyIndex===0,tooltip:'Previous folder. Alt+Left.'});
  button('up','Up',r.x+6,r.y,6,()=>f.navigate(win,parentPath(d.path)),{disabled:d.path==='/',tooltip:'Parent folder. Alt+Up.'});
  if(r.width>=37)button('new',trash?'Restore':'New',r.x+13,r.y,trash?11:7,()=>trash?f.restore(win):ctx.menu(f.menu(win).find(i=>i.label==='New').children),{disabled:trash&&!f.selected(win).length});
  button('actions','Actions',r.x+(r.width>=37?25:13),r.y,Math.min(11,r.width-(r.width>=37?25:13)),()=>ctx.menu(f.menu(win)),{tooltip:'Cut, copy, paste, duplicate, rename, move, information and Trash.'});
  if(r.width>=48)button('trash','Trash',r.x+r.width-10,r.y,10,()=>f.navigate(win,fs.trashPath));
  if(trash)ui.text(r.x,r.y+2,fs.displayPath(d.path),undefined,undefined,r.width);else {const loc=ui.input(win.id+'-location','Folder location',d.location,r.x,r.y+2,r.width,v=>{d.location=v;ctx.changed();});if(loc)loc.submit=()=>f.navigate(win,d.location);}
  const sidebar=r.width>=61?14:0,lx=r.x+sidebar,lw=r.width-sidebar,ly=r.y+5,lh=Math.max(1,r.height-7);
  if(sidebar) [...places(fs),['Trash',fs.trashPath]].forEach(([label,p],i)=>button('place-'+i,label,r.x,ly+i*2,12,()=>f.navigate(win,p),{bare:true,active:d.path===p}));
  const filter=ui.input(win.id+'-filter','Filter files',d.query??'',lx,r.y+4,Math.max(8,lw-15),v=>{d.query=v;d.scroll=0;ctx.changed();});if(filter)filter.submit=()=>ctx.changed();
  if(!d.query && ui.focus!==win.id+'-filter')ui.text(lx+1,r.y+4,'Filter files…',ui.theme.ink,ui.theme.panel,Math.max(1,lw-17));
  button('sort',(d.sort??'name')+(d.descending?' v':' ^'),r.x+r.width-14,r.y+4,14,()=>ctx.menu(['name','modified','size'].map(sort=>({label:sort,checked:sort===(d.sort??'name'),action:()=>{d.descending=d.sort===sort?!d.descending:false;d.sort=sort;ctx.changed();}})).concat([{separator:true},{label:'Show hidden files',checked:!!d.hidden,action:()=>{d.hidden=!d.hidden;ctx.changed();}}])));
  const list=f.list(win),selection=new Set(f.selected(win).map(e=>e.id)); d.page=lh;
  scrollPane(ui,win.id+'-files-scroll','Files',{x:lx,y:ly,width:lw,height:lh},{primary:true,measure:()=>({width:Math.max(lw,...list.map(e=>e.name.length+3)),height:list.length}),get:axis=>axis==='x'?d.scrollX??0:d.scroll??0,set:(axis,v)=>{if(axis==='x')d.scrollX=v;else d.scroll=v;}},(view,offset)=>{
    list.slice(offset.y,offset.y+view.height).forEach((e,i)=>button('file-'+(i+offset.y),(f.clipboard?.cut&&f.clipboard.items.some(i=>i.id===e.id)?'~ ':e.type==='dir'?'+ ':'  ')+e.name,view.x,view.y+i,view.width,()=>f.select(win,e),{bare:true,textOffset:offset.x,active:selection.has(e.id),fileEntry:e,fileWin:win,open:()=>ctx.guard(()=>f.open(win,e)),tooltipAnchor:'button',tooltip:e.type==='dir'?'Double-click to open folder.':'Double-click to open. Shift or Command/Ctrl-click selects multiple.'}));
    if(!list.length)ui.text(view.x,view.y,d.query?'No matching files.':trash?'Trash is empty.':'Empty folder.',undefined,undefined,view.width);
    ui.region(win.id+'-files-background','Files area',view.x,view.y+Math.min(list.length-offset.y,view.height),view.width,Math.max(0,view.height-(list.length-offset.y)),()=>{d.selection=[];d.selected=null;ctx.changed();},{fileWin:win});
  });
  ui.text(r.x,r.y+r.height-1,list.length+' items · '+selection.size+' selected · '+formatBytes(fs.usage.bytes)+' / 8 MiB',undefined,undefined,r.width);
}
