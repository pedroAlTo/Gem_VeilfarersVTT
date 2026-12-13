// Run with npm run test:stars and Playwright installed. Exercise the real map
// and its idle timer. No manual frame requests or updates to shader uniforms.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'vite';
const { chromium }=createRequire(import.meta.url)('playwright');

const server=await createServer({server:{host:'127.0.0.1',port:5187,watch:null,hmr:false}});
let browser;
try {
  await server.listen();
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:500,height:500}});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
  await page.route('**/star-check.html',r=>r.fulfill({contentType:'text/html',body:
    '<link rel="icon" href="data:,"><style>body{margin:0;background:#0e1020}#map{width:500px;height:500px}canvas{width:100%;height:100%}</style><main id="map"></main>'}));
  await page.goto(server.resolvedUrls.local[0]+'star-check.html');
  await page.evaluate(async()=>{
   const {createMap3D}=await import('/src/naval/map3d.js');
   const {createEncounter,createPropContact}=await import('/src/naval/encounter.js');
   const n=createEncounter([], 'test'), ship={...n.contacts[0].privateShip,name:'Ship'};
   const map=createMap3D(document.querySelector('#map'),()=>{},()=>{throw Error('WebGL lost')},()=>{});
   window.focusStar=look=>{
      window.previous=null;
     const star=createPropContact([],'star',{band:'Long',look,bearing:.3,size:.81});
     n.contacts=[star];
     map.update({n,ship,selected:star.id,target:star.id,labels:false,movable:[]});
     map.camera('detail');
   };
   window.map=map;
  });

  // Read the two zones separately. A changing disc cannot mask a frozen loop.
  const snapshot=async()=>page.evaluate(async png=>{
    const image=new Image();
    image.src='data:image/png;base64,'+png;
    await image.decode();
    const ctx=new OffscreenCanvas(500,500).getContext('2d');
    ctx.drawImage(image,0,0);
    const pixels=ctx.getImageData(0,0,500,500).data;
    const before=window.previous;
    window.previous=pixels;
    if(!before)return;
    let disc=0,arcs=0;
    for(let i=0;i<500*500;i++){
      const p=4*i;
      if(Math.max(...[0,1,2].map(j=>Math.abs(pixels[p+j]-before[p+j])))<=12)continue;
      // At this zoom the radius is 177 px. Exclude the silhouette and halo rim.
      const r=Math.hypot(i%500-250,Math.floor(i/500)-250);
      if(r<155)disc++;
      if(r>185&&r<240)arcs++;
    }
    return {disc,arcs};
  },(await page.screenshot()).toString('base64'));

  for(const mode of ['no-preference','reduce']){
    await page.emulateMedia({reducedMotion:mode});
    for(const look of ['white','yellow','blue','red']){
      await page.evaluate(id=>window.focusStar(id),look);
      await page.waitForTimeout(600);
      await snapshot();
      await page.waitForTimeout(1200);
      const {disc,arcs}=await snapshot();
      assert.deepEqual(errors,[]);
      console.log(mode,look,{disc,arcs});
      assert.ok(disc>1000,'Static stellar surface');
      assert.ok(arcs>100,'Static prominences');
    }
  }
  await page.evaluate(()=>window.map.dispose());
} finally {
  await browser?.close();
  await server.close();
}
