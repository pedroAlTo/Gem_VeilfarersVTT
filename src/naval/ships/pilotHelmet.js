import * as T from 'three';

// One skin. The UV seam is behind the headrest. Flare the brow, draw in
// the jaw and carry the chin forward below the visor.
export function pilotHelmet() {
  const shape = new T.SphereGeometry(1,24,14);
  const p = shape.attributes.position;
  for (let i=0; i<p.count; i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    const jaw=T.MathUtils.smoothstep(-y,.1,.86);
    const brow=Math.max(0,x)*Math.exp(-((y-.4)**2)*22);
    p.setXYZ(i, .365+.065*x+.011*jaw+.004*brow,
      .218+.063*y-.004*x, .057*z*(1-.23*jaw+.055*brow));
  }
  shape.computeVertexNormals();
  shape.setAttribute('decalUV',shape.attributes.uv);
  return shape;
}

// RGB stores paint and smoked amber glass. Alpha is roughness, not opacity.
export function helmetTexture() {
  const w=512, h=256, pixels=new Uint8Array(w*h*4);
  const ceramic=[216,222,230,132], trim=[35,43,59,164], red=[209,36,43,126];
  function sample(x,y){
    const a=Math.abs((x+.5)/w-.5)*Math.PI*2;
    const elevation=((y+.5)/h-.5)*Math.PI;
    const stripe=Math.min(a,Math.PI-a)*Math.cos(elevation);
    const ear=Math.hypot(a-1.6,elevation+.086);
    const upper=.53-.13*a*a;
    const lower=-.46+.15*a*a+.14*Math.max(0,1-a*3);
    const edge=Math.min(upper-elevation,elevation-lower,1.34-a);
    let color=ceramic;
    if (stripe<.115 || Math.abs(stripe-.177)<.021) color=red;
    if (elevation<-.82 || Math.abs(elevation+.71)<.032 || Math.abs(a-1.87)<.035) color=trim;
    if (Math.abs(elevation-.73+.15*a)<.018 && a>.49 && a<1.53) color=trim;
    if (a>.81 && a<1.21 && elevation>.6 && elevation<.76 && (x%11)<5) color=trim;
    if (ear<.255) color=ear<.096 ? red : ear<.18 ? ceramic : trim;
    if (edge>-.075) color=trim;
    if (edge>0) {
      const t=(elevation-lower)/(upper-lower);
      const gold=.22+.47*t+.28*Math.exp(-((t-.68)**2)*80);
      color=[29+222*gold,18+151*gold,17+54*gold,42];
      if(edge<.017) color=[255,196,107,76];
    }
    if (elevation<-.48 && elevation>-.66 && a<.29 && (x%5)<3) color=trim;
    return color;
  }
  // Integrate the narrow trim across the texel instead of rounding its edge.
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const a=sample(x-.25,y-.25), b=sample(x+.25,y-.25);
    const c=sample(x-.25,y+.25), d=sample(x+.25,y+.25);
    for(let i=0;i<4;i++) pixels[4*(x+y*w)+i]=(a[i]+b[i]+c[i]+d[i])*.25;
  }
  const map=new T.DataTexture(pixels,w,h);
  map.name='Pilot · helmet';
  map.colorSpace=T.SRGBColorSpace;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}
