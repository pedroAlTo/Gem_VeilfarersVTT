// Rust & Steel 12.7, Space Superiority Fighter. Both tables keep their own damage state.
export function fighterProfile() {
  return {
    model: 'fighter', hull: 8, maxHull: 8, major: 4, severe: 8, heat: 0, heatCap: 10, evasionBase: 16, mountRating: 1,
    armorSlots: { fore: 4, starboard: 4, aft: 4, port: 4, maxPerArc: 4 },
  };
}
