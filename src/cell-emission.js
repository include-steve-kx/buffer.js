// CPU model math. Colors are straight sRGB; emission is premultiplied linear RGB.
export function hexColor(value) {
  const match=/^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.exec(value);
  if(!match)return null;
  const h=match[1].length<5?[...match[1]].map(c=>c+c).join(''):match[1];
  return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255).concat(h.length===8?parseInt(h.slice(6),16)/255:1);
}
export const linearChannel=c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
export function overColor(front,back) {
  const alpha=front[3]+back[3]*(1-front[3]);
  return [...[0,1,2].map(i=>alpha?(front[i]*front[3]+back[i]*back[3]*(1-front[3]))/alpha:0),alpha];
}
export function colorEmission(color,threshold) {
  const rgb=color.slice(0,3).map(linearChannel),y=rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
  const alpha=color[3]*Math.max(0,Math.min(1,(y-threshold)/Math.max(.00001,1-threshold)));
  return [...rgb.map(c=>c*alpha),alpha];
}
export function cellEmission(coverage,foreground,background,threshold) {
  const fg=colorEmission(overColor(foreground,background),threshold),bg=colorEmission(background,threshold);
  return fg.map((v,i)=>v*coverage+bg[i]*(1-coverage));
}
export function coverageTiles(alpha,width,height,extentWidth,sizeX=4,sizeY=8,extentHeight=height) {
  const result=new Float32Array(sizeX*sizeY),tileWidth=extentWidth/sizeX,tileHeight=extentHeight/sizeY;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const a=alpha[x+y*width]/255;if(!a)continue;
    for(let ty=Math.floor(y/tileHeight);ty<=Math.min(sizeY-1,Math.floor((Math.min(y+1,extentHeight)-1e-8)/tileHeight));ty++)for(let tx=Math.floor(x/tileWidth);tx<=Math.min(sizeX-1,Math.floor((Math.min(x+1,extentWidth)-1e-8)/tileWidth));tx++){
      if(tx<0||ty<0)continue;
      const area=Math.max(0,Math.min(x+1,(tx+1)*tileWidth,extentWidth)-Math.max(x,tx*tileWidth))*Math.max(0,Math.min(y+1,(ty+1)*tileHeight,extentHeight)-Math.max(y,ty*tileHeight));
      result[tx+ty*sizeX]+=a*area/(tileWidth*tileHeight);
    }
  }
  return result.map(v=>Math.max(0,Math.min(1,v)));
}
export function cellBlurKernel(sigma) {
  if(!(sigma>0)||!Number.isFinite(sigma)||sigma>40)throw Error('Cell glow spread exceeds the supported sampling range.');
  const radius=Math.max(1,Math.ceil(3*sigma)),weights=Array.from({length:radius+1},(_,i)=>Math.exp(-i*i/(2*sigma*sigma)));
  const sum=weights[0]+2*weights.slice(1).reduce((a,b)=>a+b,0),result=[0,weights[0]/sum];
  for(let i=1;i<=radius;i+=2){const a=weights[i],b=weights[i+1]??0;result.push((i*a+(i+1)*b)/(a+b),(a+b)/sum);}
  if(result.length>128)throw Error('Cell glow kernel is too large.');
  return new Float32Array(result);
}
