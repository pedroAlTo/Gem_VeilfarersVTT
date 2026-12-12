// Bake fine wear into the existing maps once per hull family. Pigment alpha
// stores exposed metal so a chip also cuts through saturated livery colours.
export function scratchPanels(pigment, surface, size, salvage) {
  let seed=salvage ? 1381 : 6037;
  const next=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let group=0;group<(salvage?104:54);group++){
    const x=next()*size, y=next()*size;
    const length=5+next()**2*(salvage?61:38);
    const slope=(next()-.5)*.8, count=1+Math.floor(next()**2*5);
    for(let line=0;line<count;line++){
      const offset=next()*8, tilt=slope+next()*.09;
      const span=Math.ceil(length*(.46+.54*next()));
      for(let j=0;j<span;j++){
        const py=y+offset+j*tilt;
        const pressure=Math.sin(Math.PI*j/span)*(.36+.64*next());
        const px=(Math.floor(x)+j)%size;
        for(let k=0;k<2;k++){
          const row=Math.floor(py)+k;
          const i=4*(px+size*((row+size)%size));
          if(surface[i]<100)continue;
          const strength=pressure*(1-Math.abs(row-py));
          pigment[i+3]=Math.max(pigment[i+3],strength*214);
          surface[i]-=strength*26;
          surface[i+1]=Math.min(surface[i+1],212-123*strength);
          surface[i+2]=Math.max(surface[i+2],205+50*strength);
        }
      }
    }
  }
}
