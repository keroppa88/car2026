// Pavements along the lane north of the station that join the walks of the
// avenue and of the lane behind the shops. Corners are [x, z, radius].
export const WALK_RISE = .147;

function rounded(corners) {
  const out = [];
  corners.forEach(([x, z, r], i) => {
    if (!r) return out.push([x, z]);
    const [a, b] = corners[i - 1], [c, d] = corners[i + 1];
    const la = Math.hypot(a - x, b - z), lb = Math.hypot(c - x, d - z);
    const ux = (a - x) / la, uz = (b - z) / la, vx = (c - x) / lb, vz = (d - z) / lb;
    const half = Math.acos(ux * vx + uz * vz) / 2, reach = r / Math.tan(half);
    const mx = ux + vx, mz = uz + vz, k = r / Math.sin(half) / Math.hypot(mx, mz);
    const cx = x + mx * k, cz = z + mz * k;
    const from = Math.atan2(z + uz * reach - cz, x + ux * reach - cx);
    let turn = Math.atan2(z + vz * reach - cz, x + vx * reach - cx) - from;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    const n = Math.ceil(Math.abs(turn) * 10);
    for (let j = 0; j <= n; j++) out.push([cx + r * Math.cos(from + turn * j / n), cz + r * Math.sin(from + turn * j / n)]);
  });
  return out;
}

// kerb: carriageway side. back: the far edge, running the other way.
export const cornerWalks = [
  {
    kerb: rounded([[-4193.18, -1848.5], [-4193.61, -1841.47, 3], [-4162.23, -1841.56, 4.1], [-4162.73, -1830]]),
    back: rounded([[-4161.03, -1830], [-4160.41, -1844.22, 6], [-4190.52, -1844.5, 1.5], [-4190.28, -1848.5]]),
  },
  {
    kerb: rounded([[-4194.4, -1829.5], [-4194.07, -1833.77], [-4193.88, -1837, 3], [-4167.95, -1836.5, 2.5], [-4168.26, -1829.5]]),
    back: rounded([[-4169.96, -1829.5], [-4169.78, -1833.54, 1.5], [-4191.16, -1833.94, 1.5], [-4191.49, -1829.5]]),
  },
].map((w) => ({ ...w, poly: [...w.kerb, ...w.back] }));

// Carriageway under the rounded street corners.
export const cornerPaving = [
  [[-4193.9, -1844.4], [-4193.9, -1841.2], [-4190.6, -1841.2], [-4190.6, -1844.4]],
  [[-4194.3, -1837.2], [-4194.3, -1833.9], [-4191, -1833.9], [-4191, -1837.2]],
  [[-4170.3, -1836.8], [-4170.3, -1833.9], [-4167.8, -1833.9], [-4167.8, -1836.8]],
];

// Automatic kerbs stop here; the shapes above carry on past the cut.
export const cornerTrim = (x, z) => x > -4195.5 && x < -4160 && z > -1845.6 && z < -1833;
export const nearCorner = (x, z) => x > -4195 && x < -4160 && z > -1849 && z < -1829;
