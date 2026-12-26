import * as THREE from 'three';
import { day, makeCanvas } from './studio';
import { pause } from './warm';
import {
  battery, canPart, chip, choke, CODES, coil, crystal, diode, finishMaterial, flatChip, GOLD, grain, header, led, merge, Part, resistorPart, row, shield, smallTransistor,
  socket, STEEL, tantalum, TIN, tiny, toroid, transistor, wound, simpler } from './parts';

// The circuit board: a set of real circuit layouts, 4 by 4 units each. Every layout places its parts, then a small
// router draws a track from each pin, keeping clear of everything else. The same layout paints the board
// (copper, gold, white print, shade) and returns the 3D parts, so each part sits on its own pads.

export const CELL = 4;
const STEP = 0.1; // distance between tracks
const N = CELL / STEP;
const TRACK = 0.042;
/** Tracks cross from one layout to the next at these places on every side. */
const PORTS = [-0.65, -0.55, -0.45, -0.35, 0.35, 0.45, 0.55, 0.65];

type P2 = [number, number];
const cellOf = (v: number) => Math.round((v + CELL / 2) / STEP - 0.5);
const placeOf = (i: number) => (i + 0.5) * STEP - CELL / 2;

function makeTile(px: number, rand: () => number) {
  const sheet = () => {
    const c = makeCanvas();
    c.width = c.height = px;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.fillStyle = '#000';
    g.fillRect(0, 0, px, px);
    g.translate(px / 2, px / 2);
    g.scale(px / CELL, px / CELL);
    g.lineJoin = g.lineCap = 'round';
    return g;
  };
  const copper = sheet(); // tracks under the varnish
  const top = sheet(); // red: shade under parts, green: bare gold, blue: white print
  const taken = new Uint8Array(N * N);
  const free = (i: number, j: number) => i >= lim[0] && i <= lim[1] && j >= lim[2] && j <= lim[3] && !taken[j * N + i];
  let lim = [0, N - 1, 0, N - 1];
  let [ox, oz] = [0, 0];
  let geo: THREE.BufferGeometry[] = [];
  const tracks: { pts: P2[]; w: number }[] = [];
  const vias: P2[] = [];
  const pads: { x: number; z: number; w: number; d: number; round?: boolean }[] = [];
  const prints: (() => void)[] = [];
  const shades: { x: number; z: number; w: number; d: number; tall: number }[] = [];
  const pins: { i: number; j: number; out: P2; used: boolean }[] = [];
  const count: Record<string, number> = {};
  const serial = Math.floor(rand() * 60) + 10;

  const text = (t: string, x: number, z: number, size: number, turn = 0) => prints.push(() => {
    top.save(); top.translate(x, z); top.rotate(turn); top.font = `600 ${size}px "Chakra Petch", Arial, sans-serif`; top.textAlign = 'center'; top.textBaseline = 'middle'; top.fillText(t, 0, 0); top.restore();
  });
  /** Put a part down. turn: quarter turns. */
  const put = (part: Part, px0: number, pz0: number, turn = 0) => {
    const [x, z] = [px0 + ox, pz0 + oz];
    const spin = ([a, b]: P2): P2 => (turn === 0 ? [a, b] : turn === 1 ? [b, -a] : turn === 2 ? [-a, -b] : [-b, a]);
    const flip = (w: number, d: number): P2 => (turn % 2 ? [d, w] : [w, d]);
    geo.push(...part.geo.map((g) => g.rotateY((turn * Math.PI) / 2).translate(px0, 0, pz0)));
    const [bw, bd] = flip(...part.body);
    for (let j = cellOf(z - bd / 2 + 0.02); j <= cellOf(z + bd / 2 - 0.02); j++) for (let i = cellOf(x - bw / 2 + 0.02); i <= cellOf(x + bw / 2 - 0.02); i++) if (i >= 0 && j >= 0 && i < N && j < N) taken[j * N + i] = 1;
    shades.push({ x, z, w: bw, d: bd, tall: part.tall });
    for (const p of part.pads) {
      const [a, b] = spin([p.x, p.z]);
      const [w, d] = flip(p.w, p.d);
      pads.push({ x: x + a, z: z + b, w, d, round: p.round });
      const out = p.out ? spin(p.out) : ([0, 1] as P2);
      const [i, j] = [cellOf(x + a), cellOf(z + b)];
      if (i >= 0 && j >= 0 && i < N && j < N) taken[j * N + i] = 1;
      pins.push({ i, j, out: [Math.round(out[0]), Math.round(out[1])], used: false });
    }
    if (part.ref) {
      count[part.ref] = (count[part.ref] ?? serial) + 1;
      const [tx, tz] = [x + (bw > 0.5 ? bw / 2 - 0.12 : 0), z - bd / 2 - (part.outline ? 0.24 : 0.1)];
      if (tz - 0.05 > placeOf(lim[2]) && tx - 0.12 > placeOf(lim[0]) && tx + 0.12 < placeOf(lim[1])) text(`${part.ref}${count[part.ref]}`, tx, tz, part.outline ? 0.09 : 0.07);
    }
    if (part.outline) prints.push(() => {
      const [w, d] = [bw / 2 + 0.05, bd / 2 + 0.05];
      const c = Math.min(0.2, w * 0.4);
      top.lineWidth = 0.016;
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { top.beginPath(); top.moveTo(x + sx * w, z + sz * (d - c)); top.lineTo(x + sx * w, z + sz * d); top.lineTo(x + sx * (w - c), z + sz * d); top.stroke(); }
      top.beginPath(); top.arc(x - w - 0.05, z + d + 0.05, 0.025, 0, 7); top.fill();
    });
  };

  /** Cheapest way from a cell to any goal, in eight directions, with few bends. */
  const cost = new Float32Array(N * N);
  const from = new Int16Array(N * N);
  const DIRS: P2[] = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const route = (i0: number, j0: number, heading: P2 | null, goal: (i: number, j: number, steps: number) => boolean, max = 90): P2[] | null => {
    cost.fill(Infinity);
    const first = j0 * N + i0;
    cost[first] = 0;
    from[first] = -1;
    const queue: number[][] = Array.from({ length: max * 10 + 40 }, () => []);
    queue[0].push(first);
    for (let c = 0; c < max * 10; c++) for (const at of queue[c]) {
      if (Math.floor(cost[at] * 10) !== c) continue;
      const [i, j] = [at % N, Math.floor(at / N)];
      if (at !== first && goal(i, j, cost[at])) {
        const path: P2[] = [];
        for (let k = at; k !== -1; k = from[k] < 0 ? -1 : k - DIRS[from[k]][1] * N - DIRS[from[k]][0]) path.push([k % N, Math.floor(k / N)]);
        path.forEach(([a, b]) => { taken[b * N + a] = 1; });
        return path.reverse();
      }
      const back = from[at];
      for (let d = 0; d < 8; d++) {
        const [dx, dz] = DIRS[d];
        if (at === first && heading && (dx !== heading[0] || dz !== heading[1])) continue;
        const [a, b] = [i + dx, j + dz];
        const last = goal(a, b, 99) && a >= lim[0] && b >= lim[2] && a <= lim[1] && b <= lim[3];
        if (!last && !free(a, b)) continue;
        if (dx && dz && (!free(a, j) || !free(i, b))) continue; // no squeezing between two tracks
        const bend = back < 0 ? 0 : Math.min((d - back + 8) % 8, (back - d + 8) % 8);
        if (bend > 2) continue;
        const next = cost[at] + (dx && dz ? 1.41 : 1) + bend * 0.7;
        const n = b * N + a;
        if (next < cost[n] - 0.001) { cost[n] = next; from[n] = d; queue[Math.floor(next * 10)]?.push(n); }
      }
    }
    return null;
  };
  const lay = (path: P2[], w = TRACK) => tracks.push({ pts: path.map(([i, j]) => [placeOf(i), placeOf(j)]), w });
  const via = ([i, j]: P2) => { vias.push([placeOf(i), placeOf(j)]); taken[j * N + i] = 1; };
  /** End a track in a hole to another layer, a few steps away. */
  const drop = (i: number, j: number, heading: P2 | null, near: number) => {
    const path = route(i, j, heading, (_a, _b, steps) => steps >= near && steps < 99, near + 6);
    if (path) { lay(path); via(path[path.length - 1]); }
    return !!path;
  };
  /** Connect everything that is on the board now. ports: how many tracks go on to the next layouts. */
  const connect = (ports: boolean, loose = 0.8) => {
    if (ports) {
      const doors = PORTS.flatMap((p): { i: number; j: number; go: P2 }[] => [
        { i: cellOf(p), j: 0, go: [0, 1] }, { i: cellOf(p), j: N - 1, go: [0, -1] }, { i: 0, j: cellOf(p), go: [1, 0] }, { i: N - 1, j: cellOf(p), go: [-1, 0] },
      ]).sort((a, b) => Math.abs(Math.min(a.i, a.j) - 20) - Math.abs(Math.min(b.i, b.j) - 20));
      for (const d of doors) taken[d.j * N + d.i] = 1;
      for (const d of doors) {
        const wish = pins.filter((p) => !p.used).map((p) => ({ p, away: Math.abs(p.i - d.i) + Math.abs(p.j - d.j) + (p.out[0] * d.go[0] + p.out[1] * d.go[1] > 0 ? 14 : 0) })).sort((a, b) => a.away - b.away).slice(0, 3);
        const edge: P2 = [placeOf(d.i) - d.go[0] * STEP * 0.6, placeOf(d.j) - d.go[1] * STEP * 0.6];
        let done = false;
        for (const { p } of wish) {
          const [ti, tj] = [p.i + p.out[0], p.j + p.out[1]];
          if (!free(ti, tj)) continue;
          const path = route(d.i, d.j, d.go, (i, j) => i === ti && j === tj, 70);
          if (!path) continue;
          p.used = done = true;
          lay([...path, [p.i, p.j]]);
          tracks[tracks.length - 1].pts.unshift(edge);
          break;
        }
        if (!done && drop(d.i, d.j, d.go, 2 + Math.floor(rand() * 5))) { tracks[tracks.length - 1].pts.unshift(edge); done = true; }
        if (!done) tracks.push({ pts: [edge, [placeOf(d.i), placeOf(d.j)]], w: TRACK });
      }
    }
    for (const p of pins) {
      if (p.used || rand() > loose) continue;
      p.used = true;
      if (!free(p.i + p.out[0], p.j + p.out[1])) continue;
      drop(p.i, p.j, p.out, 2 + Math.floor(rand() * 4));
    }
  };
  /** Free-standing holes that tie the copper sheets together. */
  const stitch = (n: number) => { for (let k = 0; k < n; k++) { const [i, j] = [lim[0] + 1 + Math.floor(rand() * (lim[1] - lim[0] - 1)), lim[2] + 1 + Math.floor(rand() * (lim[3] - lim[2] - 1))]; if (free(i, j) && free(i + 1, j) && free(i, j + 1)) via([i, j]); } };
  /** Work inside one square of 1 or 2 units; its parts are returned on their own. */
  const inside = (k: number, size: number, draw: () => void) => {
    const n = CELL / size;
    const [a, b] = [k % n, Math.floor(k / n)];
    [ox, oz] = [a * size + size / 2 - 2, b * size + size / 2 - 2];
    lim = [a * size * 10, (a + 1) * size * 10 - 1, b * size * 10, (b + 1) * size * 10 - 1];
    geo = [];
    pins.length = 0;
    draw();
    connect(false, 0.9);
    stitch(2 * size * size);
    return geo;
  };

  /** Square unit that takes in the four tracks of a neighbour and ends them in holes. */
  const landing = (k: number) => [3, 4, 5, 6].forEach((c, n) => {
    const [i, j] = [(k % 4) * 10 + c, Math.floor(k / 4) * 10 + [2, 4, 5, 3][n]];
    tracks.push({ pts: [[placeOf(i), Math.floor(k / 4) - 2], [placeOf(i), placeOf(j)]], w: TRACK });
    vias.push([placeOf(i), placeOf(j)]);
  });

  const paint = (into: Uint8Array, at: number) => {
    // A sheet of copper everywhere, cut away round each track
    copper.fillStyle = 'rgb(88,88,88)';
    copper.fillRect(-CELL / 2, -CELL / 2, CELL, CELL);
    const strokes = (extra: number, colour: string) => {
      copper.strokeStyle = copper.fillStyle = colour;
      for (const { pts, w } of tracks) { copper.lineWidth = w + extra; copper.beginPath(); pts.forEach(([x, z], i) => (i ? copper.lineTo(x, z) : copper.moveTo(x, z))); copper.stroke(); }
      for (const [x, z] of vias) { copper.beginPath(); copper.arc(x, z, 0.036 + extra / 2, 0, 7); copper.fill(); }
      for (const p of pads) copper.fillRect(p.x - p.w / 2 - extra / 2, p.z - p.d / 2 - extra / 2, p.w + extra, p.d + extra);
    };
    strokes(0.052, '#000');
    strokes(0, '#fff');
    // Bare gold, white print
    top.fillStyle = '#0f0';
    for (const p of pads) {
      if (p.round) { top.beginPath(); top.arc(p.x, p.z, p.w * 0.62, 0, 7); top.fill(); }
      else { top.beginPath(); top.roundRect(p.x - p.w / 2, p.z - p.d / 2, p.w, p.d, 0.012); top.fill(); }
    }
    for (const [x, z] of vias) { top.beginPath(); top.arc(x, z, 0.034, 0, 7); top.fill(); }
    top.globalCompositeOperation = 'lighter';
    top.fillStyle = top.strokeStyle = '#00f';
    prints.forEach((p) => p());
    top.globalCompositeOperation = 'source-over';
    // Drill holes, black inside
    for (const [x, z] of vias) { top.fillStyle = '#f00'; top.beginPath(); top.arc(x, z, 0.015, 0, 7); top.fill(); copper.fillStyle = '#000'; copper.beginPath(); copper.arc(x, z, 0.015, 0, 7); copper.fill(); }
    // Soft shade under and round each part. Drawn as the blurred shadow of a shape that lies outside the picture.
    // At a quarter of the size: blurring is slow, and nobody can tell on something this soft.
    const small = makeCanvas();
    small.width = small.height = px / 4;
    const soft = small.getContext('2d', { willReadFrequently: true })!;
    const k = px / 4 / CELL;
    soft.setTransform(k, 0, 0, k, px / 8, px / 8);
    soft.globalCompositeOperation = 'lighter';
    for (const s of shades) for (const [spread, power] of [[Math.min(0.07, 0.03 + s.tall * 0.15), 0.85], [Math.min(0.32, 0.05 + s.tall * 0.55), 0.5]]) {
      soft.shadowColor = `rgba(255,0,0,${power})`;
      soft.shadowBlur = spread * 2 * k;
      soft.shadowOffsetX = CELL * 3 * k;
      soft.fillStyle = '#f00';
      soft.fillRect(s.x - s.w / 2 - CELL * 3, s.z - s.d / 2, s.w, s.d);
    }
    top.globalCompositeOperation = 'lighter';
    top.drawImage(small, -CELL / 2, -CELL / 2, CELL, CELL);
    const [a, b] = [copper, top].map((g) => g.getImageData(0, 0, px, px).data);
    for (let i = 0; i < px * px * 4; i += 4) { into[at + i] = a[i]; into[at + i + 1] = b[i + 1]; into[at + i + 2] = b[i + 2]; into[at + i + 3] = 255 - b[i]; }
    for (const g of [copper, top, soft]) g.canvas.width = 0; // done with: gives the memory back now, not some time later
  };
  return { put, text, connect, stitch, inside, landing, paint, parts: () => geo };
}
type Tile = ReturnType<typeof makeTile>;

const [BLUE, SAND] = ['#5b8fae', '#c9ad7c'];
/** The layouts. often: how common; tall: kept away from the first processor; power: more common near the power stage. */
const LAYOUTS: { often: number; tall?: boolean; power?: boolean; draw: (t: Tile, rand: () => number) => void }[] = [
  // Main controller: large chip ringed by its capacitors
  { often: 4, draw: ({ put, text }) => {
    put(chip(1.55, 1.55, 14, 14, 0.1, ['TINKER', 'T-2010 VT', 'DKR 2215 77', '4F06 PAD'], TIN), 0.05, 0.05);
    for (const [x, z, r] of [[-1.35, -0.3, 0], [1.45, 0.4, 0], [1.45, -0.55, 0]]) put(row('c', 5, 0.16, 0.18), x, z, r);
    put(row('c', 6, 0.16, 0.18), -0.35, -1.4, 1); put(row('r', 4, 0.16, 0.18), 0.9, -1.4, 1);
    put(crystal(STEEL), -1.3, 1.35, 0); put(tiny('c', 0.18), -1.75, 1, 1); put(tiny('c', 0.18), -0.9, 0.98 + 0.4, 1);
    put(row('r', 7, 0.16, 0.18), 0.6, 1.5, 1); put(tantalum(), 1.55, 1.3, 1);
    text('T-2010', 1.4, -1.75, 0.11);
  } },
  // Two small chips and a mid-size one
  { often: 5, draw: ({ put }) => {
    put(chip(0.9, 0.9, 8, 8, 0.1, ['PD 118C', '35Q 9S'], GOLD), -0.85, -0.75);
    put(chip(1, 0.62, 5, 0, 0.2, ['MEM 24C08', 'T 2216']), 1, -0.95); put(chip(1, 0.62, 5, 0, 0.2, ['DRV 8833', 'T 2216']), 1.05, 0.9);
    put(row('c', 5, 0.15, 0.17), -1.72, 0.2); put(row('r', 6, 0.15, 0.17), -0.75, 0.3, 1); put(row('c', 4, 0.15, 0.17), 0.1, -1.5, 1);
    put(tantalum(), -1.35, 1.1); put(tantalum(), -1.35, 1.5); put(smallTransistor(), -0.4, 1.0); put(smallTransistor(), -0.4, 1.5); put(row('r', 4, 0.15, 0.17), 0.15, 1.2);
    put(diode(), 1.2, 0.0); put(led('#7ff0a0'), 1.7, -0.02 + 1.7, 1); put(tiny('r', 0.24), 1.2, -1.65);
  } },
  // Memory chips in a row
  { often: 4, draw: ({ put, text }) => {
    for (const x of [-1.2, 0, 1.2]) { put(flatChip(0.9, 1.25, ['TNK 8Gb', '3200 CL16', 'DKR 26']), x, -0.75); put(row('c', 5, 0.16, 0.17), x, 0.18, 1); }
    put(row('r', 9, 0.15, 0.17), -0.9, 0.75, 1); put(row('r', 9, 0.15, 0.17), 0.9, 0.75, 1);
    put(chip(1, 0.62, 5, 0, 0.2, ['TSM 1017', 'BK 77']), -1, 1.4); put(row('c', 6, 0.16, 0.24), 0.6, 1.4, 1); put(tantalum(), 1.6, 1.4, 1);
    text('CH-A', 0, -1.6, 0.12);
  } },
  // Power stage: inductors, transistors and capacitors side by side
  { often: 3, tall: true, power: true, draw: ({ put, text }) => {
    for (const [i, x] of [-1.35, -0.45, 0.45, 1.35].entries()) { put(choke(0.72, 'R22'), x, -1.1); put(transistor(), x, -0.15); put(canPart(0.24, 0.52), x, 1.0 + (i % 2) * 0.12); put(row('c', 3, 0.15, 0.18), x + 0.02, 0.45, 1); }
    put(row('c', 10, 0.16, 0.2), 0, 1.65, 1);
    text('VCORE', -1.5, 1.75, 0.12);
  } },
  // Tall capacitors and wound copper
  { often: 3, tall: true, power: true, draw: ({ put, text }) => {
    put(canPart(0.4, 0.86), -1.25, -1.15); put(canPart(0.4, 0.86), -0.2, -1.2); put(canPart(0.3, 0.7, '#14243f'), 0.8, -1.35); put(canPart(0.3, 0.7, '#14243f'), 1.55, -1.35);
    put(wound(toroid(0.36, 17), 0.5, 0.36), -1.15, 0.2); put(wound(coil(0.36, 0.42, 6), 0.42, 0.42), 0.1, 0.15); put(transistor(), 1.1, -0.25, 1); put(transistor(), 1.1, 0.4, 1);
    put(resistorPart(0.5, CODES[0], SAND), -1.2, 1.15); put(resistorPart(0.5, CODES[1], SAND), -1.2, 1.5); put(row('c', 5, 0.16, 0.2), 0, 1.2, 1); put(diode(), 0.9, 1.2); put(diode(), 0.9, 1.55); put(tantalum(), 1.6, 1.4, 1);
    text('12V IN', 0, 1.75, 0.12);
  } },
  // Resistors with colour codes, as in older and hobby electronics
  { often: 2, power: true, draw: ({ put, text }) => {
    [0, 1, 2, 0, 1].forEach((c, i) => put(resistorPart(0.52, CODES[c], i > 2 ? BLUE : SAND), -1.2, -1.5 + i * 0.4));
    [2, 1, 0].forEach((c, i) => put(resistorPart(0.52, CODES[c], SAND), 0.2 + i * 0.4, 1.25, 1));
    put(chip(1.4, 0.6, 7, 0, 0.2, ['TIMER 7555 PA']), 0.75, -1.1); put(crystal(GOLD), 0.55, -0.2); put(canPart(0.24, 0.5), 1.55, -0.1); put(diode(), -1.2, 0.8); put(diode(), -1.2, 1.2); put(diode(), -1.2, 1.6);
    put(row('c', 4, 0.16, 0.2), 1.6, 1.2); put(row('r', 6, 0.15, 0.17), 0.6, 0.4, 1); text('220R', -0.6, 0.45, 0.09);
  } },
  // Pin headers and a cable socket
  { often: 3, draw: ({ put, text }) => {
    put(header(8), -0.8, -1.3); put(socket(5), 1.15, -1.25); put(header(4), -1.2, 1.35);
    put(chip(0.9, 0.9, 8, 8, 0.1, ['USB HUB', 'P4 2019']), 0.35, 0.3); put(row('r', 7, 0.15, 0.17), -1.15, 0.0, 1); put(row('c', 5, 0.15, 0.17), 1.45, 0.3); put(row('c', 6, 0.15, 0.17), 0.6, 1.35, 1); put(tantalum(), 1.5, 1.5); put(smallTransistor(), -1.5, 0.55); put(smallTransistor(), -1, 0.55);
    text('FRONT PANEL', -0.8, -1.78, 0.11); text('JP2', -1.2, 1.8, 0.1);
  } },
  // Radio module under a steel cover
  { often: 3, draw: ({ put, text }) => {
    put(shield(1.7, 1.35), -0.75, -0.75); put(crystal(GOLD), 1.1, -1.45); put(flatChip(0.8, 0.8, ['PWR', '3835'], true), 1.15, -0.4);
    put(row('c', 5, 0.15, 0.17), 0.45, -0.7); put(row('c', 9, 0.15, 0.17), -0.8, 0.5, 1); put(row('r', 5, 0.15, 0.17), 1.15, 0.5, 1); put(chip(1, 0.62, 5, 0, 0.2, ['AUD 5532']), -1, 1.3); put(row('c', 4, 0.16, 0.24), 0.2, 1.3, 1); put(wound(coil(0.2, 0.22, 4), 0.24, 0.22), 1.1, 1.25); put(led('#9fd8ff'), 1.7, 1.6);
    text('ANT', -1.6, -1.75, 0.1);
  } },
  // Fields of the smallest parts
  { often: 5, draw: ({ put, text }, rand) => {
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
      const [x, z] = [-1.45 + a * 0.97, -1.45 + b * 0.97];
      const pick = Math.floor(rand() * 6);
      if (pick < 3) put(row(pick === 1 ? 'r' : 'c', 4, 0.15, pick === 2 ? 0.24 : 0.17), x, z, Math.floor(rand() * 2));
      else if (pick === 3) put(flatChip(0.5, 0.5, ['A7', '26']), x, z);
      else if (pick === 4) { put(smallTransistor(), x - 0.17, z - 0.15); put(smallTransistor(), x + 0.17, z + 0.2); }
      else { put(tantalum(), x, z - 0.14); put(tiny('c', 0.24), x, z + 0.18); }
    }
    text('TP7', 0, 0, 0.08);
  } },
  // Coin battery
  { often: 1, draw: ({ put, text }) => {
    put(battery(), -0.6, -0.55); put(chip(1, 0.62, 5, 0, 0.2, ['RTC 1307']), 1.1, 1.3); put(crystal(STEEL), 1.45, -0.4, 1); put(row('c', 6, 0.16, 0.2), -0.9, 1.2, 1); put(row('r', 4, 0.15, 0.17), 1.45, -1.4, 1); put(tantalum(), 0.2, 1.6);
    text('BAT1', -1.65, 0.7, 0.11);
  } },
];
type Both = { near: THREE.BufferGeometry; far: THREE.BufferGeometry };
const both = (parts: THREE.BufferGeometry[]): Both => ({ near: merge(parts), far: simpler(parts) });
const BAND = 10;

/** Squares of two units, for the space along the main tracks. */
const MIDDLE: ((t: Tile) => void)[] = [
  ({ put }) => { put(chip(0.9, 0.9, 8, 8, 0.1, ['PD 77C', 'T19 26'], GOLD), 0.1, 0.1); put(row('c', 5, 0.15, 0.17), -0.8, 0.1); put(row('r', 5, 0.15, 0.17), 0.1, -0.82, 1); },
  ({ put }) => { put(chip(1, 0.62, 5, 0, 0.2, ['DRV 8833', 'T 2216']), 0.1, -0.35); put(row('c', 6, 0.15, 0.17), 0, 0.42, 1); put(row('r', 6, 0.15, 0.17), 0, 0.78, 1); put(tiny('c', 0.24), -0.78, -0.35, 1); },
  ({ put }) => { put(flatChip(0.9, 1.25, ['TNK 8Gb', '3200 CL16', 'DKR 26']), 0.25, 0.1); put(row('c', 7, 0.16, 0.17), -0.65, 0.1); },
  ({ put }) => { put(choke(0.62, 'R33'), -0.45, -0.4); put(choke(0.62, 'R33'), 0.45, -0.4); put(transistor(), -0.45, 0.4); put(transistor(), 0.45, 0.4); put(row('c', 7, 0.16, 0.17), 0, 0.85, 1); },
  ({ put }) => { put(row('c', 5, 0.15, 0.24), -0.65, -0.5); put(row('r', 5, 0.15, 0.17), -0.15, -0.5); put(row('c', 5, 0.15, 0.17), 0.3, -0.5); put(tantalum(), 0.75, -0.65, 1); put(smallTransistor(), 0.75, -0.15); put(crystal(GOLD), -0.45, 0.35); put(row('r', 5, 0.15, 0.17), 0.45, 0.35, 1); put(row('c', 5, 0.16, 0.24), 0.4, 0.75, 1); put(tiny('c', 0.24), -0.5, 0.75); },
  ({ put }) => { [0, 1, 2].forEach((c, i) => put(resistorPart(0.5, CODES[c], SAND), -0.35, -0.65 + i * 0.36)); put(diode(), 0.6, -0.6); put(diode(), 0.6, -0.25); put(tantalum(), 0.6, 0.15); put(row('c', 7, 0.16, 0.2), 0, 0.72, 1); },
  ({ put }) => { put(header(4), -0.35, -0.45); put(chip(0.5, 0.36, 3, 0, 0.15, ['8L05']), 0.6, -0.45); put(row('r', 4, 0.15, 0.17), -0.55, 0.35, 1); put(row('c', 4, 0.15, 0.24), 0.35, 0.35, 1); put(led('#7ff0a0'), -0.5, 0.75); put(smallTransistor(), 0.1, 0.75); put(tantalum(), 0.6, 0.75); },
  ({ put }) => { put(flatChip(0.8, 0.8, ['PWR', '3835'], true), -0.3, -0.2); put(row('c', 5, 0.15, 0.17), 0.45, -0.2); put(row('c', 5, 0.15, 0.17), 0.78, -0.2); put(row('r', 6, 0.15, 0.17), -0.3, 0.55, 1); put(row('c', 3, 0.15, 0.17), 0.6, 0.55, 1); },
];
/** Square units that fill the gaps between layouts. The first two are empty, the third takes in tracks from a neighbour. */
const SMALL: ((t: Tile) => void)[] = [
  ({ stitch }) => stitch(4),
  ({ stitch, text }) => { text('REV 3.2', 0, 0, 0.09); stitch(3); },
  () => {},
  ({ put }) => put(row('c', 4, 0.15, 0.17), 0, 0.05), ({ put }) => put(row('r', 5, 0.15, 0.17), 0, 0.05, 1), ({ put }) => put(chip(0.5, 0.36, 3, 0, 0.15, ['8L05']), 0, 0.02),
  ({ put }) => { put(tantalum(), 0, -0.15); put(tiny('c', 0.24), 0, 0.2); }, ({ put }) => { put(smallTransistor(), -0.2, 0); put(tiny('r', 0.18), 0.2, 0, 1); }, ({ put }) => put(crystal(GOLD), 0, 0.05),
  ({ put }) => put(resistorPart(0.44, CODES[2], SAND), 0, 0.05), ({ put }) => put(diode(), 0, 0.05), ({ put }) => put(flatChip(0.5, 0.5, ['Z9', '19']), 0, 0.05),
  ({ put }) => { put(led('#ffb35c'), 0, -0.12); put(tiny('r', 0.18), 0, 0.15); }, ({ put }) => put(canPart(0.2, 0.4), 0, 0), ({ put }) => put(choke(0.42, 'R47'), 0, 0.03), ({ put }) => put(row('c', 3, 0.2, 0.26), 0, 0.05),
];
const BARE = [0, 0, 1];
const LANDING = 2;

const [W, H, X0, Z0] = [64, 192, -32, -160]; // the map of the board: one point per square unit

/** used: whether something else already lies at this square unit. */
export async function makePcb(rand: () => number, used: (x: number, z: number) => boolean, phone: boolean) {
  const px = phone ? 512 : 1024;
  const layers = LAYOUTS.length + 1 + MIDDLE.length / 4;
  const data = new Uint8Array(px * px * 4 * layers);
  const kinds: Both[] = [];
  for (const [k, l] of LAYOUTS.entries()) {
    await pause();
    const t = makeTile(px, rand);
    l.draw(t, rand);
    t.connect(true);
    t.stitch(26);
    t.paint(data, px * px * 4 * k);
    kinds.push(both(t.parts()));
  }
  await pause();
  const small = makeTile(px, rand);
  const minis = SMALL.map((draw, k) => {
    const g = small.inside(k, 1, () => draw(small));
    return g.length ? both(g) : null;
  });
  small.landing(LANDING);
  small.paint(data, px * px * 4 * (layers - 1));
  const middles: Both[] = [];
  for (const n of [0, 1]) {
    await pause();
    const t = makeTile(px, rand);
    middles.push(...MIDDLE.slice(n * 4, n * 4 + 4).map((draw, k) => both(t.inside(k, 2, () => draw(t)))));
    t.paint(data, px * px * 4 * (LAYOUTS.length + n));
  }
  await pause();
  const tiles = new THREE.DataArrayTexture(data, px, px, layers);
  tiles.generateMipmaps = true;
  tiles.minFilter = THREE.LinearMipmapLinearFilter;
  tiles.magFilter = THREE.LinearFilter;
  tiles.anisotropy = 8;
  tiles.needsUpdate = true;

  // Decide what lies where
  const map = new Uint8Array(W * H * 4);
  const set = (x: number, z: number, v: [number, number, number, number]) => { const i = ((z - Z0) * W + x - X0) * 4; [map[i], map[i + 1], map[i + 2], map[i + 3]] = v; };
  const get = (x: number, z: number) => map[((z - Z0) * W + x - X0) * 4 + 2];
  const spots = new Map<string, { geo: Both; at: THREE.Matrix4[]; band: number }>();
  const stand = (name: string, geo: Both, x: number, z: number, turn: number) => {
    const band = Math.floor(z / BAND); // what is out of view is skipped, what is far away is simpler
    const key = `${name}:${band}`;
    if (!spots.has(key)) spots.set(key, { geo, at: [], band });
    spots.get(key)!.at.push(new THREE.Matrix4().makeRotationY((turn * Math.PI) / 2).setPosition(x, 0, z));
  };
  const reach = phone ? 14 : 26;
  let last = -1;
  for (let z = 16; z >= -152; z -= CELL) for (let x = -28; x <= 28; x += CELL) {
    let clear = Math.abs(x) <= reach;
    for (let a = -2; a < 2; a++) for (let b = -2; b < 2; b++) if (used(x + a, z + b)) clear = false;
    if (!clear) continue;
    const near = Math.hypot(x + 9, z + 54) < 17;
    const bag = LAYOUTS.flatMap((l, k) => (k === last || (l.tall && Math.hypot(x, z) < 7) ? [] : Array<number>(l.often * (l.power && near ? 3 : 1)).fill(k)));
    const [kind, turn] = [bag[Math.floor(rand() * bag.length)], Math.floor(rand() * 4)];
    last = kind;
    for (let a = -2; a < 2; a++) for (let b = -2; b < 2; b++) set(x + a, z + b, [kind, turn, 255, a + 2 + (b + 2) * 4]);
    stand(`k${kind}`, kinds[kind], x, z, turn);
  }
  const units: [number, number][] = [];
  for (let z = Z0; z < Z0 + H; z++) for (let x = X0; x < X0 + W; x++) if (get(x, z) !== 255) units.push([x, z]);
  for (const [x, z] of units) {
    // Which side has a layout whose tracks cross over to here?
    const inner = (v: number) => v % 4 === 0 || (v + 1) % 4 === 0;
    const side = [[0, -1], [-1, 0], [0, 1], [1, 0]].findIndex(([a, b]) => inner(a ? z : x) && x + a >= X0 && x + a < X0 + W && z + b >= Z0 && z + b < Z0 + H && get(x + a, z + b) === 255);
    if (side >= 0) set(x, z, [layers - 1, side, LANDING, 0]);
  }
  let before = -1;
  for (const [x, z] of units) {
    const four = [[0, 0], [1, 0], [0, 1], [1, 1]];
    if (Math.abs(x + 1) > reach || rand() > 0.9 || four.some(([a, b]) => x + a >= X0 + W || z + b >= Z0 + H || get(x + a, z + b) || used(x + a, z + b))) continue;
    let k = Math.floor(rand() * MIDDLE.length);
    const turn = Math.floor(rand() * 4);
    if (k === before) k = (k + 1) % MIDDLE.length;
    before = k;
    four.forEach(([a, b]) => set(x + a, z + b, [LAYOUTS.length + Math.floor(k / 4), turn, 100 + (k % 4), a + b * 4]));
    stand(`m${k}`, middles[k], x + 1, z + 1, turn);
  }
  for (const [x, z] of units) {
    if (get(x, z)) continue;
    const turn = Math.floor(rand() * 4);
    const skip = used(x, z) || Math.abs(x) > reach || rand() > (phone ? 0.7 : 0.92);
    const k = skip ? BARE[Math.floor(rand() * 2.05)] : 3 + Math.floor(rand() * (SMALL.length - 3));
    set(x, z, [layers - 1, turn, k, 0]);
    const geo = minis[k];
    if (geo) stand(`s${k}`, geo, x + 0.5, z + 0.5, turn);
  }
  const cells = new THREE.DataTexture(map, W, H);
  cells.needsUpdate = true;

  const material = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0 });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tiles: { value: tiles }, cells: { value: cells }, grain: { value: grain() }, day });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vBoard;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vBoard = (modelMatrix * vec4(position, 1.)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray;
      uniform sampler2DArray tiles; uniform sampler2D cells, grain; uniform float day; varying vec2 vBoard;
      vec2 spin(vec2 v, float r){ return r < .5 ? v : r < 1.5 ? vec2(-v.y, v.x) : r < 2.5 ? -v : vec2(v.y, -v.x); }
      float relief(vec4 p){ return p.r * .5 + p.g * .8 + p.b * .25; }`)
      .replace('#include <map_fragment>', `
        vec2 unit = floor(vBoard);
        vec4 id = floor(texelFetch(cells, ivec2(clamp(unit - vec2(${X0}., ${Z0}.), vec2(0.), vec2(${W - 1}., ${H - 1}.))), 0) * 255. + .5);
        bool big = id.b > 200.;
        float size = big ? 4. : id.b > 99. ? 2. : 1.; // units per side
        float part = big ? 0. : mod(id.b, 100.), rows = 4. / size;
        vec2 local = spin(vBoard - (unit - vec2(mod(id.a, 4.), floor(id.a / 4.)) + size * .5), id.g);
        vec2 at = (vec2(mod(part, rows), floor(part / rows)) + clamp(local / size, -.5 + .006 / size, .5 - .006 / size) + .5) / rows;
        vec2 gx = spin(dFdx(vBoard), id.g) / 4., gy = spin(dFdy(vBoard), id.g) / 4.;
        vec4 pcb = textureGrad(tiles, vec3(at, id.r), gx, gy);
        // Closer than the drawing is fine: keep its edges hard
        vec2 zoom = vec2(length(gx), length(gy)) * ${px}.;
        float hard = clamp(1. / max(max(zoom.x, zoom.y), .22), 1., 2.6);
        float line = pcb.r > .345 ? .345 + .655 * clamp((pcb.r - .672) / .655 * hard + .5, 0., 1.) : .345 * clamp((pcb.r - .172) / .345 * hard + .5, 0., 1.);
        pcb.rgb = vec3(line, clamp((pcb.gb - .5) * hard + .5, 0., 1.));
        vec2 wear = texture2D(grain, vBoard * .13).rg, fine = texture2D(grain, vBoard * 1.7).rg;
        vec3 varnish = mix(vec3(.0028, .009, .021), vec3(.009, .034, .075), pcb.r) * (.75 + .5 * wear.r);
        varnish = mix(varnish, mix(vec3(.50, .57, .63), vec3(.74, .79, .83), pcb.r) * (.95 + .1 * wear.r), day); // white boards exist too
        float gold = smoothstep(.25, .7, pcb.g), print = smoothstep(.2, .8, pcb.b) * (1. - gold);
        diffuseColor.rgb = mix(mix(varnish, mix(vec3(.52, .56, .58), vec3(.03, .09, .19), day) * (.8 + .3 * fine.r), print), vec3(.87, .49, .13), gold);
        diffuseColor.rgb += vec3(.008, .01, .012) * (1. - day) * smoothstep(.7, 1.1, fine.g * wear.g * 2.2); // dust`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(.3 + .22 * wear.g + .1 * fine.r, .75, print), .3 + .15 * fine.g, gold);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gold;')
      .replace('#include <normal_fragment_maps>', `
        float detail = 1. - smoothstep(.6, 2.5, max(length(gx), length(gy)) * ${px}.);
        if (detail > 0.) {
          const float e = 1. / ${px}.;
          vec2 slope = vec2(relief(textureGrad(tiles, vec3(at + vec2(e, 0.), id.r), gx, gy)), relief(textureGrad(tiles, vec3(at + vec2(0., e), id.r), gx, gy))) - relief(pcb);
          slope = spin(slope, mod(4. - id.g, 4.));
          normal = normalize(normal - mat3(viewMatrix) * vec3(slope.x, 0., slope.y) * detail * .9 + mat3(viewMatrix) * vec3(fine.x - .5, 0., fine.y - .5) * .035);
        }`)
      .replace('#include <aomap_fragment>', `
        float open = pcb.a;
        reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open * open;
        reflectedLight.directDiffuse *= mix(.45, 1., open); reflectedLight.directSpecular *= mix(.35, 1., open) * mix(.16, 1., gold);
        reflectedLight.indirectSpecular *= mix(.5, 1., gold);`);
  };
  const board = new THREE.Mesh(new THREE.PlaneGeometry(W - 1, H - 1).rotateX(-Math.PI / 2).translate(X0 + W / 2, 0, Z0 + H / 2), material);
  board.receiveShadow = true;
  const group = new THREE.Group();
  group.add(board);
  const skin = finishMaterial();
  const bands: { mesh: THREE.Mesh; middle: number; near: boolean }[] = [];
  for (const { geo, at, band } of spots.values()) for (const near of [true, false]) {
    const mesh = new THREE.InstancedMesh(near ? geo.near : geo.far, skin, at.length);
    at.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.castShadow = near;
    mesh.receiveShadow = true;
    bands.push({ mesh, middle: (band + 0.5) * BAND, near });
    group.add(mesh);
  }
  /** Full detail round the place we look at, stand-ins behind it, nothing beyond the haze. */
  const follow = (z: number) => {
    for (const { mesh, middle, near } of bands) {
      const away = Math.abs(middle - z);
      mesh.visible = near ? away < 16 : away >= 16 && away < 62;
    }
  };
  return { group, follow };
}
