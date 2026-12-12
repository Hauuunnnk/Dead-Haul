import type { Game } from './game';
import type { Blockade, Prop, Zombie, ZType } from './types';
import { DIFFS, PX_PER_M, WEAPONS, ZOMBIES, LOOT } from './data';
import { audio } from './audio';
import { TAU, angDiff, clamp, lerp, wpick } from './util';
import { walkClear } from './nav';

const rnd = Math.random;

// ---------------------------------------------------------------------------------------------------- helpers
const _rvc: number[][] = [
  [0, 0, 27],
  [0, 0, 27],
  [0, 0, 27],
];
export function rvCircles(g: Game): number[][] {
  const rv = g.rv;
  const fx = Math.sin(rv.h),
    fy = -Math.cos(rv.h);
  const offs = [-37, 0, 37];
  for (let i = 0; i < 3; i++) {
    _rvc[i][0] = rv.x + fx * offs[i];
    _rvc[i][1] = rv.y + fy * offs[i];
  }
  return _rvc;
}
export function rvDoor(g: Game) {
  const rv = g.rv;
  const fx = Math.sin(rv.h),
    fy = -Math.cos(rv.h);
  const rx = Math.cos(rv.h),
    ry = Math.sin(rv.h);
  return { x: rv.x + rx * 44 - fx * 17, y: rv.y + ry * 44 - fy * 17 };
}

export function noise(g: Game, x: number, y: number, r: number) {
  r *= 1 - g.weather.cur.rain * 0.25;
  if (r >= 300) g.addNoise(Math.pow(r / 750, 2) * 0.08);
  for (const z of g.zombies) {
    if (z.dead) continue;
    if ((z.state === 'idle' || z.state === 'wander') && Math.hypot(z.x - x, z.y - y) < r) {
      z.state = 'investigate';
      z.tx = x + (rnd() - 0.5) * 30;
      z.ty = y + (rnd() - 0.5) * 30;
      z.t = 8;
    }
  }
}

export function addDecal(g: Game, x: number, y: number, r: number, color: string, a: number, kind = 0) {
  const d = { x, y, r, rot: rnd() * TAU, color, a, kind };
  if (g.decals.length > 260) g.decals[g.decalHead++ % 260] = d;
  else g.decals.push(d);
}

export function spawnPickup(g: Game, x: number, y: number, item: string, qty: number, delay = 0) {
  const a = rnd() * TAU,
    s = 40 + rnd() * 90;
  g.pickups.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, z: 4, vz: 150 + rnd() * 90, item, qty, age: 0, delay });
}

export function registerKill(g: Game, score: number, x: number, y: number) {
  g.combo = g.comboT > 0 ? g.combo + 1 : 1;
  g.comboT = 3.2;
  g.bestCombo = Math.max(g.bestCombo, g.combo);
  const mult = 1 + Math.min(4, Math.floor((g.combo - 1) / 3));
  const pts = score * mult;
  g.score += pts;
  g.fx.text(x, y - 16, `+${pts}${mult > 1 ? ' x' + mult : ''}`, mult > 1 ? '#ffd24a' : '#e8eef5', mult > 1 ? 14 : 12, 0.8);
}

// ---------------------------------------------------------------------------------------------------- zombies
export function spawnZombie(g: Game, type: ZType, x: number, y: number, idle = false, rise = false): Zombie {
  const def = ZOMBIES[type];
  const dd = DIFFS[g.attract ? 'normal' : g.diff];
  const dm = Math.max(0, -y / PX_PER_M);
  const sc = 1 + dm / 24000;
  const z: Zombie = {
    id: ++g.zid,
    type,
    x,
    y,
    vx: 0,
    vy: 0,
    a: rnd() * TAU,
    hp: def.hp * sc * dd.hp,
    maxHp: def.hp * sc * dd.hp,
    r: def.r,
    state: idle ? 'idle' : 'wander',
    t: rnd() * 3,
    tx: x,
    ty: y,
    cd: rnd() * 2,
    flash: 0,
    burn: 0,
    phase: rnd() * 6,
    spd: (0.85 + rnd() * 0.3) * dd.speed,
    dmgMul: sc * dd.dmg,
    stuck: 0,
    special: 0,
    dead: false,
    spawnT: rise ? 0.6 : 0,
    groan: 2 + rnd() * 6,
    kx: 0,
    ky: 0,
    ramCd: 0,
    senseT: rnd() * 0.3,
    los: true,
    losT: rnd() * 0.2,
  };
  g.zombies.push(z);
  return z;
}

export function updateZombies(g: Game, dt: number) {
  const f = g.focus();
  const P = g.p;
  const foot = g.mode === 'foot';
  const sight = g.sight();
  const world = g.world;
  const rvc = rvCircles(g);
  const rvSlow = g.mode === 'drive' && Math.abs(g.rv.speed) > 80;
  g.groanCd -= dt;
  const act: Zombie[] = [];
  for (let i = g.zombies.length - 1; i >= 0; i--) {
    const z = g.zombies[i];
    if (z.dead) {
      g.zombies.splice(i, 1);
      continue;
    }
    const dF = Math.hypot(z.x - f.x, z.y - f.y);
    if (dF > 1100) continue;
    act.push(z);
  }
  for (const z of act) {
    const def = ZOMBIES[z.type];
    z.flash = Math.max(0, z.flash - dt);
    z.ramCd = Math.max(0, z.ramCd - dt);
    z.cd -= dt;
    z.phase += dt * (3 + Math.hypot(z.vx, z.vy) * 0.07);
    if (z.spawnT > 0) {
      z.spawnT -= dt;
      continue;
    }
    if (z.burn > 0) {
      z.burn -= dt;
      damageZombie(g, z, 9 * dt, { src: 'fire', quiet: true });
      if (z.dead) continue;
      if (rnd() < dt * 14) g.fx.fire(z.x, z.y, 1, 4);
    }
    // target
    let tx: number, ty: number;
    if (foot) {
      tx = P.x;
      ty = P.y;
    } else {
      // nearest point on RV axis
      const fxv = Math.sin(g.rv.h),
        fyv = -Math.cos(g.rv.h);
      const k = clamp((z.x - g.rv.x) * fxv + (z.y - g.rv.y) * fyv, -36, 36);
      tx = g.rv.x + fxv * k;
      ty = g.rv.y + fyv * k;
    }
    const dx = tx - z.x,
      dy = ty - z.y;
    const d = Math.hypot(dx, dy);
    const toT = Math.atan2(dy, dx);
    let speed = def.speed * z.spd;
    let want = false; // wants to move toward target
    let tmx = tx,
      tmy = ty;

    // perception
    z.senseT -= dt;
    if ((z.state === 'idle' || z.state === 'wander' || z.state === 'investigate') && z.senseT <= 0 && g.mode !== 'interior') {
      z.senseT = 0.25 + rnd() * 0.15;
      const hear = foot ? (P.sprinting ? 110 : P.moving ? 50 : 20) * (1 - g.weather.cur.rain * 0.3) : g.mode === 'drive' ? 110 : 30;
      if ((d < sight && world.los(z.x, z.y, tx, ty)) || d < hear) {
        if (d < sight * 1.05) {
          alertZombie(g, z);
        }
      }
    }

    switch (z.state) {
      case 'idle':
        z.vx *= 0.8;
        z.vy *= 0.8;
        if (z.t > 0) z.t -= dt;
        else {
          z.t = 3 + rnd() * 6;
          z.a += (rnd() - 0.5) * 1.5;
          if (rnd() < 0.25) {
            z.state = 'wander';
            z.t = 2 + rnd() * 2;
            z.tx = z.x + (rnd() - 0.5) * 120;
            z.ty = z.y + (rnd() - 0.5) * 120;
          }
        }
        break;
      case 'wander':
        z.t -= dt;
        tmx = z.tx;
        tmy = z.ty;
        want = true;
        speed *= 0.4;
        if (z.t <= 0 || Math.hypot(z.tx - z.x, z.ty - z.y) < 12) {
          z.state = 'idle';
          z.t = 1 + rnd() * 4;
        }
        break;
      case 'investigate': {
        z.t -= dt;
        tmx = z.tx;
        tmy = z.ty;
        want = true;
        speed *= 0.75;
        if (z.t <= 0 || Math.hypot(z.tx - z.x, z.ty - z.y) < 24) {
          z.state = 'wander';
          z.t = 3;
          z.tx = z.x + (rnd() - 0.5) * 90;
          z.ty = z.y + (rnd() - 0.5) * 90;
        }
        break;
      }
      case 'flee': {
        z.t -= dt;
        tmx = z.tx;
        tmy = z.ty;
        want = true;
        speed *= 0.6;
        if (z.t <= 0 || Math.hypot(z.tx - z.x, z.ty - z.y) < 20) {
          z.state = 'idle';
          z.t = 3 + rnd() * 5;
        }
        break;
      }
      case 'chase': {
        want = true;
        z.t -= dt;
        if (g.mode === 'interior' && g.intT > 4) {
          // sealed inside: the dead lose the scent and drift away from the RV
          const a = Math.atan2(z.y - g.rv.y, z.x - g.rv.x) + (rnd() - 0.5) * 0.9;
          const dd = 360 + rnd() * 220;
          z.state = 'flee';
          z.t = 14;
          z.tx = g.rv.x + Math.cos(a) * dd;
          z.ty = g.rv.y + Math.sin(a) * dd;
          break;
        }
        if (d > sight * 1.7) {
          if (z.t <= 0) {
            z.state = 'wander';
            z.t = 3;
            z.tx = z.x;
            z.ty = z.y;
          }
        } else if (z.t < 0) z.t = 4;
        if (z.type === 'runner') speed *= 1 + Math.sin(z.phase * 0.7) * 0.18;
        if ((z.type === 'crawler' || z.type === 'runner') && z.cd <= 0 && d < 130 && d > 40 && z.special <= 0) {
          z.special = 0.28;
          z.cd = 1.8 + rnd();
        }
        if (z.special > 0) {
          z.special -= dt;
          speed *= 3;
        }
        const reach = def.reach + z.r + (foot ? P.r : 22) - 2;
        if (z.type === 'spitter') {
          if (d < 300 && d > 120 && z.cd <= 0 && world.los(z.x, z.y, tx, ty)) {
            z.state = 'windup';
            z.t = def.windup;
            z.a = toT;
          } else if (d < 130) {
            tmx = z.x - dx;
            tmy = z.y - dy;
            speed *= 0.9;
          } else if (d < 230) want = false;
        } else if (z.type === 'screamer') {
          if (d < 260) {
            tmx = z.x - dx;
            tmy = z.y - dy;
          } else if (d < 330) want = false;
          if (z.cd <= 0 && d < 620) {
            z.state = 'scream';
            z.t = 0.95;
            z.cd = 15;
            audio.scream();
          }
        } else if (d < reach && z.cd <= 0) {
          z.state = 'windup';
          z.t = def.windup;
          z.a = toT;
        }
        break;
      }
      case 'windup': {
        z.t -= dt;
        z.vx *= 0.75;
        z.vy *= 0.75;
        z.a += angDiff(z.a, toT) * Math.min(1, dt * 8);
        if (z.t <= 0) {
          strike(g, z, d, tx, ty);
          z.state = 'recover';
          z.t = def.cd * (0.8 + rnd() * 0.4);
        }
        break;
      }
      case 'recover':
        z.t -= dt;
        z.vx *= 0.85;
        z.vy *= 0.85;
        if (z.t <= 0) {
          z.state = 'chase';
          z.t = 4;
          z.cd = 0.2;
        }
        break;
      case 'stun':
        z.t -= dt;
        z.vx *= 0.8;
        z.vy *= 0.8;
        if (z.t <= 0) {
          z.state = 'chase';
          z.t = 4;
        }
        break;
      case 'scream': {
        z.t -= dt;
        z.vx *= 0.8;
        z.vy *= 0.8;
        if (rnd() < dt * 20) g.fx.ring(z.x, z.y, 90, 'rgba(255,255,255,0.5)', 0.5);
        if (z.t <= 0) {
          g.fx.ring(z.x, z.y, 400, 'rgba(255,120,120,0.7)', 0.7);
          g.shake(0.22);
          for (const o of g.zombies) {
            if (o.dead || o === z) continue;
            if (Math.hypot(o.x - z.x, o.y - z.y) < 700 && (o.state === 'idle' || o.state === 'wander' || o.state === 'investigate')) alertZombie(g, o, true);
          }
          for (let i = 0; i < 1; i++) {
            const a = rnd() * TAU;
            const sp = spawnZombie(g, rnd() < 0.5 ? 'walker' : 'runner', z.x + Math.cos(a) * 60, z.y + Math.sin(a) * 60, false, true);
            sp.state = 'chase';
            sp.t = 6;
          }
          g.toast('A Howler is calling the horde!', '#ff8a8a');
          z.state = 'chase';
          z.t = 4;
        }
        break;
      }
      default:
        break;
    }

    // smart pathing: when the straight line is blocked, follow the flow field around walls / through doors
    if (want && z.state === 'chase' && tmx === tx && tmy === ty) {
      z.losT -= dt;
      if (z.losT <= 0) {
        z.losT = 0.2 + rnd() * 0.15;
        z.los = d < 45 || walkClear(g, z.x, z.y, tx, ty, z.r * 0.8);
      }
      if (!z.los) {
        const wp = g.nav.next(z.x, z.y);
        if (wp) {
          tmx = wp.x;
          tmy = wp.y;
        }
      }
    }
    // movement
    if (want && z.state !== 'windup') {
      const ddx = tmx - z.x,
        ddy = tmy - z.y;
      const dd = Math.hypot(ddx, ddy) || 1;
      let ux = ddx / dd,
        uy = ddy / dd;
      if (z.stuck > 0.35) {
        const side = z.id % 2 ? 1 : -1;
        ux += -uy * side * 1.2;
        uy += ux * side * 0.0 + (ux - -uy * side * 1.2) * side * 0.0;
        const l = Math.hypot(ux, uy) || 1;
        ux /= l;
        uy /= l;
      }
      const ax = Math.min(1, dt * 6);
      z.vx += (ux * speed - z.vx) * ax;
      z.vy += (uy * speed - z.vy) * ax;
      const ta = Math.atan2(uy, ux);
      z.a += angDiff(z.a, ta) * Math.min(1, dt * 7);
    } else if (z.state === 'idle') {
      z.vx *= 0.8;
      z.vy *= 0.8;
    }
    z.kx *= Math.exp(-8 * dt);
    z.ky *= Math.exp(-8 * dt);
    const ox = z.x,
      oy = z.y;
    z.x += (z.vx + z.kx) * dt;
    z.y += (z.vy + z.ky) * dt;
    world.resolve(z, z.r * 0.85);
    if (!rvSlow || foot) {
      for (const c of rvc) {
        const cdx = z.x - c[0],
          cdy = z.y - c[1];
        const cd = Math.hypot(cdx, cdy);
        const m = c[2] + z.r * 0.8;
        if (cd < m && cd > 0.01) {
          z.x += (cdx / cd) * (m - cd);
          z.y += (cdy / cd) * (m - cd);
        }
      }
    }
    // stuck detection
    if (want) {
      const moved = Math.hypot(z.x - ox, z.y - oy) / Math.max(dt, 0.001);
      if (moved < speed * 0.25) z.stuck += dt;
      else z.stuck = Math.max(0, z.stuck - dt * 2);
    } else z.stuck = 0;
    // groans
    z.groan -= dt;
    if (z.groan <= 0) {
      z.groan = 4 + rnd() * 6;
      if (d < 420 && g.groanCd <= 0 && z.state !== 'idle') {
        g.groanCd = 0.9;
        audio.groan(z.type === 'brute');
      }
    }
  }
  // separation
  for (let i = 0; i < act.length; i++) {
    const a = act[i];
    if (a.dead) continue;
    for (let j = i + 1; j < act.length; j++) {
      const b = act[j];
      if (b.dead) continue;
      const dx = b.x - a.x,
        dy = b.y - a.y;
      if (Math.abs(dx) > 30 || Math.abs(dy) > 30) continue;
      const m = (a.r + b.r) * 0.85;
      const dd = Math.hypot(dx, dy);
      if (dd < m && dd > 0.01) {
        const push = ((m - dd) / dd) * 0.5;
        a.x -= dx * push;
        a.y -= dy * push;
        b.x += dx * push;
        b.y += dy * push;
      }
    }
  }
}

export function alertZombie(g: Game, z: Zombie, silent = false) {
  if (z.state === 'chase' || z.state === 'windup' || z.state === 'recover' || z.state === 'scream' || z.state === 'stun') return;
  z.state = 'chase';
  z.t = 5;
  z.spawnT = 0;
  if (!silent && g.groanCd <= 0) {
    g.groanCd = 0.6;
    audio.groan(z.type === 'brute');
  }
  if (!silent) {
    for (const o of g.zombies) {
      if (o === z || o.dead) continue;
      if ((o.state === 'idle' || o.state === 'wander') && Math.hypot(o.x - z.x, o.y - z.y) < 130) {
        o.state = 'chase';
        o.t = 5;
      }
    }
  }
}

function strike(g: Game, z: Zombie, d: number, tx: number, ty: number) {
  const def = ZOMBIES[z.type];
  if (z.type === 'spitter') {
    const ang = Math.atan2(ty - z.y, tx - z.x);
    const lead = g.mode === 'foot' ? 0.35 : 0;
    const px = tx + (g.mode === 'foot' ? g.p.vx * lead : 0),
      py = ty + (g.mode === 'foot' ? g.p.vy * lead : 0);
    const a2 = Math.atan2(py - z.y, px - z.x);
    const dd = Math.hypot(px - z.x, py - z.y);
    g.bullets.push({ x: z.x + Math.cos(ang) * 12, y: z.y + Math.sin(ang) * 12, vx: Math.cos(a2) * 270, vy: Math.sin(a2) * 270, dmg: 11 * z.dmgMul, life: Math.min(1.6, dd / 270), pierce: 0, knock: 0, kind: 'acid', hostile: true, hit: [], r: 5 });
    g.fx.smoke(z.x + Math.cos(ang) * 12, z.y + Math.sin(ang) * 12, 3, 4, 'rgba(150,220,80,', 0.5);
    audio.tone(300, 0.2, 'sawtooth', 0.07, 200);
    z.cd = def.cd;
    return;
  }
  const reachD = def.reach + z.r + (g.mode === 'foot' ? g.p.r : 26) + 12;
  if (d < reachD) {
    if (g.mode === 'foot') {
      if (hurtPlayer(g, def.dmg * z.dmgMul * 0.85, z.x, z.y)) {
        g.fx.spark(g.p.x, g.p.y, Math.atan2(g.p.y - z.y, g.p.x - z.x), 4, '#ff5a5a', 1.2, 0.6);
      }
    } else {
      hurtRv(g, def.dmg * z.dmgMul * 0.25, tx, ty);
    }
  }
}

export function damageZombie(g: Game, z: Zombie, dmg: number, o: { src: string; ang?: number; knock?: number; fromAng?: number; quiet?: boolean }) {
  if (z.dead) return;
  const def = ZOMBIES[z.type];
  if (z.type === 'riot' && o.fromAng !== undefined && (o.src === 'bullet' || o.src === 'melee' || o.src === 'turret') && Math.abs(angDiff(z.a, o.fromAng)) < 1.0) {
    dmg *= 0.15;
    g.fx.spark(z.x + Math.cos(z.a) * z.r, z.y + Math.sin(z.a) * z.r, z.a, 4, '#cfe6ff', 1.6);
    if (g.hitCd <= 0) {
      audio.tone(1800, 0.06, 'square', 0.08);
      g.hitCd = 0.06;
      g.fx.text(z.x, z.y - z.r - 8, 'BLOCKED', '#9fb4cc', 10, 0.5);
    }
  }
  z.hp -= dmg;
  z.flash = 0.09;
  if (z.state === 'idle' || z.state === 'wander' || z.state === 'investigate') {
    z.state = 'chase';
    z.t = 5;
    alertZombie(g, z, true);
  }
  const kn = (o.knock || 0) * def.knock;
  if (kn > 0 && o.ang !== undefined) {
    z.kx += Math.cos(o.ang) * kn;
    z.ky += Math.sin(o.ang) * kn;
  }
  if (dmg > z.maxHp * 0.22 && def.knock > 0.3 && z.state !== 'stun' && z.state !== 'scream' && o.src !== 'fire') {
    z.state = 'stun';
    z.t = 0.25;
  }
  if (o.src !== 'fire') {
    const bc = z.type === 'bloater' ? '#a0b84a' : z.type === 'spitter' ? '#8fcf4a' : '#8e1018';
    g.fx.blood(z.x, z.y, o.ang !== undefined ? o.ang : rnd() * TAU, Math.min(9, 2 + Math.floor(dmg / 8)), 1, bc);
  }
  if (!o.quiet && dmg >= 3 && o.src !== 'fire') {
    g.fx.text(z.x + (rnd() - 0.5) * 10, z.y - z.r - 6, `${Math.round(dmg)}`, o.src === 'blast' ? '#ffb060' : o.src === 'ram' ? '#ffd24a' : '#fff', dmg > 40 ? 15 : 11, 0.6);
  }
  if (g.hitCd <= 0 && o.src !== 'fire' && o.src !== 'turret') {
    g.hitCd = 0.04;
    audio.hit();
  }
  if (z.hp <= 0) killZombie(g, z, o);
}

export function killZombie(g: Game, z: Zombie, o: { src: string; ang?: number }) {
  if (z.dead) return;
  z.dead = true;
  const def = ZOMBIES[z.type];
  g.kills++;
  g.stats.kills = (g.stats.kills || 0) + 1;
  g.stats['k_' + z.type] = (g.stats['k_' + z.type] || 0) + 1;
  registerKill(g, def.score, z.x, z.y);
  const gc = z.type === 'bloater' ? '#6d7d2a' : '#6b0f15';
  g.fx.gore(z.x, z.y, 5 + Math.floor(z.r / 2), gc);
  g.fx.blood(z.x, z.y, o.ang !== undefined ? o.ang : rnd() * TAU, 10, 1.2);
  addDecal(g, z.x, z.y, z.r * (0.9 + rnd() * 0.6), z.type === 'bloater' ? 'rgba(100,120,30,0.5)' : 'rgba(80,8,12,0.55)', 1, 0);
  for (let i = 0; i < 2; i++) addDecal(g, z.x + (rnd() - 0.5) * 24, z.y + (rnd() - 0.5) * 24, 3 + rnd() * 5, 'rgba(80,8,12,0.5)', 1, 0);
  audio.splat();
  g.shake(0.1 + def.r / 120);
  if (o.src === 'melee') g.freeze = Math.max(g.freeze, 0.04);
  if (z.type === 'brute' || z.type === 'riot') g.freeze = Math.max(g.freeze, 0.06);
  if (z.type === 'bloater') {
    explode(g, z.x, z.y, 85, 26, { toxic: true });
    addFire(g, z.x, z.y, 70, 5, 9, 'gas');
  }
  // loot
  const chance = ({ walker: 0.08, crawler: 0.08, runner: 0.1, spitter: 0.22, bloater: 0.25, screamer: 0.3, brute: 0.65, riot: 0.4 } as Record<string, number>)[z.type];
  if (rnd() < chance) {
    const w = g.weapon();
    const rows: [string, number, number, number][] = [
      ['ammo_light', 28, 4, 9],
      ['bandage', 14, 1, 1],
      ['canned', 9, 1, 1],
      ['scrap', 22, 1, 2],
      ['ammo_shell', 8, 2, 4],
      ['ammo_heavy', 6, 2, 3],
      ['spray_can', 5, 1, 1],
      ['molotov', 3, 1, 1],
      ['energy', 3, 1, 1],
    ];
    if (w.ammo && rnd() < 0.4) rows.push([w.ammo, 40, w.ammo === 'propane' ? 1 : w.ammo === 'ammo_light' ? 8 : 3, w.ammo === 'propane' ? 1 : w.ammo === 'ammo_light' ? 12 : 5]);
    const row = wpick(rnd, rows, (r) => r[1]);
    spawnPickup(g, z.x, z.y, row[0], row[2] + Math.floor(rnd() * (row[3] - row[2] + 1)), 0.25);
  }
}

// ---------------------------------------------------------------------------------------------------- player / rv damage
export function hurtPlayer(g: Game, dmg: number, sx: number, sy: number): boolean {
  const p = g.p;
  if (p.dodgeT > 0 || p.hurtT > 0 || g.state !== 'playing' || g.mode !== 'foot') return false;
  p.hp -= dmg;
  p.lastHurt = g.time;
  p.hurtT = 0.5;
  p.hurtFlash = 0.14;
  g.shake(0.5);
  g.hudDmg = 1;
  g.glitch = 0.7;
  g.freeze = Math.max(g.freeze, 0.05);
  const ang = Math.atan2(p.y - sy, p.x - sx);
  p.vx += Math.cos(ang) * 230;
  p.vy += Math.sin(ang) * 230;
  g.fx.blood(p.x, p.y, ang, 9, 1.1);
  audio.hurt();
  g.comboT = 0;
  g.combo = 0;
  g.stats.damage = (g.stats.damage || 0) + dmg;
  if (p.hp <= 0) g.die('Torn apart by the dead');
  return true;
}
export function burnPlayer(g: Game, dps: number, dt: number) {
  const p = g.p;
  if (g.mode !== 'foot' || g.state !== 'playing' || p.dodgeT > 0) return;
  p.hp -= dps * dt;
  p.hurtFlash = Math.max(p.hurtFlash, 0.05);
  g.hudDmg = Math.max(g.hudDmg, 0.35);
  if (p.hp <= 0) g.die('Burned alive');
}
export function hurtRv(g: Game, dmg: number, x?: number, y?: number) {
  const rv = g.rv;
  if (g.state !== 'playing' && !g.attract) return;
  dmg *= g.armorMul();
  const inside = g.mode === 'interior' && !g.attract;
  if (inside) {
    // being inside is safe-ish: siege damage is capped (leaky bucket) and can never wreck the RV while you're home
    dmg *= 0.5;
    if (g.siege + dmg > 4) dmg = 0;
    else g.siege += dmg;
    if (g.siegeWarnT <= 0) {
      g.siegeWarnT = 12;
      g.toast('🔒 Doors locked — they cannot get in, and will lose interest soon', '#ffd9a0', 3.2);
    }
  }
  rv.hp -= dmg;
  if (inside) rv.hp = Math.max(rv.hp, rv.maxHp * 0.12);
  rv.hitFlash = 0.12;
  if (x !== undefined && y !== undefined) g.fx.spark(x, y, Math.atan2(y - rv.y, x - rv.x), 3, '#ffd58a', 1.2, 0.6);
  if (g.mode === 'interior') {
    g.int.thump = 0.18;
    g.shake(0.05);
    if (g.hitCd <= 0) {
      audio.thud();
      g.hitCd = 0.25;
    }
  } else if (dmg > 4) g.shake(0.25);
  if (rv.hp <= 0 && !g.attract) g.die('The RV was torn apart');
  if (rv.hp <= 0 && g.attract) rv.hp = rv.maxHp;
}

// ---------------------------------------------------------------------------------------------------- explosions & fire
export function addFire(g: Game, x: number, y: number, r: number, life: number, dps: number, kind: 'fire' | 'acid' | 'gas') {
  g.fires.push({ x, y, r, life, max: life, dps, kind });
}

export function explode(g: Game, x: number, y: number, r: number, dmg: number, o: { toxic?: boolean; fire?: boolean } = {}) {
  const fx = g.fx;
  const col = o.toxic ? 'rgba(170,230,90,0.8)' : 'rgba(255,220,150,0.9)';
  fx.ring(x, y, r * 1.2, col, 0.35);
  fx.flash(x, y, r * 3.4, 0.3, o.toxic ? '#b6ff6a' : '#ffb060');
  for (let i = 0; i < 26; i++) {
    const a = rnd() * TAU,
      s = 80 + rnd() * r * 3.2;
    const life = 0.3 + rnd() * 0.5;
    fx.add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life, size: 5 + rnd() * 9, color: o.toxic ? (rnd() < 0.5 ? '#b6e04a' : '#6f9a2a') : rnd() < 0.4 ? '#ffe08a' : rnd() < 0.5 ? '#ff9a2a' : '#e8561a', kind: 1, drag: 3.2, grow: -8 });
  }
  fx.smoke(x, y, 14, 14, o.toxic ? 'rgba(100,130,50,' : 'rgba(70,70,72,', 1.6);
  fx.spark(x, y, 0, 22, '#ffd58a', TAU, 1.6);
  fx.gore(x, y, 8, '#2a2622');
  addDecal(g, x, y, r * 0.7, o.toxic ? 'rgba(60,80,20,0.4)' : 'rgba(12,10,10,0.6)', 1, 1);
  const f = g.focus();
  const dF = Math.hypot(f.x - x, f.y - y);
  g.shake(clamp(1 - dF / 1000, 0.1, 1) * (0.5 + r / 220));
  g.freeze = Math.max(g.freeze, 0.07);
  g.glitch = Math.max(g.glitch, 0.4);
  audio.explode(r > 80);
  noise(g, x, y, 750);
  for (const z of g.zombies) {
    if (z.dead) continue;
    const d = Math.hypot(z.x - x, z.y - y);
    if (d < r + z.r) {
      const ff = 1 - 0.65 * (d / (r + z.r));
      damageZombie(g, z, dmg * ff, { src: 'blast', ang: Math.atan2(z.y - y, z.x - x), knock: 560 * ff });
      if (!o.toxic && !z.dead) z.burn = 2.5;
    }
  }
  if (g.mode === 'foot') {
    const d = Math.hypot(g.p.x - x, g.p.y - y);
    if (d < r + g.p.r) {
      const ff = 1 - 0.6 * (d / (r + g.p.r));
      hurtPlayer(g, dmg * 0.4 * ff, x, y);
    }
  }
  const rd = Math.hypot(g.rv.x - x, g.rv.y - y);
  if (rd < r + 45 && !o.toxic) hurtRv(g, dmg * 0.1 * (1 - rd / (r + 45)));
  // chain barrels
  const near = g.world.near(x, y, r);
  const seen = new Set<Prop>();
  for (const c of near) {
    if (c.kind === 'barrel' && c.on && c.ref && !seen.has(c.ref)) {
      seen.add(c.ref);
      const pr = c.ref as Prop;
      if (Math.hypot(pr.x - x, pr.y - y) < r + 10) g.pending.push({ t: 0.08 + rnd() * 0.14, fn: () => damageBarrel(g, pr, 999) });
    }
  }
  // blockades
  for (const ch of g.world.chunksIn(y - r - 80, y + r + 80)) {
    const bl = ch.blockade;
    if (bl && bl.kind === 'wreck' && !bl.cleared) {
      const c = bl.cols[0];
      const cx = clamp(x, c.x, c.x + c.w),
        cy = clamp(y, c.y, c.y + c.h);
      const d = Math.hypot(cx - x, cy - y);
      if (d < r) damageBlockade(g, bl, dmg * (1 - 0.5 * (d / r)));
    }
  }
  for (const c of g.world.containersNear(x, y, r + 20)) c.shake = 0.3;
}

export function damageBarrel(g: Game, p: Prop, dmg: number) {
  if (p.dead) return;
  p.hp = (p.hp ?? 20) - dmg;
  g.fx.spark(p.x, p.y, rnd() * TAU, 3, '#ffd58a');
  if ((p.hp ?? 0) <= 0) {
    p.dead = true;
    if (p.col) p.col.on = false;
    if (p.v === 1) {
      explode(g, p.x, p.y, 108, 135, { fire: true });
      addFire(g, p.x, p.y, 40, 3, 14, 'fire');
      g.addScore(30);
    } else {
      g.fx.gore(p.x, p.y, 6, '#444');
      audio.thud();
    }
  }
}

export function damageBlockade(g: Game, bl: Blockade, dmg: number) {
  if (bl.kind !== 'wreck' || bl.cleared) return;
  bl.hp -= dmg;
  bl.hitT = 0.15;
  if (bl.hp <= 0) clearBlockade(g, bl);
}
export function clearBlockade(g: Game, bl: Blockade) {
  bl.cleared = true;
  bl.hp = 0;
  for (const c of bl.cols) c.on = false;
  g.cleared.add(bl.idx);
  const c = bl.cols[0];
  const cx = c.x + c.w / 2,
    cy = c.y + c.h / 2;
  for (let i = 0; i < 4; i++) g.fx.ring(cx + (rnd() - 0.5) * 140, cy + (rnd() - 0.5) * 30, 90, 'rgba(255,200,120,0.8)', 0.5);
  g.fx.smoke(cx, cy, 24, 22, 'rgba(60,60,62,', 2);
  g.fx.gore(cx, cy, 20, '#3a3a3e');
  g.fx.flash(cx, cy, 380, 0.5, '#ffb060');
  g.shake(0.9);
  g.freeze = 0.12;
  audio.explode(true);
  g.addScore(250);
  g.toast('ROAD CLEARED! The way north is open.', '#7bffb0');
  g.autosaveSoon();
}
export function openGate(g: Game, bl: Blockade) {
  if (bl.opening || bl.cleared) return;
  bl.opening = true;
  audio.door();
  g.cleared.add(bl.idx);
  g.addScore(150);
  g.toast('Checkpoint gate unlocked!', '#7bffb0');
  g.autosaveSoon();
}
export function updateBlockades(g: Game, dt: number) {
  for (const ch of g.world.chunks.values()) {
    const bl = ch.blockade;
    if (!bl) continue;
    bl.hitT = Math.max(0, bl.hitT - dt);
    if (bl.kind === 'gate' && bl.opening && bl.open < 1) {
      bl.open = Math.min(1, bl.open + dt * 0.5);
      if (bl.open > 0.55) for (const c of bl.cols) c.on = false;
      if (bl.open >= 1) {
        bl.cleared = true;
        bl.opening = false;
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------------- bullets
export function updateBullets(g: Game, dt: number) {
  const w = g.world;
  const P = g.p;
  for (let i = g.bullets.length - 1; i >= 0; i--) {
    const b = g.bullets[i];
    b.life -= dt;
    if (b.life <= 0) {
      if (b.kind === 'acid') addFire(g, b.x, b.y, 32, 4, 10, 'acid');
      g.bullets.splice(i, 1);
      continue;
    }
    const sp = Math.hypot(b.vx, b.vy);
    const steps = Math.max(1, Math.ceil((sp * dt) / 9));
    const sx = (b.vx * dt) / steps,
      sy = (b.vy * dt) / steps;
    let dead = false;
    for (let s = 0; s < steps && !dead; s++) {
      b.x += sx;
      b.y += sy;
      const c = w.blockAt(b.x, b.y);
      if (c) {
        if (c.kind === 'barrel' && c.ref) damageBarrel(g, c.ref, b.kind === 'flame' ? 6 : b.dmg);
        else if (c.kind === 'wreck' && c.ref) damageBlockade(g, c.ref, b.dmg * (b.kind === 'flame' ? 0.4 : 0.15));
        if (b.kind !== 'flame' && b.kind !== 'acid') g.fx.spark(b.x, b.y, Math.atan2(-b.vy, -b.vx), 4, '#ffe2a0', 1.2, 0.7);
        if (b.kind === 'acid') addFire(g, b.x, b.y, 32, 4, 10, 'acid');
        dead = true;
        break;
      }
      if (b.hostile) {
        if (g.mode === 'foot' && Math.hypot(P.x - b.x, P.y - b.y) < P.r + b.r) {
          if (hurtPlayer(g, b.dmg, b.x - b.vx, b.y - b.vy)) addFire(g, b.x, b.y, 30, 3.5, 9, 'acid');
          dead = true;
        }
      } else {
        for (const z of g.zombies) {
          if (z.dead || z.spawnT > 0) continue;
          if (b.hit.indexOf(z.id) >= 0) continue;
          const dx = z.x - b.x,
            dy = z.y - b.y;
          const rr = z.r + b.r;
          if (dx * dx + dy * dy < rr * rr) {
            b.hit.push(z.id);
            const ang = Math.atan2(b.vy, b.vx);
            if (b.kind === 'flame') {
              z.burn = 3;
              damageZombie(g, z, b.dmg, { src: 'fire', quiet: true, ang });
            } else damageZombie(g, z, b.dmg, { src: b.kind === 'turret' ? 'turret' : 'bullet', ang, knock: b.knock, fromAng: Math.atan2(-b.vy, -b.vx) });
            if (b.kind !== 'flame') {
              if (b.pierce-- <= 0) {
                dead = true;
                break;
              }
            }
          }
        }
      }
    }
    if (b.kind === 'flame' && rnd() < 0.7) g.fx.fire(b.x, b.y, 1, 5);
    if (b.kind === 'acid' && rnd() < 0.5) g.fx.add({ x: b.x, y: b.y, life: 0.3, max: 0.3, size: 3, color: '#a6e24a', kind: 1, drag: 3 });
    if (dead) g.bullets.splice(i, 1);
  }
}

// ---------------------------------------------------------------------------------------------------- thrown
export function updateThrown(g: Game, dt: number) {
  for (let i = g.thrown.length - 1; i >= 0; i--) {
    const t = g.thrown[i];
    if (!t.landed) {
      t.t += dt;
      const u = Math.min(1, t.t / t.dur);
      const nx = lerp(t.sx, t.tx, u),
        ny = lerp(t.sy, t.ty, u);
      if (g.world.blockAt(nx, ny)) {
        t.tx = t.x;
        t.ty = t.y;
        t.t = t.dur;
      } else {
        t.x = nx;
        t.y = ny;
      }
      t.rot += dt * 14;
      if (u >= 1) {
        if (t.kind === 'molotov') {
          addFire(g, t.x, t.y, 78, 6.5, 28, 'fire');
          g.fx.flash(t.x, t.y, 200, 0.4, '#ff9a3c');
          for (let k = 0; k < 14; k++) g.fx.fire(t.x + (rnd() - 0.5) * 50, t.y + (rnd() - 0.5) * 50, 1, 8);
          g.fx.spark(t.x, t.y, 0, 10, '#bfe6ff', TAU, 0.7);
          audio.tone(900, 0.2, 'triangle', 0.1, -500);
          audio.noise(0.4, 0.2, 1200, 'lowpass', -600);
          g.shake(0.25);
          g.thrown.splice(i, 1);
          continue;
        }
        t.landed = true;
        t.fuse = t.kind === 'grenade' ? 1.05 : 0.85;
        audio.tone(500, 0.05, 'square', 0.08);
        g.fx.dust(t.x, t.y, 3);
      }
    } else {
      t.fuse -= dt;
      if (t.kind === 'spray_can' && rnd() < dt * 40) g.fx.smoke(t.x, t.y, 1, 4, 'rgba(230,230,235,', 0.5);
      if (t.fuse <= 0) {
        if (t.kind === 'grenade') explode(g, t.x, t.y, 118, 155);
        else {
          explode(g, t.x, t.y, 84, 66, { fire: true });
          addFire(g, t.x, t.y, 42, 2.5, 14, 'fire');
        }
        g.thrown.splice(i, 1);
      }
    }
  }
}

export function updateFires(g: Game, dt: number) {
  const P = g.p;
  for (let i = g.fires.length - 1; i >= 0; i--) {
    const f = g.fires[i];
    f.life -= dt;
    if (f.life <= 0) {
      g.fires.splice(i, 1);
      continue;
    }
    const a = Math.min(1, f.life / (f.max * 0.4));
    if (f.kind === 'fire') {
      g.addNoise(dt * 0.05 * Math.min(1.6, f.r / 60));
      if (rnd() < dt * f.r * 0.5 * a) {
        const ang = rnd() * TAU,
          rr = Math.sqrt(rnd()) * f.r;
        g.fx.fire(f.x + Math.cos(ang) * rr, f.y + Math.sin(ang) * rr, 1, 6);
      }
      if (rnd() < dt * 3) g.fx.smoke(f.x + (rnd() - 0.5) * f.r, f.y + (rnd() - 0.5) * f.r, 1, 7, 'rgba(50,50,52,', 1);
      for (const z of g.zombies) {
        if (z.dead) continue;
        if (Math.hypot(z.x - f.x, z.y - f.y) < f.r + z.r) {
          z.burn = Math.max(z.burn, 2);
          damageZombie(g, z, f.dps * dt, { src: 'fire', quiet: true });
        }
      }
      for (const ch of g.world.chunksIn(f.y - f.r - 60, f.y + f.r + 60)) {
        const bl = ch.blockade;
        if (bl && bl.kind === 'wreck' && !bl.cleared) {
          const c = bl.cols[0];
          const d = Math.hypot(clamp(f.x, c.x, c.x + c.w) - f.x, clamp(f.y, c.y, c.y + c.h) - f.y);
          if (d < f.r) damageBlockade(g, bl, 14 * dt);
        }
      }
    } else if (f.kind === 'acid') {
      if (rnd() < dt * 8) g.fx.add({ x: f.x + (rnd() - 0.5) * f.r * 1.4, y: f.y + (rnd() - 0.5) * f.r * 1.4, life: 0.5, max: 0.5, size: 2.5, color: '#9be04a', kind: 1, drag: 1, vy: -20 });
    } else {
      if (rnd() < dt * 6) g.fx.smoke(f.x + (rnd() - 0.5) * f.r, f.y + (rnd() - 0.5) * f.r, 1, 14, 'rgba(150,190,70,', 1.2);
    }
    if (g.mode === 'foot' && f.kind !== 'gas' ? Math.hypot(P.x - f.x, P.y - f.y) < f.r + P.r * 0.5 : g.mode === 'foot' && Math.hypot(P.x - f.x, P.y - f.y) < f.r) {
      burnPlayer(g, f.dps * (f.kind === 'fire' ? 0.7 : 1), dt);
    }
  }
}

// ---------------------------------------------------------------------------------------------------- player attacks
export function startReload(g: Game) {
  const p = g.p;
  const w = g.weapon();
  if (w.kind === 'melee' || p.reload > 0) return;
  const mag = g.mags[w.id] || 0;
  if (mag >= w.mag || (g.inv[w.ammo] || 0) <= 0) return;
  p.reload = w.reload;
  p.reloadMax = w.reload;
  audio.reload();
}
function finishReload(g: Game) {
  const w = g.weapon();
  const mag = g.mags[w.id] || 0;
  const need = w.mag - mag;
  const take = Math.min(g.inv[w.ammo] || 0, Math.ceil(need / w.per));
  g.inv[w.ammo] = (g.inv[w.ammo] || 0) - take;
  g.mags[w.id] = Math.min(w.mag, mag + take * w.per);
  audio.tone(500, 0.05, 'square', 0.08);
  g.bump();
}

export function playerAttack(g: Game, dt: number) {
  const p = g.p;
  const w = g.weapon();
  p.fireCd -= dt;
  p.recoil = Math.max(0, p.recoil - dt * 40);
  p.throwCd -= dt;
  if (p.swing > 0) {
    p.swing -= dt;
    if (!p.swingHit && p.swing < p.swingDur * 0.6) {
      p.swingHit = true;
      meleeHit(g);
    }
  }
  if (p.reload > 0) {
    p.reload -= dt;
    if (p.reload <= 0) finishReload(g);
  }
  if (p.dodgeT > 0) return;
  const held = g.fireHeld();
  if (!held) p.latch = false;
  if (g.input.consume('reload')) startReload(g);
  if (!held || p.fireCd > 0) return;
  if (w.kind === 'melee') {
    p.fireCd = 1 / w.rate;
    p.swing = p.swingDur = 0.2;
    p.swingHit = false;
    p.vx += Math.cos(p.aim) * 95;
    p.vy += Math.sin(p.aim) * 95;
    audio.swing();
    return;
  }
  if (p.reload > 0) return;
  if (!w.auto && p.latch && !g.input.isTouch) return;
  const mag = g.mags[w.id] || 0;
  if (mag <= 0) {
    if ((g.inv[w.ammo] || 0) > 0) startReload(g);
    else if (!p.latch) {
      audio.empty();
      g.fx.text(p.x, p.y - 22, 'NO AMMO', '#ff8a6a', 11, 0.7);
      p.fireCd = 0.3;
    }
    p.latch = true;
    return;
  }
  p.latch = true;
  fireGun(g, w);
}

function fireGun(g: Game, w: ReturnType<Game['weapon']>) {
  const p = g.p;
  p.fireCd = 1 / w.rate;
  g.mags[w.id] = (g.mags[w.id] || 0) - 1;
  const mx = p.x + Math.cos(p.aim) * 22,
    my = p.y + Math.sin(p.aim) * 22;
  const sp = w.spread * (p.moving ? 1.35 : 1);
  for (let i = 0; i < w.pellets; i++) {
    const a = p.aim + (rnd() - 0.5) * sp * (w.pellets > 1 ? 1.0 : 1);
    const speed = w.speed * (w.pellets > 1 ? 0.85 + rnd() * 0.3 : 1);
    g.bullets.push({ x: mx, y: my, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, dmg: w.dmg, life: w.range / speed, pierce: w.pierce, knock: w.knock, kind: w.kind === 'flame' ? 'flame' : 'bullet', hostile: false, hit: [], r: w.kind === 'flame' ? 9 : 2.5 });
  }
  p.recoil = w.kind === 'flame' ? 1 : 3 + w.shake * 8;
  if (w.kind === 'flame') {
    g.fx.flash(mx, my, 110, 0.08, '#ff9a3c');
    g.addNoise(0.012);
    if ((g.shotN++ & 3) === 0) audio.shot('flame');
    g.shake(0.04);
  } else {
    g.fx.flash(mx, my, 120, 0.06, '#ffe0a0');
    g.fx.spark(mx, my, p.aim, 4, '#ffe9b0', 0.5, 0.8);
    g.fx.add({ x: mx, y: my, life: 0.05, max: 0.05, size: 9, color: '#fff3c0', kind: 1, drag: 0 });
    g.fx.casing(p.x, p.y, p.aim);
    g.fx.smoke(mx, my, 1, 4, 'rgba(180,180,185,', 0.5);
    audio.shot(w.id);
    g.shake(w.shake * 0.5);
    g.kick(-Math.cos(p.aim) * w.shake * 14, -Math.sin(p.aim) * w.shake * 14);
    noise(g, p.x, p.y, w.noise);
    g.stats.shots = (g.stats.shots || 0) + 1;
  }
  if (g.mags[w.id] <= 0 && (g.inv[w.ammo] || 0) > 0) startReload(g);
}

function meleeHit(g: Game) {
  const p = g.p;
  const w = g.weapon();
  let hits = 0;
  const ax = p.x,
    ay = p.y;
  g.fx.slash(ax, ay, p.aim, w.arc, w.range + 10, w.id === 'axe' ? 'rgba(255,225,190,0.9)' : 'rgba(235,245,255,0.8)');
  for (const z of g.zombies) {
    if (z.dead || z.spawnT > 0) continue;
    const dx = z.x - ax,
      dy = z.y - ay;
    const d = Math.hypot(dx, dy);
    if (d > w.range + z.r + 6) continue;
    const ang = Math.atan2(dy, dx);
    const widen = Math.atan2(z.r, Math.max(d, 1));
    if (Math.abs(angDiff(p.aim, ang)) > w.arc / 2 + widen) continue;
    hits++;
    damageZombie(g, z, w.dmg, { src: 'melee', ang: p.aim, knock: w.knock, fromAng: Math.atan2(ay - z.y, ax - z.x) });
  }
  const near = g.world.near(ax + Math.cos(p.aim) * w.range * 0.6, ay + Math.sin(p.aim) * w.range * 0.6, w.range * 0.6);
  for (const c of near) {
    if (c.kind === 'barrel' && c.ref && c.on) {
      damageBarrel(g, c.ref, w.dmg * 0.6);
      hits++;
    } else if (c.kind === 'wreck' && c.ref && c.on) {
      damageBlockade(g, c.ref, w.dmg * 0.1);
      g.fx.spark(ax + Math.cos(p.aim) * w.range, ay + Math.sin(p.aim) * w.range, p.aim + Math.PI, 5);
      hits++;
    }
  }
  if (hits) {
    g.freeze = Math.max(g.freeze, 0.045);
    g.shake(w.shake + Math.min(hits, 3) * 0.06);
    g.kick(Math.cos(p.aim) * 5, Math.sin(p.aim) * 5);
  }
}

export function throwItem(g: Game) {
  const p = g.p;
  const k = g.throwSel;
  if (p.throwCd > 0 || (g.inv[k] || 0) <= 0 || p.dodgeT > 0) {
    if ((g.inv[k] || 0) <= 0) g.toast('Nothing to throw — cycle with T', '#ffb27a');
    return;
  }
  g.inv[k]--;
  p.throwCd = 0.45;
  let dist = Math.hypot(g.aimX - p.x, g.aimY - p.y);
  if (g.input.isTouch) dist = 70 + Math.hypot(g.input.stickR.x, g.input.stickR.y) * 260;
  dist = clamp(dist, 80, 380);
  const tx = p.x + Math.cos(p.aim) * dist,
    ty = p.y + Math.sin(p.aim) * dist;
  g.thrown.push({ kind: k as any, x: p.x, y: p.y, sx: p.x, sy: p.y, tx, ty, t: 0, dur: Math.max(0.25, dist / 420), fuse: 0, landed: false, rot: 0 });
  audio.swing();
  p.swing = p.swingDur = 0.2;
  p.swingHit = true;
  g.bump();
  if (g.inv[k] <= 0) g.cycleThrow(true);
}

export function tagWall(g: Game) {
  const p = g.p;
  if (g.paintCharges <= 0) {
    if ((g.inv.spray_can || 0) <= 0) {
      g.toast('You need a Spray Can to tag walls 🎨', '#ffb27a');
      return;
    }
    g.inv.spray_can--;
    g.paintCharges = 3;
    g.toast('Fresh can loaded — 3 tags', '#9be8ff');
  }
  g.paintCharges--;
  const x = p.x + Math.cos(p.aim) * 34,
    y = p.y + Math.sin(p.aim) * 34;
  const colors = ['#ff4fa0', '#4fd8ff', '#9bff4f', '#ffd24f', '#ff7a3a', '#c07bff'];
  const color = colors[g.paintIdx++ % colors.length];
  const far = g.tags.every((t) => Math.hypot(t.x - x, t.y - y) > 140);
  g.tags.push({ x, y, rot: p.aim + Math.PI / 2 + (rnd() - 0.5) * 0.5, design: Math.floor(rnd() * 6), color, t: 0 });
  if (g.tags.length > 80) g.tags.shift();
  for (let i = 0; i < 18; i++) {
    const a = p.aim + (rnd() - 0.5) * 0.6,
      s = 60 + rnd() * 100;
    g.fx.add({ x: p.x + Math.cos(p.aim) * 14, y: p.y + Math.sin(p.aim) * 14, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.35, max: 0.35, size: 3, color, kind: 1, drag: 4, grow: 6 });
  }
  audio.spray();
  noise(g, p.x, p.y, 140);
  p.swing = p.swingDur = 0.2;
  p.swingHit = true;
  if (far) {
    g.addScore(25);
    g.stats.tags = (g.stats.tags || 0) + 1;
    g.fx.text(x, y - 20, 'TAG! +25 STYLE', color, 13, 1.1);
  } else g.fx.text(x, y - 20, '+5', color, 11, 0.7);
  g.bump();
}

// ---------------------------------------------------------------------------------------------------- turret
export function updateTurret(g: Game, dt: number) {
  const lvl = g.upgrades.turret || 0;
  const rv = g.rv;
  rv.turretKick = Math.max(0, rv.turretKick - dt * 30);
  if (!lvl) return;
  rv.turretCd -= dt;
  let best: Zombie | null = null,
    bd = 380;
  for (const z of g.zombies) {
    if (z.dead || z.spawnT > 0) continue;
    const d = Math.hypot(z.x - rv.x, z.y - rv.y);
    if (d < bd) {
      bd = d;
      best = z;
    }
  }
  if (best) {
    const ta = Math.atan2(best.y - rv.y, best.x - rv.x);
    rv.turretAim += angDiff(rv.turretAim, ta) * Math.min(1, dt * 10);
    if (rv.turretCd <= 0 && Math.abs(angDiff(rv.turretAim, ta)) < 0.25 && (g.inv.ammo_light || 0) > 0 && best.state !== 'idle') {
      rv.turretCd = 1 / (lvl >= 2 ? 9 : 5);
      const a = rv.turretAim + (rnd() - 0.5) * 0.08;
      const mx = rv.x + Math.cos(a) * 18,
        my = rv.y + Math.sin(a) * 18;
      g.bullets.push({ x: mx, y: my, vx: Math.cos(a) * 1300, vy: Math.sin(a) * 1300, dmg: lvl >= 2 ? 14 : 10, life: 0.45, pierce: 0, knock: 60, kind: 'turret', hostile: false, hit: [], r: 2.5 });
      rv.turretKick = 3;
      g.turretAcc += 1;
      if (g.turretAcc >= 8) {
        g.turretAcc = 0;
        g.inv.ammo_light--;
      }
      g.fx.flash(mx, my, 70, 0.05, '#ffe0a0');
      g.fx.spark(mx, my, a, 2, '#ffe9b0', 0.4, 0.6);
      if ((g.shotN++ & 1) === 0 && g.mode !== 'interior') audio.shot('turret');
    }
  }
}

export function ramZombies(g: Game) {
  const rv = g.rv;
  const speed = Math.abs(rv.speed);
  if (speed < 60) return;
  const rvc = rvCircles(g);
  const bull = g.upgrades.bullbar || 0;
  const mul = [1, 1.8, 3][bull];
  const fx = Math.sin(rv.h) * Math.sign(rv.speed),
    fy = -Math.cos(rv.h) * Math.sign(rv.speed);
  for (const z of g.zombies) {
    if (z.dead || z.ramCd > 0 || z.spawnT > 0) continue;
    if (Math.abs(z.x - rv.x) > 110 || Math.abs(z.y - rv.y) > 110) continue;
    for (const c of rvc) {
      const d = Math.hypot(z.x - c[0], z.y - c[1]);
      if (d < c[2] + z.r * 0.8) {
        const def = ZOMBIES[z.type];
        z.ramCd = 0.3;
        const dmg = speed * 0.5 * mul;
        const side = Math.atan2(z.y - rv.y, z.x - rv.x);
        const ang = Math.atan2(fy + Math.cos(side) * 0.8, fx + Math.sin(side) * 0.0 + Math.cos(side) * 0.8);
        damageZombie(g, z, dmg, { src: 'ram', ang: side * 0.5 + ang * 0.5, knock: speed * 2.2 });
        g.shake(0.18 + Math.min(0.3, def.r / 60));
        g.freeze = Math.max(g.freeze, 0.03);
        if (z.dead) rv.speed *= 0.985;
        else {
          rv.speed *= def.knock < 0.3 ? 0.78 : 0.94;
          if (def.knock < 0.6) hurtRv(g, 3 + def.r * 0.2, z.x, z.y);
        }
        g.stats.rammed = (g.stats.rammed || 0) + (z.dead ? 1 : 0);
        break;
      }
    }
  }
}

export function lootTableNames() {
  return Object.keys(LOOT);
}
export { WEAPONS };
