import * as T from 'three';

// Smooth closed cross-sections along X. Each knot gives x, y, z, breadth and height
// radii. Independent radii let a rib widen into a leaf or pinch into a fine tip.
export function sweep(b, finish, knots, steps=20, sides=12) {
  const curve = values => new T.CatmullRomCurve3(values, false, 'catmullrom', .45);
  const path=curve(knots.map(([x,y,z])=>new T.Vector3(x,y,z)));
  const radii=curve(knots.map(([, , ,w,h])=>new T.Vector3(w,h??w,0)));
  const positions=[], faces=[];
  for(let i=0;i<=steps;i++){
    const p=path.getPoint(i/steps), r=radii.getPoint(i/steps);
    for(let j=0;j<sides;j++){
      const a=2*Math.PI*j/sides;
      positions.push(p.x,p.y+Math.max(.0003,r.y)*Math.cos(a),p.z+Math.max(.0003,r.x)*Math.sin(a));
      const k=i*sides+j, n=i*sides+(j+1)%sides;
      if(i) faces.push(k-sides,n-sides,k,n-sides,n,k);
    }
  }
  const end=steps*sides;
  for(let i=1;i<sides-1;i++) faces.push(0,i+1,i,end,end+i,end+i+1);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setIndex(faces);
  g.computeVertexNormals();
  b.add(finish,g);
}

export function bead(b,finish,at,x,y=x,z=x){
  b.add(finish,new T.SphereGeometry(1,18,12).scale(x,y,z).translate(...at));
}

export function vein(b,finish,points,r=.006){
  const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  b.add(finish,new T.TubeGeometry(curve,points.length*3,r,5,false));
}
