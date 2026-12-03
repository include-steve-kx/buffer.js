// Encode premultiplied linear light as straight sRGB + alpha for SVG image input.
export const encodeChannel = value => value <= .0031308 ? value * 12.92 : 1.055 * Math.max(0,value) ** (1/2.4) - .055;
export function emissionBytes(front,back,coverage) {
  const a=back[3]+(front[3]-back[3])*coverage;
  return [0,1,2].map(i=>Math.round(Math.max(0,Math.min(1,a?encodeChannel((back[i]+(front[i]-back[i])*coverage)/a):0))*255)).concat(Math.round(Math.max(0,Math.min(1,a))*255));
}
export function emissionTile(front,back,mask) {
  const bytes=new Uint8ClampedArray(128);
  for(let i=0;i<32;i++)bytes.set(emissionBytes(front,back,mask[i]),i*4);
  return bytes;
}
// One path per color in each changed light-map scanline, with horizontal runs.
export function emissionPaths(bytes,width,y,scaleX=1,scaleY=1) {
  const paths=new Map(),base=y*width*4;
  for(let x=0;x<width;){
    const i=base+x*4,a=bytes[i+3];if(!a){x++;continue;}
    const key=[bytes[i],bytes[i+1],bytes[i+2],a].join(','),start=x++;
    while(x<width){const j=base+x*4;if(bytes[j]!==bytes[i]||bytes[j+1]!==bytes[i+1]||bytes[j+2]!==bytes[i+2]||bytes[j+3]!==a)break;x++;}
    const n=v=>+v.toFixed(4),left=n(start*scaleX),top=n(y*scaleY);
    paths.set(key,(paths.get(key)??'')+`M${left} ${top}h${n((x-start)*scaleX)}v${n(scaleY)}H${left}z`);
  }
  return paths;
}
