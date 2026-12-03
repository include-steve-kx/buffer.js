// Runs in the browser against independently captured HTML/WebGL PNGs.
export async function glyphImageMetrics({images,g}) {
  const result=[];
  for(const base64 of images){
    const im=new Image();im.src='data:image/png;base64,'+base64;await im.decode();
    const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);
    result.push([0,1,2].map(i=>{
      const x=Math.floor((g.x+i*g.width)*g.dpr),y=Math.floor(g.y*g.dpr),w=Math.ceil(g.width*g.dpr),h=Math.ceil(g.height*g.dpr),data=ctx.getImageData(x,y,w,h).data;
      let total=0,sx=0,sy=0;
      for(let yy=0;yy<h;yy++)for(let xx=0;xx<w;xx++){const a=data[(xx+yy*w)*4]/255;total+=a;sx+=a*(xx+.5);sy+=a*(yy+.5);}
      return{glyph:'Mg@'[i],energy:total,cx:sx/total,cy:sy/total};
    }));
  }
  return result[0].map((m,i)=>({glyph:m.glyph,energyRatio:result[1][i].energy/m.energy,deltaX:result[1][i].cx-m.cx,deltaY:result[1][i].cy-m.cy}));
}
