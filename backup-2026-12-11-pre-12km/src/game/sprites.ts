import type { Building, Container, Prop, Zombie } from './types';
import { RARITY_COLOR } from './types';
import { CONTAINERS, ITEMS, WEAPONS, ZOMBIES, itemDef } from './data';
import { TAU, makeCanvas, mulberry, rrect, shade } from './util';

const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

// ------------------------------------------------------------------------------------------------ light sprites
let _light: HTMLCanvasElement | null = null;
let _cone: HTMLCanvasElement | null = null;
export function lightSprite(): HTMLCanvasElement {
  if (_light) return _light;
  const c = makeCanvas(256, 256);
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.6)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.16)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 256, 256);
  return (_light = c);
}
/** cone pointing up: apex at (128, 508), length 508 */
export function coneSprite(): HTMLCanvasElement {
  if (_cone) return _cone;
  const c = makeCanvas(256, 512);
  const x = c.getContext('2d')!;
  try {
    (x as any).filter = 'blur(7px)';
  } catch {
    /* ignore */
  }
  x.save();
  x.beginPath();
  const half = Math.tan(0.46) * 500;
  x.moveTo(128, 508);
  x.lineTo(128 - half * 0.5, 8);
  x.lineTo(128 + half * 0.5, 8);
  x.closePath();
  x.clip();
  const g = x.createRadialGradient(128, 508, 20, 128, 508, 500);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.6)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 256, 512);
  x.restore();
  return (_cone = c);
}

// ------------------------------------------------------------------------------------------------ patterns
export function makePatterns(ctx: CanvasRenderingContext2D) {
  const rng = mulberry(777);
  const grass = makeCanvas(256, 256);
  let x = grass.getContext('2d')!;
  x.fillStyle = '#26352f';
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 500; i++) {
    x.fillStyle = rng() < 0.5 ? 'rgba(10,25,20,0.25)' : 'rgba(80,110,95,0.14)';
    const s = 2 + rng() * 6;
    x.beginPath();
    x.ellipse(rng() * 256, rng() * 256, s, s * 0.6, rng() * 3, 0, TAU);
    x.fill();
  }
  x.strokeStyle = 'rgba(90,130,105,0.22)';
  x.lineWidth = 1;
  for (let i = 0; i < 260; i++) {
    const px = rng() * 256,
      py = rng() * 256;
    x.beginPath();
    x.moveTo(px, py);
    x.lineTo(px + (rng() - 0.5) * 4, py - 3 - rng() * 4);
    x.stroke();
  }
  const asphalt = makeCanvas(256, 256);
  x = asphalt.getContext('2d')!;
  x.fillStyle = '#383b42';
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    x.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.18)' : 'rgba(180,190,210,0.07)';
    x.fillRect(rng() * 256, rng() * 256, 1 + rng() * 2, 1 + rng() * 2);
  }
  for (let i = 0; i < 6; i++) {
    x.fillStyle = 'rgba(0,0,0,0.1)';
    x.beginPath();
    x.ellipse(rng() * 256, rng() * 256, 20 + rng() * 40, 8 + rng() * 14, rng() * 3, 0, TAU);
    x.fill();
  }
  const fog = makeCanvas(512, 512);
  x = fog.getContext('2d')!;
  for (let i = 0; i < 46; i++) {
    const px = rng() * 512,
      py = rng() * 512,
      r = 50 + rng() * 90;
    for (const ox of [-512, 0, 512])
      for (const oy of [-512, 0, 512]) {
        const g = x.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, r);
        g.addColorStop(0, 'rgba(200,215,225,0.13)');
        g.addColorStop(1, 'rgba(200,215,225,0)');
        x.fillStyle = g;
        x.fillRect(px + ox - r, py + oy - r, r * 2, r * 2);
      }
  }
  return {
    grass: ctx.createPattern(grass, 'repeat')!,
    asphalt: ctx.createPattern(asphalt, 'repeat')!,
    fog: ctx.createPattern(fog, 'repeat')!,
  };
}

// ------------------------------------------------------------------------------------------------ trees, rocks, cars
const treeCache: Record<string, HTMLCanvasElement> = {};
export function treeSprite(kind: string, v: number): HTMLCanvasElement {
  const key = kind + v;
  if (treeCache[key]) return treeCache[key];
  const S = 112;
  const c = makeCanvas(S * 2, S * 2);
  const x = c.getContext('2d')!;
  x.scale(2, 2);
  x.translate(S / 2, S / 2);
  const rng = mulberry(100 + v * 31 + (kind === 'pine' ? 7 : 0));
  const R = kind === 'pine' ? 26 + v * 4 : 30 + v * 5;
  // shadow
  x.fillStyle = 'rgba(0,0,0,0.3)';
  x.beginPath();
  x.ellipse(5, 6, R * 0.95, R * 0.85, 0, 0, TAU);
  x.fill();
  if (kind === 'pine') {
    const layers = 4;
    for (let l = 0; l < layers; l++) {
      const rad = R * (1 - l * 0.2);
      const pts = 9;
      x.beginPath();
      for (let i = 0; i < pts * 2; i++) {
        const a = (i / (pts * 2)) * TAU + l * 0.3;
        const rr2 = i % 2 === 0 ? rad : rad * 0.55;
        const px = Math.cos(a) * rr2,
          py = Math.sin(a) * rr2;
        if (i === 0) x.moveTo(px, py);
        else x.lineTo(px, py);
      }
      x.closePath();
      x.fillStyle = shade('#1b3a2c', l * 0.1);
      x.fill();
      x.strokeStyle = 'rgba(0,0,0,0.25)';
      x.stroke();
    }
    x.fillStyle = '#5b4632';
    x.beginPath();
    x.arc(0, 0, 2.5, 0, TAU);
    x.fill();
  } else {
    const blobs = 7;
    const bl: number[][] = [];
    for (let i = 0; i < blobs; i++) {
      const a = (i / blobs) * TAU + rng();
      bl.push([Math.cos(a) * R * 0.45, Math.sin(a) * R * 0.45, R * (0.5 + rng() * 0.25)]);
    }
    bl.push([0, 0, R * 0.7]);
    x.fillStyle = '#18301f';
    for (const b of bl) {
      x.beginPath();
      x.arc(b[0], b[1], b[2], 0, TAU);
      x.fill();
    }
    x.fillStyle = '#244b30';
    for (const b of bl) {
      x.beginPath();
      x.arc(b[0] - 2, b[1] - 3, b[2] * 0.78, 0, TAU);
      x.fill();
    }
    x.fillStyle = '#34663f';
    for (const b of bl) {
      x.beginPath();
      x.arc(b[0] - 4, b[1] - 6, b[2] * 0.4, 0, TAU);
      x.fill();
    }
  }
  return (treeCache[key] = c);
}

const rockCache: Record<string, HTMLCanvasElement> = {};
export function rockSprite(v: number): HTMLCanvasElement {
  if (rockCache[v]) return rockCache[v];
  const c = makeCanvas(96, 96);
  const x = c.getContext('2d')!;
  x.translate(48, 48);
  const rng = mulberry(55 + v * 9);
  const pts: number[][] = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    const r = 30 + rng() * 10;
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  x.fillStyle = 'rgba(0,0,0,0.3)';
  x.beginPath();
  x.ellipse(4, 5, 36, 32, 0, 0, TAU);
  x.fill();
  const path = () => {
    x.beginPath();
    pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])));
    x.closePath();
  };
  path();
  x.fillStyle = '#4b5057';
  x.fill();
  x.save();
  x.translate(-3, -4);
  x.scale(0.8, 0.8);
  path();
  x.fillStyle = '#6a7079';
  x.fill();
  x.restore();
  x.strokeStyle = 'rgba(0,0,0,0.4)';
  x.lineWidth = 1.5;
  x.beginPath();
  x.moveTo(-10, -4);
  x.lineTo(2, 8);
  x.lineTo(10, 4);
  x.stroke();
  return (rockCache[v] = c);
}

export const CAR_COLORS = ['#6e7b8b', '#8a4a45', '#4d6a58', '#b0a47a', '#3f4b63', '#7b7b7b'];
const carCache: Record<number, HTMLCanvasElement> = {};
export function carSprite(v: number): HTMLCanvasElement {
  v = ((v % 6) + 6) % 6;
  if (carCache[v]) return carCache[v];
  const W = 44,
    H = 76;
  const c = makeCanvas(W * 2, H * 2);
  const x = c.getContext('2d')!;
  x.scale(2, 2);
  x.translate(W / 2, H / 2);
  const col = CAR_COLORS[v];
  x.fillStyle = 'rgba(0,0,0,0.35)';
  rrect(x, -14, -26, 34, 64, 8);
  x.fill();
  // wheels
  x.fillStyle = '#111';
  for (const [wx, wy] of [[-17, -19], [17, -19], [-17, 20], [17, 20]]) {
    rrect(x, wx - 3, wy - 7, 6, 14, 2);
    x.fill();
  }
  x.fillStyle = col;
  rrect(x, -15, -31, 30, 62, 8);
  x.fill();
  x.strokeStyle = 'rgba(0,0,0,0.5)';
  x.lineWidth = 1;
  x.stroke();
  // hood & trunk
  x.fillStyle = shade(col, 0.1);
  rrect(x, -12, -28, 24, 17, 5);
  x.fill();
  rrect(x, -12, 18, 24, 11, 4);
  x.fill();
  // cabin glass
  x.fillStyle = '#1b2430';
  rrect(x, -12, -11, 24, 29, 5);
  x.fill();
  x.fillStyle = shade(col, -0.12);
  rrect(x, -11, -6, 22, 20, 4);
  x.fill();
  x.fillStyle = 'rgba(160,190,220,0.25)';
  x.beginPath();
  x.moveTo(-10, -10);
  x.lineTo(2, -10);
  x.lineTo(-6, -5);
  x.lineTo(-10, -5);
  x.fill();
  // rust & dents
  const rng = mulberry(v * 17 + 3);
  x.fillStyle = 'rgba(110,60,30,0.35)';
  for (let i = 0; i < 4; i++) {
    x.beginPath();
    x.ellipse(-10 + rng() * 20, -26 + rng() * 52, 2 + rng() * 3, 1.5 + rng() * 2.5, rng() * 3, 0, TAU);
    x.fill();
  }
  // lights
  x.fillStyle = '#c9c28a';
  x.fillRect(-12, -31, 5, 2);
  x.fillRect(7, -31, 5, 2);
  x.fillStyle = '#7a1f1f';
  x.fillRect(-12, 29, 5, 2);
  x.fillRect(7, 29, 5, 2);
  return (carCache[v] = c);
}

// ------------------------------------------------------------------------------------------------ item icons
const iconCache: Record<string, HTMLCanvasElement> = {};
export function itemIcon(id: string): HTMLCanvasElement {
  if (iconCache[id]) return iconCache[id];
  const def = itemDef(id);
  const c = makeCanvas(64, 64);
  const x = c.getContext('2d')!;
  const col = RARITY_COLOR[def.rarity];
  const g = x.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(10,14,20,0.92)');
  g.addColorStop(1, 'rgba(10,14,20,0.8)');
  x.fillStyle = g;
  x.beginPath();
  x.arc(32, 32, 28, 0, TAU);
  x.fill();
  x.strokeStyle = col;
  x.lineWidth = 4;
  x.stroke();
  x.font = `30px ${EMOJI_FONT}`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(def.icon, 32, 34);
  return (iconCache[id] = c);
}

// ------------------------------------------------------------------------------------------------ RV sprite
export interface RvLook {
  paint: string;
  armor: number;
  bull: number;
  tires: number;
  lights: number;
  engine: number;
}
const rvCache: Record<string, HTMLCanvasElement> = {};
export const RV_W = 56;
export const RV_L = 120;
export function rvSprite(look: RvLook): HTMLCanvasElement {
  const key = `${look.paint}|${look.armor}|${look.bull}|${look.tires}|${look.lights}|${look.engine}`;
  if (rvCache[key]) return rvCache[key];
  const SW = 96,
    SH = 170;
  const c = makeCanvas(SW * 2, SH * 2);
  const x = c.getContext('2d')!;
  x.scale(2, 2);
  x.translate(SW / 2, SH / 2);
  const L = 56; // half length
  const Wd = 26; // half width
  // shadow
  x.fillStyle = 'rgba(0,0,0,0.38)';
  rrect(x, -Wd + 4, -L + 6, Wd * 2 + 4, L * 2 + 2, 12);
  x.fill();
  // wheels
  const ww = 6 + look.tires * 1.5;
  const wl = 20 + look.tires * 2;
  x.fillStyle = '#0c0c0e';
  for (const wy of [-34, 30]) {
    rrect(x, -Wd - ww + 3, wy - wl / 2, ww, wl, 2);
    x.fill();
    rrect(x, Wd - 3, wy - wl / 2, ww, wl, 2);
    x.fill();
    if (look.tires) {
      x.fillStyle = '#25252a';
      for (let i = 0; i < 4; i++) {
        x.fillRect(-Wd - ww + 3, wy - wl / 2 + 2 + i * 5, ww, 1.5);
        x.fillRect(Wd - 3, wy - wl / 2 + 2 + i * 5, ww, 1.5);
      }
      x.fillStyle = '#0c0c0e';
    }
  }
  // body
  const body = look.paint;
  x.fillStyle = shade(body, -0.35);
  rrect(x, -Wd, -L, Wd * 2, L * 2, 11);
  x.fill();
  x.fillStyle = body;
  rrect(x, -Wd + 2, -L + 2, Wd * 2 - 4, L * 2 - 4, 10);
  x.fill();
  // cab roof slope (front)
  const g = x.createLinearGradient(0, -L, 0, -L + 30);
  g.addColorStop(0, shade(body, -0.2));
  g.addColorStop(1, shade(body, 0.05));
  x.fillStyle = g;
  rrect(x, -Wd + 2, -L + 2, Wd * 2 - 4, 30, 10);
  x.fill();
  // windshield
  const wg = x.createLinearGradient(-Wd, -L + 6, Wd, -L + 22);
  wg.addColorStop(0, '#1b2a3e');
  wg.addColorStop(0.5, '#33506f');
  wg.addColorStop(1, '#16222f');
  x.fillStyle = wg;
  x.beginPath();
  x.moveTo(-Wd + 5, -L + 20);
  x.lineTo(-Wd + 8, -L + 6);
  x.lineTo(Wd - 8, -L + 6);
  x.lineTo(Wd - 5, -L + 20);
  x.closePath();
  x.fill();
  x.fillStyle = 'rgba(190,220,255,0.25)';
  x.beginPath();
  x.moveTo(-Wd + 9, -L + 8);
  x.lineTo(-2, -L + 8);
  x.lineTo(-10, -L + 19);
  x.lineTo(-Wd + 7, -L + 19);
  x.fill();
  // roof details
  x.strokeStyle = shade(body, -0.25);
  x.lineWidth = 1;
  x.beginPath();
  x.moveTo(-Wd + 4, -L + 32);
  x.lineTo(Wd - 4, -L + 32);
  x.stroke();
  // solar panel
  x.fillStyle = '#1d2c4a';
  rrect(x, -18, -14, 36, 28, 2);
  x.fill();
  x.strokeStyle = 'rgba(140,170,220,0.45)';
  for (let i = 1; i < 4; i++) {
    x.beginPath();
    x.moveTo(-18 + i * 9, -14);
    x.lineTo(-18 + i * 9, 14);
    x.stroke();
  }
  for (let i = 1; i < 3; i++) {
    x.beginPath();
    x.moveTo(-18, -14 + i * 9.3);
    x.lineTo(18, -14 + i * 9.3);
    x.stroke();
  }
  // AC unit
  x.fillStyle = '#b8bec6';
  rrect(x, -12, 20, 24, 20, 3);
  x.fill();
  x.fillStyle = '#7e858e';
  x.beginPath();
  x.arc(0, 30, 7, 0, TAU);
  x.fill();
  x.strokeStyle = '#4c5159';
  x.beginPath();
  x.moveTo(-6, 30);
  x.lineTo(6, 30);
  x.moveTo(0, 24);
  x.lineTo(0, 36);
  x.stroke();
  // skylight (warm)
  x.fillStyle = '#ffd9a0';
  rrect(x, -9, -34, 18, 12, 3);
  x.fill();
  x.strokeStyle = 'rgba(80,60,30,0.6)';
  x.strokeRect(-9, -34, 18, 12);
  // vents
  x.fillStyle = '#9aa1ab';
  x.fillRect(-20, 46, 6, 6);
  x.fillRect(14, 46, 6, 6);
  // rear ladder
  x.strokeStyle = '#666c75';
  x.lineWidth = 1.2;
  x.beginPath();
  x.moveTo(-5, L - 6);
  x.lineTo(-5, L - 18);
  x.moveTo(5, L - 6);
  x.lineTo(5, L - 18);
  for (let i = 0; i < 4; i++) {
    x.moveTo(-5, L - 8 - i * 3.3);
    x.lineTo(5, L - 8 - i * 3.3);
  }
  x.stroke();
  // side stripe
  x.fillStyle = shade(body, -0.25);
  x.fillRect(-Wd + 2, -2, 3, 38);
  x.fillRect(Wd - 5, -2, 3, 38);
  x.fillStyle = '#e8803a';
  x.fillRect(-Wd + 2, 38, 3, 8);
  x.fillRect(Wd - 5, 38, 3, 8);
  // door (right side)
  x.strokeStyle = 'rgba(30,25,20,0.75)';
  x.lineWidth = 1.2;
  rrect(x, Wd - 4, 6, 3, 22, 1);
  x.stroke();
  // mirrors
  x.fillStyle = '#16181c';
  x.fillRect(-Wd - 5, -L + 16, 5, 7);
  x.fillRect(Wd, -L + 16, 5, 7);
  // lights
  x.fillStyle = '#fff3c4';
  rrect(x, -Wd + 3, -L + 1, 9, 4, 1.5);
  x.fill();
  rrect(x, Wd - 12, -L + 1, 9, 4, 1.5);
  x.fill();
  x.fillStyle = '#c42424';
  rrect(x, -Wd + 3, L - 5, 9, 4, 1.5);
  x.fill();
  rrect(x, Wd - 12, L - 5, 9, 4, 1.5);
  x.fill();
  // upgrades
  if (look.engine) {
    x.fillStyle = '#2a2d33';
    rrect(x, -10, -L + 36, 20, 4, 1);
    x.fill();
    x.fillStyle = '#9aa';
    for (let i = 0; i < look.engine; i++) x.fillRect(-8 + i * 7, L - 3, 5, 5);
  }
  if (look.lights) {
    x.fillStyle = '#20232a';
    rrect(x, -18, -L + 34, 36, 5, 2);
    x.fill();
    x.fillStyle = '#fff6d0';
    for (let i = 0; i < 4 + look.lights * 2; i++) x.fillRect(-16 + (i * 32) / (3 + look.lights * 2), -L + 35, 3, 3);
  }
  if (look.armor) {
    x.fillStyle = '#3b4048';
    const n = look.armor;
    for (const sx of [-Wd + 1, Wd - 6]) {
      for (let i = 0; i < 2 + n * 2; i++) {
        const py = -26 + i * (54 / (1 + n * 2));
        rrect(x, sx, py, 5, 10 + n * 2, 1);
        x.fill();
      }
    }
    x.fillStyle = '#8b929c';
    for (const sx of [-Wd + 3, Wd - 4]) for (let i = 0; i < 6; i++) x.fillRect(sx, -24 + i * 9, 1.5, 1.5);
    if (n >= 2) {
      x.fillStyle = '#30343b';
      rrect(x, -Wd + 6, -L + 6, 6, 18, 2);
      x.fill();
      rrect(x, Wd - 12, -L + 6, 6, 18, 2);
      x.fill();
    }
    if (n >= 3) {
      x.fillStyle = '#4a4f58';
      rrect(x, -Wd + 2, L - 26, Wd * 2 - 4, 14, 2);
      x.fill();
      x.fillStyle = '#9aa0a8';
      for (let i = 0; i < 6; i++) {
        x.beginPath();
        x.moveTo(-20 + i * 8, L - 12);
        x.lineTo(-17 + i * 8, L - 17);
        x.lineTo(-14 + i * 8, L - 12);
        x.fill();
      }
    }
  }
  if (look.bull) {
    x.fillStyle = '#17191d';
    rrect(x, -Wd - 2, -L - 7, Wd * 2 + 4, 6, 2);
    x.fill();
    x.fillStyle = '#7d848e';
    for (let i = 0; i < 7; i++) x.fillRect(-Wd + i * ((Wd * 2 - 3) / 6), -L - 6, 3, 4);
    if (look.bull >= 2) {
      x.fillStyle = '#b0b7c0';
      for (let i = 0; i < 6; i++) {
        x.beginPath();
        x.moveTo(-Wd + 2 + i * 9, -L - 7);
        x.lineTo(-Wd + 5 + i * 9, -L - 13);
        x.lineTo(-Wd + 8 + i * 9, -L - 7);
        x.fill();
      }
    }
  }
  return (rvCache[key] = c);
}

export function drawTurret(ctx: CanvasRenderingContext2D, level: number, aim: number, kick: number) {
  ctx.save();
  ctx.translate(0, -2);
  ctx.fillStyle = '#2a2e35';
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#6c737d';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.rotate(aim);
  ctx.fillStyle = '#434a54';
  rrect(ctx, -5, -5, 10, 10, 2);
  ctx.fill();
  ctx.fillStyle = '#15181c';
  const off = level >= 2 ? [-2.6, 2.6] : [0];
  for (const o of off) ctx.fillRect(2 - kick, o - 1, 15, 2);
  ctx.fillStyle = '#e8803a';
  ctx.beginPath();
  ctx.arc(-2, 0, 1.6, 0, TAU);
  ctx.fill();
  ctx.restore();
}

// ------------------------------------------------------------------------------------------------ player
export function drawPlayer(ctx: CanvasRenderingContext2D, p: any, weaponId: string, t: number, rollT: number) {
  const r = 10;
  const w = WEAPONS[weaponId];
  const moving = p.moving;
  const ph = p.walkPhase;
  ctx.save();
  ctx.translate(p.x, p.y);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(2, 4, r * 1.1, r * 0.9, 0, 0, TAU);
  ctx.fill();
  const rolling = rollT > 0;
  if (rolling) {
    ctx.rotate(p.rollAng + (1 - rollT / 0.24) * TAU * 1.0);
    const sq = 0.85;
    ctx.scale(1, sq);
  } else ctx.rotate(p.aim);
  const flash = p.hurtFlash > 0;
  const jacket = flash ? '#ffffff' : '#d98b3a';
  // feet
  if (!rolling) {
    ctx.fillStyle = '#2a2420';
    const s = moving ? Math.sin(ph) * 5 : 0;
    ctx.beginPath();
    ctx.ellipse(s, -5, 4.5, 3, 0, 0, TAU);
    ctx.ellipse(-s, 5, 4.5, 3, 0, 0, TAU);
    ctx.fill();
  }
  // backpack
  ctx.fillStyle = flash ? '#fff' : '#3d4a3a';
  rrect(ctx, -r - 3, -6.5, 9, 13, 3);
  ctx.fill();
  ctx.fillStyle = '#c75a2b';
  ctx.fillRect(-r - 2, -2, 3, 4);
  // arms + weapon
  const swing = p.swing > 0 ? 1 - p.swing / p.swingDur : 0;
  if (w.kind === 'melee' && weaponId !== 'fists') {
    const a = p.swing > 0 ? -1.2 + swing * 2.6 : -0.4;
    ctx.save();
    ctx.translate(4, 6);
    ctx.rotate(a);
    ctx.strokeStyle = jacket;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(10, -6);
    ctx.stroke();
    drawMeleeWeapon(ctx, weaponId);
    ctx.restore();
    ctx.strokeStyle = jacket;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(3, -6);
    ctx.lineTo(10, -4);
    ctx.stroke();
  } else if (weaponId === 'fists') {
    const k = p.swing > 0 ? Math.sin(swing * Math.PI) * 8 : 0;
    ctx.strokeStyle = jacket;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2, -7);
    ctx.lineTo(10 + k, -5);
    ctx.moveTo(2, 7);
    ctx.lineTo(10 - k * 0.2, 5);
    ctx.stroke();
  } else {
    const kick = p.recoil || 0;
    ctx.strokeStyle = jacket;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2, -7);
    ctx.lineTo(13 - kick, -1);
    ctx.moveTo(2, 7);
    ctx.lineTo(11 - kick, 2);
    ctx.stroke();
    ctx.translate(-kick, 0);
    drawGun(ctx, weaponId);
  }
  // torso
  ctx.fillStyle = jacket;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.72, r * 1.08, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = flash ? '#fff' : '#b06a26';
  ctx.fillRect(-1, -r * 1.05, 2, r * 2.1);
  // head
  ctx.fillStyle = flash ? '#fff' : '#e2b48c';
  ctx.beginPath();
  ctx.arc(2, 0, 6.2, 0, TAU);
  ctx.fill();
  ctx.fillStyle = flash ? '#fff' : '#2f3b52';
  ctx.beginPath();
  ctx.arc(0.5, 0, 6.4, Math.PI * 0.55, Math.PI * 1.45);
  ctx.fill();
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath();
  ctx.arc(7.6, 0, 1.6, 0, TAU);
  ctx.fill();
  ctx.restore();
  void t;
}

function drawMeleeWeapon(ctx: CanvasRenderingContext2D, id: string) {
  ctx.save();
  ctx.translate(10, -6);
  ctx.rotate(-0.15);
  if (id === 'crowbar') {
    ctx.strokeStyle = '#8c2f2f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-2, 0);
    ctx.lineTo(26, 0);
    ctx.lineTo(30, 4);
    ctx.stroke();
  } else if (id === 'bat') {
    ctx.fillStyle = '#9b7442';
    ctx.beginPath();
    ctx.moveTo(-2, -1.5);
    ctx.lineTo(18, -2);
    ctx.lineTo(30, -4.5);
    ctx.lineTo(32, 4.5);
    ctx.lineTo(18, 2);
    ctx.lineTo(-2, 1.5);
    ctx.fill();
    ctx.fillStyle = '#ccc';
    for (let i = 0; i < 4; i++) ctx.fillRect(22 + i * 3, -5.5, 1.2, 2);
  } else if (id === 'axe') {
    ctx.strokeStyle = '#7a5530';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-3, 0);
    ctx.lineTo(30, 0);
    ctx.stroke();
    ctx.fillStyle = '#c9ccd2';
    ctx.beginPath();
    ctx.moveTo(24, -2);
    ctx.lineTo(34, -9);
    ctx.lineTo(36, 6);
    ctx.lineTo(24, 2);
    ctx.fill();
    ctx.fillStyle = '#9b2323';
    ctx.fillRect(24, -2, 4, 4);
  }
  ctx.restore();
}

function drawGun(ctx: CanvasRenderingContext2D, id: string) {
  ctx.save();
  ctx.translate(10, 0);
  ctx.fillStyle = '#1a1c20';
  switch (id) {
    case 'pistol':
      ctx.fillRect(0, -2, 12, 4);
      ctx.fillStyle = '#3a3e46';
      ctx.fillRect(0, -2, 6, 4);
      break;
    case 'revolver':
      ctx.fillRect(0, -2, 15, 4);
      ctx.fillStyle = '#6b7079';
      ctx.beginPath();
      ctx.arc(3, 0, 3.2, 0, TAU);
      ctx.fill();
      break;
    case 'smg':
      ctx.fillRect(0, -2.5, 16, 5);
      ctx.fillStyle = '#3a3e46';
      ctx.fillRect(4, 2, 3, 6);
      ctx.fillRect(-4, -1.5, 5, 3);
      break;
    case 'shotgun':
      ctx.fillRect(-2, -2.5, 26, 5);
      ctx.fillStyle = '#7a5530';
      ctx.fillRect(-6, -2.5, 8, 5);
      ctx.fillRect(10, 2, 8, 2.5);
      break;
    case 'rifle':
      ctx.fillRect(0, -2, 30, 4);
      ctx.fillStyle = '#7a5530';
      ctx.fillRect(-8, -2.5, 11, 5);
      ctx.fillStyle = '#4b6a8a';
      ctx.fillRect(10, -4.5, 8, 2.5);
      break;
    case 'flamer':
      ctx.fillRect(0, -3, 20, 6);
      ctx.fillStyle = '#b8402a';
      ctx.fillRect(-6, -4, 8, 8);
      ctx.fillStyle = '#ffb84a';
      ctx.fillRect(20, -1.4, 3, 2.8);
      break;
    default:
      ctx.fillRect(0, -2, 12, 4);
  }
  ctx.restore();
}

// ------------------------------------------------------------------------------------------------ zombies
export function drawZombie(ctx: CanvasRenderingContext2D, z: Zombie, t: number, nearPlayer: boolean) {
  const def = ZOMBIES[z.type];
  const r = z.r;
  const flash = z.flash > 0;
  const skin = flash ? '#ffffff' : def.skin;
  const cloth = flash ? '#ffffff' : def.cloth;
  const rise = z.spawnT > 0 ? 1 - z.spawnT / 0.6 : 1;
  ctx.save();
  ctx.translate(z.x, z.y);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(2, 3, r * 1.15, r * 0.95, 0, 0, TAU);
  ctx.fill();
  ctx.rotate(z.a);
  if (rise < 1) ctx.scale(0.5 + rise * 0.5, 0.5 + rise * 0.5);
  const ph = z.phase;
  const windup = z.state === 'windup';
  const reach = windup ? 1 + Math.sin(Math.min(1, 1 - z.t / def.windup) * Math.PI) * 0.0 : 1;
  const lunge = windup ? Math.min(1, 1 - z.t / Math.max(0.01, def.windup)) : 0;
  const armSw = Math.sin(ph) * 0.18;
  const armLen = r * (z.type === 'crawler' ? 1.5 : 1.55) * reach + lunge * 6;
  const T = z.type;
  ctx.lineCap = 'round';
  if (T === 'crawler') {
    ctx.fillStyle = cloth;
    ctx.beginPath();
    ctx.ellipse(-2, 0, r * 1.35, r * 0.8, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = skin;
    ctx.lineWidth = r * 0.5;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(r * 0.3, s * r * 0.6);
      ctx.lineTo(r * 0.3 + armLen * (0.7 + Math.sin(ph + (s > 0 ? 0 : Math.PI)) * 0.3), s * r * 0.9);
      ctx.stroke();
    }
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(r * 0.9, 0, r * 0.62, 0, TAU);
    ctx.fill();
  } else {
    // arms
    ctx.strokeStyle = skin;
    ctx.lineWidth = r * (T === 'brute' ? 0.62 : 0.42);
    const ax = r * 0.1;
    for (const s of [-1, 1]) {
      const bob = s * armSw + (T === 'runner' ? s * Math.sin(ph) * 0.35 : 0);
      ctx.beginPath();
      ctx.moveTo(ax, s * r * 0.85);
      ctx.lineTo(ax + Math.cos(bob) * armLen, s * r * 0.85 * (T === 'brute' ? 1.15 : 0.7) + Math.sin(bob) * armLen * 0.5);
      ctx.stroke();
    }
    // body
    ctx.fillStyle = cloth;
    ctx.beginPath();
    if (T === 'bloater') ctx.ellipse(0, 0, r * 1.0, r * 1.05, 0, 0, TAU);
    else if (T === 'runner') ctx.ellipse(1, 0, r * 0.85, r * 1.0, 0, 0, TAU);
    else ctx.ellipse(0, 0, r * 0.9, r * 1.1, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    if (T === 'bloater') {
      ctx.fillStyle = flash ? '#fff' : 'rgba(180,220,90,0.8)';
      const pulse = 1 + Math.sin(t * 6 + z.id) * 0.12;
      for (let i = 0; i < 5; i++) {
        const a = i * 1.3 + z.id;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.55, r * 0.26 * pulse, 0, TAU);
        ctx.fill();
      }
    } else if (T === 'brute') {
      ctx.fillStyle = flash ? '#fff' : '#26211f';
      ctx.beginPath();
      ctx.ellipse(-2, -r * 0.8, r * 0.55, r * 0.4, 0, 0, TAU);
      ctx.ellipse(-2, r * 0.8, r * 0.55, r * 0.4, 0, 0, TAU);
      ctx.fill();
    } else if (T === 'riot') {
      ctx.fillStyle = flash ? '#fff' : '#8d99ab';
      rrect(ctx, r * 0.9, -r * 0.95, 5, r * 1.9, 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(200,230,255,0.35)';
      ctx.fillRect(r * 0.9 + 1, -r * 0.7, 2, r * 1.4);
    } else if (T === 'spitter') {
      const g = 0.6 + Math.sin(t * 5 + z.id) * 0.3;
      ctx.fillStyle = flash ? '#fff' : `rgba(150,255,80,${g})`;
      ctx.beginPath();
      ctx.arc(r * 0.35, 0, r * 0.7, 0, TAU);
      ctx.fill();
    }
    // head
    ctx.fillStyle = skin;
    ctx.beginPath();
    const hr = T === 'bloater' ? r * 0.4 : T === 'brute' ? r * 0.42 : r * 0.55;
    ctx.arc(r * 0.35, 0, hr, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.stroke();
    if (T === 'riot') {
      ctx.fillStyle = flash ? '#fff' : '#1f2b3d';
      ctx.beginPath();
      ctx.arc(r * 0.33, 0, hr * 1.05, Math.PI * 1.1, Math.PI * 2.9);
      ctx.fill();
    } else if (T === 'screamer') {
      ctx.fillStyle = '#2a0f18';
      ctx.beginPath();
      ctx.ellipse(r * 0.7, 0, r * 0.22, r * (0.22 + (z.state === 'scream' ? 0.25 : 0)), 0, 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = flash ? '#fff' : 'rgba(40,20,20,0.55)';
      ctx.beginPath();
      ctx.arc(r * 0.1, 0, hr * 0.95, Math.PI * 0.6, Math.PI * 1.4);
      ctx.fill();
    }
  }
  ctx.restore();
  if (z.burn > 0) {
    ctx.save();
    ctx.translate(z.x, z.y);
    for (let i = 0; i < 3; i++) {
      const a = t * 9 + i * 2.1 + z.id;
      ctx.fillStyle = i === 0 ? 'rgba(255,200,70,0.85)' : 'rgba(255,100,30,0.7)';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.5, Math.sin(a * 1.3) * r * 0.5 - 2, r * (0.45 - i * 0.08), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
  if (z.hp < z.maxHp && z.hp > 0 && (nearPlayer || z.maxHp > 90)) {
    const bw = r * 2.2;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(z.x - bw / 2, z.y - r - 9, bw, 3.5);
    ctx.fillStyle = z.hp / z.maxHp > 0.4 ? '#9bd36a' : '#e0553d';
    ctx.fillRect(z.x - bw / 2, z.y - r - 9, bw * (z.hp / z.maxHp), 3.5);
  }
}

// ------------------------------------------------------------------------------------------------ containers
export function drawContainer(ctx: CanvasRenderingContext2D, c: Container, t: number) {
  if (c.kind === 'trunk') return;
  const def = CONTAINERS[c.kind];
  const w = def.w,
    h = def.h;
  ctx.save();
  ctx.translate(c.x + (c.shake > 0 ? Math.sin(t * 90) * c.shake * 2 : 0), c.y);
  ctx.rotate((c.face - 2) * (Math.PI / 2));
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  rrect(ctx, -w / 2 + 2, -h / 2 + 3, w, h, 3);
  ctx.fill();
  const o = c.open;
  const x0 = -w / 2,
    y0 = -h / 2;
  switch (c.kind) {
    case 'crate': {
      ctx.fillStyle = '#7d5f3b';
      rrect(ctx, x0, y0, w, h, 2);
      ctx.fill();
      ctx.strokeStyle = '#4e3a22';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x0 + 2, y0 + 2);
      ctx.lineTo(x0 + w - 2, y0 + h - 2);
      ctx.moveTo(x0 + w - 2, y0 + 2);
      ctx.lineTo(x0 + 2, y0 + h - 2);
      ctx.stroke();
      break;
    }
    case 'locker': {
      ctx.fillStyle = '#566b80';
      rrect(ctx, x0, y0, w, h, 2);
      ctx.fill();
      ctx.strokeStyle = '#2f3d4b';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#6c8399';
      ctx.fillRect(x0 + 3, y0 + 3, w - 6, h - 6);
      ctx.fillStyle = '#2f3d4b';
      for (let i = 0; i < 4; i++) ctx.fillRect(x0 + 5, y0 + 6 + i * 3, w - 10, 1);
      break;
    }
    case 'toolbox': {
      ctx.fillStyle = '#b13a2e';
      rrect(ctx, x0, y0, w, h, 3);
      ctx.fill();
      ctx.strokeStyle = '#6d1f18';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#d9d9d9';
      ctx.fillRect(-5, y0 + 1, 10, 3);
      ctx.fillStyle = '#111';
      ctx.fillRect(-1, -1, 2, 3);
      break;
    }
    case 'medcab': {
      ctx.fillStyle = '#d6dde2';
      rrect(ctx, x0, y0, w, h, 2);
      ctx.fill();
      ctx.strokeStyle = '#8c9aa3';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#3aa86a';
      ctx.fillRect(-2, -6, 4, 12);
      ctx.fillRect(-6, -2, 12, 4);
      break;
    }
    case 'ammobox': {
      ctx.fillStyle = '#566240';
      rrect(ctx, x0, y0, w, h, 2);
      ctx.fill();
      ctx.strokeStyle = '#2d3522';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#e6c04a';
      ctx.fillRect(x0 + 4, -2, w - 8, 4);
      break;
    }
    case 'fridge': {
      ctx.fillStyle = '#d9dfe5';
      rrect(ctx, x0, y0, w, h, 3);
      ctx.fill();
      ctx.strokeStyle = '#8b97a3';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#9aa6b2';
      ctx.fillRect(x0 + 3, h / 2 - 7, w - 6, 1.5);
      ctx.fillStyle = '#6f7b87';
      ctx.fillRect(x0 + w - 7, h / 2 - 12, 2, 8);
      break;
    }
    case 'suitcase': {
      ctx.fillStyle = '#7a4a34';
      rrect(ctx, x0, y0, w, h, 3);
      ctx.fill();
      ctx.strokeStyle = '#432617';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#d6b45a';
      ctx.fillRect(-6, h / 2 - 4, 3, 3);
      ctx.fillRect(3, h / 2 - 4, 3, 3);
      break;
    }
    case 'dumpster': {
      ctx.fillStyle = '#2d5a47';
      rrect(ctx, x0, y0, w, h, 3);
      ctx.fill();
      ctx.strokeStyle = '#173226';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#244a3a';
      ctx.fillRect(x0 + 2, y0 + 2, w / 2 - 3, h - 4);
      ctx.fillRect(x0 + w / 2 + 1, y0 + 2, w / 2 - 3, h - 4);
      ctx.fillStyle = '#7e8c8a';
      ctx.fillRect(x0 + 6, h / 2 - 3, 4, 2);
      break;
    }
    case 'safe': {
      ctx.fillStyle = '#3c4048';
      rrect(ctx, x0, y0, w, h, 3);
      ctx.fill();
      ctx.strokeStyle = '#1b1d22';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#d4a93a';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#222';
      ctx.fillRect(-0.7, -4, 1.4, 4);
      break;
    }
    case 'backpack': {
      ctx.fillStyle = '#b4562a';
      rrect(ctx, x0, y0, w, h, 6);
      ctx.fill();
      ctx.strokeStyle = '#5a2a12';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#7e3a1b';
      rrect(ctx, x0 + 3, y0 + 3, w - 6, 8, 3);
      ctx.fill();
      break;
    }
    case 'wardrobe': {
      ctx.fillStyle = '#5c4331';
      rrect(ctx, x0, y0, w, h, 2);
      ctx.fill();
      ctx.strokeStyle = '#33241a';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#7a5d44';
      ctx.fillRect(x0 + 3, y0 + 3, w / 2 - 4, h - 6);
      ctx.fillRect(x0 + w / 2 + 1, y0 + 3, w / 2 - 4, h - 6);
      break;
    }
    case 'milcrate': {
      ctx.fillStyle = '#4c5a3b';
      rrect(ctx, x0, y0, w, h, 2);
      ctx.fill();
      ctx.strokeStyle = '#273020';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = '#e1c14a';
      ctx.fillRect(x0 + 5, y0 + 5, 8, 2);
      ctx.fillRect(x0 + 5, y0 + 9, 14, 2);
      ctx.fillStyle = '#2b3322';
      ctx.fillRect(x0 + 3, h / 2 - 5, w - 6, 2);
      break;
    }
    case 'jerry': {
      for (let i = 0; i < 2; i++) {
        ctx.fillStyle = i ? '#a23a2a' : '#c0452f';
        rrect(ctx, x0 + i * 9, y0 + 2 + i * 1.5, 12, 17, 2);
        ctx.fill();
        ctx.strokeStyle = '#5a1d14';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#222';
        ctx.fillRect(x0 + i * 9 + 3, y0 + 3 + i * 1.5, 4, 3);
      }
      break;
    }
    default: {
      ctx.fillStyle = '#777';
      rrect(ctx, x0, y0, w, h, 2);
      ctx.fill();
    }
  }
  if (o > 0) {
    ctx.fillStyle = `rgba(8,8,10,${0.82 * o})`;
    rrect(ctx, x0 + 3, y0 + 3, w - 6, h - 6, 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x0 + 4, y0 + 4, w - 8, 2);
  }
  if (c.locked && !c.looted) {
    ctx.fillStyle = '#e6c04a';
    ctx.fillRect(-3, -2.5, 6, 5);
    ctx.strokeStyle = '#e6c04a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, -2.5, 2.6, Math.PI, 0);
    ctx.stroke();
  }
  ctx.restore();
}

// ------------------------------------------------------------------------------------------------ props
export function drawProp(ctx: CanvasRenderingContext2D, p: Prop, t: number) {
  switch (p.kind) {
    case 'tree':
    case 'pine': {
      const s = treeSprite(p.kind, p.v);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.drawImage(s, -s.width / 4, -s.height / 4, s.width / 2, s.height / 2);
      ctx.restore();
      break;
    }
    case 'rock': {
      const s = rockSprite(p.v);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      const k = p.w / 60;
      ctx.drawImage(s, -48 * k, -48 * k, 96 * k, 96 * k);
      ctx.restore();
      break;
    }
    case 'bush': {
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.ellipse(p.x + 3, p.y + 3, 17, 13, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#1f3d2a';
      ctx.beginPath();
      ctx.arc(p.x - 6, p.y, 10, 0, TAU);
      ctx.arc(p.x + 6, p.y + 2, 11, 0, TAU);
      ctx.arc(p.x, p.y - 6, 10, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#2e5a3a';
      ctx.beginPath();
      ctx.arc(p.x - 3, p.y - 4, 6, 0, TAU);
      ctx.arc(p.x + 5, p.y - 2, 5, 0, TAU);
      ctx.fill();
      break;
    }
    case 'car': {
      const s = carSprite(p.v);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.drawImage(s, -22, -38, 44, 76);
      ctx.restore();
      break;
    }
    case 'barrel': {
      if (p.dead) {
        ctx.fillStyle = 'rgba(20,18,16,0.6)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 11, 0, TAU);
        ctx.fill();
        break;
      }
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(p.x + 2, p.y + 3, 11, 10, 0, 0, TAU);
      ctx.fill();
      const red = p.v === 1;
      ctx.fillStyle = red ? '#a8322a' : '#59636b';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = red ? '#5d1712' : '#2c3238';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(p.x, p.y, 6.5, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = red ? '#f2c14a' : '#9aa3ab';
      ctx.beginPath();
      ctx.arc(p.x - 2, p.y - 2, 2, 0, TAU);
      ctx.fill();
      if (red) {
        ctx.fillStyle = '#f2c14a';
        ctx.fillRect(p.x - 3, p.y + 2, 6, 2);
      }
      break;
    }
    case 'lamp': {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(p.x + 4, p.y + 4, 8, 5, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#4b5059';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.rot * 16, p.y);
      ctx.stroke();
      ctx.fillStyle = p.v ? '#3b3f46' : '#e6f1ff';
      ctx.beginPath();
      ctx.arc(p.x - p.rot * 16, p.y, 4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#2d3138';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, TAU);
      ctx.fill();
      break;
    }
    case 'tent': {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      const cols = ['#7a5c2e', '#4d6b58', '#73503f'];
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(-22, -16, 48, 38);
      ctx.fillStyle = cols[p.v % 3];
      ctx.beginPath();
      ctx.moveTo(-24, -20);
      ctx.lineTo(24, -20);
      ctx.lineTo(24, 20);
      ctx.lineTo(-24, 20);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-24, 0);
      ctx.lineTo(24, 0);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(-24, -20, 48, 20);
      ctx.restore();
      break;
    }
    case 'campfire': {
      ctx.fillStyle = '#2a2320';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 13, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#6e6a66';
      for (let i = 0; i < 9; i++) {
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(i * 0.7) * 12, p.y + Math.sin(i * 0.7) * 12, 3.2, 0, TAU);
        ctx.fill();
      }
      ctx.strokeStyle = '#5b3d22';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x - 8, p.y - 5);
      ctx.lineTo(p.x + 8, p.y + 5);
      ctx.moveTo(p.x - 8, p.y + 5);
      ctx.lineTo(p.x + 8, p.y - 5);
      ctx.stroke();
      ctx.fillStyle = `rgba(255,${120 + Math.sin(t * 9) * 30},40,0.9)`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5 + Math.sin(t * 12) * 1.2, 0, TAU);
      ctx.fill();
      break;
    }
    case 'truck': {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(-60, -22, 134, 56);
      ctx.fillStyle = '#4b5a3a';
      rrect(ctx, -65, -27, 130, 54, 6);
      ctx.fill();
      ctx.fillStyle = '#5f7049';
      rrect(ctx, -65, -27, 92, 54, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(-60 + i * 15, -25);
        ctx.lineTo(-60 + i * 15, 25);
        ctx.stroke();
      }
      ctx.fillStyle = '#394630';
      rrect(ctx, 30, -23, 32, 46, 4);
      ctx.fill();
      ctx.fillStyle = '#1b2430';
      rrect(ctx, 50, -19, 9, 38, 2);
      ctx.fill();
      ctx.fillStyle = '#e8c34a';
      ctx.fillRect(-50, -4, 10, 8);
      ctx.restore();
      break;
    }
    case 'pump': {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(p.x - 7, p.y - 12, 18, 30);
      ctx.fillStyle = '#b8c0c8';
      rrect(ctx, p.x - 9, p.y - 15, 18, 30, 3);
      ctx.fill();
      ctx.fillStyle = '#c0392b';
      ctx.fillRect(p.x - 9, p.y - 15, 18, 6);
      ctx.fillStyle = '#26343f';
      ctx.fillRect(p.x - 5, p.y - 5, 10, 6);
      break;
    }
    case 'guardpost': {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(p.x - 16, p.y - 14, 40, 40);
      ctx.fillStyle = '#505a66';
      rrect(ctx, p.x - 20, p.y - 20, 40, 40, 3);
      ctx.fill();
      ctx.fillStyle = '#2e3640';
      rrect(ctx, p.x - 16, p.y - 16, 32, 32, 2);
      ctx.fill();
      ctx.fillStyle = '#e8b84a';
      ctx.fillRect(p.x - 10, p.y - 6, 20, 3);
      break;
    }
    case 'crack': {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.strokeStyle = 'rgba(10,10,12,0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-30, 0);
      ctx.lineTo(-14, 4);
      ctx.lineTo(-4, -3);
      ctx.lineTo(10, 3);
      ctx.lineTo(26, -2);
      ctx.moveTo(-4, -3);
      ctx.lineTo(0, -12);
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'patch': {
      ctx.fillStyle = p.v ? 'rgba(20,30,20,0.35)' : 'rgba(60,50,40,0.28)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.w, p.h, p.rot, 0, TAU);
      ctx.fill();
      break;
    }
    case 'puddle': {
      ctx.fillStyle = 'rgba(20,34,48,0.55)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.w, p.h, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(160,200,235,0.14)';
      ctx.beginPath();
      ctx.ellipse(p.x - p.w * 0.2, p.y - p.h * 0.25, p.w * 0.5, p.h * 0.3, 0, 0, TAU);
      ctx.fill();
      break;
    }
    case 'wall_fence': {
      const len = p.w;
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(p.x + 3, p.y + 6, len, 18);
      ctx.strokeStyle = 'rgba(150,165,180,0.55)';
      ctx.lineWidth = 1;
      for (let i = -14; i < len + 14; i += 7) {
        ctx.beginPath();
        ctx.moveTo(p.x + i, p.y + 6);
        ctx.lineTo(p.x + i + 14, p.y + 22);
        ctx.moveTo(p.x + i + 14, p.y + 6);
        ctx.lineTo(p.x + i, p.y + 22);
        ctx.stroke();
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(p.x, p.y, len, 28);
      ctx.clip();
      ctx.restore();
      ctx.fillStyle = '#4b535e';
      for (let x = 0; x <= len; x += 60) ctx.fillRect(p.x + x - 2, p.y + 2, 5, 24);
      ctx.strokeStyle = '#2a2e35';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y + 4);
      ctx.lineTo(p.x + len, p.y + 4);
      ctx.moveTo(p.x, p.y + 24);
      ctx.lineTo(p.x + len, p.y + 24);
      ctx.stroke();
      break;
    }
    case 'wall_rubble': {
      const rng = mulberry(Math.floor(p.x) + 99);
      for (let x = 0; x < p.w; x += 46) {
        const sx = p.x + x + 20;
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(sx - 18, p.y + 3, 40, 22);
        ctx.fillStyle = '#7d7f84';
        rrect(ctx, sx - 20, p.y, 40, 22, 3);
        ctx.fill();
        ctx.fillStyle = '#d2a63a';
        for (let i = 0; i < 3; i++) ctx.fillRect(sx - 18 + i * 13, p.y + 2, 7, 4);
        if (rng() < 0.4) {
          ctx.fillStyle = '#25272b';
          ctx.beginPath();
          ctx.arc(sx + rng() * 10 - 5, p.y + 24, 8, 0, TAU);
          ctx.fill();
        }
      }
      break;
    }
    case 'skid': {
      break;
    }
  }
}

export function drawFurn(ctx: CanvasRenderingContext2D, f: Prop, floor: string) {
  const { x, y, w, h } = f;
  switch (f.kind) {
    case 'bed':
      ctx.fillStyle = '#d7d2c4';
      rrect(ctx, x, y, w, h, 3);
      ctx.fill();
      ctx.fillStyle = f.v === 0 ? '#5b7aa1' : f.v === 1 ? '#a1635b' : '#6a8f6d';
      rrect(ctx, x + w * 0.28, y + 1, w * 0.72 - 1, h - 2, 3);
      ctx.fill();
      ctx.fillStyle = '#f0ecdf';
      rrect(ctx, x + 3, y + 3, w * 0.2, h - 6, 3);
      ctx.fill();
      break;
    case 'table':
      ctx.fillStyle = shade(floor, -0.3);
      rrect(ctx, x, y, w, h, 3);
      ctx.fill();
      ctx.fillStyle = shade(floor, -0.15);
      rrect(ctx, x + 2, y + 2, w - 4, h - 4, 2);
      ctx.fill();
      break;
    case 'couch':
      ctx.fillStyle = '#5c4a6b';
      rrect(ctx, x, y, w, h, 5);
      ctx.fill();
      ctx.fillStyle = '#74608a';
      rrect(ctx, x + 3, y + 8, w - 6, h - 11, 4);
      ctx.fill();
      break;
    case 'desk':
      ctx.fillStyle = '#6d5a45';
      rrect(ctx, x, y, w, h * 0.8, 2);
      ctx.fill();
      ctx.fillStyle = '#2f353d';
      ctx.fillRect(x + w * 0.3, y + 4, 10, 8);
      break;
    case 'bench':
      ctx.fillStyle = '#76624a';
      rrect(ctx, x, y, w, h * 0.5, 2);
      ctx.fill();
      break;
    case 'rug':
      ctx.fillStyle = f.v === 0 ? 'rgba(130,50,50,0.55)' : f.v === 1 ? 'rgba(50,80,120,0.55)' : 'rgba(60,110,80,0.55)';
      rrect(ctx, x, y, w, h, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);
      break;
    case 'pallet':
      ctx.fillStyle = '#8a6c46';
      rrect(ctx, x, y, w * 0.8, h * 0.8, 2);
      ctx.fill();
      ctx.strokeStyle = '#4e3b24';
      for (let i = 1; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(x + (i * w * 0.8) / 4, y);
        ctx.lineTo(x + (i * w * 0.8) / 4, y + h * 0.8);
        ctx.stroke();
      }
      break;
    case 'shelf':
      ctx.fillStyle = '#9aa0a6';
      ctx.fillRect(x, y, w, 12);
      ctx.fillStyle = '#c24';
      ctx.fillRect(x + 4, y + 3, 6, 6);
      ctx.fillStyle = '#2a7';
      ctx.fillRect(x + 14, y + 3, 6, 6);
      break;
    case 'puddle':
      ctx.fillStyle = 'rgba(15,12,10,0.5)';
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, TAU);
      ctx.fill();
      break;
  }
}

export function buildingFloor(b: Building): HTMLCanvasElement {
  if (b.floorCv) return b.floorCv;
  const c = makeCanvas(b.w, b.h);
  const x = c.getContext('2d')!;
  const rng = mulberry(b.seed);
  x.fillStyle = b.floor;
  x.fillRect(0, 0, b.w, b.h);
  x.strokeStyle = 'rgba(0,0,0,0.16)';
  x.lineWidth = 1;
  if (b.kind === 'house') {
    for (let y = 0; y < b.h; y += 14) {
      x.beginPath();
      x.moveTo(0, y);
      x.lineTo(b.w, y);
      x.stroke();
      for (let i = 0; i < 3; i++) {
        const px = rng() * b.w;
        x.beginPath();
        x.moveTo(px, y);
        x.lineTo(px, y + 14);
        x.stroke();
      }
    }
  } else if (b.kind === 'clinic' || b.kind === 'gasshop' || b.kind === 'police') {
    for (let y = 0; y < b.h; y += 22) {
      x.beginPath();
      x.moveTo(0, y);
      x.lineTo(b.w, y);
      x.stroke();
    }
    for (let xx = 0; xx < b.w; xx += 22) {
      x.beginPath();
      x.moveTo(xx, 0);
      x.lineTo(xx, b.h);
      x.stroke();
    }
    if (b.kind === 'police') {
      x.fillStyle = 'rgba(40,80,160,0.12)';
      x.fillRect(0, b.h / 2 - 6, b.w, 12);
    }
  } else {
    x.fillStyle = 'rgba(0,0,0,0.1)';
    for (let i = 0; i < 14; i++) {
      x.beginPath();
      x.ellipse(rng() * b.w, rng() * b.h, 10 + rng() * 26, 6 + rng() * 14, rng() * 3, 0, TAU);
      x.fill();
    }
    x.strokeStyle = 'rgba(230,200,70,0.35)';
    x.setLineDash([14, 10]);
    x.lineWidth = 2;
    x.strokeRect(24, 24, b.w - 48, b.h - 48);
    x.setLineDash([]);
  }
  // grime
  for (let i = 0; i < 18; i++) {
    x.fillStyle = `rgba(0,0,0,${0.05 + rng() * 0.08})`;
    x.beginPath();
    x.ellipse(rng() * b.w, rng() * b.h, 6 + rng() * 22, 4 + rng() * 14, rng() * 3, 0, TAU);
    x.fill();
  }
  // blood
  for (let i = 0; i < 3; i++) {
    x.fillStyle = 'rgba(90,10,14,0.35)';
    x.beginPath();
    x.ellipse(rng() * b.w, rng() * b.h, 6 + rng() * 14, 4 + rng() * 9, rng() * 3, 0, TAU);
    x.fill();
  }
  for (const f of b.furn) {
    if (f.kind === 'partition') continue;
    drawFurn(x, { ...f, x: f.x - b.x, y: f.y - b.y }, b.floor);
  }
  return (b.floorCv = c);
}

export function buildingRoof(b: Building): HTMLCanvasElement {
  if (b.roofCv) return b.roofCv;
  const c = makeCanvas(b.w, b.h);
  const x = c.getContext('2d')!;
  const rng = mulberry(b.seed + 5);
  x.fillStyle = b.roof;
  x.fillRect(0, 0, b.w, b.h);
  x.strokeStyle = 'rgba(0,0,0,0.22)';
  x.lineWidth = 1;
  for (let y = 0; y < b.h; y += 9) {
    x.beginPath();
    x.moveTo(0, y);
    x.lineTo(b.w, y);
    x.stroke();
  }
  if (b.kind === 'house') {
    x.beginPath();
    x.moveTo(0, 0);
    x.lineTo(b.w, b.h);
    x.moveTo(b.w, 0);
    x.lineTo(0, b.h);
    x.strokeStyle = 'rgba(0,0,0,0.25)';
    x.stroke();
  }
  for (let i = 0; i < 40; i++) {
    x.fillStyle = `rgba(${rng() < 0.5 ? '0,0,0' : '255,255,255'},${0.04 + rng() * 0.06})`;
    x.fillRect(rng() * b.w, rng() * b.h, 6 + rng() * 22, 4 + rng() * 10);
  }
  // vents / AC
  for (let i = 0; i < 2 + (rng() < 0.5 ? 1 : 0); i++) {
    const vx = 24 + rng() * (b.w - 70),
      vy = 20 + rng() * (b.h - 60);
    x.fillStyle = '#9aa1ab';
    rrect(x, vx, vy, 28, 22, 3);
    x.fill();
    x.fillStyle = '#5b626c';
    x.beginPath();
    x.arc(vx + 14, vy + 11, 7, 0, TAU);
    x.fill();
  }
  if (b.kind === 'clinic') {
    x.fillStyle = '#d8423e';
    x.fillRect(b.w / 2 - 5, b.h / 2 - 22, 10, 44);
    x.fillRect(b.w / 2 - 22, b.h / 2 - 5, 44, 10);
  }
  if (b.kind === 'police') {
    x.fillStyle = 'rgba(255,255,255,0.7)';
    x.font = 'bold 38px sans-serif';
    x.textAlign = 'center';
    x.fillText('POLICE', b.w / 2, b.h / 2 + 12);
  }
  x.strokeStyle = 'rgba(0,0,0,0.55)';
  x.lineWidth = 5;
  x.strokeRect(2.5, 2.5, b.w - 5, b.h - 5);
  x.strokeStyle = 'rgba(255,255,255,0.1)';
  x.lineWidth = 2;
  x.strokeRect(6, 6, b.w - 12, b.h - 12);
  return (b.roofCv = c);
}

export function itemColor(id: string): string {
  return RARITY_COLOR[(ITEMS[id] || itemDef(id)).rarity];
}
