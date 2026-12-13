import * as T from 'three';
import { alloy, lamp } from './materials.js';

const graphite = alloy(0x222735);
const titanium = alloy(0x849298);

// The exit plane is at x. The mounting collar extends forward and the exhaust trails aft.
export function driveBell(b, at, radius, length, trim, glow, hot) {
  const [x,y,z] = at;
  // Keep the full silhouette on the rim. The recessed rings sit behind
  // the radial vanes and need fewer segments than the outer lip.
  const ring = (finish, profile, sides=22) => b.turned(finish,at,profile.map(([u,r])=>[u*length,r*radius]),sides);
  ring(graphite, [[.32,.47],[.10,.68],[0,.91],[.04,1],[.34,1.04],[.56,.85],[.87,.80],[1,.65]]);
  ring(trim, [[.016,.89],[.016,.99],[.06,1.035],[.13,1.035],[.16,.99]]);
  b.traceNozzle(at,radius);
  ring(titanium, [[.38,.96],[.42,1.02],[.48,1.02],[.5,.93]]);
  ring(lamp(glow), [[.22,.49],[.16,.61],[.16,.73],[.20,.72]],16);
  ring(lamp(hot), [[.245,0],[.245,.32],[.20,.42]],16);
  // The throat sits behind a ring of stepped heat shields. Break the hot
  // annulus with dark radial vanes to retain detail in the rear view.
  ring(graphite, [[.16,.46],[.13,.5],[.13,.55],[.17,.57]],16);
  ring(trim, [[.085,.76],[.056,.81],[.062,.85],[.09,.86]],16);
  for (let j=0; j<20; j++) {
    const a = j*Math.PI/10;
    const atAngle = (u,r,angle) => [x+u*length,y+radius*r*Math.cos(angle),z+radius*r*Math.sin(angle)];
    b.plate(j%2 ? titanium : graphite, [
      atAngle(.152,.59,a),atAngle(.058,.81,a+.035),
      atAngle(.058,.81,a+.105),atAngle(.152,.59,a+.032),
    ],[-1,0,0]);
  }
  for (let j=0; j<10; j++) {
    const a = j*Math.PI/5, dy = Math.sin(a), dz = Math.cos(a);
    b.strut(titanium,[x+.075*length,y+dy*radius*.99,z+dz*radius*.99],
      [x+.29*length,y+dy*radius*1.05,z+dz*radius*1.05],radius*.043,5);
  }
  b.exhaust([x+.13*length,y,z],radius*.84,radius*3.4,new T.Color(glow));
}
