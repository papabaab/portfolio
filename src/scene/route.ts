// The journey across the motherboard. Plain numbers only, so scripts/check-route.ts can test it without a browser.

export type P2 = [number, number];
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const ease = (v: number, a: number, b: number) => { const x = clamp((v - a) / (b - a)); return x * x * (3 - 2 * x); };

/** Where each component stands: processor, fan, memory, power, disk, graphics card, network, second processor. */
export const STATIONS: P2[] = [[0, 0], [9, -18], [0, -36], [-9, -54], [0, -72], [9, -90], [0, -108], [-8, -126]];

/** Ground each component covers, from its station: x from, x to, z from, z to. scripts/check-route.ts checks it. */
export const GROUND: [number, number, number, number][] = [
  [-2.4, 2.4, -2.4, 2.4], [-5, 6.7, -3.5, 3.5], [-5, 5, -5.7, 2], [-6.8, 5.6, -4.9, 3], [-3.6, 5.9, -3.6, 5.3], [-6.5, 7.9, -3.6, 3.6], [-6.8, 6.8, -7.2, 2.2], [-2.4, 2.4, -2.4, 2.4],
];
export const covered = (x: number, z: number, margin: number) => STATIONS.some(([sx, sz], i) => x - sx > GROUND[i][0] - margin && x - sx < GROUND[i][1] + margin && z - sz > GROUND[i][2] - margin && z - sz < GROUND[i][3] + margin);

/** The main track between two stations: straight, 45 degree bend, straight. */
export const LEGS = STATIONS.slice(1).map(([x1, z1], i) => {
  const [x0, z0] = STATIONS[i];
  const straight = (z0 - z1 - Math.abs(x1 - x0)) / 2;
  const pts: P2[] = [[x0, z0], [x0, z0 - straight], [x1, z1 + straight], [x1, z1]];
  const cum = [0, 0, 0, 0];
  for (let p = 1; p < 4; p++) cum[p] = cum[p - 1] + Math.hypot(pts[p][0] - pts[p - 1][0], pts[p][1] - pts[p - 1][1]);
  return { pts, cum };
});
const starts = LEGS.reduce((all, l) => [...all, all[all.length - 1] + l.cum[3]], [0]);

/** Point at k (0 to 1) along a leg. Leg -1 is "still at the first station". */
export function way(leg: number, k: number): P2 {
  if (leg < 0) return STATIONS[0];
  const { pts, cum } = LEGS[leg];
  const d = clamp(k) * cum[3];
  const i = d < cum[1] ? 0 : d < cum[2] ? 1 : 2;
  const q = (d - cum[i]) / (cum[i + 1] - cum[i]);
  return [lerp(pts[i][0], pts[i + 1][0], q), lerp(pts[i][1], pts[i + 1][1], q)];
}
/** Parts that stand on the track, taller than the ball flies: how far along the leg they start and end, and their top. scripts/check-route.ts checks it. */
const TALL: Record<number, [from: number, to: number, top: number]> = { 2: [2, 7.4, 2.12], 3: [3.2, 5.6, 0.78], 6: [2, 6.4, 1.42] }; // the memory modules; the row at the edge of the power part; the metal shield of the network part
/** How high the underside of the crystal ball has to be there, and how much that counts: 0 to 1. */
export function hop(leg: number, k: number): [height: number, share: number] {
  if (!TALL[leg]) return [0, 0];
  const [from, to, top] = TALL[leg];
  const d = k * LEGS[leg].cum[3];
  return [top + 0.22, ease(d, 0, from - 0.3) * (1 - ease(d, to, to + 4))];
}
/** Where the ball is on the leg. The camera may be ahead: the robot stays on its station until it has folded into the ball (packed: 0 to 1), and is on the next one before it opens. */
export const ride = (run: number, packed: number, leaving: boolean) => (leaving ? run * packed : 1 - (1 - run) * packed);
/** Distance travelled since the first station. */
export const travelled = (leg: number, k: number) => (leg < 0 ? 0 : starts[leg] + k * LEGS[leg].cum[3]);
/** The same distance for any height on the board, so whole areas light up as the current passes. */
export function distanceAt(z: number) {
  if (z >= 0) return 0;
  const leg = LEGS.findIndex((l) => z > l.pts[3][1]);
  if (leg < 0) return starts[LEGS.length] + (STATIONS[LEGS.length][1] - z);
  const { pts, cum } = LEGS[leg];
  const i = z > pts[1][1] ? 0 : z > pts[2][1] ? 1 : 2;
  return starts[leg] + lerp(cum[i], cum[i + 1], (z - pts[i][1]) / (pts[i + 1][1] - pts[i][1]));
}
/** Distance from the main track. */
export function offTrack(x: number, z: number) {
  let best = Infinity;
  for (const { pts } of LEGS) for (let i = 0; i < 3; i++) {
    const [[ax, az], [bx, bz]] = [pts[i], pts[i + 1]];
    const t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2));
    best = Math.min(best, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t));
  }
  return best;
}
export const offStation = (x: number, z: number) => Math.min(...STATIONS.map(([a, b]) => Math.hypot(x - a, z - b)));

/** Camera at each stop of the page: azimuth, elevation, distance, target height. */
export const VIEWS: [number, number, number, number][] = [
  [-0.42, 0.1, 12.6, 2.5], // hero
  [0.7, 0.4, 14, 1.95], // story title
  [-0.34, 0.3, 13.4, 2.0], // fan
  [0.42, 0.2, 11.2, 2.45], // memory
  [-0.5, 0.42, 12.6, 1.1], // power and city
  [0.36, 0.34, 13.4, 1.95], // disk
  [-0.36, 0.3, 13.2, 2.05], // graphics card
  [0.3, 0.24, 13.6, 2.15], // network
  [-0.22, 0.08, 10.2, 2.9], // second processor
];
export const LAST = VIEWS.length - 1;

/** Where we are between two stops. trip: 0 to 1 while travelling; run: how far along the track the camera is. */
export function moment(at: number) {
  const s = clamp(at, 0, LAST);
  const k = clamp(Math.ceil(s), 1, LAST);
  const f = s - (k - 1);
  const leg = k - 2; // the first two stops share the processor
  const trip = leg < 0 ? 0 : clamp((f - 0.35) / 0.6);
  return { k, f, leg, trip, run: ease(trip, 0.04, 0.88) };
}

/** Camera position and target. stretch pulls it back on narrow screens; extra is the live drift and cursor. */
export function cameraAt(at: number, stretch = 1, extra = { az: 0, el: 0, far: 0 }) {
  const { k, f, leg, trip, run } = moment(at);
  const e = lerp(f, ease(f, 0.3, 1), 0.72);
  const [az, el, dist, ty] = VIEWS[k - 1].map((a, n) => lerp(a, VIEWS[k][n], e));
  // On the way: drop behind the light and chase it, then rise over the next component as it wakes up.
  const chase = ease(trip, 0, 0.24) * (1 - ease(trip, 0.62, 0.95));
  const over = ease(trip, 0.5, 0.76) * (1 - ease(trip, 0.8, 1));
  let heading = 0;
  let focus: P2 = STATIONS[0];
  if (leg >= 0) {
    const [[x0, z0], [x1, z1]] = [STATIONS[leg], STATIONS[leg + 1]];
    heading = Math.atan2(x0 - x1, z0 - z1);
    // The camera rounds the corners that the track takes sharply.
    const near = [-0.12, -0.06, 0, 0.06, 0.12].map((d) => way(leg, run + d * Math.min(1, run * 8, (1 - run) * 8)));
    focus = [near.reduce((a, p) => a + p[0], 0) / 5, near.reduce((a, p) => a + p[1], 0) / 5];
  }
  const a = lerp(az, heading, chase * 0.9) + extra.az;
  const b = clamp(lerp(el, 0.28, chase) + over * 0.3 + extra.el, 0.03, 1.3);
  const far = dist * stretch * (1 - 0.3 * chase) + extra.far;
  const [height, share] = leg < 0 ? [0, 0] : hop(leg, run);
  const y = lerp(ty, 0.75, chase) - over * 0.3 + 0.22 + height * share * 0.62; // looks up while the ball hops
  const [x, z] = focus;
  return {
    eye: [x + Math.sin(a) * Math.cos(b) * far, y + Math.sin(b) * far, z + Math.cos(a) * Math.cos(b) * far] as [number, number, number],
    target: [x, y, z] as [number, number, number],
    azimuth: a,
    chase,
    roll: leg < 0 ? 0 : Math.sin(run * Math.PI * 2) * 0.07 * Math.sign(STATIONS[leg + 1][0] - STATIONS[leg][0]),
  };
}
