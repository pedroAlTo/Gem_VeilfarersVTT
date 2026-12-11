import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { PerspectiveCamera } from 'three';
import { flightHandles } from '../src/naval/flightHandles.js';
import { angleDelta } from '../src/naval/pose.js';

test('el giro conserva el centro y responde igual desde cualquier punto del botón', t => {
  const dom=new JSDOM('<canvas></canvas>');
  const previous=globalThis.document;
  globalThis.document=dom.window.document;
  t.after(()=>{
    dom.window.close();
    if(previous===undefined) delete globalThis.document;
    else globalThis.document=previous;
  });
  const canvas=document.querySelector('canvas');
  Object.defineProperties(canvas,{clientWidth:{value:800},clientHeight:{value:600}});
  canvas.getBoundingClientRect=()=>({left:20,top:40,width:800,height:600});
  const camera=new PerspectiveCamera(50,4/3,.1,100);
  const controls=flightHandles(document.body,canvas,()=>camera,false);
  const cap=document.querySelector('[data-flight=yaw]');
  const pose={x:0,y:0,z:0,yaw:3};
  for(const height of [3,20]) {
    camera.position.set(0,height,8);
    camera.lookAt(0,0,0);
    camera.updateMatrixWorld();
    const x=60,y=height===3?25:60;
    cap.getBoundingClientRect=()=>({left:420+x-13,top:340+y-13,width:26,height:26});
    const baseline=new Map();
    for(const offset of [0,-10,10]) {
      const cursor=(dx,dy)=>({clientX:420+dx,clientY:340+dy+offset});
      for(const [dx,dy,turn] of [[2*x,2*y,0],[-y,x,-Math.PI/2],[y,-x,Math.PI/2]]) {
        const drag=controls.start(cursor(x,y),pose,'yaw');
        assert.equal(controls.move(cursor(x+1,y),drag),undefined);
        const result=controls.move(cursor(dx,dy),drag);
        if(offset===0) baseline.set(turn,result.yaw);
        assert.ok(Math.abs(angleDelta(result.yaw,baseline.get(turn)))<1e-8);
        const delta=angleDelta(pose.yaw,result.yaw);
        assert.ok(turn===0 ? Math.abs(delta)<1e-8 : Math.sign(delta)===Math.sign(turn));
        assert.deepEqual({...result,yaw:pose.yaw},pose);
      }
    }
  }
});
