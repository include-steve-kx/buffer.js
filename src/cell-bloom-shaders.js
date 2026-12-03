export const cellVertex=`#version 300 es
precision highp float;
out vec2 uv;
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}
`;
const common=`#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
out vec4 outputColor;
`;
export const cellSourceShader=common+`
uniform sampler2D foreground;
uniform sampler2D background;
uniform highp usampler2D glyphs;
uniform sampler2D coverage;
uniform sampler2D lens;
uniform vec4 geometry;
uniform vec4 screen;
uniform ivec2 grid;
uniform ivec2 tile;
uniform float lensScale;
uniform vec4 underlay;
void main(){
  vec2 displayUv=vec2(uv.x,1.-uv.y),p=displayUv*screen.xy;
  if(lensScale>0.)p+=(texture(lens,displayUv).rg-vec2(128./255.))*lensScale;
  p-=geometry.zw;
  float row=p.y<screen.z?0.:1.+floor((p.y-screen.z)/geometry.y);
  ivec2 cell=ivec2(int(floor(p.x/geometry.x)),int(row));
  if(p.x<0.||p.y<0.||any(lessThan(cell,ivec2(0)))||any(greaterThanEqual(cell,grid))){outputColor=underlay;return;}
  float localY=row<.5?(p.y-screen.w)/geometry.y:fract((p.y-screen.z)/geometry.y);
  vec2 local=vec2(fract(p.x/geometry.x),localY);
  float a=0.;
  if(localY>=0.&&localY<1.){
    uint id=texelFetch(glyphs,cell,0).r;
    ivec2 slot=ivec2(int(id)%64,int(id)/64)*tile;
    a=texelFetch(coverage,slot+clamp(ivec2(floor(local*vec2(tile))),ivec2(0),tile-1),0).r;
  }
  outputColor=mix(texelFetch(background,cell,0),texelFetch(foreground,cell,0),a);
}
`;
export const cellBlurShader=common+`
uniform sampler2D image;
uniform vec2 stepSize;
uniform vec2 kernel[64];
uniform int count;
void main(){
  vec4 sum=texture(image,uv)*kernel[0].y;
  for(int i=1;i<64;i++){if(i>=count)break;vec2 delta=stepSize*kernel[i].x;sum+=(texture(image,uv+delta)+texture(image,uv-delta))*kernel[i].y;}
  outputColor=sum;
}
`;
export const cellOutputShader=common+`
uniform sampler2D image;
uniform float strength;
vec3 encode(vec3 c){c=max(c,vec3(0));return mix(1.055*pow(c,vec3(1./2.4))-.055,c*12.92,lessThanEqual(c,vec3(.0031308)));}
void main(){vec4 glow=texture(image,uv);float a=glow.a*strength;outputColor=clamp(vec4(encode(glow.rgb/max(glow.a,.000001))*a,a),0.,1.);}
`;
