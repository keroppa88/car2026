// TOKYO only. Coordinates and distances are in metres.
// Index short edges, not whole city blocks. Each query visits only its own cell.
function grid() {
  const cells = new Map(), key = (i, j) => i * 100003 + j;
  const cell = x => Math.floor(x / 16);
  return {
    add(item, x, z, X, Z, pad) {
      for (let i = cell(Math.min(x, X) - pad); i <= cell(Math.max(x, X) + pad); i++)
        for (let j = cell(Math.min(z, Z) - pad); j <= cell(Math.max(z, Z) + pad); j++) {
          const k = key(i, j);
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k).push(item);
        }
    },
    at: (x, z) => cells.get(key(cell(x), cell(z))) || []
  };
}

// Clip a longitudinal segment to a crossing rectangle expanded by the projected
// half-width of the object. Return the portion to remove, in segment metres.
function opening(c, x, z, tx, tz, half, length) {
  let lo = -length / 2, hi = length / 2;
  for (const [u, v, size] of [[c.tx, c.tz, c.D], [c.nx, c.nz, c.W]]) {
    const a = (x - c.cx) * u + (z - c.cz) * v, b = tx * u + tz * v;
    const h = size / 2 + 0.35 + half * Math.abs(tz * u - tx * v);
    if (Math.abs(b) < 1e-7) { if (Math.abs(a) > h) return null; continue; }
    lo = Math.max(lo, -a / b - h / Math.abs(b));
    hi = Math.min(hi, -a / b + h / Math.abs(b));
    if (hi <= lo) return null;
  }
  return [lo, hi];
}

// Some intensity detections are on roofs or plazas. Test the interior, not
// only the vertices (a long pointed island can have both tips outside).
export function roadZone({o}, onRoad) {
  const xs = o.map(p => p[0]), zs = o.map(p => p[1]);
  const x0 = Math.min(...xs), z0 = Math.min(...zs);
  const dx = Math.max(0.45, (Math.max(...xs)-x0)/70);
  const dz = Math.max(0.45, (Math.max(...zs)-z0)/70);
  let total = 0, hits = 0;
  for (let z = z0+dz/2; z < Math.max(...zs); z += dz) {
    const cuts = [];
    for (let i=0; i<o.length; i++) {
      const [a,b] = o[i], [c,d] = o[(i+1)%o.length];
      if ((b < z) !== (d < z)) cuts.push(a+(c-a)*(z-b)/(d-b));
    }
    cuts.sort((a,b) => a-b);
    for (let i=1; i<cuts.length; i+=2) {
      for (let x=cuts[i-1]+dx/2; x<cuts[i]; x+=dx) {
        total++;
        if (onRoad(x,z)) hits++;
      }
    }
  }
  return hits > 0 && hits >= total*0.45;
}

// Manually reviewed against Tokyo carriageways, crossings and raised medians.
// Key by footprint, independent of detection order. Unreviewed detections
// must not cut lane lines or change the usable road width.
const reviewedZones = new Set([
  // 対向車線の分離・右折帯の手前
  '-1728.88,1109.88', '-1612.66,1156.63', '-1408.91,1248.38', '-1005.82,-1800.61',
  '-622.47,-2587.53', '-668.72,-2477.28', '-536.26,-430.57', '-562.66,-342.12',
  '-609.51,-160.82', '-630.24,-87.05', '313.59,-1259.87', '375.59,-1085.62',
  '393.34,-1033.87', '1093.03,-1132.03', '1027.81,-1093.69',
  // 片側の車線を絞る区間（環二通り、昭和通り、新大橋通り）
  '-920.41,1380.38', '600.55,-820', '1397.66,-918.11',
]);

export function prepareTokyo(data, onRoad, markings) {
  // Apply the same reviewed crossings as the signal generator before
  // cutting curbs, medians and fences. No diamond warnings in Tokyo.
  data.diamonds = [];
  if (markings) {
    data.crosswalks = markings.crosswalks;
    data.stoplines = markings.stoplines;
  }
  const curbs = grid(), crossings = grid(), zones = grid();
  for (const w of data.pwalk) for (const ring of [w.o, ...w.h]) {
    for (let i = 0; i < ring.length; i++) {
      const [x, z] = ring[i], [X, Z] = ring[(i + 1) % ring.length];
      curbs.add([x, z, X - x, Z - z], x, z, X, Z, 4);
    }
  }
  // Return the displacement to the closest transverse hit near the expected edge.
  function curb(x, z, nx, nz, limit) {
    let best = null;
    for (const [a, b, dx, dz] of curbs.at(x, z)) {
      const det = nx * dz - nz * dx;
      if (det * det < 0.25 * (dx * dx + dz * dz) || !det) continue;
      const t = ((a - x) * nz - (b - z) * nx) / det;
      if (t < 0 || t > 1) continue;
      const d = ((a - x) * dz - (b - z) * dx) / det;
      if (Math.abs(d) < limit) { best = d; limit = Math.abs(d); }
    }
    return best;
  }
  data._crosswalks = data.crosswalks.map(([x, z, ang, width, D], index) => {
    const tx = Math.sin(ang), tz = Math.cos(ang), nx = tz, nz = -tx;
    // Require agreement across the crossing, so a corner cannot pull one end far away.
    function end(side) {
      const u = side * width / 2, hits = [];
      if (index < (markings?.manual ?? 0)) return u; // exact surveyed endpoints
      for (const v of [-0.35 * D, 0, 0.35 * D]) {
        const d = curb(x + nx * u + tx * v, z + nz * u + tz * v, nx, nz, Math.min(4, width * 0.4));
        if (d !== null) hits.push(d);
      }
      hits.sort((a, b) => a - b);
      return hits.length >= 2 && hits.at(-1) - hits[0] < 2 ? u + hits[Math.floor(hits.length / 2)] - side * 0.13 : u;
    }
    const a = end(-1), b = end(1), shift = b - a >= 2.4 ? (a + b) / 2 : 0;
    const W = b - a >= 2.4 ? b - a : width, cx = x + nx * shift, cz = z + nz * shift;
    const c = { cx, cz, ang, W, D, tx, tz, nx, nz };
    crossings.add(c, cx, cz, cx, cz, (W + D) / 2 + 3);
    return c;
  });
  data.zebras = data.zebras.filter(q => reviewedZones.has(q.o[0]?.join(',')) && roadZone(q, onRoad));
  for (const q of data.zebras) {
    const xs = q.o.map(p => p[0]), zs = q.o.map(p => p[1]);
    zones.add(q, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), 24);
  }
  function blocked(x, z, pad = 0.5) {
    return crossings.at(x, z).some(c =>
      Math.abs((x - c.cx) * c.tx + (z - c.cz) * c.tz) <= c.D / 2 + pad &&
      Math.abs((x - c.cx) * c.nx + (z - c.cz) * c.nz) <= c.W / 2 + pad);
  }
  // Keep both ends of a divided median or fence. Long objects can span several cells.
  function pieces(x, z, ang, len, wid) {
    const tx = Math.sin(ang), tz = Math.cos(ang), candidates = new Set();
    for (let i = 0, n = Math.ceil(len / 4); i <= n; i++) {
      const d = len * (i / (n || 1) - 0.5);
      for (const c of crossings.at(x + tx * d, z + tz * d)) candidates.add(c);
    }
    const holes = [...candidates].map(c => opening(c, x, z, tx, tz, wid / 2, len)).filter(Boolean);
    holes.sort((a, b) => a[0] - b[0]);
    const out = [];
    let start = -len / 2;
    for (const [a, b] of [...holes, [len / 2, len / 2]]) {
      const m = (start + a) / 2;
      if (a - start > 0.6) out.push([x + tx * m, z + tz * m, ang, a - start, wid]);
      start = Math.max(start, b);
    }
    return out;
  }
  const medians = [], heights = [];
  data.medians.forEach((m, i) => {
    for (const part of data.medianH[i]?.[0] ? pieces(...m) : [m]) {
      medians.push(part); heights.push(data.medianH[i]);
    }
  });
  data.medians = medians;
  data.medianH = heights;
  return { curb, zones, blocked, pieces, ramp: (p,n) => rampMesh(p,crossings,n) };
}

// Intersect the full transverse line with each polygon, including concave zones.
// Clip after pairing hits: a zone straddling the road edge still takes up space.
export function freeWidths(zones, x, z, nx, nz, left, right) {
  let spans = [[left, right]];
  for (const {o} of zones.at(x, z)) {
    const cuts = [];
    for (let i = 0; i < o.length; i++) {
      const [a,b] = o[i], [c,d] = o[(i+1)%o.length];
      const h = (a-x)*nz - (b-z)*nx, k = (c-x)*nz - (d-z)*nx;
      if ((h < 0) === (k < 0)) continue;
      const t = h / (h-k);
      cuts.push((a-x+(c-a)*t)*nx + (b-z+(d-b)*t)*nz);
    }
    cuts.sort((a,b) => a-b);
    for (let i = 1; i < cuts.length; i += 2) {
      const a = cuts[i-1] - 0.18, b = cuts[i] + 0.18;
      spans = spans.flatMap(([l,r]) => b <= l || a >= r ? [[l,r]] :
        [[l, a], [b, r]].filter(([p,q]) => q-p > 0.3));
    }
  }
  return spans;
}

// Compute edge and lane positions on the same cross section. A flat shoulder
// shares the road surface. A raised sidewalk already supplies its own boundary.
export function drawTokyoSpan(ctx, r, body, half, emit, fill, excluded) {
  const rows = [];
  let distance = 0;
  for (let i = 1; i < body.length; i++) {
    const [x,z] = body[i-1], dx = body[i][0]-x, dz = body[i][1]-z;
    const len = Math.hypot(dx,dz);
    if (len < 0.001) continue;
    const nx = dz/len, nz = -dx/len, n = Math.ceil(len);
    for (let k = 0; k <= n; k++) {
      if (k === 0 && rows.length) continue;
      const cx = x+dx*k/n, cz = z+dz*k/n;
      const edges = r.ed ? [-1,1].map(side => {   // ならしたふち(tools/tokyo_tidy/lanes.py): [道のり, 右, 左, 右に縁石, 左に縁石, 右にふち, 左にふち]
        const [at, right, left, kr, kl, hr, hl] = r.ed, q = (r.from || 0) + distance + len*k/n;
        let j = 1; while (j < at.length-1 && at[j] < q) j++;
        const list = side > 0 ? left : right, t = Math.min(1, Math.max(0, (q-at[j-1]) / ((at[j]-at[j-1]) || 1))), e = list[j-1]+(list[j]-list[j-1])*t;
        const raised = !!(side > 0 ? kl : kr), found = side > 0 ? hl : hr, divider = r.oneway && side < 0 && r.lanes >= 2 && !raised;
        return { u: side*(e-(raised ? 0.3 : divider ? 0.25 : found ? 0.45 : 0.3)), raised, divider, shift: null };
      }) : [-1,1].map(side => {
        const shift = ctx.curb(cx+side*half*nx, cz+side*half*nz, side*nx, side*nz, Math.min(1.8,half*0.4));
        const raised = shift !== null;
        const divider = r.oneway && side < 0 && r.lanes >= 2 && !raised;
        const reserve = Math.max(0.25, Math.min(1, half - Math.max(2.8, r.lanes*2.65)/2));
        const inset = raised ? 0.18 : divider ? 0.25 : reserve;
        return { u: side*(half+(shift ?? 0)-inset), raised, divider, shift };
      });
      const [lo,hi] = edges.map(e => e.u);
      const spans = freeWidths(ctx.zones,cx,cz,nx,nz,lo,hi).filter(([a,b]) => b-a >= 2.3);
      const row = {x:cx,z:cz,nx,nz,d:distance+len*k/n,edges,lo,hi,spans,raw:spans.map(v=>v.slice()),lines:new Map()};
      rows.push(row);
    }
    distance += len;
  }
  // Taper into a narrowing over several metres. Never expand into the hatch.
  for (const dir of [1,-1]) {
    for (let i = dir > 0 ? 1 : rows.length-2; i >= 0 && i < rows.length; i += dir) {
      const p = rows[i-dir], q = rows[i];
      if (p.spans.length !== 1 || q.spans.length !== 1) continue;
      const [a,b] = p.spans[0], [l,h] = q.spans[0], step = 0.16*Math.abs(p.d-q.d);
      const L = Math.max(l, q.lo + (a-p.lo) - step), H = Math.min(h, q.hi + (b-p.hi) + step);
      if (H-L >= 2.5) q.spans[0] = [L,H];
    }
  }
  for (const q of rows) {
    const add = (id,u,type) => q.lines.set(id,{u,type});
    for (const [i,e] of q.edges.entries()) {
      // The curb replaces the edge line. Do not put a second line beside a hatch.
      if (e.raised || !q.spans.length) continue;
      const u = i ? q.spans.at(-1)[1] : q.spans[0][0];
      if (i ? q.raw.at(-1)[1] < e.u : q.raw[0][0] > e.u) continue;
      if (Math.abs(e.u-u) < 0.02 || (q.spans.length === 1 && Math.abs(e.u-u) < 3.5))
        add('edge'+i,u,e.divider ? 2 : 1);
    }
    const usable = q.spans;
    for (const [i,[a,b]] of usable.entries()) {
      const width = b-a;
      const target = usable.length === 1 ? r.lanes : Math.max(1, Math.round(r.lanes*width/(q.hi-q.lo)));
      const count = Math.min(target,Math.floor(width/2.35));
      for (let j = 1; j < count; j++) {
        const center = !r.oneway && usable.length === 1 && j === Math.floor(count/2);
        add('lane'+i+'/'+count+'/'+j,a+width*j/count,center && r.lanes >= 4 ? 2 : 0);
      }
    }
  }
  const point = (q,u) => [q.x+q.nx*u,q.z+q.nz*u];
  // Collapse collinear metre samples back into a single ribbon per run.
  const runs = new Map();
  function flush(run) {
    if (run.outer) fill(run.a,run.b,run.c,run.outer);
    else emit(run.a,run.b,run.type);
  }
  function straight(a,b,c) {
    const dx = c[0]-a[0], dz = c[1]-a[1];
    return Math.abs(dx*(b[1]-a[1])-dz*(b[0]-a[0])) < 0.001;
  }
  function extend(i,id,type,a,b,c,outer) {
    const prev = runs.get(id);
    if (prev && prev.i === i-1 && prev.type === type && straight(prev.a,a,b) &&
        (!outer || straight(prev.c,c,outer))) {
      prev.b = b; prev.outer = outer; prev.i = i;
    } else {
      if (prev) flush(prev);
      runs.set(id,{i,type,a,b,c,outer});
    }
  }
  for (let i = 1; i < rows.length; i++) {
    const p = rows[i-1], q = rows[i];
    for (const [j,e] of p.edges.entries()) {
      const f = q.edges[j], s = j ? 1 : -1;
      if (e.shift > 0 && f.shift > 0)
        extend(i,"fill"+j,3,point(p,s*(half-0.05)),point(q,s*(half-0.05)),point(p,s*(half+e.shift)),point(q,s*(half+f.shift)));
    }
    for (const [id,{u,type}] of p.lines) {
      const next = q.lines.get(id);
      if (!next || next.type !== type || Math.abs(next.u-u) > 0.55) continue;
      if (!type && Math.floor((p.d+q.d)/10)%2) continue;
      const a = point(p,u), b = point(q,next.u);
      if (excluded(...a) || excluded(...b) || excluded((a[0]+b[0])/2,(a[1]+b[1])/2)) continue;
      extend(i,id,type,a,b);
    }
  }
  for (const run of runs.values()) flush(run);
}

// Lower only the part of a sidewalk inside a crossing. Split the original
// triangles at the ramp boundaries so even a long, two-vertex curb gets a ramp.
// The same operation applies to the visible top, riser and driving surface.
export function rampMesh(vertices, crossings, normals = null) {
  const result = [], normalOut = normals && [];
  function write(poly, base) {
    for (let i=2; i<poly.length; i++) {
      for (const v of [poly[0],poly[i-1],poly[i]]) {
        result.push(...v);
        if (normals) normalOut.push(normals[base],normals[base+1],normals[base+2]);
      }
    }
  }
  function split(poly, plane) {
    const inside = [], outside = [];
    let a = poly.at(-1), da = plane(a);
    for (const b of poly) {
      const db = plane(b);
      if (da*db < 0) {
        const t = da/(da-db), v = a.map((x,k) => x+(b[k]-x)*t);
        inside.push(v); outside.push(v);
      }
      if (db <= 0) inside.push(b);
      if (db >= 0) outside.push(b);
      a = b; da = db;
    }
    return [inside,outside];
  }
  function lower(poly, c) {
    const planes = [];
    for (const [u,v,size] of [[c.tx,c.tz,c.D],[c.nx,c.nz,c.W]]) {
      for (const s of [-1,1]) {
        const plane = p => s*((p[0]-c.cx)*u+(p[2]-c.cz)*v)-size/2-0.08;
        if (poly.every(p => plane(p) >= 1)) return [poly];
        planes.push(plane);
      }
    }
    // Reject long, diagonal triangles whose bounding box alone overlaps.
    for (let i=0; i<poly.length; i++) {
      const a = poly[i], b = poly[(i+1)%poly.length];
      const nx = b[2]-a[2], nz = a[0]-b[0];
      const radius = (c.D/2+1.08)*Math.abs(nx*c.tx+nz*c.tz) + (c.W/2+1.08)*Math.abs(nx*c.nx+nz*c.nz);
      const side = p => (p[0]-c.cx)*nx+(p[2]-c.cz)*nz;
      if (poly.every(p => side(p)>radius) || poly.every(p => side(p)<-radius)) return [poly];
    }
    const parts = [];
    for (const plane of planes) {
      if (poly.every(p => plane(p) <= 1)) continue;
      const [inner,outer] = split(poly,p => plane(p)-1);
      if (outer.length >= 3) parts.push(outer);
      if (inner.length < 3) return parts;
      poly = inner;
    }
    // Inside the outer box the height is the maximum of four sloping
    // planes and the road. Partition at the ridges, keeping the original
    // height wherever the support or vertical face is already lower.
    const floor = () => 0;
    for (const f of [floor,...planes]) {
      let region = poly;
      for (const g of [floor,...planes]) {
        if (g === f) continue;
        if (region.every(p => g(p) <= f(p))) continue;
        region = split(region,p => g(p)-f(p))[0];
        if (region.length < 3) break;
      }
      if (region.length < 3) continue;
      const height = p => 0.04+0.11*f(p);
      const [low,high] = split(region,p => p[1]-height(p));
      if (low.length >= 3) parts.push(low);
      if (high.length >= 3) parts.push(high.map(p => [p[0],height(p),p[2]]));
    }
    return parts;
  }
  for (let i=0; i<vertices.length; i+=9) {
    const x = vertices[i], z = vertices[i+2], X = vertices[i+3], Z = vertices[i+5], A = vertices[i+6], B = vertices[i+8];
    const x0 = Math.min(x,X,A), x1 = Math.max(x,X,A), z0 = Math.min(z,Z,B), z1 = Math.max(z,Z,B);
    const nearby = new Set();
    for (let u = x0; u <= x1+16; u += 16) for (let v = z0; v <= z1+16; v += 16) {
      for (const c of crossings.at(u,v)) {
        const r = (c.W+c.D)/2+2;
        if (c.cx+r >= x0 && c.cx-r <= x1 && c.cz+r >= z0 && c.cz-r <= z1) nearby.add(c);
      }
    }
    if (!nearby.size) {
      for (let k=i; k<i+9; k++) {
        result.push(vertices[k]);
        if (normals) normalOut.push(normals[k]);
      }
      continue;
    }
    let parts = [[[x,vertices[i+1],z],[X,vertices[i+4],Z],[A,vertices[i+7],B]]];
    for (const c of nearby) parts = parts.flatMap(poly => lower(poly,c));
    for (const poly of parts) write(poly,i);
  }
  return {p:result,n:normalOut};
}
