export const bloomShader = /* wgsl */`
struct Params { a: vec4f, b: vec4f, c: vec4f, d: vec4f, kernel: array<vec4f, 16> }
@group(0) @binding(0) var image: texture_2d<f32>;
@group(0) @binding(1) var auxiliary: texture_2d<f32>;
@group(0) @binding(2) var linearSampler: sampler;
@group(0) @binding(3) var<uniform> p: Params;
struct Vertex { @builtin(position) position: vec4f, @location(0) uv: vec2f }
@vertex fn vertex(@builtin(vertex_index) index: u32) -> Vertex {
  let xy=array<vec2f,3>(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3))[index];
  var out: Vertex; out.position=vec4f(xy,0,1); out.uv=vec2f(xy.x*.5+.5,.5-xy.y*.5); return out;
}
fn decode(c:vec3f)->vec3f {return select(pow((c+.055)/1.055,vec3f(2.4)),c/12.92,c<=vec3f(.04045));}
fn encode(c:vec3f)->vec3f {let v=max(c,vec3f(0));return select(1.055*pow(v,vec3f(1./2.4))-.055,v*12.92,v<=vec3f(.0031308));}
fn warpedUV(uv:vec2f)->vec2f {
  if(p.a.w<.5){return uv;}
  let lens=textureSampleLevel(auxiliary,linearSampler,uv,0).rg;
  return uv+(lens-vec2f(128./255.))*p.a.z/p.a.xy;
}
fn source(uv:vec2f)->vec4f {
  let q=warpedUV(uv);
  if(any(q<vec2f(0))||any(q>vec2f(1))){return vec4f(0);}
  return textureSampleLevel(image,linearSampler,q,0);
}
fn bright(uv:vec2f)->vec4f {
  let c=source(uv);let rgb=decode(c.rgb);
  let alpha=c.a*clamp((dot(rgb,vec3f(.2126,.7152,.0722))-p.b.x)/max(.00001,1.-p.b.x),0.,1.);
  return vec4f(rgb*alpha,alpha);
}
@fragment fn prefilter(in:Vertex)->@location(0) vec4f {
  let step=p.c.xy;var result=vec4f(0);
  // Stratified, bilinearly filtered source sampling retains fine HTML strokes
  // without moving thresholding after the reduction.
  for(var y=0;y<4;y++){for(var x=0;x<4;x++){
    result+=bright(in.uv+(vec2f(f32(x),f32(y))-vec2f(1.5))*step);
  }}
  return result/16.;
}
@fragment fn gaussian(in:Vertex)->@location(0) vec4f {
  var c=textureSampleLevel(image,linearSampler,in.uv,0)*p.kernel[0].y;
  for(var i=1u;i<u32(p.c.z);i++){
    let offset=p.c.xy*p.kernel[i].x;
    c+=(textureSampleLevel(image,linearSampler,in.uv+offset,0)+textureSampleLevel(image,linearSampler,in.uv-offset,0))*p.kernel[i].y;
  }
  return c;
}
@fragment fn down(in:Vertex)->@location(0) vec4f {
  let s=p.c.xy*p.c.z;
  return (textureSampleLevel(image,linearSampler,in.uv,0)*4.+
    textureSampleLevel(image,linearSampler,in.uv+vec2f(-s.x,-s.y),0)+textureSampleLevel(image,linearSampler,in.uv+vec2f(s.x,-s.y),0)+
    textureSampleLevel(image,linearSampler,in.uv+vec2f(-s.x,s.y),0)+textureSampleLevel(image,linearSampler,in.uv+s,0))/8.;
}
@fragment fn up(in:Vertex)->@location(0) vec4f {
  let s=p.c.xy*p.c.z;
  let corners=(textureSampleLevel(image,linearSampler,in.uv-s,0)+textureSampleLevel(image,linearSampler,in.uv+s,0)+
    textureSampleLevel(image,linearSampler,in.uv+vec2f(s.x,-s.y),0)+textureSampleLevel(image,linearSampler,in.uv+vec2f(-s.x,s.y),0))*2.;
  let axes=textureSampleLevel(image,linearSampler,in.uv+vec2f(2.*s.x,0),0)+textureSampleLevel(image,linearSampler,in.uv-vec2f(2.*s.x,0),0)+
    textureSampleLevel(image,linearSampler,in.uv+vec2f(0,2.*s.y),0)+textureSampleLevel(image,linearSampler,in.uv-vec2f(0,2.*s.y),0);
  let blurred=(corners+axes)/12.;
  if(p.c.w>.5){return mix(textureSampleLevel(auxiliary,linearSampler,in.uv,0),blurred,.65);}
  return blurred;
}
@fragment fn compose(in:Vertex)->@location(0) vec4f {
  // Source capture is straight sRGB; the intermediate glow is premultiplied
  // linear light, matching the reference SVG's alpha-preserving bright pass.
  // The base has already passed through the shared lens transform.
  let base=textureSampleLevel(image,linearSampler,in.uv,0);
  let glow=textureSampleLevel(auxiliary,linearSampler,in.uv,0);
  let glowRgb=encode(glow.rgb/max(glow.a,.000001))*glow.a;
  return clamp(vec4f(base.rgb*base.a+glowRgb*p.b.y,base.a+glow.a*p.b.y),vec4f(0),vec4f(1));
}
@fragment fn warp(in:Vertex)->@location(0) vec4f {return source(in.uv);}
`;
