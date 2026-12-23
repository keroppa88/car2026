// Neutral base colours for standalone buildings.
export const HOME = 0xeeeeee;
export const SHED = 0xdedede;
export const ROOF = 0xc3c3c3;

// Each array uses equal-weight slots. Keep white and off-white walls dominant.
export const homeWalls = [
  HOME, HOME, 0xf3f2ec, 0xf3f2ec, 0xecece6, 0xecece6, 0xe9edf0,
  0xe9edf0, 0xf1ede5, 0xf1ede5, 0xe6e5df, 0xe6e5df,
  0xb9b6aa, 0xc6c3b9, 0xafb2b4, 0xe1d6bf, 0xe7ddc9, 0xd6bda7, 0xa66551, 0x515559
];
export const shedWalls = [HOME, SHED, 0xe6e5df, 0xe9edf0, 0xf1ede5,
  0xecece6, 0xb9b6aa, 0xb1b5b8, 0xc6c3b9, 0x686e73];
export const greyRoofs = [
  0x41474e, 0x41474e, 0x535960, 0x535960, 0x61666b, 0x61666b,
  ROOF, ROOF, 0xa7adb2, 0xa7adb2, 0x959ca0
];
// Flat roofs stay grey or white. Blue and the other colours go to gables only.
export const flatRoofs = [0xd3d5d3, 0xd3d5d3, 0xcaccca, ROOF, 0xb4b8ba, 0xa7adb2, 0x959ca0];
export const roofColours = [
  ...greyRoofs,
  0x314e72, 0x314e72, 0x416389, 0x416389,
  0x725043, 0x885f4c, 0xc69da4, 0x80aec4, 0x96bbce
];

// Use the two live sky controls, including song changes. Preserve the existing
// dusk/night intensities and mix in neutral light to limit strong colour casts.
export function skyLighting({hemi, sun, top, horizon, dusk}) {
  const upper = top.clone(), low = top.clone();
  function tint(out, source, amount) {
    const peak = Math.max(.06, source.r, source.g, source.b);
    out.copy(source).multiplyScalar(amount/peak).addScalar(1-amount);
  }
  return () => {
    const fade = dusk();
    const night = fade >= 1;
    tint(upper, top, .58);
    tint(low, horizon, .54);
    hemi.color.copy(upper).lerp(low,.16).multiplyScalar(night ? .23 : 1-.89*fade);
    hemi.groundColor.copy(low).multiplyScalar(night ? .008 : .36-.33*fade);
    sun.color.copy(low).lerp(upper,.16).multiplyScalar(night ? .72 : 1-.53*fade);
  };
}
