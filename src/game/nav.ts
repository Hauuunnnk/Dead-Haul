import type { Game } from './game';
import { pointInCol } from './world';

const NEI: number[][] = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [-1, 1], [1, -1], [-1, -1],
];
const _wp = { x: 0, y: 0 };

/** true if a circle of radius `pad` can walk the straight segment without touching any solid */
export function walkClear(g: Game, x0: number, y0: number, x1: number, y1: number, pad = 9): boolean {
  const d = Math.hypot(x1 - x0, y1 - y0);
  const n = Math.max(1, Math.ceil(d / 14));
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const x = x0 + (x1 - x0) * t,
      y = y0 + (y1 - y0) * t;
    const list = g.world.near(x, y, pad + 2);
    for (let k = 0; k < list.length; k++) {
      const c = list[k];
      if (c.on && pointInCol(c, x, y, pad)) return false;
    }
  }
  return true;
}

/**
 * Breadth-first "flow field" around a target. Cells are world-aligned and lazily tested
 * against the collision grid, so doors, gaps between crates and building corners are
 * navigated properly instead of zombies grinding against walls.
 */
export class Nav {
  N: number;
  C: number;
  period: number;
  rad: number;
  gx0 = 0;
  gy0 = 0;
  dist: Int16Array;
  queue: Int32Array;
  memo = new Map<number, number>();
  memoT = 0;
  timer = 0;
  valid = false;

  constructor(N: number, C: number, period: number, rad: number) {
    this.N = N;
    this.C = C;
    this.period = period;
    this.rad = rad;
    this.dist = new Int16Array(N * N);
    this.queue = new Int32Array(N * N);
  }

  private blocked(g: Game, cx: number, cy: number): boolean {
    const k = (cx + 4096) * 16384 + (cy + 8192);
    let v = this.memo.get(k);
    if (v === undefined) {
      const x = (cx + 0.5) * this.C,
        y = (cy + 0.5) * this.C;
      v = 0;
      const list = g.world.near(x, y, this.C);
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (c.on && pointInCol(c, x, y, this.rad)) {
          v = 1;
          break;
        }
      }
      this.memo.set(k, v);
    }
    return v === 1;
  }

  update(g: Game, tx: number, ty: number, dt: number) {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = this.period;
    this.memoT += this.period;
    if (this.memoT > 2.5 || this.memo.size > 90000) {
      this.memo.clear();
      this.memoT = 0;
    }
    const N = this.N;
    const C = this.C;
    this.gx0 = Math.floor(tx / C) - (N >> 1);
    this.gy0 = Math.floor(ty / C) - (N >> 1);
    const dist = this.dist;
    dist.fill(-1);
    const seed = (N >> 1) * N + (N >> 1);
    dist[seed] = 0;
    const q = this.queue;
    let head = 0,
      tail = 0;
    q[tail++] = seed;
    while (head < tail) {
      const i = q[head++];
      const ix = i % N,
        iy = (i / N) | 0;
      const d = dist[i];
      if (d > 30000) break;
      for (let k = 0; k < 8; k++) {
        const dx = NEI[k][0],
          dy = NEI[k][1];
        const nx = ix + dx,
          ny = iy + dy;
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        const j = ny * N + nx;
        if (dist[j] >= 0) continue;
        if (this.blocked(g, this.gx0 + nx, this.gy0 + ny)) continue;
        if (k >= 4 && (this.blocked(g, this.gx0 + ix + dx, this.gy0 + iy) || this.blocked(g, this.gx0 + ix, this.gy0 + iy + dy))) continue;
        dist[j] = d + 1;
        q[tail++] = j;
      }
    }
    this.valid = true;
  }

  private step(ix: number, iy: number): number {
    const N = this.N;
    let best = -1,
      bd = this.dist[iy * N + ix];
    if (bd < 0) bd = 32000;
    for (let k = 0; k < 8; k++) {
      const nx = ix + NEI[k][0],
        ny = iy + NEI[k][1];
      if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
      const d = this.dist[ny * N + nx];
      if (d >= 0 && d < bd) {
        bd = d;
        best = ny * N + nx;
      }
    }
    return best;
  }

  /** next waypoint (2 cells ahead) toward the target, or null if direct movement is fine / no path */
  next(x: number, y: number): { x: number; y: number } | null {
    if (!this.valid) return null;
    const N = this.N;
    let ix = Math.floor(x / this.C) - this.gx0,
      iy = Math.floor(y / this.C) - this.gy0;
    if (ix < 1 || iy < 1 || ix >= N - 1 || iy >= N - 1) return null;
    let moved = false;
    for (let s = 0; s < 2; s++) {
      const j = this.step(ix, iy);
      if (j < 0) break;
      ix = j % N;
      iy = (j / N) | 0;
      moved = true;
    }
    if (!moved) return null;
    _wp.x = (this.gx0 + ix + 0.5) * this.C;
    _wp.y = (this.gy0 + iy + 0.5) * this.C;
    return _wp;
  }

  /** full path from (x,y) to the target, string-pulled into few straight segments */
  path(g: Game, x: number, y: number, maxSteps = 90): number[][] {
    const out: number[][] = [[x, y]];
    if (!this.valid) return out;
    const N = this.N;
    let ix = Math.floor(x / this.C) - this.gx0,
      iy = Math.floor(y / this.C) - this.gy0;
    if (ix < 1 || iy < 1 || ix >= N - 1 || iy >= N - 1) return out;
    const raw: number[][] = [[x, y]];
    for (let s = 0; s < maxSteps; s++) {
      const j = this.step(ix, iy);
      if (j < 0) break;
      ix = j % N;
      iy = (j / N) | 0;
      raw.push([(this.gx0 + ix + 0.5) * this.C, (this.gy0 + iy + 0.5) * this.C]);
    }
    // string pulling
    let i = 0;
    while (i < raw.length - 1) {
      let j = Math.min(raw.length - 1, i + 14);
      while (j > i + 1 && !walkClear(g, raw[i][0], raw[i][1], raw[j][0], raw[j][1], 8)) j--;
      out.push(raw[j]);
      i = j;
    }
    return out;
  }
}
