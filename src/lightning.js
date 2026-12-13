// Shared by the 2D canvas and the 3D wrecks. Coordinates are in the canvas's
// original pixel units. A seeded generator can keep the geometry stable across clients.
export function lightningPaths(x, y, targetX, targetY, random = Math.random) {
  // Optimized depth: 4 iterations = 16 crisp segments instead of 64
  const mainPoints = fractalArc(x, y, targetX, targetY, 4, 55, random);

  const branches = [];
  const numBranches = 1 + Math.floor(random() * 2);
  for (let b = 0; b < numBranches; b++) {
    const idx = Math.floor(random() * (mainPoints.length - 2)) + 1;
    const origin = mainPoints[idx];
    const angle = Math.atan2(targetY - y, targetX - x) + (random() - 0.5) * 1.4;
    const length = 50 + random() * 80;
    const bx = origin.x + Math.cos(angle) * length;
    const by = origin.y + Math.sin(angle) * length;
    branches.push(fractalArc(origin.x, origin.y, bx, by, 3, 28, random));
  }

  return { mainPoints, branches };
}

function fractalArc(x1, y1, x2, y2, depth, displacement, random) {
  let pts = [{ x: x1, y: y1 }, { x: x2, y: y2 }];

  for (let d = 0; d < depth; d++) {
    const newPts = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy);
      const nx = -dy / (len || 1);
      const ny = dx / (len || 1);

      const currentDisp = (random() - 0.5) * displacement * Math.pow(0.65, d);
      const displacedPoint = {
        x: midX + nx * currentDisp,
        y: midY + ny * currentDisp
      };

      newPts.push(p1);
      newPts.push(displacedPoint);
    }
    newPts.push(pts[pts.length - 1]);
    pts = newPts;
  }
  return pts;
}
