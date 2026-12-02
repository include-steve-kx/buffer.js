// One menu model owns layout, hover and picking. Paint regions are snapshots;
// they must never be used to select items from a newer menu generation.
const value = v => typeof v === 'function' ? v() : v;
const inside = (r,x,y) => x>=r.x && y>=r.y && x<r.x+r.width && y<r.y+r.height;
export class GridMenus {
  constructor(onChange=()=>{}, {beforeOpen=()=>{}}={}) { this.stack=[]; this.onChange=onChange; this.beforeOpen=beforeOpen; this.input='pointer'; this.revision=0; }
  get opened() { return this.stack.length>0; }
  changed() { this.revision++; this.onChange(); }
  close() { if (!this.opened) return; this.stack=[]; if(this.ui?.focus?.startsWith('menu-'))this.ui.focus=null; this.changed(); }
  open(items,x,y,depth=0,parent=null,input=this.input) {
    const list=value(items);
    if (!Array.isArray(list)) throw Error('Menu items must be an array.');
    if (!depth) this.beforeOpen();
    this.stack.length=Math.min(depth,this.stack.length);
    this.stack.push({items:list,x,y,anchorX:x,anchorY:y,parent,selected:list.findIndex(i=>!i.separator&&!value(i.disabled)),offset:0});
    if (!depth) this.input=input;
    this.changed();
  }
  layout(ui) {
    this.ui=ui;
    if(ui.buffer.width<4||ui.buffer.height<6){this.close();return;}
    for(let depth=0;depth<this.stack.length;depth++) {
      const m=this.stack[depth],items=m.items;
      const width=Math.max(1,Math.min(ui.buffer.width-2,Math.max(25,...items.map(i=>(i.label?.length??0)+(i.shortcut?.length??0)+8))));
      const pitch=items.length*2+2<ui.buffer.height-4?2:1;
      const count=Math.min(items.length,Math.max(1,Math.floor((ui.buffer.height-5)/pitch))),height=count*pitch+2;
      m.offset=Math.max(0,Math.min(m.offset,Math.max(0,items.length-count)));
      if(m.selected>=0) { if(m.selected<m.offset)m.offset=m.selected; if(m.selected>=m.offset+count)m.offset=m.selected-count+1; }
      let x=m.anchorX,y=m.anchorY;
      if(depth) {
        const p=this.stack[depth-1],index=Number(m.parent?.split(':')[1]);
        x=p.x+p.width-1;if(x+width>ui.buffer.width)x=Math.max(0,p.x-width+1);
        y=p.y+1+(index-p.offset)*p.pitch;
      } else {
        const bar=ui.regions.find(r=>r.menuRoot?.id===m.parent);
        if(bar) { x=bar.x;y=bar.y+bar.height; }
      }
      Object.assign(m,{x:Math.max(0,Math.min(x,ui.buffer.width-width)),y:Math.max(1,Math.min(y,ui.buffer.height-height-2)),width,height,pitch,count});
    }
  }
  hit(x,y,ui=this.ui) {
    if(!ui||!this.opened)return null;
    this.layout(ui);
    for(let depth=this.stack.length-1;depth>=0;depth--) {
      const m=this.stack[depth];
      // The one-cell shadow also blocks clicks into the desktop underneath.
      if(!inside({x:m.x,y:m.y,width:m.width+1,height:m.height+1},x,y))continue;
      const row=Math.floor((y-m.y-1)/m.pitch),index=m.offset+row;
      const item=x>=m.x+1&&x<m.x+m.width-1&&row>=0&&row<m.count?m.items[index]:null;
      if(!item||item.separator)return{id:`menu-surface-${depth}`,block:true,menu:true,menuDepth:depth,menuIndex:-1,menuOwner:m};
      return{id:`menu-${depth}-${index}`,label:item.label,x:m.x+1,y:m.y+1+row*m.pitch,width:m.width-2,height:m.pitch,menu:true,block:true,menuDepth:depth,menuIndex:index,menuOwner:m,disabled:!!value(item.disabled),action:()=>this.activate(depth,index,ui,m)};
    }
    return null;
  }
  hover(point,ui,fromPointer=true) {
    if(fromPointer)this.input='pointer';
    if(!point||!this.opened||this.input!=='pointer')return false;
    const before=this.revision,bar=ui.hit(point.x,point.y)?.menuRoot;
    if(bar) {
      if(this.stack[0]?.parent!==bar.id)bar.open();
      return this.revision!==before;
    }
    const hit=this.hit(point.x,point.y,ui);
    if(!hit)return false;
    this.select(hit.menuDepth,hit.menuIndex,ui,hit.menuOwner);
    return this.revision!==before;
  }
  select(depth,index,ui,owner=this.stack[depth]) {
    const m=this.stack[depth];if(!m||m!==owner)return;
    const item=m.items[index],selected=item&&!item.separator&&!value(item.disabled)?index:-1;
    if(m.selected!==selected){m.selected=selected;this.changed();}
    if(selected>=0&&item.children)this.child(depth,index,ui);
    else if(this.stack.length>depth+1){this.stack.length=depth+1;this.changed();}
  }
  render(ui) {
    // Reconcile stationary input after a popup, resize or layout change. Keyboard
    // navigation owns selection until the next real pointer movement.
    this.hover(ui.pointer,ui,false);this.layout(ui);
    const focused=this.stack.at(-1);
    if(focused)ui.focus=focused.selected>=0?`menu-${this.stack.length-1}-${focused.selected}`:null;
    for(let depth=0;depth<this.stack.length;depth++) {
      const m=this.stack[depth],w=m.width;
      ui.box(m.x,m.y,w,m.height);
      ui.region(`menu-surface-${depth}`,'Menu',m.x,m.y,w+1,m.height+1,null,{block:true,menu:true});
      for(let row=0;row<m.count;row++) {
        const i=row+m.offset,item=m.items[i],y=m.y+1+row*m.pitch;
        if(item.separator){ui.text(m.x+1,y,'─'.repeat(Math.max(0,w-2)));continue;}
        const checked=!!value(item.checked),disabled=!!value(item.disabled),selected=m.selected===i&&!disabled;
        ui.button(`menu-${depth}-${i}`,(checked?'* ':'  ')+item.label,m.x+1,y,w-2,()=>this.activate(depth,i,ui,m),{bare:true,height:m.pitch,active:selected,disabled,menu:true,checked:item.checked===undefined?undefined:checked,tooltip:value(item.tooltip)});
        const fg=disabled?ui.theme.muted:selected?ui.theme.panel:ui.theme.ink,bg=selected?ui.theme.selected:ui.theme.panel;
        if(item.shortcut)ui.text(m.x+w-3-item.shortcut.length,y,item.shortcut,fg,bg);
        if(item.children)ui.text(m.x+w-3,y,'▸',fg,bg);
      }
    }
  }
  child(depth,index,ui) {
    const m=this.stack[depth],item=m?.items[index];
    if(!item?.children||value(item.disabled))return;
    const parent=`${depth}:${index}`;if(this.stack[depth+1]?.parent===parent)return;
    this.open(item.children,m.x,m.y,depth+1,parent);this.layout(ui);
  }
  activate(depth,index,ui,owner=this.stack[depth]) {
    const m=this.stack[depth],item=m?.items[index];
    if(m!==owner||!item||item.separator||value(item.disabled))return;
    if(m.selected!==index){m.selected=index;this.changed();}
    if(item.children)this.child(depth,index,ui);else{this.close();item.action?.();}
  }
  contains(x,y) { return !!this.hit(x,y); }
  scroll(delta,point=null,ui=this.ui) {
    const hit=point?this.hit(point.x,point.y,ui):null;
    if(point&&!hit)return;
    const depth=hit?.menuDepth??this.stack.length-1,m=this.stack[depth];
    if(!m||!delta)return;
    this.stack.length=depth+1;this.input='keyboard';this.move(m,Math.sign(delta));this.changed();
  }
  move(m,d) {
    if(!m.items.length){m.selected=-1;return;}
    for(let n=0;n<m.items.length;n++) {m.selected=(m.selected+d+m.items.length)%m.items.length;if(!m.items[m.selected].separator&&!value(m.items[m.selected].disabled))return;}
    m.selected=-1;
  }
  key(key,ui) {
    if(!this.opened)return false;
    if(!['Escape','ArrowLeft','ArrowRight','Enter',' ','ArrowDown','ArrowUp'].includes(key))return false;
    this.input='keyboard';this.layout(ui);
    const depth=this.stack.length-1,m=this.stack[depth];
    if(key==='Escape')this.close();
    else if(key==='ArrowLeft'){if(depth){this.stack.pop();this.changed();}else this.close();}
    else if(key==='ArrowRight')this.child(depth,m.selected,ui);
    else if(key==='Enter'||key===' ')this.activate(depth,m.selected,ui);
    else {this.move(m,key==='ArrowDown'?1:-1);this.changed();}
    return true;
  }
}
