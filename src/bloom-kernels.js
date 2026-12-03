// Pixel-space kernels. No character-grid data or font rasterization is used.
export function gaussianKernel(sigma) {
  if (!(sigma > 0) || !Number.isFinite(sigma) || sigma > 8) throw Error('Invalid Bloom deviation.');
  const radius = Math.max(1, Math.ceil(sigma * 3)), values = Array.from({ length: radius + 1 }, (_, i) => Math.exp(-i * i / (2 * sigma * sigma)));
  const sum = values[0] + 2 * values.slice(1).reduce((a,b) => a+b,0);
  const samples = [{ offset: 0, weight: values[0] / sum }];
  for (let i=1;i<=radius;i+=2) {
    const a=values[i], b=values[i+1] ?? 0, weight=a+b;
    samples.push({ offset: (i*a+(i+1)*b)/weight, weight: weight/sum });
  }
  return samples;
}
export function bloomPyramid(width,height,radius,scale) {
  const levels=Math.max(1,Math.min(4,Math.floor(Math.log2(Math.max(2,radius*scale))))), sizes=[];
  for (let i=0;i<=levels;i++) sizes.push({width:Math.max(1,Math.ceil(width*scale/2**i)),height:Math.max(1,Math.ceil(height*scale/2**i))});
  // Approximate the physical Gaussian spread with the second moment of the
  // 5-tap down / 8-tap up filters; bilinear interpolation adds a small spread.
  const offset=Math.max(.15,radius*scale/Math.sqrt((35/18)*(4**levels-1)));
  return {sizes,offset};
}
