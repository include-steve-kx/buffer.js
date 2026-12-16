export const fullVertex = `#version 300 es
precision highp float;
out vec2 vUv;
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vUv=p;gl_Position=vec4(p*2.-1.,0,1);}`;

export const cellVertex = `#version 300 es
precision highp float; precision highp int;
uniform highp usampler2D uCells;
uniform sampler2D uMeta;
uniform int uColumns;
uniform int uSnapTextY;
uniform vec2 uCssSize,uGap;
uniform vec4 uLayout;
uniform float uDpr,uBaseline,uAtlasSize;
out vec2 vTex; flat out vec4 vColor; flat out float vPage; flat out int vKind;
vec4 unpackColor(uint c){return vec4(float(c&255u),float((c>>8)&255u),float((c>>16)&255u),float(c>>24))/255.;}
void main(){
 const vec2 q[6]=vec2[6](vec2(0,0),vec2(1,0),vec2(0,1),vec2(0,1),vec2(1,0),vec2(1,1));
 vec2 corner=q[gl_VertexID]; int i=gl_InstanceID/2,x=i%uColumns,y=i/uColumns;
 uvec4 data=texelFetch(uCells,ivec2(x,y),0);
 vec2 base=uGap+vec2(float(x)*uLayout.x,y==0?0.:float(y)*uLayout.y+2.*uLayout.z);
 vec2 pos; vPage=0.;vTex=vec2(0);
 if((gl_InstanceID&1)==0){
  pos=base+corner*vec2(float(data.w)*uLayout.x,y==0?uLayout.w:uLayout.y);
  vColor=unpackColor(data.z);vKind=0;
 }else{
  vec4 box=texelFetch(uMeta,ivec2(0,int(data.x)),0),at=texelFetch(uMeta,ivec2(1,int(data.x)),0);
  vec2 glyphBase=base+vec2(0.,uBaseline+(y==0?uLayout.z:0.));
  // Match the browser's vertical text-origin snapping without snapping cells.
  if(uSnapTextY==1)glyphBase.y=floor(glyphBase.y+.5);
  pos=glyphBase+(box.xy+corner*box.zw)/uDpr;
  vTex=(at.xy+corner*box.zw)/uAtlasSize;vPage=at.z;vKind=at.w>0.?2:1;vColor=unpackColor(data.y);
 }
 gl_Position=vec4(pos/uCssSize*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
}`;

export const cellFragment = `#version 300 es
precision highp float;
uniform highp sampler2DArray uAtlas,uColorAtlas;
in vec2 vTex; flat in vec4 vColor; flat in float vPage; flat in int vKind;
out vec4 outColor;
void main(){
 if(vKind==0){outColor=vec4(vColor.rgb*vColor.a,vColor.a);return;}
 if(vKind==2){outColor=texture(uColorAtlas,vec3(vTex,vPage))*vColor.a;return;}
 float a=texture(uAtlas,vec3(vTex,vPage)).r*vColor.a;outColor=vec4(vColor.rgb*a,a);
}`;

const common = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 outColor;
vec3 linearize(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));}
vec3 encode(vec3 c){c=max(c,vec3(0));return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(vec3(.0031308),c));}
`;
export const warpFragment = common + `
uniform sampler2D uSource,uLens;uniform vec2 uCssSize;uniform float uScale;
void main(){vec2 d=(texture(uLens,vec2(vUv.x,1.-vUv.y)).rg*255.-128.)*uScale/255.;outColor=texture(uSource,vUv+d/uCssSize*vec2(1,-1));}`;

export const brightFragment = common + `
uniform sampler2D uSource;uniform vec2 uResolution;uniform float uThreshold;uniform int uSoft,uDownsample;
vec4 emit(vec2 uv){vec4 c=texture(uSource,uv);vec3 rgb=linearize(c.a>0.?c.rgb/c.a:vec3(0));
float m=uSoft==1?1.:clamp((dot(rgb,vec3(.2126,.7152,.0722))-uThreshold)/max(.00001,1.-uThreshold),0.,1.);
return vec4(rgb*c.a*m,c.a*m);}
void main(){if(uDownsample==0){outColor=emit(vUv);return;}vec2 d=.5/uResolution;
outColor=(emit(vUv+vec2(-d.x,-d.y))+emit(vUv+vec2(d.x,-d.y))+emit(vUv+vec2(-d.x,d.y))+emit(vUv+d))*.25;}`;

export const blurFragment = common + `
uniform sampler2D uSource;uniform vec2 uDirection;uniform float uWeights[25],uOffsets[25];uniform int uCount;
vec4 sampleAt(vec2 uv){if(any(lessThan(uv,vec2(0)))||any(greaterThan(uv,vec2(1))))return vec4(0);return texture(uSource,uv);}
void main(){vec4 c=sampleAt(vUv)*uWeights[0];for(int i=1;i<25;i++){if(i>=uCount)break;vec2 d=uDirection*uOffsets[i];c+=(sampleAt(vUv+d)+sampleAt(vUv-d))*uWeights[i];}outColor=c;}`;

export const outputFragment = common + `
uniform sampler2D uSource,uGlow;uniform float uBloom,uLed,uLedPitch,uScan,uScanPitch,uVignette;
uniform vec2 uResolution;
float bulb(vec2 p,float x){float d=length((p-vec2(x,.5))/vec2(.13,.4));return clamp((.95-d)/.30,0.,1.);}
void main(){vec4 base=texture(uSource,vUv),g=uBloom>0.?texture(uGlow,vUv):vec4(0);vec3 glow=g.a>0.?encode(g.rgb/g.a)*g.a:vec3(0);
vec3 c=clamp(base.rgb+glow*uBloom,0.,1.);vec2 px=vec2(gl_FragCoord.x,uResolution.y-gl_FragCoord.y),p=fract(px/uLedPitch);
c*=mix(vec3(1),vec3(bulb(p,1./6.),bulb(p,.5),bulb(p,5./6.)),uLed);
c*=1.-uScan*step(.7,fract(px.y/uScanPitch));
float d=length((vUv-.5)*sqrt(2.));c*=1.-uVignette*clamp((d-.4)/.6,0.,1.);
outColor=vec4(c,1.);}`;
