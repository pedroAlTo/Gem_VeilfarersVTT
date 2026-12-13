import { beginArm } from './tentacles.js';
import * as T from 'three';
import { alloy, glass, lamp, paint } from './materials.js';
import { sweep, vein } from './sculpt.js';

const tau=Math.PI*2;
const polar=(a,x,r)=>[x,r*Math.sin(a),r*Math.cos(a)];
const axis=new T.Vector3(0,0,1);
const socket=alloy(0x291733), lens=glass(0xffffff);

// Parallel transport keeps a tentacle's ventral surface continuous as the
// tip curls back. Radius and flattening follow the same knots as the spine.
function limb(b, material, points, steps, sides, flat=1) {
  const spline=ps=>new T.CatmullRomCurve3(ps,false,'catmullrom',.42);
  const path=spline(points.map(([x,y,z])=>new T.Vector3(x,y,z)));
  const widths=spline(points.map(p=>new T.Vector3(p[3],0,0)));
  const p=new T.Vector3(), tangent=new T.Vector3(), inward=new T.Vector3();
  const across=new T.Vector3(), prev=new T.Vector3(), rotation=new T.Quaternion();
  const pos=[], index=[], rings=[];
  for(let i=0;i<=steps;i++){
    const u=i/steps, r=Math.max(.0005,widths.getPoint(u).x);
    path.getPoint(u,p);
    path.getTangent(u,tangent);
    if(i===0){
      inward.set(0,-p.y,-p.z);
      if(Math.abs(inward.clone().normalize().dot(tangent))>.99)inward.set(1,0,0);
    }else inward.applyQuaternion(rotation.setFromUnitVectors(prev,tangent));
    across.crossVectors(tangent,inward).normalize();
    inward.crossVectors(across,tangent).normalize();
    prev.copy(tangent);
    rings.push({p:p.clone(),inward:inward.clone(),across:across.clone(),r});
    for(let j=0;j<sides;j++){
      const a=j*tau/sides;
      const v=p.clone().addScaledVector(inward,r*flat*Math.cos(a)).addScaledVector(across,r*Math.sin(a));
      pos.push(v.x,v.y,v.z);
      const k=i*sides+j,n=i*sides+(j+1)%sides;
      if(i)index.push(k-sides,n-sides,k,n-sides,n,k);
    }
  }
  const last=steps*sides;
  for(let i=1;i<sides-1;i++)index.push(0,i+1,i,last,last+i,last+i+1);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setIndex(index);
  g.computeVertexNormals();
  b.add(material,g);
  return rings;
}

// All eyes share one glass pass. Project their irises in local eye space
// before turning the lenses outwards, including the small secondary eyes.
function eye(b,a,x,r,w,tilt,far){
  const q=new T.Quaternion().setFromEuler(new T.Euler(-a,tilt,0));
  const c=new T.Vector3(...polar(a,x,r));
  const size=far?8:w>.12?18:12;
  const g=new T.SphereGeometry(1,size,size/2);
  const uv=[], p=g.attributes.position;
  for(let i=0;i<p.count;i++)uv.push(.5+.5*p.getX(i),.5+.5*p.getY(i));
  b.add(socket,new T.SphereGeometry(1,size,far?4:6).scale(w*1.35,w*1.05,w*.62).applyQuaternion(q).translate(...c));
  if(!far && w>.10){
    // Raised lids hug the lens and meet at the two corners.
    for(const side of [-1,1]){
      const arc=Array.from({length:9},(_,j)=>{
        const u=j*Math.PI/8, h=Math.sin(u);
        return new T.Vector3(1.13*w*Math.cos(u),side*.655*w*h,w*(.28+.34*h))
          .applyQuaternion(q).add(c).toArray();
      });
      const rim=new T.CatmullRomCurve3(arc.map(v=>new T.Vector3(...v)));
      b.add(alloy(0x513045),new T.TubeGeometry(rim,10,w*.128,5,false));
    }
  }
  c.addScaledVector(axis.clone().applyQuaternion(q),w*.18);
  b.add(lens,g.scale(w*1.12,w*.86,w*.71).applyQuaternion(q).translate(...c));
  b.layers.get('glass').uv.push(...uv);
}

export function voidKraken(b,arms,far){
  const hide=paint(0x62387d), shield=alloy(0x74579b), edge=alloy(0xba82b8);
  const light=lamp(0x65ecee), pearl=lamp(0xf0afff);
  sweep(b,hide,[[-1.95,0,0,.002],[-1.44,0,0,.41],[-.98,0,0,.555],[-.61,0,0,.49],
    [-.24,0,0,.615],[.06,0,0,.55],[.33,0,0,.32],[.41,0,0,.004]],far?16:40,far?16:32);
  for(let i=0;i<8;i++){
    const a=tau*(i+.5)/8, sign=i%2?1:-1;
    const at=(x,r,w,phase=0)=>[...polar(a+phase,x,r),w];
    // Fluted mantle and separate swept fins, tapering towards the tail.
    limb(b,shield,[at(-1.91,.04,.004),at(-1.47,.36,.15),at(-1,.531,.214),at(-.68,.51,.118),at(-.46,.59,.002)],far?8:16,far?6:10,.5);
    limb(b,edge,[at(-1.8,.34,.001),at(-1.44,.52,.057),at(-1.06,.57,.093),at(-.81,.51,.015)],far?6:12,far?5:8,.50);
    if(!far)vein(b,light,[polar(a,-1.62,.31),polar(a,-1.39,.47),polar(a,-1.01,.636),polar(a,-.75,.59)],.009);
    // Stagger the curling tips rather than repeating one rotational outline.
    const end=2.05+.28*Math.sin(i*3.7);
    const finishArm=beginArm(b);
    const arm=limb(b,hide,[at(-.3,.397,.203),at(.16,.51,.219),at(.63,.75,.174,.11),
      at(1.09,.92+.16*sign,.122,.28),at(1.52,1.02+.23*sign,.091,.36),
      at(end,1.33+.18*sign,.058,.24),at(end+.12,1.58+.18*sign,.033,.06),
      at(end-.14,1.66+.16*sign,.013,-.03),at(end-.20,1.52+.16*sign,.001,-.07)],far?20:44,far?6:10,.87);
    for(let k=8;!far && k<36;k+=2){
      const {p,inward,across,r}=arm[k], u=p.clone().addScaledVector(inward,.85*r);
      u.addScaledVector(across,k%4?.16*r:-.16*r);
      const q=new T.Quaternion().setFromUnitVectors(axis,inward);
      b.add(edge,new T.TorusGeometry(r*.30,r*.098,4,8).applyQuaternion(q).translate(...u));
      b.add(pearl,new T.CircleGeometry(r*.16,8).applyQuaternion(q).translate(...u));
    }
    const ridge=arm.slice(far?2:5,far?16:34).filter((_,j)=>!(j%2)).map(({p,inward,r})=>p.clone().addScaledVector(inward,-.861*r).toArray());
    vein(b,light,ridge,.006);
    arms.push(finishArm(arm,a,i,true));
    limb(b,edge,[at(.14,.28,.112),at(.41,.34,.072),at(.61,.20,.034,.1),at(.63,.09,.001,.21)],far?5:10,far?5:8);
    eye(b,a+Math.PI/8,-.25,.573,i%2?.089:.153,.22,far);
  }
}

// A throat with real depth. The colours fall to black down the funnel and
// narrow spiral streaks brighten towards the rim. It rotates with the animal.
function maw(b,far){
  const rings=[[.19,0,0],[.22,.21,0],[.4,.31,.008],[.56,.36,.12],
    [.65,.398,1],[.68,.425,.68],[.69,.46,.12],[.65,.53,.025],[.55,.59,0]];
  const n=far?36:96,pos=[],indices=[],colors=[];
  for(const [j,[x,r,heat]] of rings.entries())for(let i=0;i<n;i++){
    const a=tau*i/n, streak=.65+.23*Math.sin(13*a+j)+.12*Math.cos(21*a+j*2);
    const f=heat*streak*(.78+.22*Math.sin(29*a+1.23*j));
    pos.push(...polar(a,x+.014*streak,r*(1+.024*Math.cos(7*a+j*.36))));
    colors.push(.002+f*1.8,.001+f*f*1.18,.006+.26*f*f*f);
    const k=j*n+i,l=j*n+(i+1)%n;
    if(j)indices.push(k-n,l-n,k,l-n,l,k);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setIndex(indices);g.computeVertexNormals();
  const start=b.layers.get('lamp')?.color.length??0;
  b.add(lamp(0),g);
  const layer=b.layers.get('lamp').color;
  colors.forEach((v,i)=>{layer[start+i]=v;});
}

export function starEater(b,arms,far){
  const hide=paint(0x552139), obsidian=alloy(0x56243b), copper=alloy(0xc26c48);
  const flame=lamp(0xff9f40);
  sweep(b,hide,[[-1.81,0,0,.003],[-1.3,0,0,.369],[-.71,0,0,.593],[-.15,0,0,.792],
    [.26,0,0,.746],[.55,0,0,.592],[.61,0,0,.483],[.26,0,0,.36],[.14,0,0,.002]],far?20:42,far?16:42);
  maw(b,far);
  for(let i=0;i<14;i++){
    const a=i*tau/14, long=i%2===0;
    const at=(x,r,w,phase=0)=>[...polar(a+phase,x,r),w];
    const end=-2.19-.24*Math.cos(3.1*i);
    // A pinwheel of broad keeled vanes interleaved with whiplike streamers.
    const finishArm=beginArm(b);
    const blade=limb(b,long?obsidian:hide,[at(-.12,.64,.14),at(-.57,.766,.18,.07),
      at(-1.12,long?1.06:.84,long?.17:.104,.27),at(-1.57,long?1.20:.92,.082,.55),
      at(end,1+.21*Math.sin(i*4),.037,.89),at(end-.12,.66,.012,1.13),at(end+.03,.52,.001,1.25)],far?12:30,far?6:9,long?.48:.93);
    const seam=blade.slice(far?1:3,far?10:22).filter((_,j)=>j%2===0).map(({p,r,inward})=>
      p.clone().addScaledVector(inward,-r*(long?.48:.93)).toArray());
    vein(b,flame,seam,.009);
    arms.push(finishArm(blade,a,i,false));
    limb(b,copper,[at(.1,.67,.092),at(.48,.667,.126,.055),at(.77,.701,.083,.15),
      at(1.024,.57,.044,.23),at(1.17,.397,.001,.35)],far?6:14,far?5:8,.65);
    limb(b,obsidian,[at(.49,.57,.07),at(.71,.526,.054),at(.84,.403,.023,.09),at(.82,.30,.001,.21)],far?4:9,far?4:7);
    eye(b,a+.21,.295,.701,long?.104:.078,.55,far);
    eye(b,a,-.11,.78,long?.153:.108,.12,far);
    if(!long && !far)eye(b,a-.08,-.43,.699,.084,-.24,far);
  }
}
