import type { FloatText, Particle } from './types';
import { TAU } from './util';

export interface Slash {
  x: number;
  y: number;
  ang: number;
  arc: number;
  r: number;
  life: number;
  max: number;
  color: string;
}
export interface Flash {
  x: number;
  y: number;
  r: number;
  life: number;
  max: number;
  color: string;
}

const rnd = Math.random;

export class Fx {
  parts: Particle[] = [];
  texts: FloatText[] = [];
  slashes: Slash[] = [];
  flashes: Flash[] = [];
  cap = 650;

  add(p: Partial<Particle> & { x: number; y: number }) {
    if (this.parts.length >= this.cap) return;
    this.parts.push({
      vx: 0,
      vy: 0,
      life: 0.5,
      max: 0.5,
      size: 2,
      color: '#fff',
      kind: 0,
      drag: 2,
      grow: 0,
      rot: 0,
      vr: 0,
      ...p,
    } as Particle);
  }

  blood(x: number, y: number, ang: number, n: number, power = 1, color = '#8e1018') {
    for (let i = 0; i < n; i++) {
      const a = ang + (rnd() - 0.5) * 1.4;
      const s = (60 + rnd() * 200) * power;
      const life = 0.25 + rnd() * 0.5;
      this.add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life, size: 1.5 + rnd() * 2.5, color: rnd() < 0.7 ? color : '#c1202a', kind: 1, drag: 4 });
    }
  }
  gore(x: number, y: number, n: number, color = '#6b0f15') {
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU,
        s = 40 + rnd() * 240;
      const life = 0.5 + rnd() * 0.7;
      this.add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life, size: 2.5 + rnd() * 3.5, color: rnd() < 0.5 ? color : '#44503a', kind: 0, drag: 3.5, rot: rnd() * TAU, vr: (rnd() - 0.5) * 14 });
    }
  }
  spark(x: number, y: number, ang: number, n: number, color = '#ffd58a', spread = 0.9, power = 1) {
    for (let i = 0; i < n; i++) {
      const a = ang + (rnd() - 0.5) * spread;
      const s = (150 + rnd() * 350) * power;
      const life = 0.1 + rnd() * 0.2;
      this.add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life, size: 1.2 + rnd() * 1.2, color, kind: 2, drag: 5 });
    }
  }
  smoke(x: number, y: number, n: number, size = 8, color = 'rgba(120,125,130,', life = 1) {
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU,
        s = 10 + rnd() * 40;
      const l = (0.6 + rnd() * 0.8) * life;
      this.add({ x: x + (rnd() - 0.5) * 8, y: y + (rnd() - 0.5) * 8, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: l, max: l, size: size * (0.6 + rnd() * 0.6), color, kind: 3, drag: 1.8, grow: size * 1.2 });
    }
  }
  fire(x: number, y: number, n = 1, size = 5) {
    for (let i = 0; i < n; i++) {
      const l = 0.25 + rnd() * 0.35;
      this.add({ x: x + (rnd() - 0.5) * 10, y: y + (rnd() - 0.5) * 10, vx: (rnd() - 0.5) * 30, vy: (rnd() - 0.5) * 30 - 10, life: l, max: l, size: size * (0.6 + rnd() * 0.7), color: rnd() < 0.5 ? '#ffb23a' : rnd() < 0.5 ? '#ff6a1f' : '#ffe27a', kind: 1, drag: 2, grow: -size * 1.4 });
    }
  }
  casing(x: number, y: number, ang: number) {
    const a = ang + Math.PI / 2 + (rnd() - 0.5) * 0.8;
    const s = 80 + rnd() * 80;
    this.add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.6, max: 0.6, size: 2, color: '#e0b657', kind: 0, drag: 5, rot: rnd() * 3, vr: 20 });
  }
  dust(x: number, y: number, n: number, color = 'rgba(150,140,125,') {
    this.smoke(x, y, n, 5, color, 0.6);
  }
  ring(x: number, y: number, size: number, color: string, life = 0.4) {
    this.add({ x, y, life, max: life, size: 4, color, kind: 4, grow: size / life, drag: 0 });
  }
  confetti(x: number, y: number, color: string, n = 10) {
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU,
        s = 40 + rnd() * 140;
      const l = 0.5 + rnd() * 0.6;
      this.add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, life: l, max: l, size: 2 + rnd() * 2, color, kind: 0, drag: 2.5, rot: rnd() * 3, vr: (rnd() - 0.5) * 18 });
    }
  }
  text(x: number, y: number, text: string, color = '#fff', size = 13, life = 0.9) {
    if (this.texts.length > 40) this.texts.shift();
    this.texts.push({ x, y, text, color, life, max: life, size, vy: -38 });
  }
  slash(x: number, y: number, ang: number, arc: number, r: number, color = 'rgba(255,255,255,0.8)') {
    this.slashes.push({ x, y, ang, arc, r, life: 0.18, max: 0.18, color });
  }
  flash(x: number, y: number, r: number, life = 0.1, color = '#ffd9a0') {
    if (this.flashes.length > 24) this.flashes.shift();
    this.flashes.push({ x, y, r, life, max: life, color });
  }

  update(dt: number) {
    const ps = this.parts;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.life -= dt;
      if (p.life <= 0) {
        ps[i] = ps[ps.length - 1];
        ps.pop();
        continue;
      }
      const d = Math.max(0, 1 - p.drag * dt);
      p.vx *= d;
      p.vy *= d;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.size += p.grow * dt;
      p.rot += p.vr * dt;
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      t.y += t.vy * dt;
      t.vy *= 0.94;
      if (t.life <= 0) this.texts.splice(i, 1);
    }
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].life -= dt;
      if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      this.flashes[i].life -= dt;
      if (this.flashes[i].life <= 0) this.flashes.splice(i, 1);
    }
  }
  clear() {
    this.parts.length = 0;
    this.texts.length = 0;
    this.slashes.length = 0;
    this.flashes.length = 0;
  }
}
