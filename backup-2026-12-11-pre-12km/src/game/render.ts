import type { Game } from './game';
import type { Building } from './types';
import { RARITY_COLOR } from './types';
import { CONTAINERS, GOAL_M, HALF_W, PX_PER_M, ROAD_W, SOUTH_LIMIT, STOPS_M, WEAPONS, ZOMBIES, itemDef, roadX } from './data';
import { BASE_OFF, CELL, IH, IW, STATIONS, WALLH, WB, WINDOWS, ceilingLights, dims, drawDecor, interiorBase } from './interior';
import { RV_L, buildingFloor, buildingRoof, carSprite, coneSprite, drawContainer, drawPlayer, drawProp, drawTurret, drawZombie, itemIcon, lightSprite, rvSprite } from './sprites';
import { RARITY_ORDER } from './types';
import { DECOR } from './data';
import { TAU, clamp, lerp, makeCanvas, mixc, rgba, rrect, smooth, shade } from './util';
import { rvDoor } from './sim';

void RV_L;

// --------------------------------------------------------------------------------------------- caches
const glowCache: Record<string, HTMLCanvasElement> = {};
function glowSprite(color: string): HTMLCanvasElement {
  if (glowCache[color]) return glowCache[color];
  const c = makeCanvas(128, 128);
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, color);
  g.addColorStop(0.4, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.globalAlpha = 1;
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  // soften: re-draw using lighter falloff
  x.globalCompositeOperation = 'destination-in';
  const m = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  m.addColorStop(0, 'rgba(255,255,255,1)');
  m.addColorStop(0.35, 'rgba(255,255,255,0.5)');
  m.addColorStop(0.7, 'rgba(255,255,255,0.12)');
  m.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = m;
  x.fillRect(0, 0, 128, 128);
  return (glowCache[color] = c);
}

const rain = { x: new Float32Array(420), y: new Float32Array(420), l: new Float32Array(420), s: new Float32Array(420), init: false };
let noiseCv: HTMLCanvasElement | null = null;
let noiseCtx: CanvasRenderingContext2D | null = null;
let noiseFrame = 0;
let scanCache: { key: string; pat: CanvasPattern } | null = null;
const vigCache: Record<string, HTMLCanvasElement> = {};

function vignette(kind: 'cold' | 'warm', W: number, H: number): HTMLCanvasElement {
  const key = `${kind}${W}x${H}`;
  if (vigCache[key]) return vigCache[key];
  for (const k of Object.keys(vigCache)) if (k.startsWith(kind)) delete vigCache[k];
  const c = makeCanvas(W / 2, H / 2);
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(c.width / 2, c.height / 2, Math.min(c.width, c.height) * 0.3, c.width / 2, c.height / 2, Math.hypot(c.width, c.height) * 0.55);
  if (kind === 'cold') {
    g.addColorStop(0, 'rgba(0,6,14,0)');
    g.addColorStop(1, 'rgba(0,6,14,0.7)');
  } else {
    g.addColorStop(0, 'rgba(30,12,2,0)');
    g.addColorStop(1, 'rgba(30,12,2,0.62)');
  }
  x.fillStyle = g;
  x.fillRect(0, 0, c.width, c.height);
  return (vigCache[key] = c);
}

// --------------------------------------------------------------------------------------------- entry
export function renderFrame(g: Game, dt: number) {
  const sx = g.sctx;
  sx.globalCompositeOperation = 'source-over';
  sx.globalAlpha = 1;
  sx.imageSmoothingEnabled = true;
  const inInterior = g.mode === 'interior' && !g.attract;
  if (inInterior) renderInterior(g);
  else renderWorld(g, dt);
  const ctx = g.ctx;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(g.scene, 0, 0);
  if (inInterior) {
    warmPost(g);
    drawPip(g, dt);
  } else vcrPost(g);
  overlay(g, inInterior);
}

function applyCam(g: Game, ctx: CanvasRenderingContext2D) {
  const c = g.cam;
  ctx.save();
  ctx.translate(g.W / 2 + g.shakeX, g.H / 2 + g.shakeY);
  ctx.rotate(g.shakeR);
  ctx.scale(c.zoom, c.zoom);
  ctx.translate(-c.x, -c.y);
}

// --------------------------------------------------------------------------------------------- world
function renderWorld(g: Game, dt: number) {
  const ctx = g.sctx;
  const W = g.W,
    H = g.H,
    cam = g.cam,
    z = cam.zoom;
  const t = g.time;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#16211d';
  ctx.fillRect(0, 0, W, H);
  applyCam(g, ctx);
  const vw = W / z / 2 + 90,
    vh = H / z / 2 + 90;
  const x0 = cam.x - vw,
    x1 = cam.x + vw,
    y0 = cam.y - vh,
    y1 = cam.y + vh;
  const world = g.world;
  const chunks = world.chunksIn(y0, y1);
  const inView = (x: number, y: number, m = 60) => x > x0 - m && x < x1 + m && y > y0 - m && y < y1 + m;

  // ground
  ctx.fillStyle = g.patterns.grass;
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  // forest edge tint
  const ys = Math.floor(y0 / 60) * 60,
    ye = y1 + 60;
  ctx.fillStyle = 'rgba(4,12,8,0.5)';
  ctx.beginPath();
  ctx.moveTo(x0 - 50, ys);
  for (let y = ys; y <= ye; y += 60) ctx.lineTo(roadX(y) - HALF_W, y);
  ctx.lineTo(x0 - 50, ye);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x1 + 50, ys);
  for (let y = ys; y <= ye; y += 60) ctx.lineTo(roadX(y) + HALF_W, y);
  ctx.lineTo(x1 + 50, ye);
  ctx.fill();
  if (y1 > SOUTH_LIMIT) {
    ctx.fillStyle = 'rgba(4,10,8,0.65)';
    ctx.fillRect(x0, SOUTH_LIMIT, x1 - x0, y1 - SOUTH_LIMIT);
  }
  // ground props
  for (const ch of chunks)
    for (const p of ch.props) {
      if (p.kind === 'patch' || p.kind === 'puddle') if (inView(p.x, p.y, 140)) drawProp(ctx, p, t);
    }
  // road
  const yy0 = Math.floor(y0 / 40) * 40;
  const roadPath = (hw: number) => {
    ctx.beginPath();
    for (let y = yy0; y <= y1 + 40; y += 40) ctx.lineTo(roadX(y) - hw, y);
    for (let y = y1 + 40 + (40 - ((y1 - yy0) % 40 || 40)) * 0; y >= yy0; y -= 40) ctx.lineTo(roadX(y) + hw, y);
    ctx.closePath();
  };
  ctx.fillStyle = '#4a4a3f';
  roadPath(ROAD_W / 2 + 22);
  ctx.fill();
  ctx.fillStyle = g.patterns.asphalt;
  roadPath(ROAD_W / 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(225,225,215,0.38)';
  ctx.lineWidth = 3;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    for (let y = yy0; y <= y1 + 40; y += 40) ctx.lineTo(roadX(y) + s * (ROAD_W / 2 - 12), y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(235,200,80,0.55)';
  ctx.setLineDash([38, 46]);
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  for (let y = yy0; y <= y1 + 40; y += 40) ctx.lineTo(roadX(y), y);
  ctx.stroke();
  ctx.setLineDash([]);
  // cracks
  for (const ch of chunks) for (const p of ch.props) if (p.kind === 'crack' && inView(p.x, p.y, 60)) drawProp(ctx, p, t);

  // haven city at the end
  const goalY = -GOAL_M * PX_PER_M;
  if (y0 < goalY + 900) drawHaven(ctx, g, goalY, x0, x1, y0, y1);

  // decals
  for (const d of g.decals) {
    if (!inView(d.x, d.y, 40)) continue;
    ctx.fillStyle = d.color;
    if (d.kind === 2) {
      ctx.fillRect(d.x - 1.5, d.y - 1.5, 3, 3);
      continue;
    }
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.rot);
    ctx.beginPath();
    ctx.ellipse(0, 0, d.r, d.r * 0.7, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  // tags
  for (const tg of g.tags) if (inView(tg.x, tg.y, 60)) drawTag(ctx, tg);

  // building floors
  for (const ch of chunks)
    for (const b of ch.buildings) {
      if (b.x > x1 || b.x + b.w < x0 || b.y > y1 || b.y + b.h < y0) continue;
      ctx.drawImage(buildingFloor(b), b.x, b.y);
    }
  // walls
  for (const ch of chunks)
    for (const b of ch.buildings) {
      if (b.x > x1 || b.x + b.w < x0 || b.y > y1 || b.y + b.h < y0) continue;
      for (const w of b.walls) {
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(w.x + 3, w.y + 3, w.w, w.h);
        ctx.fillStyle = '#434852';
        ctx.fillRect(w.x, w.y, w.w, w.h);
        ctx.fillStyle = 'rgba(255,255,255,0.1)';
        ctx.fillRect(w.x, w.y, w.w, 2);
        ctx.strokeStyle = 'rgba(0,0,0,0.55)';
        ctx.lineWidth = 1;
        ctx.strokeRect(w.x + 0.5, w.y + 0.5, w.w - 1, w.h - 1);
      }
    }

  // tree shadows & trees (below entities)
  for (const ch of chunks)
    for (const p of ch.props) {
      if ((p.kind === 'tree' || p.kind === 'pine' || p.kind === 'rock' || p.kind === 'bush') && inView(p.x, p.y, 60)) drawProp(ctx, p, t);
    }
  // other props
  for (const ch of chunks)
    for (const p of ch.props) {
      if (!inView(p.x, p.y, 220)) continue;
      switch (p.kind) {
        case 'tree': case 'pine': case 'rock': case 'bush': case 'patch': case 'puddle': case 'crack': case 'canopy': break;
        case 'wreck_pile': drawWreck(ctx, ch.blockade!, p, t); break;
        case 'gate': drawGate(ctx, ch.blockade!, p, t); break;
        default: drawProp(ctx, p, t);
      }
    }
  // containers
  for (const ch of chunks) for (const c of ch.containers) if (inView(c.x, c.y, 60)) drawContainer(ctx, c, t);
  // thrown items
  for (const th of g.thrown) {
    ctx.save();
    ctx.translate(th.x, th.y);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 3, 5, 3, 0, 0, TAU);
    ctx.fill();
    const u = th.landed ? 1 : th.t / th.dur;
    const h = th.landed ? 0 : Math.sin(u * Math.PI) * 26;
    ctx.translate(0, -h);
    ctx.rotate(th.rot);
    if (th.kind === 'grenade') {
      ctx.fillStyle = '#3f5a36';
      ctx.beginPath();
      ctx.ellipse(0, 0, 5, 6, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#999';
      ctx.fillRect(-1.5, -8, 3, 3);
    } else if (th.kind === 'molotov') {
      ctx.fillStyle = '#6aa07a';
      ctx.fillRect(-3, -6, 6, 11);
      ctx.fillStyle = '#ffb23a';
      ctx.beginPath();
      ctx.arc(0, -8, 2.5 + Math.sin(t * 30), 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = '#e24a8a';
      ctx.fillRect(-3.5, -6, 7, 12);
      ctx.fillStyle = '#ddd';
      ctx.fillRect(-2, -8, 4, 2.5);
    }
    ctx.restore();
    if (th.landed && Math.sin(th.fuse * 28) > 0) {
      ctx.fillStyle = 'rgba(255,60,40,0.9)';
      ctx.beginPath();
      ctx.arc(th.x, th.y - 2, 2.5, 0, TAU);
      ctx.fill();
    }
  }
  // fires (ground scorch glow handled in lights); acid/gas pools
  for (const f of g.fires) {
    if (!inView(f.x, f.y, f.r)) continue;
    if (f.kind === 'acid') {
      const a = Math.min(1, f.life / 1.2);
      ctx.fillStyle = `rgba(110,200,50,${0.5 * a})`;
      ctx.beginPath();
      ctx.ellipse(f.x, f.y, f.r, f.r * 0.8, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = `rgba(190,255,110,${0.25 * a})`;
      ctx.beginPath();
      ctx.ellipse(f.x - 3, f.y - 3, f.r * 0.5, f.r * 0.4, 0, 0, TAU);
      ctx.fill();
    } else if (f.kind === 'fire') {
      ctx.fillStyle = `rgba(20,10,5,${0.35 * Math.min(1, f.life)})`;
      ctx.beginPath();
      ctx.ellipse(f.x, f.y, f.r, f.r * 0.85, 0, 0, TAU);
      ctx.fill();
    }
  }
  // RV
  drawRv(ctx, g);
  // zombies
  const P = g.p;
  for (const zb of g.zombies) {
    if (!inView(zb.x, zb.y, 60)) continue;
    drawZombie(ctx, zb, t, Math.hypot(zb.x - g.focus().x, zb.y - g.focus().y) < 260);
  }
  // player
  if (g.mode === 'foot') {
    drawPlayer(ctx, P, g.weapon().id, t, P.dodgeT);
    if (P.reload > 0) {
      const u = 1 - P.reload / P.reloadMax;
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(P.x, P.y, 19, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = '#ffd24a';
      ctx.beginPath();
      ctx.arc(P.x, P.y, 19, -Math.PI / 2, -Math.PI / 2 + u * TAU);
      ctx.stroke();
    }
  }
  // slashes
  for (const s of g.fx.slashes) {
    const u = 1 - s.life / s.max;
    ctx.strokeStyle = s.color;
    ctx.globalAlpha = 1 - u;
    ctx.lineWidth = 6 * (1 - u) + 1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r * (0.7 + u * 0.3), s.ang - s.arc / 2 + u * s.arc * 0.2, s.ang + s.arc / 2 * (0.4 + u * 0.6));
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // bullets
  for (const b of g.bullets) {
    if (b.kind === 'flame') continue;
    const sp = Math.hypot(b.vx, b.vy) || 1;
    const len = b.kind === 'acid' ? 0 : Math.min(26, sp * 0.02);
    if (b.kind === 'acid') {
      ctx.fillStyle = '#a6e24a';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#e0ff9a';
      ctx.beginPath();
      ctx.arc(b.x - 1, b.y - 1, 2, 0, TAU);
      ctx.fill();
    } else {
      ctx.strokeStyle = b.kind === 'turret' ? '#ffd0a0' : '#fff2c0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - (b.vx / sp) * len, b.y - (b.vy / sp) * len);
      ctx.stroke();
    }
  }
  // particles
  drawParticles(ctx, g, inView);

  // roofs
  const dtt = Math.min(dt, 0.05);
  for (const ch of chunks) {
    for (const b of ch.buildings) {
      if (b.x > x1 || b.x + b.w < x0 || b.y > y1 || b.y + b.h < y0) continue;
      let target = 1;
      if (g.mode === 'foot') {
        const inside = P.x > b.x + 10 && P.x < b.x + b.w - 10 && P.y > b.y + 10 && P.y < b.y + b.h - 10;
        if (inside) target = 0;
        else {
          for (const d of b.doors) {
            const dx = d.side === 'w' ? b.x : d.side === 'e' ? b.x + b.w : b.x + d.pos;
            const dy = d.side === 'n' ? b.y : d.side === 's' ? b.y + b.h : b.y + d.pos;
            if (Math.hypot(dx - P.x, dy - P.y) < 80) target = Math.min(target, 0.45);
          }
        }
      }
      b.alpha += (target - b.alpha) * Math.min(1, dtt * 9);
      if (b.alpha > 0.02) {
        ctx.globalAlpha = b.alpha;
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(b.x + 5, b.y + 6, b.w, b.h);
        ctx.drawImage(buildingRoof(b), b.x, b.y);
        ctx.globalAlpha = 1;
      }
    }
    for (const p of ch.props) {
      if (p.kind !== 'canopy' || !inView(p.x, p.y, 120)) continue;
      const under = g.mode === 'foot' && Math.abs(P.x - p.x) < p.w / 2 && Math.abs(P.y - p.y) < p.h / 2;
      ctx.globalAlpha = under ? 0.3 : 0.94;
      ctx.fillStyle = '#c9ced4';
      rrect(ctx, p.x - p.w / 2, p.y - p.h / 2, p.w, p.h, 6);
      ctx.fill();
      ctx.fillStyle = '#c0392b';
      ctx.fillRect(p.x - p.w / 2, p.y - p.h / 2, p.w, 10);
      ctx.fillRect(p.x - p.w / 2, p.y + p.h / 2 - 10, p.w, 10);
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      for (let i = 1; i < 5; i++) ctx.fillRect(p.x - p.w / 2 + i * (p.w / 5), p.y - p.h / 2, 2, p.h);
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();

  drawLighting(g, chunks);

  // ---- post-light layer (additive glows, items, UI-in-world) ----
  applyCam(g, ctx);
  postLight(g, ctx, chunks, inView);
  ctx.restore();

  drawWeather(g, ctx, dt);
}

function drawHaven(ctx: CanvasRenderingContext2D, g: Game, goalY: number, x0: number, x1: number, y0: number, y1: number) {
  const cx = roadX(goalY);
  // ground beyond goal
  ctx.fillStyle = '#10161c';
  ctx.fillRect(x0, y0, x1 - x0, Math.min(y1, goalY - 40) - y0);
  // big wall
  const wallY = goalY - 90;
  if (y0 < wallY + 140) {
    ctx.fillStyle = '#242c36';
    ctx.fillRect(cx - 1400, wallY - 40, 2800, 140);
    ctx.fillStyle = '#2f3946';
    ctx.fillRect(cx - 1400, wallY - 40, 2800, 14);
    // towers & skyline
    const rng = (i: number) => Math.abs(Math.sin(i * 91.7) * 43758.5453) % 1;
    for (let i = -14; i <= 14; i++) {
      const w = 60 + rng(i) * 60,
        h = 160 + rng(i + 99) * 420;
      const bx = cx + i * 95 + rng(i + 7) * 20;
      ctx.fillStyle = '#0f151c';
      ctx.fillRect(bx - w / 2, wallY - 40 - h, w, h);
      for (let wy = wallY - 40 - h + 14; wy < wallY - 60; wy += 22)
        for (let wx = bx - w / 2 + 8; wx < bx + w / 2 - 8; wx += 16) {
          if (rng(wx * 0.13 + wy * 0.07) < 0.55) {
            ctx.fillStyle = rng(wx + wy) < 0.7 ? 'rgba(255,214,140,0.9)' : 'rgba(170,220,255,0.85)';
            ctx.fillRect(wx, wy, 7, 10);
          }
        }
    }
    // gate
    ctx.fillStyle = '#10171f';
    ctx.fillRect(cx - ROAD_W / 2 - 30, wallY - 60, ROAD_W + 60, 140);
    ctx.fillStyle = '#7bffb0';
    ctx.fillRect(cx - ROAD_W / 2 - 30, wallY - 62, ROAD_W + 60, 5);
    ctx.fillStyle = 'rgba(123,255,176,0.9)';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('H A V E N', cx, wallY - 80);
    // road continues into the gate (open)
    ctx.fillStyle = '#3a3d44';
    ctx.fillRect(cx - ROAD_W / 2, wallY - 58, ROAD_W, 138);
  }
  void g;
}

function drawTag(ctx: CanvasRenderingContext2D, t: { x: number; y: number; rot: number; design: number; color: string; t: number }) {
  ctx.save();
  ctx.translate(t.x, t.y);
  ctx.rotate(t.rot);
  const s = 0.4 + 0.6 * Math.min(1, t.t * 1.2);
  ctx.scale(s, s);
  ctx.globalAlpha = 0.85 * Math.min(1, t.t * 2);
  ctx.strokeStyle = t.color;
  ctx.fillStyle = t.color;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  switch (t.design) {
    case 0: // skull
      ctx.beginPath();
      ctx.arc(0, -3, 15, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = '#0006';
      ctx.beginPath();
      ctx.arc(-6, -4, 4, 0, TAU);
      ctx.arc(6, -4, 4, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-8, 14);
      ctx.lineTo(-8, 22);
      ctx.moveTo(0, 14);
      ctx.lineTo(0, 22);
      ctx.moveTo(8, 14);
      ctx.lineTo(8, 22);
      ctx.stroke();
      break;
    case 1: // arrow
      ctx.beginPath();
      ctx.moveTo(-26, 0);
      ctx.lineTo(24, 0);
      ctx.moveTo(10, -14);
      ctx.lineTo(26, 0);
      ctx.lineTo(10, 14);
      ctx.stroke();
      break;
    case 2: // star
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU - Math.PI / 2;
        const r = i % 2 ? 8 : 20;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.stroke();
      break;
    case 3: // smiley
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 2, 10, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
      ctx.fillRect(-8, -8, 4, 6);
      ctx.fillRect(5, -8, 4, 6);
      break;
    case 4: // heart
      ctx.beginPath();
      ctx.moveTo(0, 14);
      ctx.bezierCurveTo(-30, -6, -12, -26, 0, -8);
      ctx.bezierCurveTo(12, -26, 30, -6, 0, 14);
      ctx.stroke();
      break;
    default: // zigzag tag
      ctx.beginPath();
      ctx.moveTo(-28, 8);
      ctx.lineTo(-14, -12);
      ctx.lineTo(-2, 8);
      ctx.lineTo(10, -12);
      ctx.lineTo(26, 8);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-26, 16);
      ctx.lineTo(24, 16);
      ctx.stroke();
  }
  ctx.restore();
}

function drawWreck(ctx: CanvasRenderingContext2D, bl: NonNullable<Game['p']> | any, p: any, t: number) {
  const cx = p.x,
    cy = p.y;
  const rngv = (i: number) => Math.abs(Math.sin((i + p.v * 13) * 78.233) * 43758.5453) % 1;
  if (bl.cleared) {
    ctx.fillStyle = 'rgba(25,22,20,0.6)';
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.ellipse(cx + (rngv(i) - 0.5) * p.w, cy + (rngv(i + 20) - 0.5) * 50, 14 + rngv(i + 5) * 22, 8 + rngv(i + 9) * 10, rngv(i) * 3, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#55575c';
    for (let i = 0; i < 6; i++) ctx.fillRect(cx + (rngv(i + 40) - 0.5) * p.w, cy + (rngv(i + 60) - 0.5) * 40, 6 + rngv(i) * 8, 4 + rngv(i) * 5);
    return;
  }
  const flash = bl.hitT > 0 ? bl.hitT / 0.15 : 0;
  const n = 9;
  const dmg = 1 - bl.hp / bl.maxHp;
  for (let i = 0; i < n; i++) {
    const px = cx - p.w / 2 + 40 + (i / (n - 1)) * (p.w - 80) + (rngv(i) - 0.5) * 20;
    const py = cy + (rngv(i + 30) - 0.5) * 24;
    const rot = (rngv(i + 50) - 0.5) * 3.2;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rot);
    ctx.scale(1.15, 1.05);
    const s = carSprite(i + p.v);
    ctx.drawImage(s, -22, -38, 44, 76);
    ctx.restore();
  }
  // overturned bus/truck
  ctx.save();
  ctx.translate(cx + (rngv(3) - 0.5) * 60, cy - 6);
  ctx.rotate(0.12 + (rngv(4) - 0.5) * 0.3);
  ctx.fillStyle = '#c9a227';
  rrect(ctx, -70, -18, 140, 36, 5);
  ctx.fill();
  ctx.fillStyle = '#25282d';
  for (let i = 0; i < 6; i++) ctx.fillRect(-60 + i * 21, -10, 14, 9);
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  if (flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${0.35 * flash})`;
    ctx.fillRect(cx - p.w / 2, cy - 34, p.w, 68);
  }
  // fire & smoke emitters (drawn in glow pass) + hp bar
  if (dmg > 0.02) {
    const bw = 120;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(cx - bw / 2, cy - 52, bw, 7);
    ctx.fillStyle = '#ff7a3a';
    ctx.fillRect(cx - bw / 2 + 1, cy - 51, (bw - 2) * (1 - dmg), 5);
  }
  void t;
}

function drawGate(ctx: CanvasRenderingContext2D, bl: any, p: any, t: number) {
  const half = p.w / 2;
  const cx = p.x,
    cy = p.y;
  const open = bl.open;
  const leaf = half - 14;
  const shift = open * (leaf - 4);
  // posts
  ctx.fillStyle = '#2d333b';
  rrect(ctx, cx - half - 6, cy - 22, 18, 44, 3);
  ctx.fill();
  rrect(ctx, cx + half - 12, cy - 22, 18, 44, 3);
  ctx.fill();
  // leaves
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(cx + s * (shift + 8), cy);
    const lx = s < 0 ? -leaf : 0;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(lx + 4, -10, leaf, 28);
    ctx.fillStyle = '#586270';
    ctx.fillRect(lx, -14, leaf, 28);
    ctx.fillStyle = '#e8c23a';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(lx + i * (leaf / 6), -14);
      ctx.lineTo(lx + i * (leaf / 6) + leaf / 12, -14);
      ctx.lineTo(lx + i * (leaf / 6) + leaf / 12 - 6, 14);
      ctx.lineTo(lx + i * (leaf / 6) - 6, 14);
      ctx.fill();
    }
    ctx.strokeStyle = '#20252b';
    ctx.lineWidth = 2;
    ctx.strokeRect(lx, -14, leaf, 28);
    ctx.restore();
  }
  // keypad
  const on = bl.opening || bl.cleared;
  ctx.fillStyle = '#1b1f25';
  rrect(ctx, cx - 10, cy + 20, 20, 12, 2);
  ctx.fill();
  ctx.fillStyle = on ? '#4aff8a' : Math.sin(t * 6) > 0 ? '#ff4a3a' : '#7a1f18';
  ctx.beginPath();
  ctx.arc(cx, cy + 26, 3, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center';
  if (!on) ctx.fillText('CHECKPOINT', cx, cy - 20);
}

function drawRv(ctx: CanvasRenderingContext2D, g: Game) {
  const rv = g.rv;
  const s = rvSprite(g.rvLook());
  ctx.save();
  ctx.translate(rv.x, rv.y);
  ctx.rotate(rv.h);
  // wheel steer hint: nothing, sprite static
  ctx.drawImage(s, -48, -85, 96, 170);
  if (rv.hitFlash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${0.4 * (rv.hitFlash / 0.12)})`;
    rrect(ctx, -26, -56, 52, 112, 10);
    ctx.fill();
  }
  if (rv.hp < rv.maxHp * 0.35 && !g.pipping && Math.random() < 0.4) g.fx.smoke(rv.x - Math.sin(rv.h) * 35, rv.y + Math.cos(rv.h) * 35, 1, 6, 'rgba(40,40,42,', 0.9);
  ctx.restore();
  if (g.upgrades.turret) {
    ctx.save();
    ctx.translate(rv.x + Math.sin(rv.h) * 8, rv.y - Math.cos(rv.h) * 8);
    drawTurret(ctx, g.upgrades.turret, rv.turretAim, rv.turretKick);
    ctx.restore();
  }
  if (rv.boostT > 0) {
    ctx.save();
    ctx.translate(rv.x, rv.y);
    ctx.rotate(rv.h);
    for (const sx of [-15, 15]) {
      const l = 30 + Math.random() * 18;
      const gr = ctx.createLinearGradient(0, 58, 0, 58 + l);
      gr.addColorStop(0, 'rgba(170,230,255,0.9)');
      gr.addColorStop(1, 'rgba(60,120,255,0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.moveTo(sx - 5, 58);
      ctx.lineTo(sx + 5, 58);
      ctx.lineTo(sx, 58 + l);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawParticles(ctx: CanvasRenderingContext2D, g: Game, inView: (x: number, y: number, m?: number) => boolean) {
  for (const p of g.fx.parts) {
    if (!inView(p.x, p.y, 40)) continue;
    const u = p.life / p.max;
    switch (p.kind) {
      case 0:
        ctx.globalAlpha = Math.min(1, u * 2);
        ctx.fillStyle = p.color;
        if (p.rot) {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
          ctx.restore();
        } else ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        break;
      case 1:
        ctx.globalAlpha = Math.min(1, u * 1.6);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.3, p.size), 0, TAU);
        ctx.fill();
        break;
      case 2: {
        ctx.globalAlpha = Math.min(1, u * 2);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
        ctx.stroke();
        break;
      }
      case 3:
        ctx.globalAlpha = u * 0.5;
        ctx.fillStyle = p.color + '0.9)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.5, p.size), 0, TAU);
        ctx.fill();
        break;
      case 4:
        ctx.globalAlpha = u;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2 + u * 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1, p.size), 0, TAU);
        ctx.stroke();
        break;
    }
  }
  ctx.globalAlpha = 1;
}

// --------------------------------------------------------------------------------------------- lighting
function drawLighting(g: Game, chunks: import('./types').Chunk[]) {
  const lc = g.lctx;
  const LW = g.lightCv.width,
    LH = g.lightCv.height;
  const W = g.W,
    H = g.H,
    z = g.cam.zoom;
  const k = LW / W;
  const d = g.daylight();
  const w = g.weather.cur;
  const night = 1 - d;
  let col = mixc([5, 9, 26], [88, 122, 168], d);
  const duskK = 1 - Math.abs(d * 2 - 1);
  col = mixc(col, [96, 64, 120], duskK * 0.3);
  let alpha = lerp(0.86, 0.2, d) + w.dark * 0.55 * (0.4 + d * 0.6);
  alpha = clamp(alpha, 0, 0.93) * (1 - g.weather.flash * 0.85);
  lc.setTransform(1, 0, 0, 1, 0, 0);
  lc.globalCompositeOperation = 'source-over';
  lc.globalAlpha = 1;
  lc.clearRect(0, 0, LW, LH);
  lc.fillStyle = rgba(col, alpha);
  lc.fillRect(0, 0, LW, LH);
  lc.globalCompositeOperation = 'destination-out';
  const cam = g.cam;
  const lx = (wx: number) => ((wx - cam.x) * z + W / 2 + g.shakeX) * k;
  const ly = (wy: number) => ((wy - cam.y) * z + H / 2 + g.shakeY) * k;
  const spr = lightSprite();
  const L = (wx: number, wy: number, r: number, a: number) => {
    const x = lx(wx),
      y = ly(wy),
      rr = r * z * k;
    if (x < -rr || x > LW + rr || y < -rr || y > LH + rr) return;
    lc.globalAlpha = Math.min(1, a);
    lc.drawImage(spr, x - rr, y - rr, rr * 2, rr * 2);
  };
  const cone = (wx: number, wy: number, ang: number, len: number, a: number, wScale: number) => {
    lc.save();
    lc.translate(lx(wx), ly(wy));
    lc.rotate(ang + Math.PI / 2);
    const s = (len * z * k) / 508;
    lc.scale(s * wScale, s);
    lc.globalAlpha = Math.min(1, a);
    lc.drawImage(coneSprite(), -128, -508);
    lc.restore();
  };
  const nl = Math.pow(night, 0.7); // lamp intensity
  const rv = g.rv;
  const fwx = Math.sin(rv.h),
    fwy = -Math.cos(rv.h),
    rxx = Math.cos(rv.h),
    ryy = Math.sin(rv.h);
  // RV lights
  const lightsOn = g.mode === 'drive' || g.mode === 'interior' || night > 0.2;
  if (lightsOn) {
    L(rv.x, rv.y, 100, 0.55 + 0.3 * night);
    const len = 400 * (1 + 0.3 * (g.upgrades.lights || 0));
    if (g.mode === 'drive' || g.attract) {
      for (const s of [-1, 1]) cone(rv.x + rxx * 18 * s + fwx * 56, rv.y + ryy * 18 * s + fwy * 56, rv.h - Math.PI / 2, len, 0.95, 0.75);
    }
  }
  if (g.mode === 'foot') {
    const p = g.p;
    L(p.x, p.y, 120, 0.55);
    const fl = 0.3 + 0.7 * Math.max(night, w.fog * 0.8, w.dark * 1.4);
    cone(p.x, p.y, p.aim, 360, fl, 0.9);
  }
  // world lights
  for (const ch of chunks) {
    for (const l of ch.lights) {
      let a = 1;
      if (l.kind === 'lamp') a = nl * 0.95;
      else if (l.kind === 'window') a = nl * 0.85;
      else a = 0.6 + 0.4 * nl + Math.sin(g.time * 11 + l.x) * 0.06;
      if (a > 0.02) L(l.x, l.y, l.r, a);
    }
  }
  for (const f of g.fx.flashes) L(f.x, f.y, f.r, f.life / f.max);
  for (const f of g.fires) if (f.kind === 'fire') L(f.x, f.y, f.r * 2.4, (0.8 + Math.sin(g.time * 14 + f.x) * 0.1) * Math.min(1, f.life));
  for (const th of g.thrown) L(th.x, th.y, 40, 0.5);
  for (const zb of g.zombies) if (zb.burn > 0) L(zb.x, zb.y, 60, 0.7);
  for (const b of g.bullets) if (b.kind === 'flame') L(b.x, b.y, 50, 0.6);
  lc.globalAlpha = 1;
  lc.globalCompositeOperation = 'source-over';
  const ctx = g.sctx;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.drawImage(g.lightCv, 0, 0, W, H);
}

function postLight(g: Game, ctx: CanvasRenderingContext2D, chunks: import('./types').Chunk[], inView: (x: number, y: number, m?: number) => boolean) {
  const d = g.daylight();
  const night = 1 - d;
  const t = g.time;
  const glow = (x: number, y: number, r: number, color: string, a: number) => {
    ctx.globalAlpha = a;
    ctx.drawImage(glowSprite(color), x - r, y - r, r * 2, r * 2);
  };
  ctx.globalCompositeOperation = 'lighter';
  // window & fire glows
  for (const ch of chunks)
    for (const l of ch.lights) {
      if (!inView(l.x, l.y, l.r)) continue;
      if (l.kind === 'window') glow(l.x, l.y, l.r * 0.7, 'rgba(255,170,70,0.5)', 0.35 * night);
      else if (l.kind === 'fire') glow(l.x, l.y, l.r * 0.8, 'rgba(255,130,40,0.55)', (0.5 + Math.sin(t * 10 + l.x) * 0.08) * (0.4 + night * 0.6));
      else if (l.color === '#ff4a3a') glow(l.x, l.y, 40, 'rgba(255,60,40,0.8)', (Math.sin(t * 5) > 0 ? 0.8 : 0.2));
      else glow(l.x, l.y, 60, 'rgba(190,220,255,0.5)', 0.5 * night);
    }
  // flashes
  for (const f of g.fx.flashes) glow(f.x, f.y, f.r * 0.6, f.color === '#ffd9a0' ? 'rgba(255,200,130,0.6)' : 'rgba(255,150,70,0.55)', (f.life / f.max) * 0.7);
  // fires
  for (const f of g.fires) if (f.kind === 'fire') glow(f.x, f.y, f.r * 1.5, 'rgba(255,120,30,0.5)', 0.45 * Math.min(1, f.life) * (0.85 + Math.sin(t * 13) * 0.15));
  // RV lights
  const rv = g.rv;
  ctx.save();
  ctx.translate(rv.x, rv.y);
  ctx.rotate(rv.h);
  glow(0, -29, 30, 'rgba(255,190,110,0.6)', 0.28 + 0.3 * night);
  if (g.mode === 'drive' || night > 0.3) {
    for (const s of [-1, 1]) {
      glow(s * 20, -58, 22, 'rgba(255,250,215,0.7)', 0.65);
      glow(s * 20, 58, 16, 'rgba(255,40,30,0.7)', rv.speed < 20 && g.mode === 'drive' ? 0.9 : 0.4);
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  // pickups with beams
  for (const k of g.pickups) {
    if (!inView(k.x, k.y, 60) || k.delay > 0) continue;
    const def = itemDef(k.item);
    const ri = RARITY_ORDER.indexOf(def.rarity);
    const col = RARITY_COLOR[def.rarity];
    ctx.globalCompositeOperation = 'lighter';
    if (ri >= 1) {
      const bh = 38 + ri * 22;
      const gr = ctx.createLinearGradient(0, k.y - bh, 0, k.y);
      gr.addColorStop(0, 'rgba(0,0,0,0)');
      gr.addColorStop(1, col);
      ctx.globalAlpha = 0.32 + Math.sin(t * 4 + k.x) * 0.08;
      ctx.fillStyle = gr;
      ctx.fillRect(k.x - 3 - ri, k.y - bh, 6 + ri * 2, bh);
    }
    ctx.globalAlpha = 0.4 + ri * 0.08;
    ctx.drawImage(glowSprite(col), k.x - 20, k.y - 20, 40, 40);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    const bob = Math.sin(t * 3 + k.x) * 1.5;
    const s = itemIcon(k.item);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(k.x, k.y + 4, 8, 3.5, 0, 0, TAU);
    ctx.fill();
    ctx.drawImage(s, k.x - 11, k.y - 11 - k.z - 4 + bob, 22, 22);
  }
  ctx.globalCompositeOperation = 'lighter';
  // zombie eyes
  for (const z of g.zombies) {
    if (z.dead || !inView(z.x, z.y, 30) || z.spawnT > 0) continue;
    const awake = z.state === 'chase' || z.state === 'windup' || z.state === 'scream' || z.state === 'recover';
    const a = awake ? 0.95 : 0.35;
    ctx.fillStyle = z.type === 'spitter' ? `rgba(160,255,80,${a})` : `rgba(255,50,40,${a})`;
    const ex = Math.cos(z.a) * z.r * 0.75,
      ey = Math.sin(z.a) * z.r * 0.75;
    const px = -Math.sin(z.a) * 2.6,
      py = Math.cos(z.a) * 2.6;
    ctx.fillRect(z.x + ex + px - 0.8, z.y + ey + py - 0.8, 1.7, 1.7);
    ctx.fillRect(z.x + ex - px - 0.8, z.y + ey - py - 0.8, 1.7, 1.7);
    if (awake && night > 0.4) {
      ctx.globalAlpha = 0.25;
      ctx.drawImage(glowSprite('rgba(255,40,30,0.9)'), z.x + ex - 7, z.y + ey - 7, 14, 14);
      ctx.globalAlpha = 1;
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  // special container markers
  if (g.mode === 'foot') {
    for (const ch of chunks)
      for (const c of ch.containers) {
        if (c.looted || !c.special || (c.special !== 'key' && c.special !== 'bp')) continue;
        const dd = Math.hypot(c.x - g.p.x, c.y - g.p.y);
        if (dd > 520 || dd < 40) continue;
        const col = c.special === 'key' ? '#6be6ff' : '#ffd24a';
        const a = 0.35 + 0.65 * smooth(520, 200, dd);
        ctx.globalAlpha = a;
        ctx.fillStyle = col;
        const by = c.y - 24 + Math.sin(t * 4) * 3;
        ctx.beginPath();
        ctx.moveTo(c.x, by + 8);
        ctx.lineTo(c.x - 7, by - 2);
        ctx.lineTo(c.x, by - 12);
        ctx.lineTo(c.x + 7, by - 2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.6)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
  }
  // sparkles on unsearched containers near player
  if (g.mode === 'foot') {
    for (const c of g.world.containersNear(g.p.x, g.p.y, 230)) {
      if (c.looted) continue;
      const ph = (t * 1.5 + c.x * 0.37) % 2;
      if (ph < 0.5) {
        const u = ph / 0.5;
        ctx.globalAlpha = Math.sin(u * Math.PI) * 0.9;
        ctx.fillStyle = '#fff';
        const sx = c.x + (Math.sin(c.x) * c.w) / 3,
          sy = c.y + (Math.cos(c.y) * c.h) / 3;
        ctx.fillRect(sx - 0.8, sy - 4, 1.6, 8);
        ctx.fillRect(sx - 4, sy - 0.8, 8, 1.6);
        ctx.globalAlpha = 1;
      }
    }
  }
  // interact marker
  const pr = g.prompt;
  if (pr && g.mode === 'foot' && !g.search) {
    let tx = 0,
      ty = 0;
    if (pr.kind === 'cont') {
      tx = pr.obj.x;
      ty = pr.obj.y - pr.obj.h / 2 - 16;
    } else {
      const dr = rvDoor(g);
      tx = dr.x;
      ty = dr.y - 28;
    }
    const bob = Math.sin(t * 6) * 2;
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    rrect(ctx, tx - 9, ty - 9 + bob, 18, 18, 5);
    ctx.fill();
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(g.input.isTouch ? '●' : 'E', tx, ty + bob + 1);
  }
  // route guide (smart path around walls)
  if (g.guideOn && g.mode === 'foot' && g.guidePath.length > 1) {
    const gp = g.guidePath;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    gp.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,214,120,0.9)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([9, 9]);
    ctx.lineDashOffset = -t * 26;
    ctx.stroke();
    ctx.setLineDash([]);
    const e = gp[gp.length - 1];
    const pulse = 8 + Math.sin(t * 5) * 2.5;
    ctx.strokeStyle = 'rgba(255,214,120,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(e[0], e[1], pulse, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
  // search UI
  if (g.search) drawSearchUI(ctx, g, t);
  // floating texts
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of g.fx.texts) {
    const u = f.life / f.max;
    ctx.globalAlpha = Math.min(1, u * 2.2);
    ctx.font = `bold ${f.size}px "Trebuchet MS", sans-serif`;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function drawSearchUI(ctx: CanvasRenderingContext2D, g: Game, t: number) {
  const s = g.search!;
  const c = s.cont;
  ctx.save();
  ctx.translate(c.x, c.y - c.h / 2 - 30);
  if (s.phase === 'lock') {
    const w = 120,
      h = 14;
    ctx.fillStyle = 'rgba(8,10,14,0.85)';
    rrect(ctx, -w / 2 - 6, -h / 2 - 16, w + 12, h + 36, 6);
    ctx.fill();
    ctx.fillStyle = '#e8dfc4';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PICK THE LOCK — press E in the green', 0, -h / 2 - 7);
    ctx.fillStyle = '#20262e';
    rrect(ctx, -w / 2, -h / 2, w, h, 4);
    ctx.fill();
    ctx.fillStyle = '#58e08a';
    ctx.fillRect(-w / 2 + (s.lockZone - s.lockW / 2) * w, -h / 2, s.lockW * w, h);
    ctx.fillStyle = '#fff';
    ctx.fillRect(-w / 2 + s.lockPos * w - 1.5, -h / 2 - 3, 3, h + 6);
    for (let i = 0; i < 2; i++) {
      ctx.fillStyle = i < s.lockStage ? '#ffe27a' : '#3a3f48';
      ctx.beginPath();
      ctx.arc(-8 + i * 16, h / 2 + 12, 4, 0, TAU);
      ctx.fill();
    }
  } else {
    const r = 24;
    ctx.translate(0, 8);
    ctx.fillStyle = 'rgba(8,10,14,0.8)';
    ctx.beginPath();
    ctx.arc(0, 0, r + 7, 0, TAU);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#242a33';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.stroke();
    // golden zone
    const a0 = -Math.PI / 2 + s.zoneAt * TAU,
      a1 = a0 + s.zoneW * TAU;
    ctx.strokeStyle = s.perfect ? '#fff' : s.missed ? '#5a4a2a' : '#ffd24a';
    ctx.beginPath();
    ctx.arc(0, 0, r, a0, a1);
    ctx.stroke();
    ctx.strokeStyle = '#7fd4ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + s.progress * TAU);
    ctx.stroke();
    const na = -Math.PI / 2 + s.progress * TAU;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(Math.cos(na) * r, Math.sin(na) * r, 4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(g.input.isTouch ? 'TAP' : 'E', 0, 1);
    if (s.flash > 0) {
      ctx.strokeStyle = `rgba(255,255,255,${s.flash})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r + 8 + (1 - s.flash) * 14, 0, TAU);
      ctx.stroke();
    }
  }
  void t;
  ctx.restore();
}

// --------------------------------------------------------------------------------------------- weather
function drawWeather(g: Game, ctx: CanvasRenderingContext2D, dt: number) {
  const W = g.W,
    H = g.H;
  const w = g.weather.cur;
  const k = g.dpr * g.resScale;
  if (!rain.init) {
    for (let i = 0; i < 420; i++) {
      rain.x[i] = Math.random();
      rain.y[i] = Math.random();
      rain.l[i] = 0.5 + Math.random();
      rain.s[i] = 0.8 + Math.random() * 0.6;
    }
    rain.init = true;
  }
  if (w.rain > 0.03) {
    const n = Math.floor((60 + 340 * w.rain) * (g.lowFx ? 0.55 : 1));
    ctx.strokeStyle = `rgba(190,215,240,${0.22 + 0.25 * w.rain})`;
    ctx.lineWidth = Math.max(1, k * 1.1);
    ctx.beginPath();
    const wind = 0.22 + (g.weather.type === 'storm' ? 0.18 : 0);
    for (let i = 0; i < n; i++) {
      rain.y[i] += dt * rain.s[i] * 1.9;
      rain.x[i] += dt * rain.s[i] * 1.9 * wind * (H / W);
      if (rain.y[i] > 1.05) {
        rain.y[i] = -0.05;
        rain.x[i] = Math.random() * 1.2 - 0.1;
      }
      const x = rain.x[i] * W,
        y = rain.y[i] * H,
        l = rain.l[i] * 22 * k;
      ctx.moveTo(x, y);
      ctx.lineTo(x - l * wind, y + l);
    }
    ctx.stroke();
    // splashes in the world
    if ((g.state === 'playing' || g.state === 'menu') && !g.pipping) {
      const cnt = Math.random() < w.rain * 0.6 ? 1 : 0;
      for (let i = 0; i < cnt; i++) {
        const sp = g.screenToWorld(Math.random() * g.cssW, Math.random() * g.cssH);
        g.fx.add({ x: sp.x, y: sp.y, life: 0.25, max: 0.25, size: 1, color: 'rgba(200,225,245,0.5)', kind: 4, grow: 22, drag: 0 });
      }
    }
  }
  const fogA = clamp(w.fog, 0, 1);
  if (fogA > 0.02) {
    const cam = g.cam;
    ctx.save();
    ctx.globalAlpha = Math.min(0.55, fogA * 0.5);
    ctx.fillStyle = g.patterns.fog;
    for (let i = 0; i < 2; i++) {
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(cam.zoom * (1.3 + i * 0.7), cam.zoom * (1.3 + i * 0.7));
      ctx.translate(-cam.x * (0.8 + i * 0.3) + g.time * (8 + i * 6), -cam.y * (0.8 + i * 0.3) - g.time * 3);
      const vw = W / cam.zoom,
        vh = H / cam.zoom;
      ctx.fillRect(cam.x * (0.8 + i * 0.3) - g.time * (8 + i * 6) - vw, cam.y * (0.8 + i * 0.3) + g.time * 3 - vh, vw * 2, vh * 2);
      ctx.restore();
    }
    ctx.restore();
    // heavy fog lowers visibility with distance from the focus
    const f = g.focus();
    const sx = (f.x - cam.x) * cam.zoom + W / 2;
    const sy = (f.y - cam.y) * cam.zoom + H / 2;
    const gr = ctx.createRadialGradient(sx, sy, 80 * cam.zoom, sx, sy, 420 * cam.zoom);
    gr.addColorStop(0, 'rgba(150,170,185,0)');
    gr.addColorStop(1, `rgba(120,138,152,${Math.min(0.7, fogA * 0.62)})`);
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, W, H);
  }
  // lightning flash
  if (g.weather.flash > 0.02) {
    ctx.fillStyle = `rgba(215,228,255,${g.weather.flash * 0.45})`;
    ctx.fillRect(0, 0, W, H);
  }
}

// --------------------------------------------------------------------------------------------- VCR post
function vcrPost(g: Game) {
  const ctx = g.ctx;
  const W = g.W,
    H = g.H;
  const k = g.dpr * g.resScale;
  const t = g.time;
  const gl = g.glitch;
  // ghost / chroma fringe
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = 0.13 + gl * 0.12;
  ctx.drawImage(g.scene, (2.5 + gl * 8) * k, 0);
  if (!g.lowFx) {
    ctx.globalAlpha = 0.07;
    ctx.drawImage(g.scene, -2 * k, 0);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  // tracking band
  const bandPos = (t * 0.1) % 1.6;
  if (bandPos < 1.1) {
    const by = Math.floor((bandPos - 0.05) * H);
    const bh = Math.floor(H * 0.045);
    const dx = Math.sin(t * 50) * 7 * k;
    if (by + bh > 0 && by < H) {
      const sy = clamp(by, 0, H - 1),
        sh = Math.min(bh, H - sy);
      ctx.drawImage(g.scene, 0, sy, W, sh, dx, sy, W, sh);
      ctx.fillStyle = 'rgba(220,235,255,0.07)';
      ctx.fillRect(0, sy, W, sh);
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = `rgba(255,255,255,${0.1 + Math.random() * 0.2})`;
        ctx.fillRect(Math.random() * W, sy + Math.random() * sh, 20 + Math.random() * 120, 1 * k);
      }
    }
  }
  // glitch strips (damage / big events)
  if (gl > 0.02) {
    const n = Math.ceil(gl * 6);
    for (let i = 0; i < n; i++) {
      const sy = Math.floor(Math.random() * H * 0.95);
      const sh = Math.floor((6 + Math.random() * 40 * gl) * k);
      const dx = (Math.random() - 0.5) * 70 * gl * k;
      ctx.drawImage(g.scene, 0, sy, W, Math.min(sh, H - sy), dx, sy, W, Math.min(sh, H - sy));
    }
    ctx.fillStyle = `rgba(255,40,60,${gl * 0.06})`;
    ctx.fillRect(0, 0, W, H);
  }
  // head-switching noise at the bottom
  {
    const bh = Math.floor(H * 0.03);
    const sy = H - bh;
    ctx.drawImage(g.scene, 0, sy, W, bh, (Math.random() - 0.5) * 22 * k, sy, W, bh);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, sy, W, bh);
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.35})`;
      ctx.fillRect(Math.random() * W, sy + Math.random() * bh, 10 + Math.random() * 90, 1.5 * k);
    }
  }
  // scanlines
  const period = Math.max(2, Math.round(3 * k));
  const key = `${period}`;
  if (!scanCache || scanCache.key !== key) {
    const c = makeCanvas(2, period);
    const x = c.getContext('2d')!;
    x.fillStyle = 'rgba(0,0,0,0.26)';
    x.fillRect(0, 0, 2, Math.max(1, Math.floor(period / 3)));
    scanCache = { key, pat: ctx.createPattern(c, 'repeat')! };
  }
  ctx.fillStyle = scanCache.pat;
  ctx.fillRect(0, 0, W, H);
  // noise
  if (!noiseCv) {
    noiseCv = makeCanvas(160, 90);
    noiseCtx = noiseCv.getContext('2d')!;
  }
  if (noiseFrame++ % 2 === 0 && noiseCtx) {
    const id = noiseCtx.createImageData(160, 90);
    const d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = (Math.random() * 255) | 0;
      d[i] = d[i + 1] = d[i + 2] = v;
      d[i + 3] = 255;
    }
    noiseCtx.putImageData(id, 0, 0);
  }
  ctx.globalAlpha = (g.lowFx ? 0.035 : 0.055) + gl * 0.12;
  ctx.globalCompositeOperation = g.lowFx ? 'source-over' : 'overlay';
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(noiseCv, 0, 0, W, H);
  ctx.imageSmoothingEnabled = true;
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  // cold wash + vignette
  ctx.fillStyle = 'rgba(70,120,170,0.05)';
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(vignette('cold', W, H), 0, 0, W, H);
}

function warmPost(g: Game) {
  const ctx = g.ctx;
  const W = g.W,
    H = g.H;
  ctx.drawImage(vignette('warm', W, H), 0, 0, W, H);
  ctx.fillStyle = 'rgba(255,170,90,0.045)';
  ctx.fillRect(0, 0, W, H);
}

// --------------------------------------------------------------------------------------------- interior
const scratchP: any = { x: 0, y: 0, moving: false, walkPhase: 0, aim: 0, swing: 0, swingDur: 0.2, recoil: 0, hurtFlash: 0, rollAng: 0 };

function renderInterior(g: Game) {
  const ctx = g.sctx;
  const W = g.W,
    H = g.H;
  const s = g.int;
  const t = g.time;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#2a1d14');
  bg.addColorStop(1, '#150f0b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  const thump = s.thump > 0 ? Math.sin(t * 70) * s.thump * 8 : 0;
  ctx.translate(W / 2 + g.shakeX + thump, H / 2 + s.offY + g.shakeY);
  ctx.scale(s.zoom, s.zoom);
  ctx.translate(-s.camx, -s.camy);
  const base = interiorBase();
  ctx.drawImage(base, -BASE_OFF.x, -BASE_OFF.y, base.width / BASE_OFF.s, base.height / BASE_OFF.s);
  drawWindows(ctx, g);
  // rugs
  for (const p of g.placed) if (DECOR[p.id].kind === 'rug') drawDecor(ctx, p.id, p.x, p.y, p.rot, t);
  // tv screen
  {
    const tx = 7 * CELL + 6,
      ty = 6;
    ctx.fillStyle = '#0c1014';
    ctx.fillRect(tx, ty, CELL - 12, 20);
    const on = g.hud ? true : true;
    if (on) {
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = `rgba(${150 + Math.random() * 100},${180 + Math.random() * 70},255,${0.35 + Math.random() * 0.4})`;
        ctx.fillRect(tx + 1 + Math.random() * 20, ty + 1 + Math.random() * 16, 4 + Math.random() * 14, 2);
      }
    }
  }
  // gun rack contents (owned guns)
  {
    const guns = g.owned.filter((id) => WEAPONS[id].kind !== 'melee');
    for (let i = 0; i < Math.min(3, guns.length); i++) {
      ctx.fillStyle = '#e8d6a8';
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(WEAPONS[guns[i]].icon, 10 * CELL + 12 + i * 10, -WALLH + 22);
    }
  }
  // floor decor sorted by y
  const floor = g.placed.filter((p) => DECOR[p.id].kind === 'floor').sort((a, b) => a.y - b.y);
  for (const p of floor) drawDecor(ctx, p.id, p.x, p.y, p.rot, t);
  // station highlight
  if (s.near && !s.arrange) {
    const st = s.near;
    ctx.strokeStyle = `rgba(255,226,160,${0.55 + Math.sin(t * 6) * 0.25})`;
    ctx.lineWidth = 2;
    rrect(ctx, st.x * CELL + 1, st.y * CELL + 1, st.w * CELL - 2, st.h * CELL - 2, 5);
    ctx.stroke();
  }
  // door status light: green = clear, amber = dead nearby, red = at the door
  {
    const thr = g.rvThreat();
    const col = thr.attacking > 0 ? '255,90,70' : thr.near > 0 ? '255,190,80' : '90,240,140';
    const lx = 10 * CELL - 18,
      ly = IH + 9;
    ctx.fillStyle = `rgba(${col},${0.75 + Math.sin(t * 4) * 0.2})`;
    ctx.beginPath();
    ctx.arc(lx, ly, 3.2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = `rgba(${col},0.18)`;
    ctx.beginPath();
    ctx.arc(lx, ly, 9 + Math.sin(t * 4) * 1.5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(80,50,20,0.85)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(8 * CELL + 14, IH + 8, 2.6, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = 'rgba(80,50,20,0.85)';
    ctx.fillRect(8 * CELL + 11.4, IH + 8, 5.2, 4.5);
  }
  // player
  if (!g.sleep) {
    scratchP.x = s.x;
    scratchP.y = s.y;
    scratchP.moving = s.moving;
    scratchP.walkPhase = s.phase;
    scratchP.aim = s.a;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.scale(1.2, 1.2);
    ctx.translate(-s.x, -s.y);
    drawPlayer(ctx, scratchP, 'fists', t, 0);
    ctx.restore();
  } else {
    // sleeping in bed
    const bx = 13 * CELL,
      by = 1 * CELL;
    ctx.fillStyle = '#e2b48c';
    ctx.beginPath();
    ctx.arc(bx + CELL * 3 - 40, by + 22, 9, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#d98b3a';
    ctx.fillRect(bx + 20, by + 14, CELL * 3 - 70, 16);
    ctx.fillStyle = '#2f7f86';
    ctx.fillRect(bx + 14, by + 8, CELL * 3 - 62, 28);
    ctx.font = `bold ${14 + Math.sin(t * 3) * 2}px sans-serif`;
    ctx.fillStyle = '#fff';
    ctx.fillText('z', bx + 30, by - 6 - ((t * 20) % 20));
    ctx.fillText('Z', bx + 48, by - 16 - ((t * 20) % 20));
  }
  // wall decor
  for (const p of g.placed) if (DECOR[p.id].kind === 'wall') drawDecor(ctx, p.id, p.x, 0, 0, t);
  // arrange overlays
  if (s.arrange) {
    ctx.strokeStyle = 'rgba(255,240,210,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= IW; x += CELL) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, IH);
    }
    for (let y = 0; y <= IH; y += CELL) {
      ctx.moveTo(0, y);
      ctx.lineTo(IW, y);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,240,210,0.07)';
    ctx.fillRect(0, -WALLH, IW, WALLH);
    // placed items outlines
    ctx.strokeStyle = 'rgba(255,220,150,0.35)';
    for (const p of g.placed) {
      const d = DECOR[p.id];
      if (d.kind === 'wall') ctx.strokeRect(p.x * CELL + 1, -WALLH + 1, d.w * CELL - 2, WALLH - 2);
      else {
        const [w, h] = dims(p.id, p.rot);
        ctx.strokeRect(p.x * CELL + 1, p.y * CELL + 1, w * CELL - 2, h * CELL - 2);
      }
    }
    if (s.held && s.hover) {
      const h = s.held;
      drawDecor(ctx, h.id, s.hover.cx, DECOR[h.id].kind === 'wall' ? 0 : s.hover.cy, h.rot, t, 0.8, s.valid ? 'rgba(80,255,140,0.28)' : 'rgba(255,60,60,0.35)');
    }
  }
  ctx.restore();
  drawInteriorLight(g);
  // sleep overlay
  if (g.sleep) {
    const sl = g.sleep;
    const a = sl.t < 1 ? sl.t : sl.t < 2.7 ? 1 : Math.max(0, 1 - (sl.t - 2.7) / 0.6);
    ctx.fillStyle = `rgba(6,8,18,${a * 0.96})`;
    ctx.fillRect(0, 0, W, H);
    if (a > 0.6) {
      ctx.globalAlpha = a;
      ctx.fillStyle = '#ffd9a0';
      ctx.textAlign = 'center';
      ctx.font = `bold ${Math.round(H * 0.06)}px "Trebuchet MS", sans-serif`;
      ctx.fillText(sl.done ? `Day ${g.day} — Good morning` : 'Sleeping...', W / 2, H / 2);
      ctx.font = `${Math.round(H * 0.03)}px monospace`;
      ctx.fillText(`${Math.floor(g.hours).toString().padStart(2, '0')}:${Math.floor((g.hours % 1) * 60).toString().padStart(2, '0')}`, W / 2, H / 2 + H * 0.07);
      ctx.globalAlpha = 1;
    }
  }
}

function drawWindows(ctx: CanvasRenderingContext2D, g: Game) {
  const d = g.daylight();
  const w = g.weather.cur;
  const sky = mixc([8, 14, 28], [150, 180, 205], d);
  const fl = g.weather.flash;
  const t = g.time;
  for (const [cx] of WINDOWS) {
    const x = cx * CELL,
      y = IH + 4,
      ww = 2 * CELL - 12,
      hh = WB - 9;
    ctx.fillStyle = rgba(mixc(sky, [230, 240, 255], fl * 0.8), 1);
    ctx.fillRect(x, y, ww, hh);
    if (w.fog > 0.2) {
      ctx.fillStyle = `rgba(190,200,210,${w.fog * 0.5})`;
      ctx.fillRect(x, y, ww, hh);
    }
    if (w.rain > 0.1) {
      ctx.strokeStyle = `rgba(210,225,240,${0.35 * w.rain})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < 7; i++) {
        const rx = x + ((i * 17 + t * 60 * (0.6 + (i % 3) * 0.3)) % ww);
        const ry = y + ((i * 11 + t * 40) % hh);
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 2, ry + 5);
      }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(x + 2, y + 1, ww * 0.35, hh - 2);
    ctx.strokeStyle = '#3a2616';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, ww, hh);
    ctx.beginPath();
    ctx.moveTo(x + ww / 2, y);
    ctx.lineTo(x + ww / 2, y + hh);
    ctx.stroke();
    // curtains
    ctx.fillStyle = 'rgba(180,70,80,0.85)';
    ctx.fillRect(x - 3, y - 1, 8, hh + 2);
    ctx.fillRect(x + ww - 5, y - 1, 8, hh + 2);
  }
  // zombie silhouettes outside near RV
  if (g.zombies.length) {
    let n = 0;
    for (const z of g.zombies) {
      if (z.dead || n > 4) continue;
      const dd = Math.hypot(z.x - g.rv.x, z.y - g.rv.y);
      if (dd < 120 && (z.state === 'chase' || z.state === 'windup' || z.state === 'recover')) {
        const wx = ((z.id * 83) % (IW - 120)) + 40;
        ctx.fillStyle = 'rgba(8,10,12,0.8)';
        ctx.beginPath();
        ctx.ellipse(wx, IH + 12 + Math.sin(t * 4 + z.id) * 1.5, 7, 4, 0, 0, TAU);
        ctx.fill();
        n++;
      }
    }
  }
}

function drawInteriorLight(g: Game) {
  const ctx = g.sctx;
  const W = g.W,
    H = g.H;
  const s = g.int;
  const d = g.daylight();
  const night = 1 - d;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // darkness overlay (warm)
  ctx.fillStyle = `rgba(28,12,6,${0.1 + night * 0.3})`;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2 + g.shakeX, H / 2 + s.offY + g.shakeY);
  ctx.scale(s.zoom, s.zoom);
  ctx.translate(-s.camx, -s.camy);
  ctx.globalCompositeOperation = 'lighter';
  const glow = (x: number, y: number, r: number, c: string, a: number) => {
    ctx.globalAlpha = a;
    ctx.drawImage(glowSprite(c), x - r, y - r, r * 2, r * 2);
  };
  const flick = 1 + Math.sin(g.time * 17) * 0.02;
  for (const [x, y] of ceilingLights()) glow(x, y, 190, 'rgba(255,190,110,0.85)', (0.38 + night * 0.12) * flick);
  for (const p of g.placed) {
    const dd = DECOR[p.id];
    if (!dd.light) continue;
    const gx = (p.x + dd.w / 2) * CELL,
      gy = dd.kind === 'wall' ? -WALLH / 2 : (p.y + dd.h / 2) * CELL;
    glow(gx, gy, dd.kind === 'wall' ? 120 : 130, dd.light === '#ff5fa2' ? 'rgba(255,95,162,0.8)' : dd.light === '#ff9acb' ? 'rgba(255,154,203,0.7)' : 'rgba(255,205,140,0.85)', 0.4 + night * 0.3);
  }
  // windshield cold light spill
  glow(0, IH / 2, 170, 'rgba(120,170,230,0.7)', 0.1 + d * 0.22);
  // bed lamp
  glow(13.4 * CELL, 1.2 * CELL, 90, 'rgba(255,200,120,0.8)', 0.25 + night * 0.2);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  // station glow when near
  void STATIONS;
  ctx.restore();
}

// --------------------------------------------------------------------------------------------- overlay (crisp)
function overlay(g: Game, inInterior: boolean) {
  const ctx = g.ctx;
  const W = g.W,
    H = g.H;
  const k = g.dpr * g.resScale;
  const p = g.p;
  // damage vignette
  if (g.hudDmg > 0.02 || (g.state === 'playing' && g.mode === 'foot' && p.hp < 30)) {
    const low = g.mode === 'foot' && p.hp < 30 ? (0.15 + Math.sin(g.time * 7) * 0.08) * (1 - p.hp / 30) : 0;
    const a = Math.max(g.hudDmg * 0.55, low);
    const gr = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.6);
    gr.addColorStop(0, 'rgba(180,0,0,0)');
    gr.addColorStop(1, `rgba(190,10,10,${a})`);
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, W, H);
  }
  if (!inInterior && g.mode === 'foot' && g.state === 'playing' && !g.panel) {
    if (!g.input.isTouch && g.input.mouse.inside) {
      // crosshair
      const sk = W / g.cssW;
      const mx = g.input.mouse.x * sk,
        my = g.input.mouse.y * sk;
      const w = g.weapon();
      const sp = w.kind === 'melee' ? 0.1 : w.spread * (p.moving ? 1.35 : 1);
      const r = (7 + sp * 60) * k;
      ctx.strokeStyle = g.fireHeld() ? 'rgba(255,120,90,0.95)' : 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.6 * k;
      ctx.beginPath();
      ctx.arc(mx, my, r, 0, TAU);
      ctx.moveTo(mx - r - 5 * k, my);
      ctx.lineTo(mx - r * 0.45, my);
      ctx.moveTo(mx + r * 0.45, my);
      ctx.lineTo(mx + r + 5 * k, my);
      ctx.moveTo(mx, my - r - 5 * k);
      ctx.lineTo(mx, my - r * 0.45);
      ctx.moveTo(mx, my + r * 0.45);
      ctx.lineTo(mx, my + r + 5 * k);
      ctx.stroke();
      if (p.reload > 0) {
        ctx.strokeStyle = '#ffd24a';
        ctx.lineWidth = 3 * k;
        ctx.beginPath();
        ctx.arc(mx, my, r + 8 * k, -Math.PI / 2, -Math.PI / 2 + (1 - p.reload / p.reloadMax) * TAU);
        ctx.stroke();
      }
    }
    // compass to RV
    const rv = g.rv;
    const sx = (rv.x - g.cam.x) * g.cam.zoom + W / 2;
    const sy = (rv.y - g.cam.y) * g.cam.zoom + H / 2;
    const pad = 46 * k;
    if (sx < pad || sx > W - pad || sy < pad || sy > H - pad) {
      const cx = W / 2,
        cy = H / 2;
      const a = Math.atan2(sy - cy, sx - cx);
      const ex = clamp(cx + Math.cos(a) * W, pad, W - pad),
        ey = clamp(cy + Math.sin(a) * H, pad + 40 * k, H - pad - 60 * k);
      const dd = Math.floor(Math.hypot(rv.x - p.x, rv.y - p.y) / PX_PER_M);
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(a);
      ctx.fillStyle = 'rgba(255,200,110,0.95)';
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 2 * k;
      ctx.beginPath();
      ctx.moveTo(14 * k, 0);
      ctx.lineTo(-8 * k, -9 * k);
      ctx.lineTo(-3 * k, 0);
      ctx.lineTo(-8 * k, 9 * k);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#ffe2b0';
      ctx.font = `bold ${11 * k}px monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(`RV ${dd}m`, ex, ey + 20 * k);
    }
  }
  // fade
  if (g.fade > 0.01) {
    ctx.fillStyle = `rgba(0,0,0,${Math.min(1, g.fade)})`;
    ctx.fillRect(0, 0, W, H);
  }
  void shade;
  void ZOMBIES;
  void CONTAINERS;
  void STOPS_M;
  void WB;
  void IH;
  void ({} as Building);
}


// --------------------------------------------------------------------------------------------- outside cam (picture-in-picture)
let pip: { cv: HTMLCanvasElement; ctx: CanvasRenderingContext2D; lcv: HTMLCanvasElement; lctx: CanvasRenderingContext2D } | null = null;

function drawPip(g: Game, dt: number) {
  if (g.state === 'menu' || g.int.arrange || g.sleep) return;
  const k = g.dpr * g.resScale;
  const cw = g.pipBig ? clamp(g.cssW * 0.5, 250, 560) : clamp(g.cssW * 0.3, 140, 290);
  const pw = Math.max(64, Math.floor(cw * k));
  const ph = Math.floor(pw * 0.64);
  if (!pip) {
    const cv = makeCanvas(pw, ph);
    const lcv = makeCanvas(Math.max(2, pw / 3), Math.max(2, ph / 3));
    pip = { cv, ctx: cv.getContext('2d', { alpha: false })!, lcv, lctx: lcv.getContext('2d')! };
  }
  if (pip.cv.width !== pw || pip.cv.height !== ph) {
    pip.cv.width = pw;
    pip.cv.height = ph;
    pip.lcv.width = Math.max(2, Math.floor(pw / 3));
    pip.lcv.height = Math.max(2, Math.floor(ph / 3));
  }
  if ((g.pipFrame++ & 1) === 0) {
    const sv = { W: g.W, H: g.H, scene: g.scene, sctx: g.sctx, lightCv: g.lightCv, lctx: g.lctx, cam: g.cam, sx: g.shakeX, sy: g.shakeY, sr: g.shakeR };
    g.W = pw;
    g.H = ph;
    g.scene = pip.cv;
    g.sctx = pip.ctx;
    g.lightCv = pip.lcv;
    g.lctx = pip.lctx;
    g.cam = { ...sv.cam, x: g.rv.x, y: g.rv.y, zoom: pw / 460 };
    g.shakeX = g.shakeY = g.shakeR = 0;
    g.pipping = true;
    try {
      renderWorld(g, dt * 2);
    } finally {
      g.pipping = false;
      g.W = sv.W;
      g.H = sv.H;
      g.scene = sv.scene;
      g.sctx = sv.sctx;
      g.lightCv = sv.lightCv;
      g.lctx = sv.lctx;
      g.cam = sv.cam;
      g.shakeX = sv.sx;
      g.shakeY = sv.sy;
      g.shakeR = sv.sr;
    }
  }
  const ctx = g.ctx;
  const m = 10 * k;
  const x = m,
    y = g.H - m - ph;
  const th = g.rvThreat();
  const hit = g.int.thump > 0 || g.siege > 0.4;
  const attacked = hit || th.attacking > 0;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  rrect(ctx, x, y, pw, ph, 8 * k);
  ctx.clip();
  ctx.drawImage(pip.cv, x, y);
  ctx.fillStyle = 'rgba(60,110,160,0.1)';
  ctx.fillRect(x, y, pw, ph);
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  for (let yy = y; yy < y + ph; yy += Math.max(2, 3 * k)) ctx.fillRect(x, yy, pw, Math.max(1, k));
  const vg = ctx.createRadialGradient(x + pw / 2, y + ph / 2, ph * 0.3, x + pw / 2, y + ph / 2, pw * 0.7);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,6,12,0.6)');
  ctx.fillStyle = vg;
  ctx.fillRect(x, y, pw, ph);
  ctx.restore();
  const blink = hit && Math.sin(g.time * 14) > 0;
  ctx.strokeStyle = blink ? 'rgba(255,70,60,0.95)' : attacked ? 'rgba(255,150,110,0.9)' : th.near > 0 ? 'rgba(255,200,110,0.8)' : 'rgba(130,230,160,0.75)';
  ctx.lineWidth = 2 * k;
  rrect(ctx, x, y, pw, ph, 8 * k);
  ctx.stroke();
  ctx.font = `bold ${Math.max(8, 9 * k)}px "Courier New", monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#eaf6ff';
  ctx.shadowColor = 'rgba(0,0,0,0.9)';
  ctx.shadowBlur = 3;
  ctx.fillText((Math.sin(g.time * 3) > 0 ? '● ' : '○ ') + 'OUTSIDE' + (g.pipBig ? '  ⛶' : ''), x + 6 * k, y + 5 * k);
  ctx.textBaseline = 'bottom';
  if (attacked) {
    ctx.fillStyle = '#ffa08a';
    ctx.fillText('🔒 ' + (th.attacking || 1) + ' AT THE DOOR', x + 6 * k, y + ph - 5 * k);
  } else if (th.near > 0) {
    ctx.fillStyle = '#ffd98a';
    ctx.fillText('🔒 ' + th.near + ' NEARBY', x + 6 * k, y + ph - 5 * k);
  } else {
    ctx.fillStyle = '#9dffbf';
    ctx.fillText('✔ ALL CLEAR', x + 6 * k, y + ph - 5 * k);
  }
  ctx.shadowBlur = 0;
}
