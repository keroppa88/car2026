// Albedo is independent of daylight. All roof forms use the same grey.
export const HOME = 0xeeeeee;
export const SHED = 0xdedede;
export const ROOF = 0xc3c3c3;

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
