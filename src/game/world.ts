import type { Blockade, Building, Chunk, Collider, Container, Difficulty, Door, LootEntry, Prop, ZType } from './types';
import { BP_ORDER, CH, CONTAINERS, DECOR_IDS, DECOR, DIFFS, GOAL_M, HALF_W, LOOT, PX_PER_M, ROAD_W, STOPS_M, WEAPONS, WEAPON_TIERS, ZONE_WEAPON, pickZType, roadX } from './data';
import { mulberry, rr, ri, pick, wpick, TAU, type Rng } from './util';

const CELL = 96;
const T = 12; // wall thickness

export const chunkIdx = (y: number) => Math.floor(-y / CH);
const mkC = (x: number, y: number, r: number, kind = 'solid', pass = false): Collider => ({ t: 'c', x, y, r, w: 0, h: 0, on: true, kind, pass });
const mkR = (x: number, y: number, w: number, h: number, kind = 'solid', pass = false): Collider => ({ t: 'r', x, y, r: 0, w, h, on: true, kind, pass });

function addCol(ch: Chunk, col: Collider) {
  ch.colliders.push(col);
  const x0 = col.t === 'c' ? col.x - col.r : col.x;
  const x1 = col.t === 'c' ? col.x + col.r : col.x + col.w;
  const y0 = col.t === 'c' ? col.y - col.r : col.y;
  const y1 = col.t === 'c' ? col.y + col.r : col.y + col.h;
  const gx0 = Math.floor(x0 / CELL),
    gx1 = Math.floor(x1 / CELL);
  const gy0 = Math.max(0, Math.floor((y0 - ch.top) / CELL)),
    gy1 = Math.min(7, Math.floor((y1 - ch.top) / CELL));
  for (let gx = gx0; gx <= gx1; gx++)
    for (let gy = gy0; gy <= gy1; gy++) {
      const k = (gx + 64) * 32 + gy;
      let l = ch.grid.get(k);
      if (!l) ch.grid.set(k, (l = []));
      l.push(col);
    }
}

export function pointInCol(c: Collider, x: number, y: number, pad = 0): boolean {
  if (c.t === 'c') return Math.hypot(x - c.x, y - c.y) < c.r + pad;
  return x > c.x - pad && x < c.x + c.w + pad && y > c.y - pad && y < c.y + c.h + pad;
}

export class World {
  seed: number;
  diff: Difficulty = 'normal';
  chunks = new Map<number, Chunk>();
  cleared: Set<number>;
  looted: Set<string>;
  scratch: Collider[] = [];
  normal = { x: 0, y: 0 };
  maxChunk = Math.ceil(((GOAL_M + 200) * PX_PER_M) / CH);

  constructor(seed: number, cleared: Set<number>, looted: Set<string>, diff: Difficulty) {
    this.seed = seed;
    this.diff = diff;
    this.cleared = cleared;
    this.looted = looted;
  }

  get(c: number): Chunk {
    let ch = this.chunks.get(c);
    if (!ch) {
      ch = genChunk(this, c);
      this.chunks.set(c, ch);
    }
    return ch;
  }

  /** ensure chunks around focus exist; returns newly created ones */
  update(fy: number, lo = 3, hi = 4): Chunk[] {
    const cf = chunkIdx(fy);
    const created: Chunk[] = [];
    for (let c = Math.max(-1, cf - lo); c <= Math.min(this.maxChunk, cf + hi); c++) {
      if (!this.chunks.has(c)) {
        created.push(this.get(c));
      }
    }
    for (const k of [...this.chunks.keys()]) if (k < cf - lo - 2 || k > cf + hi + 2) this.chunks.delete(k);
    return created;
  }

  near(x: number, y: number, r: number): Collider[] {
    const out = this.scratch;
    out.length = 0;
    const ca = chunkIdx(y + r),
      cb = chunkIdx(y - r);
    for (let c = ca; c <= cb; c++) {
      const ch = this.chunks.get(c);
      if (!ch) continue;
      const gx0 = Math.floor((x - r) / CELL),
        gx1 = Math.floor((x + r) / CELL);
      const gy0 = Math.max(0, Math.floor((y - r - ch.top) / CELL)),
        gy1 = Math.min(7, Math.floor((y + r - ch.top) / CELL));
      for (let gx = gx0; gx <= gx1; gx++)
        for (let gy = gy0; gy <= gy1; gy++) {
          const l = ch.grid.get((gx + 64) * 32 + gy);
          if (l) for (const col of l) out.push(col);
        }
    }
    return out;
  }

  /** push a circle out of solids. returns true if collided. fills this.normal */
  resolve(e: { x: number; y: number }, r: number): boolean {
    let hit = false;
    this.normal.x = 0;
    this.normal.y = 0;
    const list = this.near(e.x, e.y, r + 4);
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!c.on) continue;
      if (c.t === 'c') {
        const dx = e.x - c.x,
          dy = e.y - c.y;
        const d = Math.hypot(dx, dy);
        const m = r + c.r;
        if (d < m) {
          const nx = d > 0.001 ? dx / d : 1,
            ny = d > 0.001 ? dy / d : 0;
          e.x += nx * (m - d);
          e.y += ny * (m - d);
          this.normal.x += nx;
          this.normal.y += ny;
          hit = true;
        }
      } else {
        const cx = Math.max(c.x, Math.min(e.x, c.x + c.w));
        const cy = Math.max(c.y, Math.min(e.y, c.y + c.h));
        const dx = e.x - cx,
          dy = e.y - cy;
        const d = Math.hypot(dx, dy);
        if (d < r) {
          if (d > 0.001) {
            e.x += (dx / d) * (r - d);
            e.y += (dy / d) * (r - d);
            this.normal.x += dx / d;
            this.normal.y += dy / d;
          } else {
            const l = e.x - c.x,
              rt = c.x + c.w - e.x,
              tp = e.y - c.y,
              bt = c.y + c.h - e.y;
            const m = Math.min(l, rt, tp, bt);
            if (m === l) {
              e.x = c.x - r;
              this.normal.x -= 1;
            } else if (m === rt) {
              e.x = c.x + c.w + r;
              this.normal.x += 1;
            } else if (m === tp) {
              e.y = c.y - r;
              this.normal.y -= 1;
            } else {
              e.y = c.y + c.h + r;
              this.normal.y += 1;
            }
          }
          hit = true;
        }
      }
    }
    if (hit) {
      const l = Math.hypot(this.normal.x, this.normal.y);
      if (l > 0) {
        this.normal.x /= l;
        this.normal.y /= l;
      }
    }
    return hit;
  }

  /** first bullet-blocking collider on a point */
  blockAt(x: number, y: number): Collider | null {
    const list = this.near(x, y, 3);
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (c.on && !c.pass && pointInCol(c, x, y, 0)) return c;
    }
    return null;
  }

  los(x0: number, y0: number, x1: number, y1: number): boolean {
    const d = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.ceil(d / 18);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (this.blockAt(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return false;
    }
    return true;
  }

  chunksIn(y0: number, y1: number): Chunk[] {
    const out: Chunk[] = [];
    for (let c = chunkIdx(y1); c <= chunkIdx(y0); c++) {
      const ch = this.chunks.get(c);
      if (ch) out.push(ch);
    }
    return out;
  }

  containersNear(x: number, y: number, r: number): Container[] {
    const out: Container[] = [];
    for (const ch of this.chunksIn(y - r, y + r)) for (const c of ch.containers) if (Math.hypot(c.x - x, c.y - y) < r) out.push(c);
    return out;
  }

  blockade(idx: number): Blockade | null {
    const cs = Math.floor(STOPS_M[idx] / 80);
    const ch = this.chunks.get(cs);
    return ch ? ch.blockade : null;
  }

  buildingAt(x: number, y: number): Building | null {
    for (const ch of this.chunksIn(y - 4, y + 4))
      for (const b of ch.buildings) if (x > b.x + T && x < b.x + b.w - T && y > b.y + T && y < b.y + b.h - T) return b;
    return null;
  }
}

// ---------------------------------------------------------------------------------------------------------------------

function rollDecor(rng: Rng): string {
  const w: Record<string, number> = { common: 10, uncommon: 5, rare: 2.5, epic: 1, legendary: 0.5 };
  return wpick(rng, DECOR_IDS, (id) => w[DECOR[id].rarity]);
}
function rollWeapon(rng: Rng, distM: number): string {
  const maxTier = Math.min(WEAPON_TIERS.length, 2 + Math.floor(distM / 1300));
  const list = WEAPON_TIERS.slice(0, maxTier);
  return wpick(rng, list, (id) => (WEAPONS[id].rarity === 'common' ? 5 : WEAPONS[id].rarity === 'uncommon' ? 3 : WEAPONS[id].rarity === 'rare' ? 1.6 : 0.8));
}

export function rollLoot(rng: Rng, table: string, slots: number, distM: number): LootEntry[] {
  const rows = LOOT[table];
  const out: LootEntry[] = [];
  for (let i = 0; i < slots; i++) {
    const row = wpick(rng, rows, (r) => r[1]);
    let item = row[0];
    let qty = ri(rng, row[2], row[3]);
    if (item === 'decor') {
      item = 'd:' + rollDecor(rng);
      qty = 1;
    } else if (item === 'weapon') {
      item = 'w:' + rollWeapon(rng, distM);
      qty = 1;
    }
    const ex = out.find((o) => o.item === item);
    if (ex && !item.startsWith('w:') && !item.startsWith('d:')) ex.qty += qty;
    else if (!ex) out.push({ item, qty });
  }
  return out;
}

interface BK {
  w: [number, number];
  h: [number, number];
  roof: string;
  floor: string;
  name: string;
  conts: string[];
  n: [number, number];
  z: [number, number];
  doors: number;
  part: boolean;
}
const BKS: Record<string, BK> = {
  house: { w: [230, 280], h: [180, 220], roof: '#5d4b4b', floor: '#7d6a55', name: 'Abandoned House', conts: ['wardrobe', 'crate', 'fridge', 'suitcase', 'medcab', 'wardrobe', 'safe'], n: [3, 5], z: [2, 4], doors: 1, part: true },
  garage: { w: [210, 250], h: [160, 190], roof: '#4f5a60', floor: '#585a5f', name: 'Garage', conts: ['toolbox', 'toolbox', 'crate', 'locker', 'jerry'], n: [3, 5], z: [2, 3], doors: 1, part: false },
  clinic: { w: [250, 290], h: [180, 210], roof: '#9fb0b8', floor: '#a9bcc0', name: 'Clinic', conts: ['medcab', 'medcab', 'fridge', 'crate', 'locker'], n: [4, 6], z: [3, 5], doors: 1, part: true },
  police: { w: [300, 340], h: [200, 240], roof: '#36465c', floor: '#68747f', name: 'Police Station', conts: ['locker', 'locker', 'ammobox', 'crate', 'safe', 'milcrate', 'locker'], n: [5, 7], z: [4, 7], doors: 2, part: true },
  warehouse: { w: [330, 380], h: [230, 270], roof: '#5d6169', floor: '#625c55', name: 'Warehouse', conts: ['crate', 'crate', 'crate', 'toolbox', 'ammobox', 'locker', 'milcrate'], n: [6, 9], z: [4, 8], doors: 2, part: false },
  gasshop: { w: [140, 160], h: [110, 130], roof: '#7a3f3f', floor: '#8a8a84', name: 'Gas Shop', conts: ['fridge', 'crate', 'jerry', 'toolbox', 'suitcase'], n: [3, 4], z: [1, 3], doors: 1, part: false },
};

function buildWalls(b: Building, doors: Door[]): Collider[] {
  const cols: Collider[] = [];
  for (const s of ['n', 's', 'e', 'w'] as const) {
    const len = s === 'n' || s === 's' ? b.w : b.h;
    const gaps = doors
      .filter((d) => d.side === s)
      .map((d) => [d.pos - d.w / 2, d.pos + d.w / 2])
      .sort((a, c) => a[0] - c[0]);
    let cur = 0;
    const segs: [number, number][] = [];
    for (const g of gaps) {
      if (g[0] > cur) segs.push([cur, g[0]]);
      cur = g[1];
    }
    if (cur < len) segs.push([cur, len]);
    for (const [a, z] of segs) {
      if (s === 'n') cols.push(mkR(b.x + a, b.y, z - a, T, 'wall'));
      if (s === 's') cols.push(mkR(b.x + a, b.y + b.h - T, z - a, T, 'wall'));
      if (s === 'w') cols.push(mkR(b.x, b.y + a, T, z - a, 'wall'));
      if (s === 'e') cols.push(mkR(b.x + b.w - T, b.y + a, T, z - a, 'wall'));
    }
  }
  return cols;
}

function genChunk(w: World, c: number): Chunk {
  const rng = mulberry((w.seed + c * 7919 + 1013) >>> 0);
  const dd = DIFFS[w.diff];
  const scaled = (n: number) => Math.max(0, Math.round(n * dd.density));
  const top = -(c + 1) * CH,
    bottom = -c * CH,
    mid = (top + bottom) / 2;
  const ch: Chunk = { c, top, bottom, props: [], buildings: [], containers: [], colliders: [], grid: new Map(), lights: [], spawns: [], blockade: null, zone: -1 };
  const distM = Math.max(0, -mid / PX_PER_M);
  let zone = -1,
    role = 0;
  STOPS_M.forEach((m, k) => {
    const cs = Math.floor(m / 80);
    if (c === cs) {
      zone = k;
      role = 2;
    } else if (c === cs - 1) {
      zone = k;
      role = 1;
    }
  });
  ch.zone = zone;
  const occ: number[][] = [];
  const overlaps = (x: number, y: number, ww: number, hh: number, m = 24) => occ.some((o) => x - m < o[0] + o[2] && x + ww + m > o[0] && y - m < o[1] + o[3] && y + hh + m > o[1]);
  let contN = 0;
  const addContainer = (kind: string, x: number, y: number, face: number, opts: Partial<Container> = {}): Container => {
    const def = CONTAINERS[kind];
    const vertical = face === 1 || face === 3;
    const cw = vertical ? def.h : def.w,
      chh = vertical ? def.w : def.h;
    const slots = ri(rng, def.slots[0], def.slots[1]);
    const cont: Container = {
      id: `${c}:${contN++}`,
      kind,
      x,
      y,
      w: cw,
      h: chh,
      face,
      locked: rng() < def.lock,
      looted: false,
      loot: rollLoot(rng, def.table, slots, distM),
      ambush: distM > 300 && rng() < def.ambush,
      open: 0,
      shake: 0,
      ...opts,
    };
    if (w.looted.has(cont.id)) {
      cont.looted = true;
      cont.open = 1;
    }
    ch.containers.push(cont);
    if (kind !== 'trunk') {
      const col = mkR(x - cw / 2, y - chh / 2, cw, chh, 'cont', true);
      cont.col = col;
      addCol(ch, col);
    }
    return cont;
  };

  const place = (pw: number, ph: number, ymin: number, ymax: number, dmin = 50, dmax = 400): [number, number] | null => {
    if (ymax - ymin < ph + 16) return null;
    for (let i = 0; i < 30; i++) {
      const cy = rr(rng, ymin + ph / 2 + 8, ymax - ph / 2 - 8);
      const side = rng() < 0.5 ? -1 : 1;
      const rx = roadX(cy);
      const x = side > 0 ? rx + ROAD_W / 2 + rr(rng, dmin, dmax) : rx - ROAD_W / 2 - rr(rng, dmin, dmax) - pw;
      const y = cy - ph / 2;
      const near = side > 0 ? Math.min(x - roadX(y), x - roadX(y + ph)) : Math.min(roadX(y) - (x + pw), roadX(y + ph) - (x + pw));
      if (near < ROAD_W / 2 + 28) continue;
      const far = side > 0 ? x + pw - rx : rx - x;
      if (far > HALF_W - 40) continue;
      if (overlaps(x, y, pw, ph)) continue;
      occ.push([x, y, pw, ph]);
      return [x, y];
    }
    return null;
  };

  const prop = (kind: string, x: number, y: number, ww = 0, hh = 0, rot = 0, v = 0): Prop => {
    const p: Prop = { kind, x, y, w: ww, h: hh, rot, v };
    ch.props.push(p);
    return p;
  };

  const zspawn = (x: number, y: number, idle: boolean, type?: ZType) => {
    ch.spawns.push({ x, y, type: type || pickZType(rng, distM, false), idle });
  };

  // ---------- blockade ----------
  let yB = 0;
  if (role === 2) {
    const k = zone;
    yB = top + 110;
    const rx = roadX(yB);
    occ.push([rx - HALF_W - 120, yB - 70, HALF_W * 2 + 240, 140]);
    const kind: 'wreck' | 'gate' = k % 2 === 0 ? 'wreck' : 'gate';
    const cleared = w.cleared.has(k);
    const bl: Blockade = { idx: k, kind, x: rx, y: yB, hp: kind === 'wreck' ? 240 + k * 75 : 0, maxHp: kind === 'wreck' ? 240 + k * 75 : 0, open: cleared ? 1 : 0, opening: false, cols: [], cleared, hitT: 0 };
    const half = ROAD_W / 2 + 46;
    const mainCol = mkR(rx - half, yB - 34, half * 2, 68, kind === 'wreck' ? 'wreck' : 'gate');
    mainCol.ref = bl;
    mainCol.on = !cleared;
    bl.cols.push(mainCol);
    addCol(ch, mainCol);
    // side lines
    const leftW = HALF_W + 90 - half;
    const lc = mkR(rx - half - leftW, yB - 14, leftW, 28, 'wall');
    const rc = mkR(rx + half, yB - 14, leftW, 28, 'wall');
    addCol(ch, lc);
    addCol(ch, rc);
    prop(kind === 'wreck' ? 'wall_rubble' : 'wall_fence', rx - half - leftW, yB - 14, leftW, 28, 0, k);
    prop(kind === 'wreck' ? 'wall_rubble' : 'wall_fence', rx + half, yB - 14, leftW, 28, 0, k + 1);
    prop(kind === 'wreck' ? 'wreck_pile' : 'gate', rx, yB, half * 2, 68, 0, k);
    ch.blockade = bl;
    if (kind === 'wreck') {
      // explosive barrels near the pile
      const bx = rx + (rng() < 0.5 ? -1 : 1) * rr(rng, 105, 125);
      for (let i = 0; i < 3; i++) {
        const p = prop('barrel', bx + rr(rng, -14, 14), yB + 62 + i * 22, 0, 0, 0, 1);
        p.hp = 22;
        const col = mkC(p.x, p.y, 10, 'barrel');
        col.ref = p;
        p.col = col;
        addCol(ch, col);
      }
      prop('crack', rx, yB + 120, 0, 0, 0, 0);
    } else {
      prop('guardpost', rx + half + 18, yB + 42, 40, 40, 0, 0);
      ch.lights.push({ x: rx + half + 18, y: yB + 30, r: 200, color: '#ff4a3a', kind: 'lamp' });
      ch.lights.push({ x: rx - half - 18, y: yB + 30, r: 200, color: '#ff4a3a', kind: 'lamp' });
    }
    // horde guarding the blockade
    const n = scaled(3 + Math.min(3, k));
    for (let i = 0; i < n; i++) zspawn(rx + rr(rng, -ROAD_W / 2, ROAD_W / 2), yB + rr(rng, 70, 260), rng() < 0.7);
    if (c > 0) ch.lights.push({ x: rx, y: yB + 50, r: 160, color: '#ffb35c', kind: 'fire' });
  }

  // ---------- points of interest ----------
  const pyMin = role === 2 ? top + 230 : top;
  const pyMax = bottom;
  const specials: string[] = [];
  if (role === 1) specials.push('bp', 'weapon', 'fuel');
  if (role === 2) specials.push(zone % 2 === 0 ? 'boom' : 'key', 'med');

  let nPoi = c <= 0 ? 0 : c === 1 ? 1 : ri(rng, 1, 2);
  if (role) nPoi = Math.max(nPoi, 2);
  const kinds: string[] = [];
  for (let i = 0; i < nPoi; i++) {
    let k = wpick(
      rng,
      ['house', 'garage', 'gas', 'clinic', 'police', 'warehouse', 'camp', 'crash'],
      (kk) => ({ house: 28, garage: 14, gas: 10, clinic: 8, police: distM > 1000 ? 9 : 0, warehouse: 10, camp: 12, crash: distM > 600 ? 8 : 0 }[kk] as number)
    );
    if (role && i === 0 && zone % 2 === 1) k = 'police';
    if (role && specials.length && (k === 'camp' || k === 'crash') && i < 2) k = 'house';
    kinds.push(k);
  }
  const buildings: Building[] = [];
  const firstChunkBase = c === 1;

  for (const k of kinds) {
    if (k === 'camp') {
      const pos = place(210, 180, pyMin, pyMax, 40, 300);
      if (!pos) continue;
      const [x, y] = pos;
      const cx = x + 105,
        cy = y + 92;
      prop('campfire', cx, cy);
      ch.lights.push({ x: cx, y: cy, r: 190, color: '#ff9a3c', kind: 'fire' });
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + rr(rng, 0, 1);
        const tx = cx + Math.cos(a) * 66,
          ty = cy + Math.sin(a) * 58;
        const p = prop('tent', tx, ty, 48, 40, a, ri(rng, 0, 2));
        const col = mkR(tx - 24, ty - 20, 48, 40, 'solid', true);
        p.col = col;
        addCol(ch, col);
      }
      addContainer('backpack', cx + rr(rng, -26, 26), cy + 26, 2);
      if (rng() < 0.6) addContainer('crate', cx + rr(rng, 40, 70), cy - 8, 2);
      for (let i = 0; i < scaled(ri(rng, 1, 3)); i++) zspawn(cx + rr(rng, -70, 70), cy + rr(rng, -60, 60), rng() < 0.6);
      continue;
    }
    if (k === 'crash') {
      const pos = place(190, 120, pyMin, pyMax, 40, 260);
      if (!pos) continue;
      const [x, y] = pos;
      const p = prop('truck', x + 95, y + 60, 130, 54, rr(rng, -0.2, 0.2), 0);
      const col = mkR(x + 30, y + 33, 130, 54, 'solid', false);
      p.col = col;
      addCol(ch, col);
      addContainer('milcrate', x + 95 + rr(rng, -30, 30), y + 100, 2);
      if (rng() < 0.7) addContainer('ammobox', x + 20, y + 70, 3);
      for (let i = 0; i < 2; i++) {
        const bp = prop('barrel', x + rr(rng, 10, 170), y + rr(rng, 95, 112), 0, 0, 0, rng() < 0.5 ? 1 : 0);
        bp.hp = 22;
        const bc = mkC(bp.x, bp.y, 10, 'barrel');
        bc.ref = bp;
        bp.col = bc;
        addCol(ch, bc);
      }
      for (let i = 0; i < scaled(ri(rng, 1, 3)); i++) zspawn(x + rr(rng, 0, 190), y + rr(rng, 0, 120), rng() < 0.6);
      continue;
    }
    if (k === 'gas') {
      const pos = place(280, 230, pyMin, pyMax, 40, 220);
      if (!pos) continue;
      const [x, y] = pos;
      const rx = roadX(y + 115);
      const roadOnWest = x > rx; // POI right of road → road at west
      const bk = BKS.gasshop;
      const bw = ri(rng, bk.w[0], bk.w[1]),
        bh = ri(rng, bk.h[0], bk.h[1]);
      const bx = roadOnWest ? x + 280 - bw : x;
      const by = y + 10;
      const b = makeBuilding(ch, 'gasshop', bx, by, bw, bh, roadOnWest ? 'w' : 'e', rng, c, distM, dd.density, addContainer, bk);
      buildings.push(b);
      const canX = roadOnWest ? x : x + 280 - 130;
      prop('canopy', canX + 65, y + 140, 130, 120, 0, 0);
      ch.lights.push({ x: canX + 65, y: y + 140, r: 200, color: '#d8ecff', kind: 'lamp' });
      for (let i = 0; i < 2; i++) {
        const px = canX + 40 + i * 50;
        const p = prop('pump', px, y + 140, 18, 30, 0, 0);
        const col = mkR(px - 9, y + 125, 18, 30, 'solid', true);
        p.col = col;
        addCol(ch, col);
      }
      addContainer('jerry', canX + 65, y + 200, 2);
      for (let i = 0; i < scaled(ri(rng, 0, 2)); i++) zspawn(canX + rr(rng, 0, 130), y + rr(rng, 120, 220), rng() < 0.5);
      continue;
    }
    const bk = BKS[k];
    const bw = ri(rng, bk.w[0], bk.w[1]),
      bh = ri(rng, bk.h[0], bk.h[1]);
    const pos = place(bw, bh, pyMin, pyMax, 30, 320);
    if (!pos) continue;
    const [x, y] = pos;
    const rx = roadX(y + bh / 2);
    const doorSide = x > rx ? 'w' : 'e';
    const b = makeBuilding(ch, k, x, y, bw, bh, doorSide, rng, c, distM, dd.density, addContainer, bk);
    buildings.push(b);
  }

  // ---------- zone guaranteed containers ----------
  if (specials.length) {
    const bs = buildings.length ? buildings : [];
    specials.forEach((sp, i) => {
      const b = bs.length ? bs[(i + (zone % 2)) % bs.length] : null;
      const cfg: Record<string, { kind: string; opts: Partial<Container> }> = {
        bp: { kind: 'safe', opts: { locked: true, special: 'bp', loot: [{ item: BP_ORDER[zone], qty: 1 }] } },
        weapon: { kind: 'milcrate', opts: { locked: rng() < 0.4, special: 'weapon', loot: weaponLoot(ZONE_WEAPON[zone]) } },
        key: { kind: 'locker', opts: { locked: true, special: 'key', loot: [{ item: 'keycard', qty: 1 }] } },
        boom: { kind: 'crate', opts: { locked: false, special: 'boom', loot: [{ item: 'grenade', qty: 2 }, { item: 'molotov', qty: 1 }, { item: 'spray_can', qty: 1 }] } },
        fuel: { kind: 'jerry', opts: { locked: false, special: 'fuel', loot: [{ item: 'fuel', qty: ri(rng, 1, 2) }] } },
        med: { kind: 'medcab', opts: { locked: false, special: 'med', loot: [{ item: 'medkit', qty: 1 }, { item: 'bandage', qty: 2 }] } },
      };
      const cf = cfg[sp];
      if (!b) {
        // no building – place on the roadside
        const pos = place(40, 40, pyMin, pyMax, 40, 200);
        if (pos) addContainer(cf.kind, pos[0] + 20, pos[1] + 20, 2, { ...cf.opts, ambush: false });
        return;
      }
      const placed = addContainerInside(b, cf.kind, rng, addContainer, cf.opts, ch.containers);
      if (!placed) {
        const pos = place(40, 40, pyMin, pyMax, 40, 200);
        if (pos) addContainer(cf.kind, pos[0] + 20, pos[1] + 20, 2, { ...cf.opts, ambush: false });
      }
    });
  }

  // ---------- road clutter ----------
  const nCars = c <= 0 ? 0 : ri(rng, 0, c < 3 ? 1 : 3);
  const carYs: number[] = [];
  for (let i = 0; i < nCars; i++) {
    const cy = rr(rng, top + 60, bottom - 60);
    if (role === 2 && Math.abs(cy - yB) < 220) continue;
    if (carYs.some((y2) => Math.abs(y2 - cy) < 190)) continue;
    carYs.push(cy);
    const rx = roadX(cy);
    const cx = rx + rr(rng, -100, 100);
    const rot = rng() < 0.3 ? rr(rng, -1.2, 1.2) : rr(rng, -0.2, 0.2);
    addCar(cx, cy, rot, ri(rng, 0, 5), true);
  }
  function addCar(cx: number, cy: number, rot: number, v: number, trunkChance: boolean) {
    const p = prop('car', cx, cy, 32, 62, rot, v);
    const ex = Math.abs(Math.cos(rot)) * 16 + Math.abs(Math.sin(rot)) * 31;
    const ey = Math.abs(Math.sin(rot)) * 16 + Math.abs(Math.cos(rot)) * 31;
    const col = mkR(cx - ex, cy - ey, ex * 2, ey * 2, 'car', false);
    p.col = col;
    addCol(ch, col);
    if (trunkChance && rng() < 0.45) {
      const tx = cx - Math.sin(rot) * 34,
        ty = cy + Math.cos(rot) * 34;
      addContainer('trunk', tx, ty, 2, { special: undefined });
    }
  }
  // roadside cars
  if (c > 0 && rng() < 0.5) {
    const pos = place(70, 40, pyMin, pyMax, 14, 120);
    if (pos) addCar(pos[0] + 35, pos[1] + 20, rr(rng, -0.4, 0.4) + Math.PI / 2, ri(rng, 0, 5), true);
  }
  // loose containers
  const nLoose = ri(rng, 1, 3);
  for (let i = 0; i < nLoose; i++) {
    const kind = pick(rng, ['crate', 'dumpster', 'crate', 'suitcase', 'backpack', 'toolbox']);
    const def = CONTAINERS[kind];
    const pos = place(def.w + 10, def.h + 10, pyMin, pyMax, 20, 260);
    if (pos) addContainer(kind, pos[0] + (def.w + 10) / 2, pos[1] + (def.h + 10) / 2, ri(rng, 0, 3));
  }
  // lamps
  if (c >= 0 && c % 1 === 0) {
    const step = 360;
    for (let y = Math.ceil(top / step) * step; y < bottom; y += step) {
      const side = (Math.round(y / step) & 1) === 0 ? -1 : 1;
      const x = roadX(y) + side * (ROAD_W / 2 + 24);
      const broken = rng() < 0.35;
      prop('lamp', x, y, 0, 0, side, broken ? 1 : 0);
      if (!broken) ch.lights.push({ x, y, r: 230, color: '#c5defa', kind: 'lamp' });
    }
  }
  // road debris
  for (let i = 0; i < 5; i++) prop('crack', roadX(top + rng() * CH) + rr(rng, -120, 120), top + rng() * CH, 0, 0, rr(rng, 0, TAU), ri(rng, 0, 2));
  for (let i = 0; i < 3; i++) prop('patch', rr(rng, -HALF_W, HALF_W) + roadX(mid), top + rng() * CH, rr(rng, 40, 120), rr(rng, 30, 80), rr(rng, 0, 3), ri(rng, 0, 1));
  if (c > 0) for (let i = 0; i < 2; i++) prop('puddle', roadX(top + rng() * CH) + rr(rng, -110, 110), top + rng() * CH, rr(rng, 30, 70), rr(rng, 20, 40), 0, 0);

  // ---------- trees & rocks ----------
  const nTrees = 34;
  for (let i = 0; i < nTrees; i++) {
    const y = rr(rng, top + 20, bottom - 20);
    const rx = roadX(y);
    const out = rng() < 0.4;
    const dx = out ? (rng() < 0.5 ? -1 : 1) * rr(rng, HALF_W, HALF_W + 280) : rr(rng, -HALF_W, HALF_W);
    if (!out && Math.abs(dx) < ROAD_W / 2 + 60) continue;
    const x = rx + dx;
    if (!out && overlaps(x - 16, y - 16, 32, 32, 14)) continue;
    const kind = rng() < 0.55 ? 'pine' : 'tree';
    const p = prop(kind, x, y, 0, 0, rr(rng, 0, TAU), ri(rng, 0, 2));
    if (!out) {
      const col = mkC(x, y, 9, 'tree', true);
      p.col = col;
      addCol(ch, col);
    }
  }
  for (let i = 0; i < 5; i++) {
    const y = rr(rng, top + 30, bottom - 30);
    const dx = (rng() < 0.5 ? -1 : 1) * rr(rng, ROAD_W / 2 + 50, HALF_W);
    const x = roadX(y) + dx;
    if (overlaps(x - 20, y - 20, 40, 40, 10)) continue;
    if (rng() < 0.5) {
      const r = rr(rng, 12, 22);
      const p = prop('rock', x, y, r * 2, r * 2, rr(rng, 0, TAU), ri(rng, 0, 2));
      const col = mkC(x, y, r * 0.85, 'rock', false);
      p.col = col;
      addCol(ch, col);
    } else prop('bush', x, y, 0, 0, rr(rng, 0, TAU), ri(rng, 0, 2));
  }

  // ---------- roaming outdoors zombies ----------
  if (c === 0) {
    for (let i = 0; i < 5; i++) zspawn(roadX(-420 - i * 30) + rr(rng, -90, 90), -420 - rr(rng, 0, 140) - i * 20, false, 'walker');
  } else if (c > 0) {
    const groups = scaled(ri(rng, 0, 1 + Math.min(1, Math.floor(distM / 5000))));
    for (let g = 0; g < groups; g++) {
      const gy = rr(rng, top + 80, bottom - 80);
      const gx = roadX(gy) + rr(rng, -110, 110);
      const n = scaled(ri(rng, 1, 3 + Math.floor(distM / 5000)));
      for (let i = 0; i < n; i++) zspawn(gx + rr(rng, -40, 40), gy + rr(rng, -40, 40), rng() < 0.6);
    }
  }
  if (firstChunkBase) {
    /* early extra loot lying around so first minute pays off */
    const rx = roadX(mid);
    addContainer('crate', rx + 200, mid - 60, 2, { loot: [{ item: 'ammo_light', qty: 14 }, { item: 'bandage', qty: 1 }, { item: 'scrap', qty: 2 }], locked: false, ambush: false });
  }
  return ch;
}

function weaponLoot(id: string): LootEntry[] {
  const wp = WEAPONS[id];
  const out: LootEntry[] = [{ item: 'w:' + id, qty: 1 }];
  if (wp.ammo) out.push({ item: wp.ammo, qty: wp.ammo === 'propane' ? 2 : Math.max(6, wp.mag * 2) });
  else out.push({ item: 'scrap', qty: 2 });
  return out;
}

type AddCont = (kind: string, x: number, y: number, face: number, opts?: Partial<Container>) => Container;

function makeBuilding(ch: Chunk, kind: string, x: number, y: number, bw: number, bh: number, doorSide: 'e' | 'w' | 'n' | 's', rng: Rng, c: number, distM: number, density: number, addContainer: AddCont, bk: BK): Building {
  const doors: Door[] = [];
  const along = (len: number) => rr(rng, 50, len - 50);
  doors.push({ side: doorSide, pos: along(bh), w: 58 });
  if (bk.doors > 1) doors.push({ side: rng() < 0.5 ? 'n' : 's', pos: along(bw), w: 50 });
  const b: Building = { id: `${c}:b${ch.buildings.length}`, kind, name: bk.name, x, y, w: bw, h: bh, doors, walls: [], roof: bk.roof, floor: bk.floor, alpha: 1, lit: rng() < 0.5, furn: [], seed: Math.floor(rng() * 1e9) };
  b.walls = buildWalls(b, doors);
  if (bk.part) {
    const px = x + Math.round(bw * rr(rng, 0.42, 0.58));
    const gy = y + rr(rng, 50, bh - 50 - 56);
    b.walls.push(mkR(px - 5, y + T, 10, gy - (y + T), 'wall'));
    b.walls.push(mkR(px - 5, gy + 56, 10, y + bh - T - (gy + 56), 'wall'));
    b.furn.push({ kind: 'partition', x: px, y: gy, w: 0, h: 0, rot: 0, v: 0 });
  }
  for (const wc of b.walls) addCol(ch, wc);
  ch.buildings.push(b);
  // furniture decals
  const nf = ri(rng, 2, 4);
  const kindsF = kind === 'clinic' ? ['bed', 'bed', 'desk', 'bench'] : kind === 'police' ? ['desk', 'desk', 'bench', 'rug'] : kind === 'warehouse' || kind === 'garage' ? ['pallet', 'pallet', 'bench', 'puddle'] : kind === 'gasshop' ? ['shelf', 'shelf', 'rug'] : ['bed', 'table', 'couch', 'rug', 'rug'];
  const placedF: number[][] = [];
  for (let i = 0; i < nf; i++) {
    const fw = rr(rng, 40, 70),
      fh = rr(rng, 26, 46);
    const fx = rr(rng, x + 40, x + bw - 40 - fw),
      fy = rr(rng, y + 40, y + bh - 40 - fh);
    if (placedF.some((o) => fx < o[0] + o[2] + 8 && fx + fw > o[0] - 8 && fy < o[1] + o[3] + 8 && fy + fh > o[1] - 8)) continue;
    placedF.push([fx, fy, fw, fh]);
    b.furn.push({ kind: pick(rng, kindsF), x: fx, y: fy, w: fw, h: fh, rot: 0, v: ri(rng, 0, 2) });
  }
  // containers
  const n = ri(rng, bk.n[0], bk.n[1]);
  for (let i = 0; i < n; i++) addContainerInside(b, pick(rng, bk.conts), rng, addContainer, {}, ch.containers);
  // zombies
  const zbase = Math.max(1, Math.round(ri(rng, bk.z[0], bk.z[1]) * 0.6)) + (distM > 7000 ? 1 : 0);
  const zn = Math.max(1, Math.round(zbase * density));
  for (let i = 0; i < zn; i++) {
    const zx = rr(rng, x + 40, x + bw - 40),
      zy = rr(rng, y + 40, y + bh - 40);
    ch.spawns.push({ x: zx, y: zy, type: pickZType(rng, distM, false), idle: true });
  }
  // lit windows
  if (b.lit) {
    const wx = doorSide === 'w' ? x + 4 : x + bw - 4;
    ch.lights.push({ x: wx, y: y + bh * 0.3, r: 110, color: '#ffc46a', kind: 'window' });
    ch.lights.push({ x: wx, y: y + bh * 0.75, r: 90, color: '#ffc46a', kind: 'window' });
  }
  return b;
}

function addContainerInside(b: Building, kind: string, rng: Rng, addContainer: AddCont, opts: Partial<Container>, existing: Container[]): Container | null {
  const def = CONTAINERS[kind];
  for (let tries = 0; tries < 40; tries++) {
    const side = pick(rng, ['n', 's', 'e', 'w'] as const);
    const vertical = side === 'e' || side === 'w';
    const cw = vertical ? def.h : def.w,
      chh = vertical ? def.w : def.h;
    let cx = 0,
      cy = 0,
      face = 0;
    if (side === 'n') {
      cx = rr(rng, b.x + T + cw / 2 + 6, b.x + b.w - T - cw / 2 - 6);
      cy = b.y + T + chh / 2 + 1;
      face = 2;
    } else if (side === 's') {
      cx = rr(rng, b.x + T + cw / 2 + 6, b.x + b.w - T - cw / 2 - 6);
      cy = b.y + b.h - T - chh / 2 - 1;
      face = 0;
    } else if (side === 'w') {
      cx = b.x + T + cw / 2 + 1;
      cy = rr(rng, b.y + T + chh / 2 + 6, b.y + b.h - T - chh / 2 - 6);
      face = 1;
    } else {
      cx = b.x + b.w - T - cw / 2 - 1;
      cy = rr(rng, b.y + T + chh / 2 + 6, b.y + b.h - T - chh / 2 - 6);
      face = 3;
    }
    // door clearance
    let bad = false;
    for (const d of b.doors) {
      const dx = d.side === 'n' ? b.x + d.pos : d.side === 's' ? b.x + d.pos : d.side === 'w' ? b.x + T : b.x + b.w - T;
      const dy = d.side === 'w' ? b.y + d.pos : d.side === 'e' ? b.y + d.pos : d.side === 'n' ? b.y + T : b.y + b.h - T;
      if (Math.abs(cx - dx) < cw / 2 + 52 && Math.abs(cy - dy) < chh / 2 + 52) bad = true;
    }
    // partition
    for (const wl of b.walls) {
      if (wl.t === 'r' && Math.abs(cx - (wl.x + wl.w / 2)) < cw / 2 + wl.w / 2 + 4 && cy + chh / 2 > wl.y - 4 && cy - chh / 2 < wl.y + wl.h + 4 && wl.w <= 10) bad = true;
    }
    if (bad) continue;
    if (overlapCont(existing, cx, cy, cw, chh)) continue;
    return addContainer(kind, cx, cy, face, opts);
  }
  return null;
}

function overlapCont(existing: Container[], cx: number, cy: number, cw: number, chh: number): boolean {
  for (const o of existing) if (cx - cw / 2 - 4 < o.x + o.w / 2 && cx + cw / 2 + 4 > o.x - o.w / 2 && cy - chh / 2 - 4 < o.y + o.h / 2 && cy + chh / 2 + 4 > o.y - o.h / 2) return true;
  return false;
}
