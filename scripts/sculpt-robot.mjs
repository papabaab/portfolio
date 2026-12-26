// Sculpts the robot's armour, plate by plate, and writes public/assets/scene/robot.bin.
// Run: node scripts/sculpt-robot.mjs
// Each part is a distance function (negative inside); it is meshed, simplified, and given exact normals.
import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const { hypot, max, min, abs, cos } = Math;
const clamp = (v, a, b) => min(b, max(a, v));
// Rounded booleans: k is the radius of the rounded edge.
const join = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const both = (a, b, k = 0.02) => -join(-a, -b, k);
const cut = (a, b, k = 0.02) => both(a, -b, k);
const ball = (x, y, z, cx, cy, cz, r) => hypot(x - cx, y - cy, z - cz) - r;
const egg = (x, y, z, cx, cy, cz, rx, ry, rz) => {
  const [a, b, c] = [(x - cx) / rx, (y - cy) / ry, (z - cz) / rz];
  const k0 = hypot(a, b, c);
  const k1 = hypot(a / rx, b / ry, c / rz);
  return k1 < 1e-6 ? -min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};
const box = (x, y, z, cx, cy, cz, w, h, d, r) => {
  const [a, b, c] = [abs(x - cx) - w + r, abs(y - cy) - h + r, abs(z - cz) - d + r];
  return hypot(max(a, 0), max(b, 0), max(c, 0)) + min(max(a, b, c), 0) - r;
};
const rod = (x, y, z, ax, ay, az, bx, by, bz, ra, rb) => {
  const [dx, dy, dz] = [bx - ax, by - ay, bz - az];
  const t = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
  return hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - (ra + (rb - ra) * t);
};
const drumX = (x, y, z, cy, cz, r) => hypot(y - cy, z - cz) - r; // endless cylinder along x
const drumY = (x, y, z, cx, cz, r) => hypot(x - cx, z - cz) - r;
const skin = (d, t) => max(d, -d - t); // hollow: keep only the outer t
// Bevelled intersection: a flat 45 degree edge, as on machined parts.
const bevel = (a, b, r = 0.016) => max(a, b, (a + b + r) * 0.7071);
const not = (a, b, r = 0.016) => bevel(a, -b, r);
/** Signed distance to a polygon drawn as [x, y] points. */
const poly = (pts) => (x, y) => {
  let d = Infinity;
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[j];
    const [ex, ey, wx, wy] = [bx - ax, by - ay, x - ax, y - ay];
    const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1);
    d = min(d, hypot(wx - ex * t, wy - ey * t));
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside ? -d : d;
};
/** A plate cut out of a body's skin. off = how far it stands proud, t = thickness. */
const plate = (body, off, t, region) => (x, y, z) => { const d = body(x, y, z) - off; return bevel(max(d, -d - t), region(x, y, z)); };
const front = (pts, zMin = 0.02) => { const p = poly(pts); return (x, y, z) => max(p(x, y), zMin - z); };
const back = (pts, zMax = -0.02) => { const p = poly(pts); return (x, y, z) => max(p(x, y), z - zMax); };
const side = (pts, xMin = 0.02) => { const p = poly(pts); return (x, y, z) => max(p(z, y), xMin - x); }; // points are [z, y]
/** Straight fin: a polygon in the side view, between two x values. */
const fin = (pts, x0, x1) => { const p = poly(pts); return (x, y, z) => bevel(p(z, y), abs(x - (x0 + x1) / 2) - (x1 - x0) / 2, 0.022); };
const holes = (f, r, ...at) => (x, y, z) => at.reduce((d, [a, b, c]) => cut(d, ball(x, y, z, a, b, c, r), 0.006), f(x, y, z));
const minus = (f, g, r = 0.016) => (x, y, z) => not(f(x, y, z), g(x, y, z), r);
/** Rows of slots, for vents. */
const slots = (f, axis, from, to, n, w) => (x, y, z) => {
  const q = axis === 'y' ? y : z;
  let near = Infinity;
  for (let i = 0; i < n; i++) near = min(near, abs(q - from - ((to - from) * i) / (n - 1)));
  return not(f(x, y, z), near - w, 0.006);
};

/** Distance to an open line drawn as points, for engraving. */
const trace = (pts) => (x, y) => {
  let d = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [[ax, ay], [bx, by]] = [pts[i - 1], pts[i]];
    const [ex, ey] = [bx - ax, by - ay];
    const t = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey), 0, 1);
    d = min(d, hypot(x - ax - ex * t, y - ay - ey * t));
  }
  return d;
};
/** Hairline seams, cut right through a shell so the dark liner shows. view: 'f' front, 's' side. */
const seams = (f, view, ...lines) => {
  const ds = lines.map(trace);
  return (x, y, z) => {
    let d = f(x, y, z);
    if (d > 0.05) return d;
    const [a, b] = view === 'f' ? [x, y] : [z, y];
    for (const l of ds) d = not(d, l(a, b) - 0.008, 0.005);
    return d;
  };
};
/** Small dark fixings, drilled through: [a, b, radius, stretch] in the front or side view. */
const pins = (f, view, ...at) => (x, y, z) => {
  let d = f(x, y, z);
  if (d > 0.05) return d;
  const [a, b] = view === 'f' ? [x, y] : [z, y];
  for (const [p, q, r = 0.018, tall = 1] of at) d = not(d, max(abs(a - p) - r, abs(b - q) - r * tall), 0.004);
  return d;
};
/** Outlines seen from the front (x, y) and from the side (z, y). Shells wrap round the limb, so they have no thickness limit. */
const outline = (f, s) => { const [a, b] = [f && poly(f), s && poly(s)]; return (x, y, z) => max(a ? a(x, y) : -9, b ? b(z, y) : -9); };
/** Piecewise straight line: value at t. */
const ramp = (keys) => (t) => {
  let i = 1;
  while (i < keys.length - 1 && t < keys[i][0]) i++;
  const [a, b] = [keys[i - 1], keys[i]];
  return a[1] + (b[1] - a[1]) * clamp((a[0] - t) / (a[0] - b[0]), 0, 1);
};
const GAP = 0.007; // half a seam between two shells
/** Front or back half of a limb, parted along z = line(y). */
const half = (sign, line) => (x, y, z) => sign * (line(y) - z) + GAP;
const all = (...fs) => (x, y, z) => { let d = -9; for (const f of fs) d = max(d, f(x, y, z)); return d; };
const inside = (body, by, y0, y1) => (x, y, z) => max(body(x, y, z) + by, y0 - y, y - y1);
/** Faceted limb: a rectangle with cut corners, lofted through [y, half width, half depth, x, z], top to bottom. */
const loft = (keys, corner = 0.72, k = 0.05) => (x, y, z) => {
  let i = 1;
  while (i < keys.length - 1 && y < keys[i][0]) i++;
  const [a, b] = [keys[i - 1], keys[i]];
  let t = clamp((a[0] - y) / (a[0] - b[0]), 0, 1);
  t += (t * t * (3 - 2 * t) - t) * 0.6; // softens the kink between sections
  const [w, d, cx, cz] = [1, 2, 3, 4].map((n) => a[n] + (b[n] - a[n]) * t);
  const [p, q] = [abs(x - cx), abs(z - cz)];
  return both(both(p - w, q - d, k), (p + q - (w + d) * corner) * 0.7071, k);
};
/** Flat facets planed off a round body: each is [normal x, y, z, distance]. */
const planed = (f, k, ...planes) => (x, y, z) => planes.reduce((d, [a, b, c, o]) => both(d, (a * x + b * y + c * z - o) / hypot(a, b, c), k), f(x, y, z));

// ---- Bodies the shells are cut from. Every joint has its own origin; +x is outwards, +z is forwards. About 8 units tall.
const skullRight = planed((x, y, z) => join(egg(x, y, z, 0, 0.75, -0.04, 0.405, 0.43, 0.45), egg(x, y, z, 0, 0.53, 0.09, 0.305, 0.36, 0.34), 0.2), 0.12, [0.75, -0.3, 0.6, 0.27], [0, -0.12, 1, 0.37]);
const skull = (x, y, z) => skullRight(abs(x), y, z);
const under = (y, z) => 0.17 + (0.35 - z) * 0.55 - y; // the underside of the jaw, rising to the nape
const brow = (ax) => 0.765 + 0.3 * max(0, min(ax, 0.34) - 0.07);
const mask = (x, y, z) => max((y - brow(abs(x))) * 0.88, -0.1 - z); // below the brow, in front of the ears
/** One eye per side: an oval, a touch higher at the outer corner. grow makes the dark socket round it. */
const eyeShape = (x, y, grow = 0) => { const [a, b] = [x - 0.158, y - 0.655 - (x - 0.158) * 0.16]; const k = hypot(a / 0.072, b / 0.05); return (k - 1) * 0.055 - grow; };
const ear = (y, z) => hypot(y - 0.66, z + 0.1);

const chestRight = planed((x, y, z) => {
  let d = join(egg(x, y, z, 0, 1.25, 0, 0.6, 0.78, 0.42), box(x, y, z, 0, 1.62, -0.05, 0.62, 0.22, 0.27, 0.14), 0.16);
  d = join(d, egg(x, y, z, 0.3, 1.8, -0.1, 0.34, 0.2, 0.28), 0.16);
  d = join(d, egg(x, y, z, 0.42, 1.2, -0.1, 0.3, 0.5, 0.33), 0.14);
  return join(d, egg(x, y, z, 0.37, 1.44, 0.2, 0.48, 0.47, 0.44), 0.06);
}, 0.015, [0.2, 0.62, 0.76, 1.345], [0.12, -0.62, 0.78, -0.36], [0.22, 0, 1, 0.6], [0.86, -0.1, 0.5, 0.63], [0.7, 0.62, 0.35, 1.66]);
const waist = loft([[1.0, 0.52, 0.38, 0, 0], [0.55, 0.47, 0.35, 0, 0.01], [0.15, 0.4, 0.31, 0, 0.02], [-0.2, 0.42, 0.31, 0, 0]], 0.76, 0.08);
const trunk = (x, y, z) => join(chestRight(abs(x), y, z), max(waist(x, y, z), y - 1.15), 0.12);
// A tall hood round the neck: high behind the head, open at the front
const cowl = (x, y, z) => { const [p, q] = [abs(x) / 1.14, abs(z + 0.03)]; return (both(both(p, q, 0.06), (p + q) * 0.76, 0.06) - 0.42 - 0.3 * (2.35 - y)) * 0.93; };
const cowlTop = (y, z) => (y - 2.13 + (z < 0 ? 0.6 : 0.85) * z) * 0.8;

// Shoulder guard: flat facets only, sloping down from under the collar to a pointed lower edge
const pad = planed((x, y, z) => max(abs(z) - 0.44, abs(x) - 1), 0.022,
  [0.2, 0.98, 0, 0.262], [0.5, 0.87, 0, 0.222], [0.8, 0.6, 0, 0.268], [0.95, 0.3, 0, 0.345],
  ...[1, -1].flatMap((k) => [[0.28, 0.62, 0.73 * k, 0.365], [0.7, 0.14, 0.7 * k, 0.425], [0.1, -0.3, 0.9 * k, 0.5]]));
const padSide = [[-0.7, 0.8], [0.7, 0.8], [0.7, -0.35], [0.38, -0.5], [0.13, -0.77], [-0.13, -0.77], [-0.38, -0.5], [-0.7, -0.35]];
const padAbove = [[-0.38, 0.8], [0.8, 0.8], [0.8, -0.4], [0.25, -0.4], [0.02, -0.12], [-0.1, -0.05], [-0.22, -0.03], [-0.38, 0.12]];
const padBelow = [[0.8, -0.414], [0.244, -0.414], [0.014, -0.134], [-0.07, -0.08], [-0.06, -0.16], [0.07, -0.42], [0.33, -0.76], [0.8, -0.76]];
const upperArm = loft([[-0.2, 0.21, 0.22, 0, 0], [-0.6, 0.3, 0.32, 0.05, 0.02], [-0.92, 0.28, 0.295, 0.045, 0.01], [-1.2, 0.2, 0.21, 0.01, 0]]);
const forearm = loft([[0.1, 0.21, 0.21, 0.03, -0.05], [-0.2, 0.295, 0.315, 0.04, -0.03], [-0.42, 0.315, 0.335, 0.045, -0.02], [-0.78, 0.24, 0.26, 0.015, 0], [-1.02, 0.195, 0.21, 0, 0]]);
const fist = (x, y, z) => join(box(x, y, z, 0.035, -0.17, 0, 0.045, 0.12, 0.11, 0.03), rod(x, y, z, 0.02, -0.05, 0, 0.02, -0.1, 0, 0.065, 0.075), 0.04);

const pelvis = planed((x, y, z) => join(egg(x, y, z, 0, 0.12, 0, 0.55, 0.42, 0.36), egg(x, y, z, 0, -0.24, 0.07, 0.21, 0.34, 0.27), 0.16), 0.03, [0, 0.12, 1, 0.315], [0, -0.55, 0.84, 0.375], [0.7, 0.1, 0.7, 0.45], [-0.7, 0.1, 0.7, 0.45]);
const thigh = loft([[0.36, 0.29, 0.3, 0.13, 0], [0, 0.42, 0.42, 0.14, 0.02], [-0.45, 0.485, 0.475, 0.115, 0.04], [-0.95, 0.435, 0.44, 0.075, 0.05], [-1.35, 0.35, 0.37, 0.03, 0.03], [-1.6, 0.32, 0.34, 0, 0.02]]);
const shin = loft([[0.2, 0.26, 0.28, 0, 0], [-0.2, 0.33, 0.37, 0.02, -0.05], [-0.6, 0.425, 0.475, 0.045, -0.12], [-1.0, 0.395, 0.44, 0.04, -0.11], [-1.5, 0.29, 0.315, 0.01, -0.03], [-1.85, 0.265, 0.285, 0, 0.01], [-2.2, 0.32, 0.335, 0, 0.04]]);
const guard = loft([[0.42, 0.26, 0.21, 0, 0.14], [0.05, 0.315, 0.28, 0, 0.16], [-0.5, 0.31, 0.32, 0, 0.1], [-0.98, 0.21, 0.29, 0, 0.07]], 0.74, 0.03);
const bootWide = ramp([[0.95, 0.215], [0.66, 0.255], [0.25, 0.23], [-0.1, 0.2], [-0.4, 0.195]]);
const bootTop = ramp([[0.95, -0.385], [0.62, -0.275], [0.24, -0.02], [0.02, 0.1], [-0.2, -0.05], [-0.4, -0.2]]);
const boot = (x, y, z) => {
  const [p, q] = [abs(x) - bootWide(z) + 0.09 * (y + 0.55), (y - bootTop(z)) * 0.78];
  return both(both(both(p, q, 0.05), (p + q + 0.09) * 0.7071, 0.03), max(z - 0.95 + 0.2 * (y + 0.55), -0.42 - z, -0.55 - y), 0.04);
};

const calfNotch = poly([[-0.05, -0.98], [-0.27, -1.0], [-0.05, -1.46]]);
const limb = ramp([[0, 0], [-0.5, 0.04], [-0.8, -0.05], [-1.2, 0.0], [-1.6, 0.03]]);
const wrapped = new Set(['pad', 'shoulder', 'elbow', 'wrist', 'thigh', 'shin', 'foot']); // these may reach across their own centre line

// name: [joint, colour, 1 = both sides (sculpted on +x), shape]. Black parts and the eyes stay on the body; the rest can fly.
const parts = {
  // Head: a closed helmet. Origin: neck
  dome: ['head', 'white', 0, seams((x, y, z) => {
    let d = plate(skull, 0, 0.055, (x, y, z) => max(-mask(x, y, z) + GAP, under(y, z)))(x, y, z);
    d = not(d, ear(y, z) - 0.158, 0.012);
    return not(d, max(abs(abs(x) - 0.165) - 0.026, abs(z + 0.14) - 0.1, 0.9 - y), 0.008); // two dark notches in the crown
  }, 'f', [[0.17, 1.16], [0.215, 0.98], [0.225, 0.79]], [[-0.17, 1.16], [-0.215, 0.98], [-0.225, 0.79]])],
  face: ['head', 'white', 0, seams(seams((x, y, z) => {
    let d = plate(skull, 0, 0.055, (x, y, z) => max(mask(x, y, z) + GAP, under(y, z)))(x, y, z);
    d = not(d, ear(y, z) - 0.158, 0.012);
    return not(d, max(eyeShape(abs(x), y, 0.034), -z), 0.012);
  }, 's', [[0.33, 0.5], [0.2, 0.4], [0.17, 0.27]], [[0.24, 0.62], [0.06, 0.45], [-0.1, 0.47]]), 'f', [[0.3, 0.74], [0.285, 0.6], [0.2, 0.4], [0.15, 0.1]], [[-0.3, 0.74], [-0.285, 0.6], [-0.2, 0.4], [-0.15, 0.1]])],
  eye: ['head', 'eye', 1, (x, y, z) => { const d = skull(x, y, z) + 0.032; const e = eyeShape(x, y); return max(d, -d - 0.025, e, 0.0045 - abs(e + 0.021), -z); }],
  earDisc: ['head', 'white', 1, (x, y, z) => { const d = bevel(ear(y, z) - 0.145, abs(x - 0.375) - 0.058, 0.035); return not(d, max(hypot((y - 0.66) / 0.085, (z + 0.1) / 0.045) * 0.055 - 0.055, 0.255 - x), 0.008); }],
  headCore: ['head', 'black', 0, (x, y, z) => max(skull(x, y, z) + 0.064, under(y, z) + 0.03)],

  // Collar and chest. Origin: waist
  collar: ['torso', 'white', 0, pins(seams((x, y, z) => { const d = cowl(x, y, z); return bevel(bevel(max(d, -d - 0.08), max(cowlTop(y, z), 1.72 - y), 0.03), z < 0 ? -1 : 0.2 - abs(x), 0.02); }, 's', [[0.16, 1.6], [0.04, 2.2]], [[-0.34, 1.6], [-0.3, 2.5]]), 's', [0.25, 1.83], [0.32, 1.79], [-0.12, 2.02])],
  lining: ['torso', 'navy', 0, (x, y, z) => { const d = cowl(x, y, z) + 0.085; return bevel(max(d, -d - 0.045), max(cowlTop(y, z) + 0.03, 1.72 - y), 0.014); }],
  chest: ['torso', 'white', 1, pins(seams(plate(trunk, 0.035, 0.085, front([[0.17, 1.8], [0.125, 1.55], [0.125, 1.43], [0.215, 1.22], [0.4, 1.0], [0.5, 0.965], [0.66, 1.09], [0.735, 1.36], [0.7, 1.55], [0.62, 1.7], [0.5, 1.84]])), 'f', [[0.53, 1.52], [0.42, 1.9]]), 'f', [0.31, 1.66, 0.02], [0.55, 1.46, 0.016, 1.6], [0.61, 1.49, 0.013])],
  chestSide: ['torso', 'navy', 1, seams(plate(trunk, 0.018, 0.06, (x, y, z) => max(-0.15 - z, z - 0.42, 1.06 - y + 0.3 * z, y - 1.7, 0.5 - x)), 's', [[-0.2, 1.42], [0.3, 1.36]])],
  bridge: ['torso', 'white', 0, plate(trunk, 0.05, 0.09, front([[-0.2, 1.86], [0.2, 1.86], [0.155, 1.715], [-0.155, 1.715]]))],
  sternumTop: ['torso', 'navy', 0, plate(trunk, 0.03, 0.07, front([[-0.15, 1.7], [0.15, 1.7], [0.108, 1.545], [-0.108, 1.545]]))],
  sternumMid: ['torso', 'white', 0, pins(plate(trunk, 0.035, 0.07, front([[-0.108, 1.53], [0.108, 1.53], [0.108, 1.435], [-0.108, 1.435]])), 'f', [0, 1.482, 0.013])],
  sternum: ['torso', 'navy', 0, plate(trunk, 0.055, 0.09, front([[-0.108, 1.42], [0.108, 1.42], [0.2, 1.2], [0.13, 0.985], [-0.13, 0.985], [-0.2, 1.2]]))],
  band: ['torso', 'black', 1, slots(plate(trunk, 0.01, 0.06, front([[0.2, 1.14], [0.36, 1.0], [0.4, 0.78], [0.46, 0.62], [0.6, 0.55], [0.5, 0.42], [0.33, 0.5], [0.22, 0.8], [0.16, 0.95]])), 'y', 0.5, 1.08, 9, 0.011)],
  rib: ['torso', 'white', 1, pins(seams(plate(trunk, 0.03, 0.07, outline([[0.415, 0.965], [0.53, 0.935], [0.79, 1.09], [1.0, 1.2], [1.0, 0.72], [0.56, 0.44], [0.45, 0.54], [0.4, 0.78]], [[0.7, 0], [0.7, 2], [-0.1, 2], [-0.13, 1.1], [-0.08, 0.9], [-0.13, 0]])), 's', [[0.4, 0.84], [0.14, 0.78], [0.06, 0.92], [0.06, 1.2]]), 's', [0.0, 0.92, 0.02, 1.5])],
  abdomen: ['torso', 'white', 0, pins(seams(plate(trunk, 0.045, 0.08, front([[-0.17, 0.965], [0.17, 0.965], [0.205, 0.82], [0.325, 0.5], [0.29, 0.34], [0.12, 0.05], [0.075, 0.17], [-0.075, 0.17], [-0.12, 0.05], [-0.29, 0.34], [-0.325, 0.5], [-0.205, 0.82]])), 'f', [[-0.3, 0.8], [-0.08, 0.69], [0.08, 0.69], [0.3, 0.8]], [[0.34, 0.47], [0.21, 0.56], [0.15, 0.49], [0.19, 0.42]], [[-0.34, 0.47], [-0.21, 0.56], [-0.15, 0.49], [-0.19, 0.42]]), 'f', [0.12, 0.88, 0.011], [-0.12, 0.88, 0.011])],
  navel: ['torso', 'navy', 0, plate(trunk, 0.04, 0.07, front([[-0.062, 0.155], [0.062, 0.155], [0.1, 0.03], [0.07, -0.12], [-0.07, -0.12], [-0.1, 0.03]]))],
  flank: ['torso', 'navy', 1, seams(plate(trunk, 0.02, 0.05, outline([[0.33, 0.44], [0.46, 0.4], [0.6, 0.5], [0.7, 0.5], [0.7, 0.0], [0.24, 0.1]], [[0.24, 0.8], [0.24, -0.1], [-0.2, -0.1], [-0.2, 0.8]])), 's', [[0.24, 0.3], [-0.02, 0.24], [-0.2, 0.34]])],
  scapula: ['torso', 'white', 1, seams(plate(trunk, 0.035, 0.08, outline([[0.06, 1.78], [0.55, 1.8], [0.9, 1.6], [0.9, 1.2], [0.64, 0.98], [0.3, 0.88], [0.06, 0.98]], [[-0.02, 2], [-0.12, 1.5], [-0.145, 1.1], [-0.095, 0.9], [-0.7, 0.8], [-0.7, 2]])), 'f', [[0.06, 1.3], [0.36, 1.22], [0.5, 1.42], [0.9, 1.36]])],
  lumbar: ['torso', 'white', 1, seams(plate(trunk, 0.03, 0.07, outline([[0.06, 0.965], [0.3, 0.865], [0.64, 0.965], [0.8, 0.95], [0.8, 0.6], [0.45, 0.42], [0.06, 0.36]], [[-0.145, 2], [-0.145, 0], [-0.7, 0], [-0.7, 2]])), 'f', [[0.06, 0.66], [0.3, 0.6], [0.5, 0.72]])],
  spine: ['torso', 'navy', 0, slots(plate(trunk, 0.03, 0.07, back([[-0.045, 1.8], [0.045, 1.8], [0.045, 0.2], [-0.045, 0.2]])), 'y', 0.3, 1.7, 12, 0.011)],
  yoke: ['torso', 'white', 1, plate(trunk, 0.03, 0.07, (x, y, z) => max(1.76 - y - 0.3 * max(0, x - 0.4), 0.3 - x, x - 0.8, z - 0.14, -0.4 - z))],
  torsoCore: ['torso', 'black', 0, inside(trunk, 0.05, -0.15, 1.9)],

  // Shoulder guards follow the arm only part of the way. Origin: shoulder
  padTop: ['pad', 'white', 1, pins(pins(seams(plate(pad, 0.02, 0.07, outline(padAbove, null)), 's', [[0.17, 0.8], [0.17, 0.16], [0.24, 0.06], [0.24, -0.5]], [[-0.17, 0.8], [-0.17, 0.16], [-0.24, 0.06], [-0.24, -0.5]]), 'f', [-0.18, 0.06, 0.018], [-0.08, 0.07, 0.012]), 's', [0.31, 0.02, 0.013], [-0.31, 0.02, 0.013])],
  padLow: ['pad', 'white', 1, pins(plate(pad, 0.0, 0.06, outline(padBelow, padSide)), 's', [0.2, -0.53, 0.026, 1.7], [-0.2, -0.53, 0.026, 1.7])],
  padLining: ['pad', 'black', 1, plate(pad, -0.068, 0.03, (() => { const [a, b, c] = [poly(padAbove), poly(padBelow), poly(padSide)]; return (x, y, z) => max(min(a(x, y), b(x, y)) + 0.02, c(z, y) + 0.03); })())],
  armFront: ['shoulder', 'white', 1, seams(plate(upperArm, 0.02, 0.055, all(outline([[-0.6, -0.62], [-0.2, -0.56], [0.0, -0.36], [0.1, -0.26], [0.7, -0.26], [0.7, -1.3], [-0.6, -1.3]], [[-0.6, -0.26], [0.6, -0.26], [0.6, -0.96], [0.14, -1.0], [0.02, -1.13], [-0.6, -1.18]]), half(1, limb))), 'f', [[-0.4, -0.72], [-0.04, -0.8], [0.12, -0.7], [0.4, -0.76]])],
  armBack: ['shoulder', 'white', 1, seams(plate(upperArm, 0.02, 0.055, all(outline(null, [[-0.6, -0.26], [0.6, -0.26], [0.6, -0.96], [0.14, -1.0], [0.02, -1.13], [-0.14, -1.17], [-0.6, -1.12]]), half(-1, limb))), 'f', [[-0.4, -0.84], [0.0, -0.9], [0.4, -0.8]])],
  armCore: ['shoulder', 'black', 1, inside(upperArm, 0.04, -1.18, -0.15)],
  // Origin: elbow
  foreOuter: ['elbow', 'white', 1, pins(seams(plate(forearm, 0.025, 0.06, all(outline(null, [[0.6, -0.38], [0.17, -0.32], [0.05, -0.2], [-0.1, -0.12], [-0.6, -0.04], [-0.6, -1.0], [0.6, -1.0]]), (x) => 0.02 + GAP - x)), 's', [[0.4, -0.66], [0.1, -0.6], [-0.03, -0.7], [-0.03, -1.1]], [[-0.03, -0.7], [-0.4, -0.62]]), 's', [0.1, -0.42, 0.014], [-0.1, -0.9, 0.014])],
  foreInner: ['elbow', 'white', 1, seams(plate(forearm, 0.025, 0.06, all(outline(null, [[0.6, -0.38], [0.17, -0.32], [0.05, -0.24], [-0.1, -0.18], [-0.6, -0.1], [-0.6, -1.0], [0.6, -1.0]]), (x) => x - 0.02 + GAP)), 's', [[0.4, -0.7], [0.0, -0.62], [-0.4, -0.72]])],
  elbowFin: ['elbow', 'white', 1, pins(plate(forearm, 0.075, 0.05, all(outline(null, [[0.03, -0.14], [-0.03, 0.12], [-0.16, 0.27], [-0.5, 0.2], [-0.5, -0.36], [-0.14, -0.46], [0.0, -0.34]]), (x) => 0.04 - x)), 's', [-0.12, -0.02, 0.016, 1.6])],
  foreCore: ['elbow', 'black', 1, inside(forearm, 0.04, -0.98, -0.28)],
  palm: ['wrist', 'white', 1, minus(fist, (x, y, z) => max(abs(y + 0.215) - 0.008, 0.05 - x), 0.008)],

  // Hips. Origin: just above the hip joints
  cod: ['hips', 'white', 0, pins(seams(plate(pelvis, 0.06, 0.085, front([[-0.29, 0.34], [-0.23, 0.47], [-0.12, 0.23], [0.12, 0.23], [0.23, 0.47], [0.29, 0.34], [0.27, 0.02], [0.18, -0.3], [0.09, -0.56], [-0.09, -0.56], [-0.18, -0.3], [-0.27, 0.02]])), 'f', [[-0.32, 0.24], [-0.17, 0.09], [-0.09, 0.15], [0.09, 0.15], [0.17, 0.09], [0.32, 0.24]]), 'f', [0.18, 0.25, 0.012], [-0.18, 0.25, 0.012], [0.16, -0.02, 0.012], [-0.16, -0.02, 0.012])],
  wing: ['hips', 'white', 1, pins(plate(pelvis, 0.07, 0.07, outline([[0.31, 0.2], [0.38, 0.32], [0.8, 0.45], [0.8, 0.12], [0.47, -0.05], [0.33, 0.01]], [[0.6, 1], [0.6, -1], [-0.3, -1], [-0.34, 1]])), 's', [-0.08, 0.36, 0.022, 1.8])],
  seat: ['hips', 'white', 1, seams(plate(pelvis, 0.05, 0.07, back([[0.012, 0.36], [0.4, 0.42], [0.46, 0.1], [0.34, -0.2], [0.14, -0.36], [0.012, -0.32]])), 'f', [[0.0, 0.08], [0.24, 0.02], [0.5, 0.16]])],
  hipCore: ['hips', 'black', 0, inside(pelvis, 0.02, -0.52, 0.42)],

  // Origin: hip joint
  thighFront: ['thigh', 'white', 1, pins(seams(plate(thigh, 0.025, 0.065, all(outline([[0.2, 0.3], [0.4, 0.34], [0.8, 0.1], [0.8, -1.7], [0.26, -1.62], [0.15, -1.48], [-0.15, -1.48], [-0.26, -1.62], [-0.6, -1.7], [-0.6, -0.66], [-0.3, -0.62], [-0.2, -0.42], [-0.14, -0.14], [0.04, 0.12]], [[0.8, 0.6], [0.8, -1.8], [0.02, -1.62], [-0.06, -1.56], [-0.3, -1.5], [-0.3, 0.6]]), half(1, limb))), 'f', [[0.04, 0.02], [0.14, -0.36], [0.33, -0.7], [0.27, -1.24], [-0.02, -1.27], [-0.16, -0.78], [0.14, -0.36]], [[0.33, -0.7], [0.7, -0.52]], [[-0.02, -1.27], [-0.04, -1.6]]), 'f', [0.3, 0.12, 0.016, 1.9], [0.24, -1.42, 0.012], [-0.24, -1.4, 0.012])],
  thighBack: ['thigh', 'white', 1, seams(plate(thigh, 0.025, 0.065, all(outline([[0.2, 0.3], [0.4, 0.34], [0.8, 0.1], [0.8, -1.8], [-0.6, -1.8], [-0.6, -0.6], [-0.2, -0.36], [0.04, -0.1]], [[0.4, 0.6], [0.02, 0.5], [-0.2, 0.1], [-0.8, -0.08], [-0.8, -1.3], [-0.2, -1.38], [-0.06, -1.54], [0.4, -1.62]]), half(-1, limb))), 's', [[0.1, -0.5], [-0.12, -0.62], [-0.12, -1.02], [0.1, -1.14]], [[-0.12, -0.62], [-0.6, -0.5]], [[-0.12, -1.02], [-0.6, -1.1]])],
  thighStrip: ['thigh', 'navy', 1, plate(thigh, 0.002, 0.05, all(outline([[0.03, 0.12], [-0.15, -0.14], [-0.21, -0.42], [-0.31, -0.61], [-0.6, -0.65], [-0.6, -0.46], [-0.33, -0.36], [-0.27, -0.1], [-0.12, 0.16]], null), (x, y, z) => -0.12 - z))],
  thighCore: ['thigh', 'black', 1, inside(thigh, 0.045, -1.6, 0.2)],

  // Origin: knee
  kneeGuard: ['shin', 'white', 1, pins(plate(guard, 0.03, 0.08, (() => { const [o, a, b] = [[[-0.2, 0.38], [0.2, 0.38], [0.31, 0.1], [0.3, -0.42], [0.15, -0.94], [-0.15, -0.94], [-0.3, -0.42], [-0.31, 0.1]], [[-0.17, 0.5], [0.17, 0.5], [0.2, 0.2], [0.125, -0.14], [0.19, -0.5], [0.12, -0.625], [-0.12, -0.625], [-0.19, -0.5], [-0.125, -0.14], [-0.2, 0.2]], null].map((p) => p && poly(p)); return (x, y, z) => max(o(x, y), -a(x, y) + 0.006, 0.1 - z, b ?? -9); })()), 'f', [0, -0.74, 0.013])],
  kneeTop: ['shin', 'navy', 1, plate(guard, 0.034, 0.08, front([[-0.164, 0.385], [0.164, 0.385], [0.193, 0.2], [0.12, -0.13], [-0.12, -0.13], [-0.193, 0.2]], 0.1))],
  kneeLow: ['shin', 'slate', 1, plate(guard, 0.026, 0.07, front([[-0.12, -0.15], [0.12, -0.15], [0.184, -0.5], [0.117, -0.618], [-0.117, -0.618], [-0.184, -0.5]], 0.1))],
  shinFront: ['shin', 'white', 1, pins(seams(plate(shin, 0.025, 0.065, all(outline([[-0.7, 0], [0.7, 0], [0.7, -2.3], [0.3, -2.22], [0.18, -2.04], [0.11, -1.9], [-0.11, -1.9], [-0.18, -2.04], [-0.3, -2.22], [-0.7, -2.3]], [[0.8, -0.5], [0.12, -0.42], [0.02, -0.34], [-0.2, -0.32], [-0.2, -2.2], [0, -2.24], [0.8, -2.3]]), half(1, ramp([[0, -0.02], [-0.7, 0.02], [-1.3, -0.04], [-2, -0.02]])))), 'f', [[-0.5, -0.6], [-0.24, -0.8], [-0.16, -1.0], [0.16, -1.0], [0.24, -0.8], [0.5, -0.6]], [[-0.13, -1.0], [-0.13, -1.56], [-0.1, -1.61], [0.1, -1.61], [0.13, -1.56], [0.13, -1.0]]), 'f', [0, -1.77, 0.013, 3], [0.19, -1.16, 0.01], [-0.19, -1.16, 0.01])],
  calf: ['shin', 'white', 1, seams((x, y, z) => { const d = plate(shin, 0.025, 0.065, all(outline(null, [[0.3, -0.33], [-0.02, -0.33], [-0.2, -0.4], [-0.8, -0.56], [-0.8, -2.0], [-0.2, -2.12], [0.3, -2.24]]), half(-1, ramp([[0, -0.02], [-0.7, 0.02], [-1.3, -0.04], [-2, -0.02]]))))(x, y, z); return d > 0.05 ? d : not(d, max(calfNotch(z, y), 0.05 - x), 0.006); }, 's', [[-0.27, -1.0], [-0.7, -0.86]], [[-0.04, -1.5], [-0.14, -1.62], [-0.14, -2.2]])],
  calfNavy: ['shin', 'navy', 1, plate(shin, 0.012, 0.05, (x, y, z) => max(calfNotch(z, y) + 0.008, 0.05 - x))],
  shinCore: ['shin', 'black', 1, inside(shin, 0.045, -2.02, -0.2)],

  // Origin: ankle
  toe: ['foot', 'white', 1, seams(plate(boot, 0, 0.07, outline(null, [[1.1, -0.7], [1.1, 0], [0.62, 0], [0.57, -0.34], [0.3, -0.44], [0.26, -0.7]])), 's', [[0.9, -0.49], [0.3, -0.49]])],
  instep: ['foot', 'white', 1, pins(seams(plate(boot, 0.01, 0.07, outline([[-0.17, 0.3], [0.17, 0.3], [0.17, -0.5], [-0.17, -0.5]], [[0.605, 0], [0.558, -0.33], [0.3, -0.425], [0.2, -0.2], [0.09, 0.3]])), 'f', [[-0.1, -0.4], [-0.07, -0.12], [0.07, -0.12], [0.1, -0.4]]), 'f', [0, -0.285, 0.028, 0.5])],
  bootNavy: ['foot', 'navy', 1, plate(boot, -0.008, 0.06, all(outline(null, [[0.45, -0.4], [0.28, -0.45], [-0.06, -0.42], [-0.14, -0.1], [0.1, 0.12], [0.3, 0.1]]), (x) => 0.1 - abs(x)))],
  heel: ['foot', 'white', 1, pins(plate(boot, 0.005, 0.07, outline(null, [[0.25, -0.7], [0.29, -0.455], [-0.07, -0.43], [-0.16, -0.24], [-0.6, -0.12], [-0.6, -0.7]])), 's', [-0.2, -0.44, 0.032, 1.1])],
  heelFin: ['foot', 'white', 1, minus(fin([[-0.26, -0.24], [-0.33, 0.04], [-0.42, 0.13], [-0.5, 0.06], [-0.5, -0.12], [-0.38, -0.28]], 0.055, 0.1), (x, y, z) => hypot(y - 0.02, z + 0.42) - 0.024)],
  footCore: ['foot', 'black', 1, (x, y, z) => boot(x, y, z) + 0.055],
};

/** Surface nets: one vertex per cell the surface crosses. */
function mesh(f, lo, hi, h) {
  const n = lo.map((v, i) => Math.ceil((hi[i] - v) / h) + 1);
  const at = (i, j, k) => i + n[0] * (j + n[1] * k);
  const v = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) v[at(i, j, k)] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  const id = new Int32Array(v.length).fill(-1);
  const pos = [];
  const idx = [];
  const grad = (x, y, z, e = 0.002) => {
    const g = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)];
    const l = hypot(...g) || 1;
    return [g[0] / l, g[1] / l, g[2] / l, l / (2 * e)];
  };
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let [sx, sy, sz, c] = [0, 0, 0, 0];
    const edge = (a, b, c0, d0, e0, f0) => {
      const [p, q] = [v[at(i + a, j + b, k + c0)], v[at(i + d0, j + e0, k + f0)]];
      if (p < 0 === q < 0) return;
      const t = p / (p - q);
      sx += a + (d0 - a) * t; sy += b + (e0 - b) * t; sz += c0 + (f0 - c0) * t; c++;
    };
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { edge(0, a, b, 1, a, b); edge(a, 0, b, a, 1, b); edge(a, b, 0, a, b, 1); }
    if (!c) continue;
    let p = [lo[0] + (i + sx / c) * h, lo[1] + (j + sy / c) * h, lo[2] + (k + sz / c) * h];
    for (let s = 0; s < 3; s++) { const g = grad(...p); const d = clamp(f(...p) / max(0.5, g[3]), -h * 0.4, h * 0.4); p = p.map((q, m) => q - g[m] * d); }
    id[at(i, j, k)] = pos.length / 3;
    pos.push(...p);
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const a = v[at(i, j, k)] < 0;
    const quad = (b, p, q, r, s) => { if (a === b < 0) return; (a ? [p, q, r, p, r, s] : [p, r, q, p, s, r]).forEach((t) => idx.push(id[t])); };
    quad(v[at(i + 1, j, k)], at(i, j - 1, k - 1), at(i, j, k - 1), at(i, j, k), at(i, j - 1, k));
    quad(v[at(i, j + 1, k)], at(i - 1, j, k - 1), at(i - 1, j, k), at(i, j, k), at(i, j, k - 1));
    quad(v[at(i, j, k + 1)], at(i - 1, j - 1, k), at(i, j - 1, k), at(i, j, k), at(i - 1, j, k));
  }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx), grad };
}

await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready]);
const reach = { head: [[-0.5, 0, -0.6], [0.5, 1.3, 0.6]], torso: [[-1.05, -0.2, -0.85], [1.05, 2.5, 0.85]], pad: [[-0.6, -1, -0.7], [0.8, 0.7, 0.7]], hips: [[-0.7, -0.7, -0.5], [0.7, 0.6, 0.5]], thigh: [[-0.7, -1.8, -0.7], [0.8, 0.55, 0.7]], shin: [[-0.7, -2.4, -0.8], [0.7, 0.6, 0.7]], foot: [[-0.4, -0.7, -0.7], [0.4, 0.4, 1.15]], shoulder: [[-0.5, -1.4, -0.55], [0.6, 0.1, 0.55]], elbow: [[-0.5, -1.25, -0.65], [0.6, 0.5, 0.6]], wrist: [[-0.15, -0.4, -0.2], [0.2, 0.1, 0.2]] };
/** Mesh one part and pack it. */
function sculpt(name) {
  const [joint, colour, pair, f] = parts[name];
  // Find the part, then mesh only its own box.
  const [min0, max0] = reach[joint];
  const lo = [9, 9, 9];
  const hi = [-9, -9, -9];
  for (let x = min0[0]; x < max0[0]; x += 0.03) for (let y = min0[1]; y < max0[1]; y += 0.03) for (let z = min0[2]; z < max0[2]; z += 0.03)
    if (f(x, y, z) < 0.02) [x, y, z].forEach((c, a) => { lo[a] = min(lo[a], c); hi[a] = max(hi[a], c); });
  if (lo[0] > hi[0]) throw new Error(`${name} is empty`);
  if (lo.some((c, i) => c < min0[i] + 0.02) || hi.some((c, i) => c > max0[i] - 0.05)) throw new Error(`${name} is cut off by reach.${joint}: ${lo.map((c) => c.toFixed(2))} to ${hi.map((c) => c.toFixed(2))}`);
  if (pair && !wrapped.has(joint) && lo[0] < 0) throw new Error(`${name} crosses to the other side`);
  const fine = joint === 'head'; // seen closest
  const plain = colour === 'black' && name.endsWith('Core'); // hidden under the shells
  const h = plain ? 0.024 : fine ? 0.0055 : 0.0078;
  const m = mesh(f, lo.map((c) => c - 0.05), hi.map((c) => c + 0.05), h);
  const [small, err] = MeshoptSimplifier.simplify(m.idx, m.pos, 3, 60, plain ? 0.006 : fine ? 0.0012 : 0.002, ['ErrorAbsolute', 'Prune']);
  // Normals are read just inside each triangle, so machined edges stay crisp and curves stay smooth.
  const at = (o) => [m.pos[o * 3], m.pos[o * 3 + 1], m.pos[o * 3 + 2]];
  const made = new Map();
  const verts = [];
  const index = new Uint32Array(small.length);
  for (let t = 0; t < small.length; t += 3) {
    const tri = [at(small[t]), at(small[t + 1]), at(small[t + 2])];
    const mid = [0, 1, 2].map((a) => (tri[0][a] + tri[1][a] + tri[2][a]) / 3);
    for (let c = 0; c < 3; c++) {
      const q = tri[c];
      const len = hypot(mid[0] - q[0], mid[1] - q[1], mid[2] - q[2]) || 1;
      const k = min(0.5, 0.012 / len);
      const n = m.grad(...q.map((v, a) => v + (mid[a] - v) * k), 0.0015).slice(0, 3);
      const same = made.get(small[t + c]) ?? [];
      let hit = same.find((v) => verts[v].n[0] * n[0] + verts[v].n[1] * n[1] + verts[v].n[2] * n[2] > 0.985);
      if (hit === undefined) { hit = verts.length; verts.push({ q, n }); same.push(hit); made.set(small[t + c], same); }
      index[t + c] = hit;
    }
  }
  const [order, count] = MeshoptEncoder.reorderMesh(index, true, true); // also renumbers index
  const pn = new Int16Array(count * 6); // x y z, then the normal
  verts.forEach(({ q, n }, o) => {
    if (order[o] === 0xffffffff) return;
    pn.set(q.map((c) => Math.round(c * 8000)), order[o] * 6);
    pn.set(n.map((c) => Math.round(c * 250) * 128), order[o] * 6 + 3);
  });
  if (count > 65535 || !index.length || pn.every((c) => c === 0)) throw new Error(`${name}: bad mesh`);
  const pack = (a, n, size, mode) => MeshoptEncoder.encodeGltfBuffer(new Uint8Array(a.buffer), n, size, mode);
  return { name, joint, colour, pair, v: count, i: index.length, p: pack(pn, count, 12, 'ATTRIBUTES'), x: pack(Uint16Array.from(index), index.length, 2, 'TRIANGLES'), note: `${m.idx.length / 3} -> ${index.length / 3} triangles, error ${err.toFixed(4)}` };
}

if (!isMainThread) parentPort.on('message', (name) => parentPort.postMessage(sculpt(name)));
else {
  // Share the parts out over a few cores
  const names = Object.keys(parts);
  const todo = [...names];
  const done = {};
  await Promise.all(Array.from({ length: Math.min(8, availableParallelism()) }, () => new Promise((ok, fail) => {
    const w = new Worker(new URL(import.meta.url));
    const next = () => { const n = todo.shift(); if (n) w.postMessage(n); else { w.terminate(); ok(); } };
    w.on('message', (r) => { done[r.name] = r; next(); });
    w.on('error', fail);
    next();
  })));
  const header = {};
  const chunks = [];
  let offset = 0;
  const push = (b) => { const pad = Buffer.alloc((4 - (b.length % 4)) % 4); chunks.push(Buffer.from(b), pad); const o = offset; offset += b.length + pad.length; return [o, b.length]; };
  let total = 0;
  for (const name of names) {
    const { p, x, note, name: _, ...rest } = done[name];
    header[name] = { ...rest, p: push(p), x: push(x) };
    total += rest.i / 3;
    if (process.argv.includes('-v')) console.log(name.padEnd(13), note);
  }
  let head = JSON.stringify(header);
  head += ' '.repeat((4 - (head.length % 4)) % 4);
  const size = Buffer.alloc(4);
  size.writeUInt32LE(head.length);
  writeFileSync(new URL('../public/assets/scene/robot.bin', import.meta.url), Buffer.concat([size, Buffer.from(head), ...chunks]));
  console.log(`${names.length} shapes, ${total} triangles, ${(offset / 1024).toFixed(0)} KB`);
}
