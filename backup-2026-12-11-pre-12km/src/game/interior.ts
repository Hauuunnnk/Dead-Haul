import type { Placed } from './types';
import { DECOR } from './data';
import { TAU, clamp, makeCanvas, mulberry, rrect, shade } from './util';

export const COLS = 16;
export const ROWS = 6;
export const CELL = 44;
export const IW = COLS * CELL;
export const IH = ROWS * CELL;
export const WALLH = 46; // wall face height (top)
export const WB = 20; // bottom wall
export const WS = 18; // side walls

export interface Station {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  pass?: boolean;
}
export const STATIONS: Station[] = [
  { id: 'seat', label: 'Driver Seat — Drive', x: 1, y: 1, w: 1, h: 1 },
  { id: 'seat2', label: 'Passenger Seat', x: 1, y: 4, w: 1, h: 1 },
  { id: 'fridge', label: 'Fridge — eat cold', x: 3, y: 0, w: 1, h: 1 },
  { id: 'sink', label: 'Sink', x: 4, y: 0, w: 1, h: 1 },
  { id: 'stove', label: 'Stove — cook a meal', x: 5, y: 0, w: 1, h: 1 },
  { id: 'counter', label: 'Counter', x: 6, y: 0, w: 1, h: 1 },
  { id: 'tv', label: 'TV & Radio', x: 7, y: 0, w: 1, h: 1 },
  { id: 'bench', label: 'Workbench — upgrades', x: 8, y: 0, w: 2, h: 1 },
  { id: 'rack', label: 'Gun Rack — loadout', x: 10, y: 0, w: 1, h: 1 },
  { id: 'locker', label: 'Supplies Locker', x: 11, y: 0, w: 1, h: 1 },
  { id: 'bed', label: 'Bed — sleep', x: 13, y: 1, w: 3, h: 4 },
  { id: 'door', label: 'Door — go outside', x: 8, y: 5, w: 2, h: 1, pass: true },
];
export const DOOR_POS = { x: 8.5 * CELL + CELL / 2 - 0, y: 5 * CELL + CELL / 2 };
export const START_POS = { x: 9 * CELL, y: 4.1 * CELL };

export const dims = (id: string, rot: number): [number, number] => {
  const d = DECOR[id];
  return rot ? [d.h, d.w] : [d.w, d.h];
};

export const DEFAULT_PLACED: Placed[] = [
  { uid: 1, id: 'table', x: 5, y: 3, rot: 0 },
  { uid: 2, id: 'couch', x: 3, y: 5, rot: 0 },
  { uid: 3, id: 'rug_red', x: 6, y: 2, rot: 0 },
  { uid: 4, id: 'plant', x: 12, y: 1, rot: 0 },
  { uid: 5, id: 'poster_map', x: 4, y: 0, rot: 0 },
  { uid: 6, id: 'photo', x: 12, y: 0, rot: 0 },
];

function baseBlocked(): boolean[][] {
  const b = Array.from({ length: ROWS }, () => Array(COLS).fill(false) as boolean[]);
  for (let y = 0; y < ROWS; y++) b[y][0] = true;
  for (const s of STATIONS) if (!s.pass) for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) b[s.y + j][s.x + i] = true;
  return b;
}

export function layoutValid(placed: Placed[]): boolean {
  const blocked = baseBlocked();
  for (const p of placed) {
    const d = DECOR[p.id];
    if (d.kind !== 'floor') continue;
    const [w, h] = dims(p.id, p.rot);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (blocked[p.y + j]?.[p.x + i] !== undefined) blocked[p.y + j][p.x + i] = true;
  }
  const seen = Array.from({ length: ROWS }, () => Array(COLS).fill(false) as boolean[]);
  const q: [number, number][] = [[8, 5]];
  if (blocked[5][8]) return false;
  seen[5][8] = true;
  while (q.length) {
    const [cx, cy] = q.pop()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx,
        ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS || seen[ny][nx] || blocked[ny][nx]) continue;
      seen[ny][nx] = true;
      q.push([nx, ny]);
    }
  }
  for (const s of STATIONS) {
    if (s.pass) continue;
    let ok = false;
    for (let j = -1; j <= s.h && !ok; j++)
      for (let i = -1; i <= s.w && !ok; i++) {
        const nx = s.x + i,
          ny = s.y + j;
        const inside = i >= 0 && i < s.w && j >= 0 && j < s.h;
        if (inside || nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
        if (seen[ny][nx]) ok = true;
      }
    if (!ok) return false;
  }
  return true;
}

export function canPlace(placed: Placed[], c: { id: string; x: number; y: number; rot: number }, ignoreUid = -1): boolean {
  const d = DECOR[c.id];
  const [w, h] = dims(c.id, c.rot);
  if (c.x < 0 || c.y < 0 || c.x + w > COLS || c.y + h > ROWS) return false;
  const others = placed.filter((p) => p.uid !== ignoreUid);
  if (d.kind === 'wall') {
    if (c.y !== 0 || c.rot) return false;
    return !others.some((p) => DECOR[p.id].kind === 'wall' && c.x < p.x + DECOR[p.id].w && c.x + w > p.x);
  }
  const fixed = baseBlocked();
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      if (fixed[c.y + j][c.x + i]) return false;
    }
  for (const p of others) {
    const pd = DECOR[p.id];
    if (pd.kind === 'wall' || pd.kind !== d.kind) continue;
    const [pw, ph] = dims(p.id, p.rot);
    if (c.x < p.x + pw && c.x + w > p.x && c.y < p.y + ph && c.y + h > p.y) return false;
  }
  if (d.kind === 'floor') {
    // can't cover door cells
    if (c.y + h > 5 && c.x < 10 && c.x + w > 8) return false;
    return layoutValid([...others, { uid: -9, id: c.id, x: c.x, y: c.y, rot: c.rot }]);
  }
  return true;
}

export function floorBlockers(placed: Placed[]): number[][] {
  const out: number[][] = [];
  out.push([-WS, 0, WS + CELL, IH]); // dash + front wall
  for (const s of STATIONS) if (!s.pass) out.push([s.x * CELL, s.y * CELL, s.w * CELL, s.h * CELL]);
  for (const p of placed) {
    if (DECOR[p.id].kind !== 'floor') continue;
    const [w, h] = dims(p.id, p.rot);
    // shrink slightly so small items feel walkable-around
    out.push([p.x * CELL + 3, p.y * CELL + 3, w * CELL - 6, h * CELL - 6]);
  }
  out.push([-WS - 40, -WALLH - 40, IW + WS * 2 + 80, 40 + WALLH], [-WS - 40, IH, IW + WS * 2 + 80, 40 + WB], [IW, -WALLH, 40, IH + WALLH + WB]);
  return out;
}

export function resolveRects(p: { x: number; y: number }, r: number, rects: number[][]) {
  for (const b of rects) {
    const cx = clamp(p.x, b[0], b[0] + b[2]);
    const cy = clamp(p.y, b[1], b[1] + b[3]);
    const dx = p.x - cx,
      dy = p.y - cy;
    const d = Math.hypot(dx, dy);
    if (d < r) {
      if (d > 0.001) {
        p.x += (dx / d) * (r - d);
        p.y += (dy / d) * (r - d);
      } else {
        const l = p.x - b[0],
          rt = b[0] + b[2] - p.x,
          tp = p.y - b[1],
          bt = b[1] + b[3] - p.y;
        const m = Math.min(l, rt, tp, bt);
        if (m === l) p.x = b[0] - r;
        else if (m === rt) p.x = b[0] + b[2] + r;
        else if (m === tp) p.y = b[1] - r;
        else p.y = b[1] + b[3] + r;
      }
    }
  }
}

export function nearestStation(x: number, y: number): Station | null {
  let best: Station | null = null,
    bd = 36;
  for (const s of STATIONS) {
    const cx = clamp(x, s.x * CELL, (s.x + s.w) * CELL),
      cy = clamp(y, s.y * CELL, (s.y + s.h) * CELL);
    const d = Math.hypot(x - cx, y - cy);
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  return best;
}

// ------------------------------------------------------------------------------------------------ drawing
let baseCv: HTMLCanvasElement | null = null;
const BASE_S = 2;
export function interiorBase(): HTMLCanvasElement {
  if (baseCv) return baseCv;
  const ox = WS + 6,
    oy = WALLH + 6;
  const W = IW + WS * 2 + 12,
    H = IH + WALLH + WB + 12;
  const c = makeCanvas(W * BASE_S, H * BASE_S);
  const x = c.getContext('2d')!;
  x.scale(BASE_S, BASE_S);
  x.translate(ox, oy);
  const rng = mulberry(4242);
  // shell
  x.fillStyle = '#1b130e';
  rrect(x, -WS - 4, -WALLH - 4, IW + WS * 2 + 8, IH + WALLH + WB + 8, 16);
  x.fill();
  // top wall face
  const wg = x.createLinearGradient(0, -WALLH, 0, 0);
  wg.addColorStop(0, '#e6d3ae');
  wg.addColorStop(0.55, '#d9c19a');
  wg.addColorStop(0.56, '#8a6544');
  wg.addColorStop(1, '#6f4f33');
  x.fillStyle = wg;
  x.fillRect(-WS, -WALLH, IW + WS * 2, WALLH);
  x.strokeStyle = 'rgba(70,45,25,0.35)';
  x.lineWidth = 1;
  for (let i = 0; i <= COLS * 2; i++) {
    x.beginPath();
    x.moveTo(i * CELL * 0.5, -WALLH * 0.44);
    x.lineTo(i * CELL * 0.5, 0);
    x.stroke();
  }
  x.fillStyle = '#4a3220';
  x.fillRect(-WS, -WALLH * 0.46 - 2, IW + WS * 2, 3);
  x.fillStyle = 'rgba(0,0,0,0.18)';
  x.fillRect(-WS, -6, IW + WS * 2, 6);
  // floor
  const fg = x.createLinearGradient(0, 0, 0, IH);
  fg.addColorStop(0, '#b78856');
  fg.addColorStop(1, '#a9794a');
  x.fillStyle = fg;
  x.fillRect(0, 0, IW, IH);
  // cab floor
  x.fillStyle = '#5b4a3c';
  x.fillRect(0, 0, CELL * 3, IH);
  x.fillStyle = '#6a5848';
  x.fillRect(CELL * 1.05, 0, CELL * 1.95, IH);
  // planks
  x.strokeStyle = 'rgba(70,40,18,0.28)';
  for (let y = 0; y <= IH; y += 11) {
    x.beginPath();
    x.moveTo(CELL * 3, y);
    x.lineTo(IW, y);
    x.stroke();
  }
  for (let y = 0; y < IH; y += 11) {
    const off = rng() * 80;
    for (let px = CELL * 3 + off; px < IW; px += 90 + rng() * 60) {
      x.beginPath();
      x.moveTo(px, y);
      x.lineTo(px, y + 11);
      x.stroke();
    }
  }
  for (let i = 0; i < 160; i++) {
    x.fillStyle = `rgba(${rng() < 0.5 ? '60,30,10' : '255,230,190'},${0.03 + rng() * 0.06})`;
    x.fillRect(CELL * 3 + rng() * (IW - CELL * 3), rng() * IH, 6 + rng() * 24, 2);
  }
  // front dashboard & windshield (left)
  const wsg = x.createLinearGradient(-WS, 0, 0, 0);
  wsg.addColorStop(0, '#9fc2e0');
  wsg.addColorStop(1, '#55728f');
  x.fillStyle = wsg;
  x.fillRect(-WS, 0, WS, IH);
  x.strokeStyle = '#201510';
  x.lineWidth = 3;
  x.strokeRect(-WS, 0, WS, IH);
  for (let i = 1; i < 4; i++) {
    x.beginPath();
    x.moveTo(-WS, (IH / 4) * i);
    x.lineTo(0, (IH / 4) * i);
    x.stroke();
  }
  x.fillStyle = '#2b211b';
  rrect(x, 0, 0, CELL, IH, 6);
  x.fill();
  x.fillStyle = '#3d3029';
  rrect(x, 4, 4, CELL - 14, IH - 8, 5);
  x.fill();
  // gauges
  for (const gy of [CELL * 1.05, CELL * 4.1]) {
    x.fillStyle = '#111';
    x.beginPath();
    x.arc(CELL * 0.4, gy, 11, 0, TAU);
    x.fill();
    x.strokeStyle = '#ffb25a';
    x.lineWidth = 1.5;
    x.beginPath();
    x.arc(CELL * 0.4, gy, 8, Math.PI * 0.8, Math.PI * 2.2);
    x.stroke();
    x.beginPath();
    x.moveTo(CELL * 0.4, gy);
    x.lineTo(CELL * 0.4 + 5, gy - 4);
    x.stroke();
  }
  // steering wheel
  x.strokeStyle = '#151515';
  x.lineWidth = 4;
  x.beginPath();
  x.ellipse(CELL * 0.85, CELL * 1.5, 5, 16, 0, 0, TAU);
  x.stroke();
  // seats
  for (const sy of [1, 4]) {
    x.fillStyle = '#8a3d22';
    rrect(x, CELL * 1.08, sy * CELL + 4, CELL * 0.78, CELL - 8, 8);
    x.fill();
    x.fillStyle = '#a84b2a';
    rrect(x, CELL * 1.12, sy * CELL + 8, CELL * 0.5, CELL - 16, 6);
    x.fill();
    x.fillStyle = '#6a2d18';
    rrect(x, CELL * 1.62, sy * CELL + 5, CELL * 0.28, CELL - 10, 6);
    x.fill();
  }
  // curtain
  x.strokeStyle = '#7e3a46';
  x.lineWidth = 5;
  x.beginPath();
  x.moveTo(CELL * 3 - 3, 2);
  x.lineTo(CELL * 3 - 3, 24);
  x.moveTo(CELL * 3 - 3, IH - 24);
  x.lineTo(CELL * 3 - 3, IH - 2);
  x.stroke();
  // kitchen counters (row 0)
  const counter = (cx: number, cw: number) => {
    x.fillStyle = '#6f4f33';
    x.fillRect(cx * CELL, 0, cw * CELL, CELL);
    x.fillStyle = '#d7c6a6';
    rrect(x, cx * CELL + 1, 1, cw * CELL - 2, CELL - 6, 3);
    x.fill();
    x.fillStyle = 'rgba(0,0,0,0.18)';
    x.fillRect(cx * CELL + 1, CELL - 8, cw * CELL - 2, 3);
  };
  counter(4, 4);
  // fridge
  x.fillStyle = '#e8ecef';
  rrect(x, 3 * CELL + 2, 2, CELL - 4, CELL - 4, 4);
  x.fill();
  x.strokeStyle = '#9aa5ad';
  x.lineWidth = 1.5;
  x.stroke();
  x.fillStyle = '#9aa5ad';
  x.fillRect(3 * CELL + 6, 10, 2, 14);
  x.fillRect(3 * CELL + 6, 28, 2, 10);
  // sink
  x.fillStyle = '#b9c3cc';
  rrect(x, 4 * CELL + 7, 7, CELL - 14, CELL - 20, 5);
  x.fill();
  x.fillStyle = '#8f9aa4';
  rrect(x, 4 * CELL + 11, 11, CELL - 22, CELL - 28, 4);
  x.fill();
  x.fillStyle = '#555';
  x.fillRect(4 * CELL + CELL / 2 - 1, 3, 2, 6);
  // stove
  x.fillStyle = '#23262b';
  rrect(x, 5 * CELL + 3, 3, CELL - 6, CELL - 12, 3);
  x.fill();
  x.strokeStyle = '#6a7078';
  x.lineWidth = 1.5;
  for (const [bx, by] of [[11, 11], [32, 11], [11, 28], [32, 28]]) {
    x.beginPath();
    x.arc(5 * CELL + bx, by, 5, 0, TAU);
    x.stroke();
  }
  // counter w/ kettle
  x.fillStyle = '#c4452e';
  x.beginPath();
  x.arc(6 * CELL + 14, 18, 8, 0, TAU);
  x.fill();
  x.fillStyle = '#e6d9c3';
  x.fillRect(6 * CELL + 26, 10, 9, 14);
  // tv cabinet
  x.fillStyle = '#3c2a1c';
  rrect(x, 7 * CELL + 2, 2, CELL - 4, CELL - 4, 3);
  x.fill();
  // workbench
  x.fillStyle = '#4b535c';
  rrect(x, 8 * CELL + 1, 1, CELL * 2 - 2, CELL - 6, 3);
  x.fill();
  x.fillStyle = '#6b7580';
  rrect(x, 8 * CELL + 4, 4, CELL * 2 - 8, CELL - 14, 2);
  x.fill();
  x.fillStyle = '#c9822f';
  rrect(x, 8 * CELL + 10, 10, 14, 14, 2);
  x.fill();
  x.fillStyle = '#333';
  x.fillRect(8 * CELL + 52, 8, 22, 5);
  x.fillStyle = '#b13a2e';
  x.fillRect(8 * CELL + 56, 18, 18, 8);
  // pegboard on wall
  x.fillStyle = '#6f5a44';
  rrect(x, 8 * CELL + 4, -WALLH + 7, CELL * 2 - 8, WALLH - 18, 2);
  x.fill();
  x.strokeStyle = '#d0d4d9';
  x.lineWidth = 2;
  x.beginPath();
  x.moveTo(8 * CELL + 14, -WALLH + 12);
  x.lineTo(8 * CELL + 14, -14);
  x.moveTo(8 * CELL + 30, -WALLH + 12);
  x.lineTo(8 * CELL + 42, -WALLH + 22);
  x.moveTo(8 * CELL + 58, -WALLH + 12);
  x.lineTo(8 * CELL + 58, -16);
  x.stroke();
  x.fillStyle = '#d33';
  x.fillRect(8 * CELL + 68, -WALLH + 14, 6, 14);
  // gun rack
  x.fillStyle = '#3a2d22';
  rrect(x, 10 * CELL + 3, 3, CELL - 6, CELL - 10, 3);
  x.fill();
  x.fillStyle = '#5a4838';
  x.fillRect(10 * CELL + 6, -WALLH + 8, CELL - 12, WALLH - 20);
  x.strokeStyle = '#15171a';
  x.lineWidth = 3;
  x.beginPath();
  x.moveTo(10 * CELL + 12, -WALLH + 10);
  x.lineTo(10 * CELL + 12, -10);
  x.moveTo(10 * CELL + 22, -WALLH + 10);
  x.lineTo(10 * CELL + 22, -10);
  x.moveTo(10 * CELL + 32, -WALLH + 10);
  x.lineTo(10 * CELL + 32, -10);
  x.stroke();
  x.strokeStyle = '#7a5530';
  x.lineWidth = 3;
  x.beginPath();
  x.moveTo(10 * CELL + 12, -14);
  x.lineTo(10 * CELL + 12, -10);
  x.moveTo(10 * CELL + 22, -16);
  x.lineTo(10 * CELL + 22, -10);
  x.stroke();
  // locker
  x.fillStyle = '#5d7a68';
  rrect(x, 11 * CELL + 2, 2, CELL - 4, CELL - 6, 3);
  x.fill();
  x.fillStyle = '#44594b';
  x.fillRect(11 * CELL + 5, 5, CELL / 2 - 7, CELL - 12);
  x.fillRect(11 * CELL + CELL / 2 + 1, 5, CELL / 2 - 7, CELL - 12);
  x.fillStyle = '#d8d8d8';
  x.fillRect(11 * CELL + CELL / 2 - 4, 16, 2, 8);
  x.fillRect(11 * CELL + CELL / 2 + 2, 16, 2, 8);
  // bed
  const bx = 13 * CELL,
    by = 1 * CELL;
  x.fillStyle = '#5a3a24';
  rrect(x, bx, by, CELL * 3 - 2, CELL * 4, 5);
  x.fill();
  x.fillStyle = '#f1eadb';
  rrect(x, bx + 6, by + 6, CELL * 3 - 14, CELL * 4 - 12, 6);
  x.fill();
  x.fillStyle = '#2f7f86';
  rrect(x, bx + 6, by + 40, CELL * 3 - 14, CELL * 4 - 46, 6);
  x.fill();
  x.fillStyle = '#25666c';
  for (let i = 0; i < 4; i++) x.fillRect(bx + 6, by + 62 + i * 34, CELL * 3 - 14, 2);
  x.fillStyle = '#fff';
  rrect(x, bx + CELL * 3 - 58, by + 10, 38, 26, 8);
  x.fill();
  rrect(x, bx + CELL * 3 - 58, by + CELL * 4 - 40, 38, 26, 8);
  x.fill();
  x.fillStyle = '#c9854a';
  rrect(x, bx + 18, by + 56, 46, 30, 5);
  x.fill();
  // right wall
  x.fillStyle = '#3a291c';
  x.fillRect(IW, -WALLH, WS, IH + WALLH + WB);
  // bottom wall with windows
  x.fillStyle = '#7a583a';
  x.fillRect(-WS, IH, IW + WS * 2, WB);
  x.fillStyle = '#4a3220';
  x.fillRect(-WS, IH + WB - 4, IW + WS * 2, 4);
  // door frame
  x.fillStyle = '#2a1c12';
  x.fillRect(8 * CELL - 4, IH - 2, CELL * 2 + 8, WB + 2);
  x.fillStyle = '#e8b25a';
  rrect(x, 8 * CELL + 8, IH + 4, CELL * 2 - 16, WB - 8, 3);
  x.fill();
  x.fillStyle = '#6b4a2c';
  x.font = 'bold 9px sans-serif';
  x.textAlign = 'center';
  x.fillText('EXIT', 9 * CELL, IH + 14);
  // outer outline
  x.strokeStyle = '#120c08';
  x.lineWidth = 4;
  rrect(x, -WS - 4, -WALLH - 4, IW + WS * 2 + 8, IH + WALLH + WB + 8, 16);
  x.stroke();
  return (baseCv = c);
}
export const BASE_OFF = { x: WS + 6, y: WALLH + 6, s: BASE_S };
export const WINDOWS = [
  [3.1, 2], [5.1, 2], [11.2, 2], [13.2, 2],
];

// ---- decor drawing ----
export function drawDecor(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, rot: number, t: number, alpha = 1, tint?: string) {
  const d = DECOR[id];
  const bw = d.w * CELL,
    bh = d.h * CELL;
  ctx.save();
  ctx.globalAlpha = alpha;
  if (d.kind === 'wall') {
    ctx.translate(x * CELL, -WALLH);
    drawWallItem(ctx, id, bw, WALLH, t);
  } else {
    const fw = rot ? bh : bw,
      fh = rot ? bw : bh;
    ctx.translate(x * CELL + fw / 2, y * CELL + fh / 2);
    if (rot) ctx.rotate(Math.PI / 2);
    drawFloorItem(ctx, id, bw, bh, t);
  }
  ctx.restore();
  if (tint) {
    ctx.save();
    ctx.fillStyle = tint;
    if (d.kind === 'wall') ctx.fillRect(x * CELL, -WALLH, d.w * CELL, WALLH);
    else {
      const [w, h] = dims(id, rot);
      ctx.fillRect(x * CELL, y * CELL, w * CELL, h * CELL);
    }
    ctx.restore();
  }
}

function drawFloorItem(ctx: CanvasRenderingContext2D, id: string, w: number, h: number, t: number) {
  const x0 = -w / 2,
    y0 = -h / 2;
  const sh = () => {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    rrect(ctx, x0 + 3, y0 + 4, w - 4, h - 4, 8);
    ctx.fill();
  };
  switch (id) {
    case 'couch':
      sh();
      ctx.fillStyle = '#4f6b5a';
      rrect(ctx, x0 + 2, y0 + 4, w - 4, h - 8, 9);
      ctx.fill();
      ctx.fillStyle = '#5f8068';
      rrect(ctx, x0 + 8, y0 + 8, w - 16, h - 20, 7);
      ctx.fill();
      ctx.fillStyle = '#3e5748';
      rrect(ctx, x0 + 4, y0 + 6, 10, h - 12, 5);
      ctx.fill();
      rrect(ctx, x0 + w - 14, y0 + 6, 10, h - 12, 5);
      ctx.fill();
      ctx.fillStyle = '#d98a3a';
      rrect(ctx, x0 + 18, y0 + 10, 16, 14, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.2)';
      ctx.beginPath();
      ctx.moveTo(0, y0 + 12);
      ctx.lineTo(0, y0 + h - 10);
      ctx.stroke();
      break;
    case 'table':
      sh();
      ctx.fillStyle = '#7b5535';
      rrect(ctx, x0 + 4, y0 + 6, w - 8, h - 12, 5);
      ctx.fill();
      ctx.fillStyle = '#9a6e45';
      rrect(ctx, x0 + 7, y0 + 9, w - 14, h - 18, 3);
      ctx.fill();
      ctx.fillStyle = '#f0e6d2';
      ctx.beginPath();
      ctx.arc(x0 + 26, 0, 6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#c4452e';
      ctx.beginPath();
      ctx.arc(x0 + w - 26, 2, 4.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.arc(0, 0, 2.5 + Math.sin(t * 8) * 0.4, 0, TAU);
      ctx.fill();
      break;
    case 'plant':
      ctx.fillStyle = '#a5532d';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#4a2a18';
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, TAU);
      ctx.fill();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + Math.sin(t * 0.8 + i) * 0.04;
        ctx.fillStyle = i % 2 ? '#3f8a4a' : '#2f6e3a';
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * 11, Math.sin(a) * 11, 11, 4, a, 0, TAU);
        ctx.fill();
      }
      break;
    case 'armchair':
      sh();
      ctx.fillStyle = '#9b4d2a';
      rrect(ctx, x0 + 5, y0 + 5, w - 10, h - 10, 9);
      ctx.fill();
      ctx.fillStyle = '#bd6a3a';
      rrect(ctx, x0 + 12, y0 + 10, w - 22, h - 20, 6);
      ctx.fill();
      ctx.fillStyle = '#7a3a1e';
      rrect(ctx, x0 + 5, y0 + 5, 7, h - 10, 4);
      ctx.fill();
      break;
    case 'floorlamp':
      ctx.fillStyle = '#2a2a2a';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffe2a8';
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#b8863c';
      ctx.lineWidth = 2;
      ctx.stroke();
      break;
    case 'guitar':
      ctx.rotate(-0.5);
      ctx.fillStyle = '#c47a3a';
      ctx.beginPath();
      ctx.ellipse(-6, 0, 11, 9, 0, 0, TAU);
      ctx.ellipse(7, 0, 8, 7, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#2a1a10';
      ctx.beginPath();
      ctx.arc(0, 0, 3.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#5a3a20';
      ctx.fillRect(10, -2, 20, 4);
      break;
    case 'beanbag':
      sh();
      ctx.fillStyle = '#e07a30';
      ctx.beginPath();
      ctx.ellipse(0, 0, 16, 15, 0.4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#f09a50';
      ctx.beginPath();
      ctx.ellipse(-3, -3, 9, 8, 0.4, 0, TAU);
      ctx.fill();
      break;
    case 'catbed':
      ctx.fillStyle = '#5a4a7a';
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#7a6a9a';
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#d99a4a';
      ctx.beginPath();
      ctx.ellipse(0, 1 + Math.sin(t * 1.6) * 0.6, 8, 6, 0.3, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(5, -5);
      ctx.lineTo(7, -10);
      ctx.lineTo(9, -4);
      ctx.moveTo(1, -6);
      ctx.lineTo(1, -11);
      ctx.lineTo(5, -6);
      ctx.fill();
      break;
    case 'boombox': {
      sh();
      ctx.fillStyle = '#34383f';
      rrect(ctx, x0 + 6, y0 + 12, w - 12, h - 24, 4);
      ctx.fill();
      const p = 1 + Math.sin(t * 9) * 0.08;
      ctx.fillStyle = '#16181c';
      for (const sx of [-10, 10]) {
        ctx.beginPath();
        ctx.arc(sx, 0, 7 * p, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = '#ff9acb';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.fillStyle = '#ff9acb';
      ctx.fillRect(-5, -6, 10, 3);
      break;
    }
    case 'cooler':
      sh();
      ctx.fillStyle = '#2b6fb0';
      rrect(ctx, x0 + 6, y0 + 9, w - 12, h - 18, 4);
      ctx.fill();
      ctx.fillStyle = '#e8eef3';
      rrect(ctx, x0 + 9, y0 + 12, w - 18, h - 24, 3);
      ctx.fill();
      ctx.fillStyle = '#2b6fb0';
      ctx.fillRect(-3, -2, 6, 4);
      break;
    case 'rug_red':
      ctx.fillStyle = '#8a2f35';
      rrect(ctx, x0 + 2, y0 + 2, w - 4, h - 4, 6);
      ctx.fill();
      ctx.strokeStyle = '#e8c486';
      ctx.lineWidth = 2;
      rrect(ctx, x0 + 8, y0 + 8, w - 16, h - 16, 4);
      ctx.stroke();
      ctx.fillStyle = '#c9565b';
      ctx.beginPath();
      ctx.moveTo(0, y0 + 16);
      ctx.lineTo(w / 2 - 16, 0);
      ctx.lineTo(0, h / 2 - 16);
      ctx.lineTo(-w / 2 + 16, 0);
      ctx.fill();
      break;
    case 'rug_blue':
      ctx.fillStyle = '#26466e';
      rrect(ctx, x0 + 2, y0 + 5, w - 4, h - 10, 4);
      ctx.fill();
      ctx.strokeStyle = '#d6c08a';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x0 + 7, y0 + 10, w - 14, h - 20);
      ctx.fillStyle = '#d6c08a';
      for (let i = 0; i < 5; i++) ctx.fillRect(x0 + 18 + i * 24, -2, 8, 4);
      break;
    case 'rug_round':
      ctx.fillStyle = '#2f6b50';
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(w, h) / 2 - 3, 0, TAU);
      ctx.fill();
      for (let i = 1; i < 4; i++) {
        ctx.strokeStyle = i % 2 ? '#e8d8a0' : '#1f4a38';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, (Math.min(w, h) / 2 - 3) * (1 - i * 0.22), 0, TAU);
        ctx.stroke();
      }
      break;
  }
}

function drawWallItem(ctx: CanvasRenderingContext2D, id: string, w: number, h: number, t: number) {
  const cy = h * 0.3;
  switch (id) {
    case 'poster_map':
      ctx.fillStyle = '#e8dcb8';
      rrect(ctx, 6, 6, w - 12, h - 20, 2);
      ctx.fill();
      ctx.strokeStyle = '#a63';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(14, h - 22);
      ctx.bezierCurveTo(30, 10, 50, h - 22, w - 14, 12);
      ctx.stroke();
      ctx.fillStyle = '#c33';
      ctx.beginPath();
      ctx.arc(w - 14, 12, 3, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#2f6aa0';
      ctx.beginPath();
      ctx.moveTo(10, 20);
      ctx.quadraticCurveTo(w / 2, 4, w - 10, 26);
      ctx.stroke();
      break;
    case 'poster_band':
      ctx.fillStyle = '#16131b';
      rrect(ctx, 8, 5, w - 16, h - 18, 2);
      ctx.fill();
      ctx.fillStyle = '#ff4fa0';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU - Math.PI / 2;
        const r = i % 2 ? 5 : 11;
        ctx.lineTo(w / 2 + Math.cos(a) * r, cy + 4 + Math.sin(a) * r);
      }
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillRect(14, h - 26, w - 28, 2);
      break;
    case 'photo':
      ctx.fillStyle = '#3b2616';
      rrect(ctx, 9, 6, w - 18, h - 20, 2);
      ctx.fill();
      ctx.fillStyle = '#b9d3e4';
      ctx.fillRect(12, 9, w - 24, h - 26);
      ctx.fillStyle = '#e0a15a';
      ctx.beginPath();
      ctx.arc(w / 2 - 5, cy + 2, 3.5, 0, TAU);
      ctx.arc(w / 2 + 6, cy + 3, 3, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#3d6a8a';
      ctx.fillRect(w / 2 - 9, cy + 6, 8, 8);
      ctx.fillRect(w / 2 + 3, cy + 7, 7, 7);
      break;
    case 'pennant': {
      ctx.strokeStyle = '#6a5038';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(4, 8);
      ctx.quadraticCurveTo(w / 2, 20, w - 4, 8);
      ctx.stroke();
      const cols = ['#d9534f', '#f0ad4e', '#5bc0de', '#5cb85c', '#d9534f', '#f0ad4e'];
      for (let i = 0; i < 6; i++) {
        const px = 10 + i * ((w - 20) / 5);
        const py = 8 + Math.sin((i / 5) * Math.PI) * 6;
        ctx.fillStyle = cols[i];
        ctx.beginPath();
        ctx.moveTo(px - 6, py);
        ctx.lineTo(px + 6, py);
        ctx.lineTo(px, py + 15);
        ctx.fill();
      }
      break;
    }
    case 'string_lights':
      ctx.strokeStyle = '#3a2a1a';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(4, 8);
      ctx.quadraticCurveTo(w / 2, 26, w - 4, 8);
      ctx.stroke();
      for (let i = 0; i < 9; i++) {
        const u = (i + 0.5) / 9;
        const px = 4 + u * (w - 8);
        const py = 8 + Math.sin(u * Math.PI) * 9;
        ctx.fillStyle = `rgba(255,${200 + Math.sin(t * 2 + i) * 30},120,1)`;
        ctx.beginPath();
        ctx.arc(px, py + 3, 3, 0, TAU);
        ctx.fill();
      }
      break;
    case 'clock': {
      ctx.fillStyle = '#3b2616';
      ctx.beginPath();
      ctx.arc(w / 2, cy + 6, 14, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#f3ead8';
      ctx.beginPath();
      ctx.arc(w / 2, cy + 6, 11.5, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#222';
      ctx.lineWidth = 1.6;
      const a = (t * 0.05) % TAU;
      ctx.beginPath();
      ctx.moveTo(w / 2, cy + 6);
      ctx.lineTo(w / 2 + Math.cos(a) * 8, cy + 6 + Math.sin(a) * 8);
      ctx.moveTo(w / 2, cy + 6);
      ctx.lineTo(w / 2 + Math.cos(a / 12) * 5, cy + 6 + Math.sin(a / 12) * 5);
      ctx.stroke();
      break;
    }
    case 'dreamcatcher':
      ctx.strokeStyle = '#c9a36a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(w / 2, cy + 4, 10, 0, TAU);
      ctx.stroke();
      ctx.lineWidth = 0.8;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        ctx.beginPath();
        ctx.moveTo(w / 2 + Math.cos(a) * 10, cy + 4 + Math.sin(a) * 10);
        ctx.lineTo(w / 2 + Math.cos(a + 2.1) * 10, cy + 4 + Math.sin(a + 2.1) * 10);
        ctx.stroke();
      }
      ctx.strokeStyle = '#8a5';
      ctx.lineWidth = 2;
      for (const dx of [-5, 0, 5]) {
        ctx.beginPath();
        ctx.moveTo(w / 2 + dx, cy + 14);
        ctx.lineTo(w / 2 + dx * 1.4, cy + 26);
        ctx.stroke();
      }
      break;
    case 'trophy':
      ctx.fillStyle = '#5a3a22';
      ctx.fillRect(4, h - 18, w - 8, 5);
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = ['#e6b53a', '#c8ccd2', '#c0763a'][i];
        const px = 18 + i * ((w - 36) / 2);
        ctx.beginPath();
        ctx.moveTo(px - 7, h - 40);
        ctx.lineTo(px + 7, h - 40);
        ctx.lineTo(px + 3, h - 24);
        ctx.lineTo(px - 3, h - 24);
        ctx.fill();
        ctx.fillRect(px - 1.5, h - 24, 3, 6);
        ctx.fillRect(px - 5, h - 19, 10, 2);
      }
      break;
    case 'neon': {
      ctx.fillStyle = '#18121e';
      rrect(ctx, 6, 6, w - 12, h - 18, 4);
      ctx.fill();
      const flick = Math.sin(t * 30) > 0.97 ? 0.4 : 1;
      ctx.strokeStyle = `rgba(255,95,162,${flick})`;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = `rgba(255,120,180,${flick})`;
      ctx.fillText('OPEN', w / 2, h - 18);
      break;
    }
  }
}

export function ceilingLights(): [number, number][] {
  return [[5.5 * CELL, 2.5 * CELL], [10 * CELL, 2.5 * CELL], [14.2 * CELL, 0.7 * CELL], [1.5 * CELL, 2.5 * CELL]];
}
export { shade };
