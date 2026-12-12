import type { Bullet, Chunk, Container, Decal, Difficulty, FireP, GState, Mode, Pickup, Placed, SaveData, SearchState, Tag, Thrown, WeatherType, WeaponDef, Zombie } from './types';
import { RARITY_COLOR, RARITY_ORDER } from './types';
import { BP_ORDER, CONTAINERS, DAY_SECONDS, DECOR, DIFFS, GOAL_M, HALF_W, ITEMS, PAINTS, PX_PER_M, RADIO, RECIPES, ROAD_W, SOUTH_LIMIT, STOPS_M, UPGRADES, WEAPONS, WEATHER, itemDef, pickZType, roadX } from './data';
import { chunkIdx, rollLoot, World } from './world';
import { Fx } from './fx';
import { Input } from './input';
import { audio } from './audio';
import { addScore as recordScore, bestDistance, clearSave, loadDifficulty, loadSave, storeDifficulty, writeSave } from './save';
import { CELL, DEFAULT_PLACED, DOOR_POS, IH, IW, START_POS, WALLH, WB, WS, canPlace, dims, floorBlockers, nearestStation, resolveRects, type Station } from './interior';
import { RV_L, makePatterns, type RvLook } from './sprites';
import { clamp, lerp, makeCanvas, mulberry, rr, smooth, TAU, wpick, angDiff } from './util';
import { burnPlayer as _b, damageBarrel, hurtRv, noise, playerAttack, ramZombies, rvCircles, rvDoor, spawnPickup, spawnZombie, startReload, tagWall, throwItem, updateBlockades, updateBullets, updateFires, updateThrown, updateTurret, updateZombies, openGate, damageBlockade, addDecal } from './sim';
import { renderFrame } from './render';
import { Nav } from './nav';

void _b;

export interface PlayerS {
  x: number; y: number; vx: number; vy: number; aim: number; hp: number; maxHp: number; stamina: number; r: number;
  walkPhase: number; moving: boolean; sprinting: boolean; swing: number; swingDur: number; swingHit: boolean;
  fireCd: number; reload: number; reloadMax: number; latch: boolean; dodgeT: number; dodgeCd: number; rollAng: number;
  hurtT: number; hurtFlash: number; recoil: number; buffSpeed: number; buffRegen: number; throwCd: number; stamDelay: number; stepT: number; lastHurt: number; safeT: number;
}
export interface RvS {
  x: number; y: number; h: number; speed: number; vx: number; vy: number; hp: number; maxHp: number; fuel: number; maxFuel: number;
  parked: boolean; boostT: number; boostCd: number; steer: number; turretAim: number; turretCd: number; turretKick: number;
  hitFlash: number; hitCd: number; smokeT: number; outOfFuel: boolean; paint: string;
}
export interface IntS {
  x: number; y: number; vx: number; vy: number; a: number; phase: number; moving: boolean; near: Station | null;
  arrange: boolean; held: { id: string; rot: number } | null; hover: { cx: number; cy: number } | null; valid: boolean;
  thump: number; camx: number; camy: number; zoom: number; offY: number;
}
export interface Toast { id: number; text: string; color: string; t: number; dur: number }

export interface Hud {
  state: GState; mode: Mode; attract: boolean;
  hp: number; maxHp: number; stamina: number; rvHp: number; rvMax: number; fuel: number; fuelMax: number;
  score: number; combo: number; comboT: number; kills: number; distM: number; bestDist: number;
  stops: { m: number; cleared: boolean }[];
  weapon: { name: string; icon: string; kind: string; mag: number; magMax: number; reserve: number; reload: number };
  hotbar: { id: string; icon: string; name: string; active: boolean }[];
  throwIcon: string; throwCount: number; throwName: string;
  prompt: string | null; objective: string; hours: number; day: number; weatherName: string; weatherIcon: string; night: boolean;
  speed: number; boost: number; dodge: number; dmg: number; toasts: Toast[]; medCount: number; fuelCans: number;
  panel: string | null; arrange: boolean; held: string | null; searching: boolean; sleeping: boolean; fade: number; canPark: boolean;
  nearStation: string | null; paused: boolean; keycard: boolean;
  saved: boolean; resting: boolean; outNear: number; outAtk: number; cozy: number; pipBig: boolean;
  radio: { src: string; text: string; pct: number } | null;
}

const ITEM_SCORE = { common: 4, uncommon: 10, rare: 30, epic: 70, legendary: 150 } as const;

export class Game {
  canvas!: HTMLCanvasElement;
  ctx!: CanvasRenderingContext2D;
  scene!: HTMLCanvasElement;
  sctx!: CanvasRenderingContext2D;
  lightCv!: HTMLCanvasElement;
  lctx!: CanvasRenderingContext2D;
  patterns!: ReturnType<typeof makePatterns>;
  W = 1;
  H = 1;
  cssW = 1;
  cssH = 1;
  dpr = 1;
  resScale = 1;
  input = new Input();
  fx = new Fx();
  state: GState = 'menu';
  mode: Mode = 'drive';
  diff: Difficulty = loadDifficulty();
  attract = true;
  time = 0;
  last = 0;
  frameEma = 16;
  slowT = 0;
  fastT = 0;
  seed = 1;
  world!: World;
  p!: PlayerS;
  rv!: RvS;
  int!: IntS;
  zombies: Zombie[] = [];
  bullets: Bullet[] = [];
  pickups: Pickup[] = [];
  thrown: Thrown[] = [];
  fires: FireP[] = [];
  decals: Decal[] = [];
  decalHead = 0;
  tags: Tag[] = [];
  pending: { t: number; fn: () => void }[] = [];
  inv: Record<string, number> = {};
  owned: string[] = [];
  loadout: string[] = [];
  mags: Record<string, number> = {};
  wi = 0;
  throwSel = 'grenade';
  upgrades: Record<string, number> = {};
  blueprints = new Set<string>();
  stock: Record<string, number> = {};
  placed: Placed[] = [];
  uidN = 100;
  looted = new Set<string>();
  cleared = new Set<number>();
  spawned = new Set<number>();
  gotKey: Record<number, boolean> = {};
  hours = 8.5;
  day = 1;
  weather = { type: 'clear' as WeatherType, cur: { rain: 0, fog: 0, dark: 0 }, timer: 90, flash: 0, lightT: 6, thunderT: 0, tick: 0 };
  score = 0;
  kills = 0;
  combo = 0;
  comboT = 0;
  bestCombo = 0;
  stats: Record<string, number> = {};
  playSec = 0;
  maxDist = 0;
  cam = { x: 0, y: 0, zoom: 1, trauma: 0, kx: 0, ky: 0 };
  freeze = 0;
  glitch = 0;
  hudDmg = 0;
  fade = 0;
  hitCd = 0;
  groanCd = 0;
  shotN = 0;
  turretAcc = 0;
  zid = 0;
  search: SearchState | null = null;
  panel: string | null = null;
  toasts: Toast[] = [];
  toastId = 0;
  prompt: { text: string; kind: string; obj?: any } | null = null;
  aimX = 0;
  aimY = 0;
  paintCharges = 0;
  paintIdx = 0;
  sleep: { t: number; done: boolean; msg: string } | null = null;
  over: { cause: string; rank: number; win: boolean } | null = null;
  deadT = 0;
  dirT = 1;
  hordeT = 90;
  noiseLv = 0; // hidden noise meter — loud sounds & firelight pull the next horde closer
  saveT = 12;
  saveSoonT = -1;
  hudT = 0;
  version = 0;
  hud!: Hud;
  listeners = new Set<() => void>();
  radioIdx = 0;
  bestDist = 0;
  rvLookKey = '';
  lowFx = false;
  hasSave = false;
  pointerHeld = false;
  shakeX = 0;
  shakeY = 0;
  shakeR = 0;
  aiStuck = 0;
  hint = '';
  hintT = 0;
  siege = 0;
  siegeWarnT = 0;
  nav = new Nav(54, 24, 0.25, 10);
  guideNav = new Nav(88, 32, 0.6, 12);
  guideOn = true;
  guidePath: number[][] = [];
  guideT = 0;
  pipFrame = 0;
  pipping = false;
  pipBig = false;
  radio: { src: string; text: string; t: number; dur: number; chars: number; tick: number } | null = null;
  lastRadio = '';
  intT = 0;
  savedAt = -99;
  calmWas = false;
  threatT = -1;
  threatCache = { near: 0, attacking: 0 };
  tutorial: Record<string, boolean> = {};

  // ------------------------------------------------------------------------------------------ setup
  attach(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.scene = makeCanvas(2, 2);
    this.sctx = this.scene.getContext('2d', { alpha: false })!;
    this.lightCv = makeCanvas(2, 2);
    this.lctx = this.lightCv.getContext('2d')!;
    this.patterns = makePatterns(this.sctx);
    this.input.attach(canvas);
    this.input.onPointer = (k, x, y, r) => this.onPointer(k, x, y, r);
    this.input.onAnyGesture = () => audio.unlock();
    this.bestDist = bestDistance();
    this.hasSave = !!loadSave();
    this.startAttract();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') this.pause();
    });
    window.addEventListener('blur', () => {
      if (this.state === 'playing') this.pause();
    });
    window.addEventListener('beforeunload', () => {
      if (this.state === 'playing') this.save();
    });
    this.last = performance.now() / 1000;
    requestAnimationFrame(this.loop);
  }

  resize(cssW: number, cssH: number, dpr: number) {
    this.cssW = cssW;
    this.cssH = cssH;
    this.dpr = Math.min(dpr, 2);
    this.applyRes();
  }
  applyRes() {
    const s = this.dpr * this.resScale;
    this.W = Math.max(2, Math.floor(this.cssW * s));
    this.H = Math.max(2, Math.floor(this.cssH * s));
    this.canvas.width = this.W;
    this.canvas.height = this.H;
    this.scene.width = this.W;
    this.scene.height = this.H;
    this.lightCv.width = Math.max(2, Math.floor(this.W / 3));
    this.lightCv.height = Math.max(2, Math.floor(this.H / 3));
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  getVersion = () => this.version;
  emit() {
    this.version++;
    this.listeners.forEach((f) => f());
  }
  bump() {
    this.emit();
  }

  // ------------------------------------------------------------------------------------------ new / load
  private resetRun(seed: number) {
    this.seed = seed;
    this.cleared = new Set();
    this.looted = new Set();
    this.spawned = new Set();
    this.gotKey = {};
    this.world = new World(seed, this.cleared, this.looted, this.diff);
    this.zombies = [];
    this.bullets = [];
    this.pickups = [];
    this.thrown = [];
    this.fires = [];
    this.decals = [];
    this.decalHead = 0;
    this.pending = [];
    this.fx.clear();
    this.search = null;
    this.panel = null;
    this.sleep = null;
    this.radio = null;
    this.toasts = [];
    this.score = 0;
    this.kills = 0;
    this.combo = 0;
    this.comboT = 0;
    this.bestCombo = 0;
    this.stats = {};
    this.playSec = 0;
    this.maxDist = 0;
    this.freeze = 0;
    this.glitch = 0;
    this.hudDmg = 0;
    this.over = null;
    this.deadT = 0;
    this.dirT = 1;
    this.hordeT = 220;
    this.noiseLv = 0;
    this.paintCharges = 0;
    this.tutorial = {};
    this.hint = '';
    this.p = {
      x: 0, y: 0, vx: 0, vy: 0, aim: -Math.PI / 2, hp: 100, maxHp: 100, stamina: 100, r: 10, walkPhase: 0, moving: false, sprinting: false,
      swing: 0, swingDur: 0.2, swingHit: true, fireCd: 0, reload: 0, reloadMax: 1, latch: false, dodgeT: 0, dodgeCd: 0, rollAng: 0,
      hurtT: 0, hurtFlash: 0, recoil: 0, buffSpeed: 0, buffRegen: 0, throwCd: 0, stamDelay: 0, stepT: 0, lastHurt: -99, safeT: 0,
    };
    this.rv = {
      x: 0, y: 20, h: 0, speed: 0, vx: 0, vy: 0, hp: 100, maxHp: 100, fuel: 100, maxFuel: 100, parked: false, boostT: 0, boostCd: 0, steer: 0,
      turretAim: -Math.PI / 2, turretCd: 0, turretKick: 0, hitFlash: 0, hitCd: 0, smokeT: 0, outOfFuel: false, paint: PAINTS[0],
    };
    this.int = { x: START_POS.x, y: START_POS.y, vx: 0, vy: 0, a: 0, phase: 0, moving: false, near: null, arrange: false, held: null, hover: null, valid: false, thump: 0, camx: START_POS.x, camy: START_POS.y, zoom: 1.6, offY: 0 };
    this.tags = [];
    this.cam.trauma = 0;
  }

  setDiff(d: Difficulty) {
    if (this.state !== 'menu' || this.diff === d) return;
    this.diff = d;
    storeDifficulty(d);
    this.emit();
  }

  newGame() {
    audio.unlock();
    clearSave();
    this.hasSave = false;
    this.attract = false;
    this.resetRun(Math.floor(Math.random() * 1e9) + 1);
    this.inv = { ammo_light: 48, bandage: 3, canned: 2, spray_can: 1, grenade: 2, scrap: 2 };
    this.owned = ['crowbar', 'pistol'];
    this.loadout = ['pistol', 'crowbar'];
    this.mags = { pistol: 12 };
    this.wi = 0;
    this.throwSel = 'grenade';
    this.upgrades = {};
    this.blueprints = new Set();
    this.stock = {};
    this.placed = DEFAULT_PLACED.map((p) => ({ ...p }));
    this.stock = { plant: 0 };
    this.hours = 8.5;
    this.day = 1;
    this.weather.type = 'clear';
    this.weather.cur = { rain: 0, fog: 0, dark: 0 };
    this.weather.timer = 80;
    this.world.update(0);
    this.rv.speed = 170;
    this.rv.vy = -170;
    this.mode = 'drive';
    this.state = 'playing';
    this.input.reset();
    audio.setScene('out', false);
    this.cam.x = this.rv.x;
    this.cam.y = this.rv.y - 100;
    this.fade = 1;
    this.afterChunks(this.world.update(this.rv.y));
    this.toast('Ram the dead. Reach Haven City.', '#9be8ff', 3);
    this.emit();
  }

  continueGame() {
    audio.unlock();
    const s = loadSave();
    if (!s) return this.newGame();
    this.attract = false;
    this.diff = s.diff === 'hard' || s.diff === 'training' ? s.diff : 'normal';
    storeDifficulty(this.diff);
    this.resetRun(s.seed);
    this.cleared = new Set(s.cleared);
    this.looted = new Set(s.looted);
    this.world = new World(s.seed, this.cleared, this.looted, this.diff);
    this.inv = { ...s.inv };
    this.owned = [...s.owned];
    this.loadout = [...s.loadout];
    this.mags = { ...s.mags };
    this.upgrades = { ...s.upgrades };
    this.blueprints = new Set(s.blueprints);
    this.stock = { ...s.stock };
    this.placed = s.placed.map((p) => ({ ...p }));
    this.hours = s.time;
    this.day = s.day;
    this.weather.type = s.weather;
    const wd = WEATHER[s.weather];
    this.weather.cur = { rain: wd.rain, fog: wd.fog, dark: wd.dark };
    this.score = s.score;
    this.kills = s.kills;
    this.stats = { ...s.stats };
    this.tags = s.tags.map((t) => ({ ...t, t: 1 }));
    this.paintCharges = s.paintCharges;
    this.uidN = s.uidN;
    this.playSec = s.playSec;
    this.maxDist = s.maxDist;
    this.gotKey = { ...s.gotKey };
    this.rv.x = s.rv.x;
    this.rv.y = s.rv.y;
    this.rv.h = s.rv.h;
    this.rv.hp = s.rv.hp;
    this.rv.fuel = s.rv.fuel;
    this.rv.paint = s.paint || PAINTS[0];
    this.applyUpgradeStats();
    this.rv.hp = Math.min(this.rv.hp, this.rv.maxHp);
    this.p.x = s.p.x;
    this.p.y = s.p.y;
    this.p.hp = s.p.hp;
    this.p.stamina = s.p.stamina;
    // Saves made while the old 6 km chunk cap was active can be past checkpoints that never spawned.
    const loadedM = this.distM(this.rv.y);
    for (let i = 0; i < STOPS_M.length; i++) if (STOPS_M[i] < loadedM - 80) this.cleared.add(i);
    this.rv.speed = 0;
    this.rv.vx = 0;
    this.rv.vy = 0;
    this.rv.parked = true;
    this.wi = 0;
    this.throwSel = ['grenade', 'molotov', 'spray_can'].find((k) => (this.inv[k] || 0) > 0) || 'grenade';
    this.mode = s.mode === 'drive' ? 'foot' : s.mode;
    if (s.mode === 'drive') {
      const d = rvDoor(this);
      this.p.x = d.x + 14;
      this.p.y = d.y;
    }
    this.state = 'playing';
    this.input.reset();
    this.world.update(this.focus().y);
    this.afterChunks([...this.world.chunks.values()]);
    this.cam.x = this.focus().x;
    this.cam.y = this.focus().y;
    this.fade = 1;
    audio.setScene(this.mode === 'interior' ? 'in' : 'out', this.isNight());
    this.toast(`Welcome back — Day ${this.day}. ${Math.floor(this.distM(this.rv.y))} m travelled.`, '#9be8ff', 3.5);
    this.emit();
  }

  startAttract() {
    this.attract = true;
    this.state = 'menu';
    this.resetRun(Math.floor(Math.random() * 1e9) + 1);
    for (let i = 0; i < STOPS_M.length; i++) this.cleared.add(i);
    this.world = new World(this.seed, this.cleared, this.looted, 'normal');
    this.inv = { ammo_light: 999 };
    this.owned = ['pistol'];
    this.loadout = ['pistol'];
    this.upgrades = { bullbar: 2, turret: 2, armor: 2, lights: 2 };
    this.applyUpgradeStats();
    this.placed = DEFAULT_PLACED.map((p) => ({ ...p }));
    this.hours = 19.3;
    this.weather.type = 'rain';
    this.weather.cur = { ...WEATHER.rain };
    this.weather.timer = 9999;
    this.rv.y = 0;
    this.rv.speed = 190;
    this.mode = 'drive';
    this.cam.x = 0;
    this.cam.y = -60;
    this.afterChunks(this.world.update(this.rv.y));
    this.input.reset();
    audio.setScene('out', true);
    this.emit();
  }

  toMenu() {
    if (this.state === 'playing' || this.state === 'paused') this.save();
    this.hasSave = !!loadSave();
    this.bestDist = bestDistance();
    this.startAttract();
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.input.reset();
    this.save();
    this.emit();
  }
  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.input.reset();
    this.emit();
  }

  // ------------------------------------------------------------------------------------------ helpers
  distM(y: number) {
    return Math.max(0, -y / PX_PER_M);
  }
  /** first checkpoint still ahead of the RV; -1 when none are left */
  nextStop(): number {
    const m = this.distM(this.rv.y);
    for (let i = 0; i < STOPS_M.length; i++) if (!this.cleared.has(i) && STOPS_M[i] > m) return i;
    return -1;
  }
  focus() {
    return this.mode === 'foot' ? this.p : this.rv;
  }
  weapon(): WeaponDef {
    return WEAPONS[this.loadout[this.wi]] || WEAPONS.fists;
  }
  armorMul() {
    return 1 - 0.1 * (this.upgrades.armor || 0);
  }
  applyUpgradeStats() {
    const rv = this.rv;
    const mh = 100 + 40 * (this.upgrades.armor || 0);
    const mf = 100 + 35 * (this.upgrades.tank || 0);
    rv.maxHp = mh;
    rv.maxFuel = mf;
    rv.hp = Math.min(rv.hp, mh);
    rv.fuel = Math.min(rv.fuel, mf);
  }
  rvLook(): RvLook {
    const u = this.upgrades;
    return { paint: this.rv.paint, armor: u.armor || 0, bull: u.bullbar || 0, tires: u.tires || 0, lights: u.lights || 0, engine: u.engine || 0 };
  }
  daylight() {
    const h = this.hours;
    return smooth(5, 7.6, h) * (1 - smooth(17.6, 20.4, h));
  }
  isNight() {
    return this.daylight() < 0.35;
  }
  sight() {
    let s = 330;
    s *= lerp(0.6, 1, this.daylight());
    s *= 1 - this.weather.cur.fog * 0.5;
    s *= 1 - this.weather.cur.rain * 0.12;
    return s;
  }
  shake(a: number) {
    this.cam.trauma = Math.min(1, this.cam.trauma + a);
  }
  kick(x: number, y: number) {
    this.cam.kx += x;
    this.cam.ky += y;
  }
  toast(text: string, color = '#e8eef5', dur = 3.2) {
    const ex = this.toasts.find((t) => t.text === text);
    if (ex) {
      ex.t = 0;
      return;
    }
    this.toasts.push({ id: ++this.toastId, text, color, t: 0, dur });
    if (this.toasts.length > 4) this.toasts.shift();
  }
  addScore(n: number) {
    this.score += n;
  }
  fireHeld() {
    if (this.state !== 'playing' || this.panel || this.mode !== 'foot') return false;
    const i = this.input;
    return i.mouse.down || i.down('fire') || (i.isTouch && i.stickR.on && Math.hypot(i.stickR.x, i.stickR.y) > 0.3);
  }
  autosaveSoon() {
    this.saveSoonT = 1.2;
  }
  screenToWorld(sx: number, sy: number) {
    const k = this.W / this.cssW;
    const z = this.cam.zoom;
    return { x: this.cam.x + (sx * k - this.W / 2) / z, y: this.cam.y + (sy * k - this.H / 2) / z };
  }
  baseZoom() {
    const s = this.dpr * this.resScale;
    return clamp(Math.min(this.cssW / 470, this.cssH / 640), 0.62, 2.3) * s;
  }

  // ------------------------------------------------------------------------------------------ main loop
  loop = (ts: number) => {
    const now = ts / 1000;
    let dt = now - this.last;
    this.last = now;
    if (dt > 0.1) dt = 0.1;
    if (dt < 0) dt = 0;
    this.frameEma = this.frameEma * 0.95 + dt * 1000 * 0.05;
    this.adaptRes(dt);
    try {
      this.update(dt);
      renderFrame(this, dt);
    } catch (e) {
      console.error(e);
    }
    this.input.endFrame();
    requestAnimationFrame(this.loop);
  };

  adaptRes(dt: number) {
    if (this.state !== 'playing' && this.state !== 'menu') return;
    if (this.frameEma > 21) {
      this.slowT += dt;
      this.fastT = 0;
      if (this.slowT > 1.5 && this.resScale > 0.55) {
        this.resScale = Math.max(0.55, this.resScale - 0.1);
        this.slowT = 0;
        this.lowFx = this.resScale < 0.8;
        this.applyRes();
      }
    } else if (this.frameEma < 12.5) {
      this.fastT += dt;
      this.slowT = 0;
      if (this.fastT > 12 && this.resScale < 1) {
        this.resScale = Math.min(1, this.resScale + 0.05);
        this.fastT = 0;
        this.applyRes();
      }
    } else {
      this.slowT = 0;
      this.fastT = 0;
    }
  }

  update(dtReal: number) {
    this.time += dtReal;
    this.hitCd -= dtReal;
    this.glitch = Math.max(0, this.glitch - dtReal * 1.5);
    this.hudDmg = Math.max(0, this.hudDmg - dtReal * 2.2);
    this.fade = Math.max(0, this.fade - dtReal * 2.2);
    for (const t of this.toasts) t.t += dtReal;
    this.toasts = this.toasts.filter((t) => t.t < t.dur);
    const inp = this.input;
    if (inp.consume('mute')) audio.toggleMute();
    this.hudT -= dtReal;

    if (this.state === 'menu') {
      this.updateRadio(dtReal);
      this.simulate(dtReal);
      this.camUpdate(dtReal);
      if (this.hudT <= 0) this.refreshHud();
      return;
    }
    if (this.state === 'playing') {
      if (inp.consume('pause')) {
        if (this.panel) this.closePanel();
        else if (this.mode === 'interior' && this.int.arrange) this.toggleArrange(false);
        else this.pause();
        return;
      }
      if (inp.consume('inv') && !this.sleep) {
        if (this.panel) this.closePanel();
        else this.openPanel('supplies');
      }
      let dt = dtReal;
      if (this.freeze > 0) {
        this.freeze -= dtReal;
        dt = dtReal * 0.05;
      }
      if (this.panel || (this.mode === 'interior' && this.int.arrange)) {
        // world keeps ticking slowly behind UI
        this.fx.update(dtReal * 0.2);
        this.camUpdate(dtReal);
        if (this.mode === 'interior' && this.int.arrange) this.updateInterior(dt);
        if (this.hudT <= 0) this.refreshHud();
        return;
      }
      this.playSec += dtReal;
      this.updateRadio(dtReal);
      this.simulate(dt);
      this.camUpdate(dtReal);
      this.saveT -= dtReal;
      if (this.saveT <= 0) {
        this.saveT = 15;
        this.save();
      }
      if (this.saveSoonT > 0) {
        this.saveSoonT -= dtReal;
        if (this.saveSoonT <= 0) this.save();
      }
    } else if (this.state === 'paused') {
      if (inp.consume('pause')) this.resume();
      this.camUpdate(0);
    } else if (this.state === 'dead' || this.state === 'win') {
      this.deadT += dtReal;
      if (this.deadT > 0.5 && (inp.consume('reload') || inp.consume('interact') || inp.consume('dodge'))) {
        this.newGame();
        return;
      }
      if (inp.consume('pause')) {
        this.toMenu();
        return;
      }
      this.simulate(dtReal * 0.25);
      this.camUpdate(dtReal);
    }
    if (this.hudT <= 0) this.refreshHud();
  }

  simulate(dt: number) {
    this.noiseLv = Math.max(0, this.noiseLv - dt * 0.09);
    this.updateClock(dt);
    this.comboT = Math.max(0, this.comboT - dt);
    if (this.comboT <= 0) this.combo = 0;
    const p = this.p;
    p.hurtT = Math.max(0, p.hurtT - dt);
    p.hurtFlash = Math.max(0, p.hurtFlash - dt);
    this.rv.hitFlash = Math.max(0, this.rv.hitFlash - dt);
    this.rv.hitCd = Math.max(0, this.rv.hitCd - dt);
    const f = this.focus();
    const created = this.world.update(f.y);
    if (created.length) this.afterChunks(created);
    this.siege = Math.max(0, this.siege - 4 * dt);
    this.siegeWarnT -= dt;
    if (this.zombies.length) this.nav.update(this, f.x, f.y, dt);
    this.director(dt);
    for (let i = this.pending.length - 1; i >= 0; i--) {
      this.pending[i].t -= dt;
      if (this.pending[i].t <= 0) {
        const fn = this.pending[i].fn;
        this.pending.splice(i, 1);
        fn();
      }
    }
    if (this.attract) {
      this.updateDrive(dt, true);
      if (this.rv.y < -24000) this.startAttract();
    } else if (this.mode === 'drive') this.updateDrive(dt, false);
    else if (this.mode === 'foot') this.updateFoot(dt);
    else {
      this.updateInterior(dt);
      this.homeTick(dt);
    }
    updateZombies(this, dt);
    updateBullets(this, dt);
    updateThrown(this, dt);
    updateFires(this, dt);
    updateTurret(this, dt);
    updateBlockades(this, dt);
    this.updatePickups(dt);
    this.fx.update(dt);
    for (const t of this.tags) t.t = Math.min(1, t.t + dt * 2.5);
    for (const c of this.world.chunks.values()) {
      for (const co of c.containers) {
        if (co.shake > 0) co.shake = Math.max(0, co.shake - dt);
        const target = co.looted ? 1 : 0;
        if (co.open !== target) co.open = lerp(co.open, target, Math.min(1, dt * 8));
      }
      for (const pr of c.props) if (pr.kind === 'campfire' && Math.abs(pr.x - f.x) < 500 && Math.abs(pr.y - f.y) < 500 && Math.random() < dt * 14) this.fx.fire(pr.x, pr.y, 1, 4);
    }
    if (!this.attract) {
      // progress / score
      const m = this.distM(this.rv.y);
      if (m > this.maxDist) {
        this.score += (m - this.maxDist) * 2;
        this.maxDist = m;
      }
      if (this.state === 'playing' && this.rv.y <= -GOAL_M * PX_PER_M) this.win();
    }
    this.updateHints(dt);
  }

  updateClock(dt: number) {
    this.hours += (dt * 24) / DAY_SECONDS;
    if (this.hours >= 24) {
      this.hours -= 24;
      this.day++;
      if (!this.attract) this.toast(`Day ${this.day}`, '#ffd9a0');
    }
    const w = this.weather;
    if (!this.attract) {
      w.timer -= dt;
      if (w.timer <= 0) {
        this.rollWeather();
      }
    }
    const tgt = WEATHER[w.type];
    const k = Math.min(1, dt * 0.22);
    w.cur.rain += (tgt.rain - w.cur.rain) * k;
    w.cur.fog += (tgt.fog - w.cur.fog) * k;
    w.cur.dark += (tgt.dark - w.cur.dark) * k;
    if (w.type === 'storm' || (this.attract && w.type === 'rain')) {
      w.lightT -= dt;
      if (w.lightT <= 0) {
        w.flash = 1;
        w.lightT = w.type === 'storm' ? rr(Math.random, 3.5, 9) : rr(Math.random, 10, 18);
        w.thunderT = rr(Math.random, 0.4, 1.6);
      }
    }
    w.flash = Math.max(0, w.flash - dt * 2.6);
    if (w.thunderT > 0) {
      w.thunderT -= dt;
      if (w.thunderT <= 0) {
        audio.thunder();
        if (this.mode !== 'interior') this.shake(0.12);
      }
    }
    w.tick -= dt;
    if (w.tick <= 0) {
      w.tick = 0.25;
      audio.rain(w.cur.rain);
      audio.setScene(this.mode === 'interior' ? 'in' : 'out', this.isNight());
    }
  }

  rollWeather() {
    const w = this.weather;
    const keys = Object.keys(WEATHER) as WeatherType[];
    const next = wpick(Math.random, keys.filter((k) => k !== w.type), (k) => WEATHER[k].weight * (k === 'storm' && this.hours > 4 && this.hours < 8 ? 0.4 : 1));
    w.type = next;
    w.timer = rr(Math.random, 75, 150);
    w.lightT = rr(Math.random, 2, 6);
    if (!this.attract) this.toast(`Weather: ${WEATHER[next].name} ${WEATHER[next].icon}`, '#b8d6ee');
  }

  afterChunks(created: Chunk[]) {
    for (const ch of created) {
      if (this.spawned.has(ch.c)) continue;
      this.spawned.add(ch.c);
      for (const s of ch.spawns) {
        if (this.zombies.length > 150) break;
        if (this.attract && Math.random() < 0.5) continue;
        spawnZombie(this, s.type, s.x, s.y, s.idle);
      }
    }
  }

  director(dt: number) {
    this.dirT -= dt;
    // the louder things get, the faster the next horde finds you
    this.hordeT -= dt * (1 + this.noiseLv * 4);
    if (this.dirT > 0) return;
    this.dirT = 2.2;
    const f = this.focus();
    for (const z of this.zombies) if (!this.world.chunks.has(chunkIdx(z.y))) z.dead = true;
    const dm = this.distM(this.rv.y);
    const night = this.isNight();
    const dd = DIFFS[this.attract ? 'normal' : this.diff];
    let near = 0;
    for (const z of this.zombies) if (!z.dead && Math.hypot(z.x - f.x, z.y - f.y) < 900) near++;
    let target = (2 + Math.min(8, dm / 900)) * dd.target * (night ? 1.3 : 1) * (this.mode === 'foot' ? 1 : 0.6);
    if (this.attract) target = 5;
    if (near < target && this.zombies.length < dd.cap && this.mode !== 'interior') {
      const n = 1;
      for (let i = 0; i < n; i++) this.spawnRing(false, 560, 760);
    }
    if (!this.attract && this.hordeT <= 0 && this.mode !== 'interior' && dm > 800) {
      this.hordeT = (night ? rr(Math.random, 150, 230) : rr(Math.random, 300, 420)) * dd.gap;
      const n = Math.round((4 + Math.min(6, Math.floor(dm / 1400))) * dd.horde);
      let ok = 0;
      for (let i = 0; i < n; i++) if (this.spawnRing(true, 600, 760)) ok++;
      if (ok) {
        this.toast('🧟 A horde is closing in!', '#ff8a8a', 3.5);
        audio.groan(true);
        this.glitch = 0.5;
      }
    }
  }

  /** raise the hidden noise meter — gunfire, blasts and firelight make the next horde arrive sooner */
  addNoise(amount: number) {
    if (this.attract || this.state !== 'playing') return;
    this.noiseLv = Math.min(1, this.noiseLv + amount);
  }

  spawnRing(chase: boolean, d0: number, d1: number): Zombie | null {
    const f = this.focus();
    for (let tries = 0; tries < 8; tries++) {
      const ahead = this.mode === 'drive' && Math.random() < 0.75;
      const a = ahead ? -Math.PI / 2 + (Math.random() - 0.5) * 1.6 : Math.random() * TAU;
      const d = rr(Math.random, d0, d1);
      let x = f.x + Math.cos(a) * d,
        y = f.y + Math.sin(a) * d;
      if (Math.random() < 0.5) x = roadX(y) + rr(Math.random, -110, 110);
      if (Math.abs(x - roadX(y)) > HALF_W - 30 || y > SOUTH_LIMIT - 30) continue;
      if (!this.world.chunks.has(chunkIdx(y))) continue;
      if (this.world.blockAt(x, y) || this.world.buildingAt(x, y)) continue;
      if (Math.hypot(x - f.x, y - f.y) < 480) continue;
      const type = pickZType(Math.random, this.distM(y), this.isNight());
      const z = spawnZombie(this, type, x, y, false, false);
      if (chase) {
        z.state = 'chase';
        z.t = 8;
      }
      return z;
    }
    return null;
  }

  updatePickups(dt: number) {
    const P = this.p;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const k = this.pickups[i];
      k.age += dt;
      if (k.delay > 0) {
        k.delay -= dt;
        continue;
      }
      k.x += k.vx * dt;
      k.y += k.vy * dt;
      k.vx *= Math.exp(-3 * dt);
      k.vy *= Math.exp(-3 * dt);
      k.z += k.vz * dt;
      k.vz -= 560 * dt;
      if (k.z <= 0) {
        k.z = 0;
        if (Math.abs(k.vz) > 60) k.vz = -k.vz * 0.4;
        else k.vz = 0;
      }
      this.world.resolve(k, 5);
      if (this.mode === 'foot') {
        const d = Math.hypot(P.x - k.x, P.y - k.y);
        if (k.age > 0.45 && d < 90) {
          const s = (1 - d / 90) * 420 * dt + 40 * dt;
          k.x += ((P.x - k.x) / (d || 1)) * s;
          k.y += ((P.y - k.y) / (d || 1)) * s;
        }
        if (k.age > 0.4 && d < 20) {
          this.collect(k.item, k.qty, k.x, k.y);
          this.pickups.splice(i, 1);
        }
      } else if (k.age > 120) this.pickups.splice(i, 1);
    }
  }

  // ------------------------------------------------------------------------------------------ items
  resolveItem(item: string): string {
    if (item === 'bp_any' || (item.startsWith('bp_') && this.blueprints.has(item))) {
      const next = BP_ORDER.find((b) => !this.blueprints.has(b));
      return next || 'electronics';
    }
    return item;
  }

  collect(item: string, qty: number, x?: number, y?: number) {
    item = this.resolveItem(item);
    const def = itemDef(item);
    const px = x ?? this.p.x,
      py = y ?? this.p.y;
    let label = `+${qty} ${def.name}`;
    if (item.startsWith('w:')) {
      const id = item.slice(2);
      const wp = WEAPONS[id];
      if (this.owned.includes(id)) {
        if (wp.ammo) {
          const amt = Math.max(1, Math.round(wp.mag / wp.per));
          this.inv[wp.ammo] = (this.inv[wp.ammo] || 0) + amt;
          label = `+${amt} ${itemDef(wp.ammo).name}`;
        } else {
          this.inv.scrap = (this.inv.scrap || 0) + 2;
          label = '+2 Scrap Metal';
        }
      } else {
        this.owned.push(id);
        if (this.loadout.length < 4) this.loadout.push(id);
        this.mags[id] = this.mags[id] ?? 0;
        this.toast(`NEW WEAPON: ${wp.name}`, RARITY_COLOR[wp.rarity], 3);
        label = `${wp.name}!`;
        if (wp.kind !== 'melee' && this.loadout.includes(id) && (this.inv[wp.ammo] || 0) > 0) {
          const need = wp.mag;
          const take = Math.min(this.inv[wp.ammo], Math.ceil(need / wp.per));
          this.inv[wp.ammo] -= take;
          this.mags[id] = Math.min(wp.mag, take * wp.per);
        }
        this.wi = Math.max(0, this.loadout.indexOf(id));
      }
    } else if (item.startsWith('d:')) {
      const id = item.slice(2);
      this.stock[id] = (this.stock[id] || 0) + 1;
      this.toast(`New decor: ${DECOR[id].name}`, RARITY_COLOR[DECOR[id].rarity], 2.5);
    } else if (item.startsWith('bp_')) {
      this.blueprints.add(item);
      this.toast(`📜 ${def.name.replace('Blueprint: ', '')} blueprint — build it at the workbench`, '#ffd24a', 3.5);
      label = def.name;
    } else if (item === 'keycard') {
      this.inv.keycard = (this.inv.keycard || 0) + 1;
      this.toast('🔑 Keycard — take it to the gate', '#ffd24a', 3.5);
      this.hint = '';
    } else {
      this.inv[item] = (this.inv[item] || 0) + qty;
      if (def.cat === 'throw' && (this.inv[this.throwSel] || 0) <= 0) this.throwSel = item;
      if (item === 'fuel' && !this.tutorial.fuel) {
        this.tutorial.fuel = true;
        this.toast('⛽ Fuel cans are used automatically', '#ffd9a0', 2.5);
      }
    }
    const ri = RARITY_ORDER.indexOf(def.rarity);
    this.fx.text(px, py - 16, label, RARITY_COLOR[def.rarity], 12 + ri, 1.1);
    this.fx.confetti(px, py, RARITY_COLOR[def.rarity], 6 + ri * 4);
    this.fx.flash(px, py, 70 + ri * 30, 0.2, RARITY_COLOR[def.rarity]);
    if (ri >= 2) this.fx.ring(px, py, 50 + ri * 14, RARITY_COLOR[def.rarity], 0.5);
    audio.pickup(ri);
    this.score += ITEM_SCORE[def.rarity] * (def.cat === 'ammo' || def.cat === 'material' ? 1 : 1);
    this.stats.items = (this.stats.items || 0) + 1;
    this.emit();
  }

  useItem(id: string): boolean {
    const def = ITEMS[id];
    if (!def || (this.inv[id] || 0) <= 0) return false;
    if (def.cat !== 'med') return false;
    const p = this.p;
    if (def.heal && p.hp >= p.maxHp && !def.buff) {
      this.toast('Already at full health', '#9fb4cc');
      return false;
    }
    this.inv[id]--;
    if (def.heal) p.hp = Math.min(p.maxHp, p.hp + def.heal);
    if (def.buff === 'speed') p.buffSpeed = 20;
    if (def.buff === 'regen') p.buffRegen = 25;
    if (id === 'adrenaline') p.buffRegen = 15;
    audio.uiOk();
    this.fx.confetti(p.x, p.y, '#7bffb0', 8);
    this.fx.text(p.x, p.y - 18, def.heal ? `+${def.heal} HP` : def.name, '#7bffb0', 13, 1);
    this.emit();
    return true;
  }
  useHeal() {
    const miss = this.p.maxHp - this.p.hp;
    const order = miss > 45 ? ['medkit', 'bandage', 'pills', 'canned', 'adrenaline'] : ['bandage', 'canned', 'pills', 'medkit'];
    for (const id of order) if ((this.inv[id] || 0) > 0 && this.useItem(id)) return;
    this.toast(miss <= 0 ? 'Already at full health' : 'No healing items!', '#ff9a8a');
  }
  cycleThrow(auto = false) {
    const list = ['grenade', 'molotov', 'spray_can'];
    const have = list.filter((k) => (this.inv[k] || 0) > 0);
    if (!have.length) return;
    const i = have.indexOf(this.throwSel);
    this.throwSel = have[(i + 1) % have.length];
    if (!auto) audio.ui();
    this.emit();
  }
  cycleWeapon(dir: number) {
    if (this.loadout.length < 2) return;
    this.setWeapon((this.wi + dir + this.loadout.length) % this.loadout.length);
  }
  setWeapon(i: number) {
    if (i >= this.loadout.length || i === this.wi) return;
    this.wi = i;
    this.p.reload = 0;
    this.p.fireCd = 0.12;
    audio.ui();
    this.emit();
  }

  // ------------------------------------------------------------------------------------------ foot mode
  updateAim() {
    const p = this.p;
    const i = this.input;
    if (i.isTouch) {
      if (i.stickR.on && Math.hypot(i.stickR.x, i.stickR.y) > 0.15) {
        let a = Math.atan2(i.stickR.y, i.stickR.x);
        let best: Zombie | null = null,
          bd = 0.38;
        for (const z of this.zombies) {
          if (z.dead || z.spawnT > 0) continue;
          const dx = z.x - p.x,
            dy = z.y - p.y;
          const d = Math.hypot(dx, dy);
          if (d > 480) continue;
          const da = Math.abs(angDiff(a, Math.atan2(dy, dx)));
          if (da < bd) {
            bd = da;
            best = z;
          }
        }
        if (best) a += angDiff(a, Math.atan2(best.y - p.y, best.x - p.x)) * 0.75;
        p.aim = a;
      } else if (p.moving) {
        const m = i.moveVec();
        p.aim += angDiff(p.aim, Math.atan2(m.y, m.x)) * 0.2;
      }
      this.aimX = p.x + Math.cos(p.aim) * 200;
      this.aimY = p.y + Math.sin(p.aim) * 200;
    } else if (i.mouse.inside) {
      const w = this.screenToWorld(i.mouse.x, i.mouse.y);
      this.aimX = w.x;
      this.aimY = w.y;
      p.aim = Math.atan2(w.y - p.y, w.x - p.x);
    } else if (p.moving) {
      const m = i.moveVec();
      p.aim += angDiff(p.aim, Math.atan2(m.y, m.x)) * 0.25;
      this.aimX = p.x + Math.cos(p.aim) * 200;
      this.aimY = p.y + Math.sin(p.aim) * 200;
    }
  }

  updateFoot(dt: number) {
    const p = this.p;
    const inp = this.input;
    this.updateAim();
    p.buffSpeed = Math.max(0, p.buffSpeed - dt);
    if (p.hp < p.maxHp * 0.5 && this.time - p.lastHurt > 6) p.hp = Math.min(p.maxHp * 0.5, p.hp + 1.5 * dt);
    if (p.buffRegen > 0) {
      p.buffRegen -= dt;
      p.hp = Math.min(p.maxHp, p.hp + 4 * dt);
    }
    const mv = inp.moveVec();
    const mag = Math.hypot(mv.x, mv.y);
    p.sprinting = (inp.down('sprint') || (inp.isTouch && mag > 0.94)) && mag > 0.1 && p.stamina > 3 && p.dodgeT <= 0;
    let speed = 150 * (p.sprinting ? 1.5 : 1) * (p.buffSpeed > 0 ? 1.25 : 1);
    if (p.reload > 0) speed *= 0.92;
    if (this.search) speed *= 0.45;
    if (p.swing > 0) speed *= 0.8;
    // dodge
    p.dodgeCd -= dt;
    if (inp.consume('dodge') && p.dodgeCd <= 0 && p.stamina >= 20 && !this.search) {
      const a = mag > 0.2 ? Math.atan2(mv.y, mv.x) : p.aim + Math.PI;
      p.rollAng = a;
      p.dodgeT = 0.24;
      p.dodgeCd = 0.7;
      p.stamina -= 20;
      p.stamDelay = 0.7;
      p.vx = Math.cos(a) * 500;
      p.vy = Math.sin(a) * 500;
      audio.tone(220, 0.14, 'triangle', 0.12, 200);
      this.fx.dust(p.x, p.y, 4);
      this.kick(Math.cos(a) * 4, Math.sin(a) * 4);
    }
    if (p.dodgeT > 0) {
      p.dodgeT -= dt;
      if (Math.random() < 0.5) this.fx.add({ x: p.x, y: p.y, life: 0.25, max: 0.25, size: 6, color: 'rgba(255,200,140,0.5)', kind: 1, drag: 0, grow: -16 });
    } else {
      const ax = Math.min(1, dt * 13);
      p.vx += (mv.x * speed - p.vx) * ax;
      p.vy += (mv.y * speed - p.vy) * ax;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    this.world.resolve(p, p.r);
    for (const c of rvCircles(this)) {
      const dx = p.x - c[0],
        dy = p.y - c[1];
      const d = Math.hypot(dx, dy);
      const m = c[2] + p.r;
      if (d < m && d > 0.01) {
        p.x += (dx / d) * (m - d);
        p.y += (dy / d) * (m - d);
      }
    }
    this.clampWorld(p, p.r);
    const sp = Math.hypot(p.vx, p.vy);
    p.moving = sp > 25;
    p.walkPhase += sp * dt * 0.085;
    // stamina
    if (p.sprinting) {
      p.stamina = Math.max(0, p.stamina - 24 * dt);
      p.stamDelay = 0.6;
      p.stepT -= dt;
      if (p.stepT <= 0) {
        p.stepT = 0.4;
        noise(this, p.x, p.y, 60);
      }
    } else if (p.stamDelay > 0) p.stamDelay -= dt;
    else p.stamina = Math.min(100, p.stamina + 26 * dt);
    if (p.moving && sp > 60 && Math.random() < dt * 5) this.fx.dust(p.x - Math.cos(p.aim) * 4, p.y + 5, 1);

    playerAttack(this, dt);
    if (inp.consume('swap')) this.cycleWeapon(1);
    if (inp.wheel) this.cycleWeapon(inp.wheel > 0 ? 1 : -1);
    for (let i = 0; i < 4; i++) if (inp.consume('slot' + i)) this.setWeapon(i);
    if (inp.consume('heal')) this.useHeal();
    if (inp.consume('cycle')) this.cycleThrow();
    if (inp.consume('throw')) throwItem(this);
    if (inp.consume('tag')) tagWall(this);
    if (inp.consume('honk')) audio.honk();

    this.updateSearch(dt);
    if (inp.consume('guide')) {
      this.guideOn = !this.guideOn;
      this.toast(this.guideOn ? '🧭 Route guide on' : 'Route guide off', '#ffd9a0', 1.6);
    }
    this.updateGuide(dt);
    this.findInteract();
    if (inp.consume('interact') && this.prompt && !this.search) this.doInteract();
    // gate auto-open w/ keycard
    this.tryGate(this.p.x, this.p.y, 120);
  }

  /** how many of the dead are around the RV (for the outside cam, door light and door prompt) */
  rvThreat() {
    if (this.time - this.threatT < 0.2) return this.threatCache;
    this.threatT = this.time;
    let near = 0,
      attacking = 0;
    const rv = this.rv;
    for (const z of this.zombies) {
      if (z.dead || z.spawnT > 0) continue;
      const d = Math.hypot(z.x - rv.x, z.y - rv.y);
      if (d < 320) near++;
      if (d < 95 && (z.state === 'chase' || z.state === 'windup' || z.state === 'recover')) attacking++;
    }
    this.threatCache = { near, attacking };
    return this.threatCache;
  }

  /** inside the RV: tell the player when the siege is over */
  homeTick(dt: number) {
    this.intT += dt;
    const th = this.rvThreat();
    if (th.attacking > 0) this.calmWas = true;
    else if (this.calmWas && this.intT > 4) {
      this.calmWas = false;
      this.toast('✔ They lost interest — all clear', '#8fffb8', 2.6);
      audio.uiOk();
    }
  }

  /** contextual or pooled radio broadcast */
  pickBroadcast(): { src: string; text: string } {
    const nb = this.nextStop();
    const m = Math.floor(this.distM(this.rv.y));
    const pct = Math.min(100, Math.round((m / GOAL_M) * 100));
    const pool: { src: string; text: string; w: number }[] = [];
    const add = (src: string, text: string, w: number) => pool.push({ src, text, w });
    if (this.rv.fuel < this.rv.maxFuel * 0.35 && (this.inv.fuel || 0) <= 0)
      add('HAVEN NET', 'Fuel alarm — trunks, pumps and jerry cans all carry a can. Do not stall out in the open.', 9);
    if (nb >= 0 && nb % 2 === 1 && (this.inv.keycard || 0) <= 0)
      add('MILITARY', `Checkpoint at ${STOPS_M[nb]} m is locked. Keycards live in police lockers. Do not ask again.`, 9);
    if (nb >= 0 && STOPS_M[nb] - m < 450)
      add('HAVEN NET', `Roadblock at ${STOPS_M[nb]} m ahead. Blow it, ram it, or find the key — your call, driver.`, 6);
    if (nb < 0) add('HAVEN NET', `Haven City is ${Math.max(0, GOAL_M - m)} m north and the gate is open. Roll in.`, 10);
    if (this.isNight()) add('MILITARY', 'Dark out. Howlers sing at night — shoot them first or they bring friends.', 6);
    if (this.weather.type === 'storm' || this.weather.type === 'rain')
      add('WEATHER DESK', `${WEATHER[this.weather.type].name} on the highway. Rain masks your noise; lightning shows the horde.`, 6);
    if (this.weather.type === 'fog') add('WEATHER DESK', 'Fog bank ahead. Zombies lose you in it — so do your headlights.', 6);
    if (this.rv.hp < this.rv.maxHp * 0.4) add('SURVIVOR NET', 'That sounded expensive. Patch the hull before the next checkpoint, friend.', 7);
    add('HAVEN NET', `${m.toLocaleString()} of ${GOAL_M.toLocaleString()} m — ${pct}% of the way. Keep the wheels pointing north.`, 5);
    const pickWeighted = (arr: { src: string; text: string; w: number }[]) => {
      let total = 0;
      for (const p of arr) total += p.w;
      let x = Math.random() * total;
      for (const p of arr) {
        x -= p.w;
        if (x <= 0) return p;
      }
      return arr[arr.length - 1];
    };
    for (let i = 0; i < 4; i++) {
      // half the time a contextual report, half the time a scripted broadcast from the pool
      const b = pool.length && Math.random() < 0.5 ? pickWeighted(pool) : pickWeighted(RADIO);
      if (b.text !== this.lastRadio || i === 3) {
        this.lastRadio = b.text;
        return { src: b.src, text: b.text };
      }
    }
    const fallback = pickWeighted(RADIO);
    this.lastRadio = fallback.text;
    return { src: fallback.src, text: fallback.text };
  }

  startBroadcast() {
    const b = this.pickBroadcast();
    this.radio = { src: b.src, text: b.text, t: 0, dur: 2.6 + b.text.length * 0.042, chars: 0, tick: 0 };
    audio.tune();
    this.emit();
  }

  updateRadio(dt: number) {
    const r = this.radio;
    if (!r) return;
    r.t += dt;
    r.chars += dt * 44;
    r.tick -= dt;
    if (r.tick <= 0 && r.chars < r.text.length) {
      r.tick = 0.2 + Math.random() * 0.25;
      audio.blip();
    }
    const away = this.mode === 'foot' && Math.hypot(this.p.x - this.rv.x, this.p.y - this.rv.y) > 300;
    if (r.t > r.dur || away || (this.mode === 'interior' && this.int.arrange)) {
      this.radio = null;
      audio.off();
      this.emit();
    }
  }

  guideTarget(): { x: number; y: number } | null {
    const nb = this.nextStop();
    if (nb >= 0 && nb % 2 === 1 && (this.inv.keycard || 0) <= 0) {
      let best: { x: number; y: number } | null = null,
        bd = 1e9;
      for (const ch of this.world.chunks.values())
        for (const c of ch.containers) {
          if (c.special !== 'key' || c.looted) continue;
          const d = Math.hypot(c.x - this.p.x, c.y - this.p.y);
          if (d < bd) {
            bd = d;
            best = { x: c.x, y: c.y + c.h / 2 + 14 };
          }
        }
      if (best) return best;
    }
    const d = rvDoor(this);
    return Math.hypot(d.x - this.p.x, d.y - this.p.y) > 150 ? d : null;
  }

  updateGuide(dt: number) {
    const tgt = this.guideOn ? this.guideTarget() : null;
    if (!tgt) {
      this.guidePath = [];
      return;
    }
    this.guideNav.update(this, tgt.x, tgt.y, dt);
    this.guideT -= dt;
    if (this.guideT <= 0) {
      this.guideT = 0.3;
      let pts = this.guideNav.path(this, this.p.x, this.p.y);
      if (pts.length < 2) pts = [[this.p.x, this.p.y], [tgt.x, tgt.y]];
      else {
        const l = pts[pts.length - 1];
        if (Math.hypot(l[0] - tgt.x, l[1] - tgt.y) > 60) pts.push([tgt.x, tgt.y]);
      }
      this.guidePath = pts;
    }
  }

  clampWorld(e: { x: number; y: number }, r: number) {
    const rx = roadX(e.y);
    e.x = clamp(e.x, rx - HALF_W + r, rx + HALF_W - r);
    if (e.y > SOUTH_LIMIT - r) e.y = SOUTH_LIMIT - r;
  }

  tryGate(x: number, y: number, range: number) {
    if ((this.inv.keycard || 0) <= 0) return;
    for (const ch of this.world.chunksIn(y - range, y + range)) {
      const bl = ch.blockade;
      if (!bl || bl.kind !== 'gate' || bl.cleared || bl.opening) continue;
      if (Math.hypot(bl.x - x, bl.y - y) < range + 40) {
        this.inv.keycard--;
        openGate(this, bl);
        this.emit();
      }
    }
  }

  findInteract() {
    const p = this.p;
    let best: { text: string; kind: string; obj?: any } | null = null;
    let bd = 1e9;
    const door = rvDoor(this);
    const dd = Math.hypot(door.x - p.x, door.y - p.y);
    if (dd < 62) {
      best = { text: 'Enter RV', kind: 'rv' };
      bd = dd;
    }
    const inBuilding = this.world.buildingAt(p.x, p.y);
    for (const c of this.world.containersNear(p.x, p.y, 90)) {
      if (c.looted || c.kind === 'trunk' && false) continue;
      // no reaching through walls: a container inside a building is only reachable from that same building
      const cBuilding = this.world.buildingAt(c.x, c.y);
      if (cBuilding && cBuilding !== inBuilding) continue;
      const cx = clamp(p.x, c.x - c.w / 2, c.x + c.w / 2),
        cy = clamp(p.y, c.y - c.h / 2, c.y + c.h / 2);
      const d = Math.hypot(cx - p.x, cy - p.y);
      if (d < 26 && d < bd && this.world.los(p.x, p.y, c.x, c.y)) {
        bd = d;
        best = { text: (c.locked ? 'Pick lock: ' : 'Search ') + CONTAINERS[c.kind].name, kind: 'cont', obj: c };
      }
    }
    this.prompt = this.search ? null : best;
  }

  doInteract() {
    const pr = this.prompt;
    if (!pr) return;
    if (pr.kind === 'rv') this.enterRv();
    else if (pr.kind === 'cont') this.startSearch(pr.obj as Container);
  }

  // ------------------------------------------------------------------------------------------ searching containers
  startSearch(c: Container) {
    if (c.looted) return;
    const s: SearchState = {
      cont: c, progress: 0, time: 0.9 + 0.3 * c.loot.length, zoneAt: 0.32 + Math.random() * 0.3, zoneW: 0.16, needle: 0, perfect: false, missed: false,
      phase: c.locked ? 'lock' : 'search', lockStage: 0, lockPos: 0, lockDir: 1, lockZone: 0.3 + Math.random() * 0.4, lockW: 0.17, revealT: 0, revealIdx: 0, bonus: 0, flash: 0,
    };
    this.search = s;
    audio.door();
    this.p.vx *= 0.3;
    this.p.vy *= 0.3;
  }

  updateSearch(dt: number) {
    const s = this.search;
    if (!s) return;
    const p = this.p;
    const c = s.cont;
    const d = Math.hypot(clamp(p.x, c.x - c.w / 2, c.x + c.w / 2) - p.x, clamp(p.y, c.y - c.h / 2, c.y + c.h / 2) - p.y);
    if (d > 44 || p.dodgeT > 0) {
      this.search = null;
      return;
    }
    s.flash = Math.max(0, s.flash - dt * 3);
    c.shake = Math.max(c.shake, 0.05);
    const act = this.input.consume('interact');
    if (s.phase === 'lock') {
      s.lockPos += s.lockDir * dt * 1.15;
      if (s.lockPos >= 1) {
        s.lockPos = 1;
        s.lockDir = -1;
      } else if (s.lockPos <= 0) {
        s.lockPos = 0;
        s.lockDir = 1;
      }
      if (act) {
        if (Math.abs(s.lockPos - s.lockZone) < s.lockW / 2) {
          s.lockStage++;
          audio.lockOk();
          this.fx.spark(c.x, c.y, -Math.PI / 2, 8, '#ffe27a', 2.5);
          s.flash = 1;
          if (s.lockStage >= 2) {
            c.locked = false;
            s.phase = 'search';
            this.fx.text(c.x, c.y - 22, 'UNLOCKED', '#ffe27a', 14, 1);
            this.shake(0.12);
          } else {
            s.lockZone = 0.15 + Math.random() * 0.7;
            s.lockW = 0.14;
          }
        } else {
          audio.uiBad();
          s.lockStage = Math.max(0, s.lockStage - 1);
          s.flash = -1;
          this.shake(0.2);
          noise(this, c.x, c.y, 230);
          this.fx.text(c.x, c.y - 22, 'SLIPPED!', '#ff7a6a', 12, 0.8);
          s.lockZone = 0.15 + Math.random() * 0.7;
        }
      }
      return;
    }
    if (s.phase === 'search') {
      s.progress += dt / s.time;
      s.needle = s.progress;
      if (Math.random() < dt * 9) {
        audio.search();
        this.fx.dust(c.x + (Math.random() - 0.5) * c.w, c.y + (Math.random() - 0.5) * c.h, 1);
      }
      if (act && !s.perfect && !s.missed) {
        if (s.progress >= s.zoneAt && s.progress <= s.zoneAt + s.zoneW) {
          s.perfect = true;
          s.flash = 1;
          s.bonus = 1;
          audio.perfect();
          this.fx.text(c.x, c.y - 26, 'PERFECT! bonus loot', '#ffd24a', 15, 1.2);
          this.fx.ring(c.x, c.y, 60, 'rgba(255,210,74,0.9)', 0.4);
          this.shake(0.12);
        } else {
          s.missed = true;
          s.flash = -1;
          audio.tone(200, 0.12, 'square', 0.08);
        }
      }
      if (s.progress >= 1) this.finishSearch(s);
    }
  }

  finishSearch(s: SearchState) {
    const c = s.cont;
    c.looted = true;
    this.looted.add(c.id);
    this.search = null;
    audio.door();
    this.shake(0.15);
    this.fx.dust(c.x, c.y, 8);
    let loot = c.loot.map((l) => ({ ...l }));
    if (s.perfect) {
      const def = CONTAINERS[c.kind];
      const rng = mulberry(Math.floor(c.x * 31 + c.y * 17));
      loot = loot.concat(rollLoot(rng, def.table === 'rare' ? 'rare' : def.table, 1, this.distM(c.y)));
    }
    loot.forEach((l, i) => {
      const item = this.resolveItem(l.item);
      spawnPickup(this, c.x, c.y, item, l.qty, 0.12 + i * 0.16);
      this.pending.push({
        t: 0.12 + i * 0.16,
        fn: () => {
          const rar = RARITY_ORDER.indexOf(itemDef(item).rarity);
          audio.tone(520 + i * 90, 0.08, 'triangle', 0.1);
          this.fx.confetti(c.x, c.y, RARITY_COLOR[itemDef(item).rarity], 5 + rar * 3);
          this.fx.flash(c.x, c.y, 80 + rar * 30, 0.2, RARITY_COLOR[itemDef(item).rarity]);
        },
      });
    });
    if (!loot.length) this.fx.text(c.x, c.y - 14, 'Empty...', '#9fb4cc', 12, 1);
    this.stats.searched = (this.stats.searched || 0) + 1;
    this.score += 10;
    if (c.ambush) {
      this.pending.push({
        t: 0.45,
        fn: () => {
          const type = pickZType(Math.random, this.distM(c.y), this.isNight());
          const z = spawnZombie(this, type, c.x, c.y + (c.face === 2 ? 20 : -20), false, true);
          z.state = 'chase';
          z.t = 6;
          this.shake(0.4);
          this.glitch = 0.8;
          audio.scream();
          this.fx.text(c.x, c.y - 30, 'AMBUSH!', '#ff6a5a', 16, 1.2);
          this.freeze = 0.1;
        },
      });
    }
    this.autosaveSoon();
    this.emit();
  }

  // ------------------------------------------------------------------------------------------ drive mode
  aiControl(): { thr: number; steer: number } {
    const rv = this.rv;
    const fx = Math.sin(rv.h),
      fy = -Math.cos(rv.h);
    const look = 200;
    const tx = roadX(rv.y - look);
    let desired = Math.atan2(tx - rv.x, look);
    const probe = (off: number) => {
      const a = rv.h + off;
      for (const d of [60, 110, 160]) if (this.world.blockAt(rv.x + Math.sin(a) * d, rv.y - Math.cos(a) * d)) return d;
      return 999;
    };
    const c = probe(0);
    if (c < 200) {
      const l = probe(-0.4),
        r = probe(0.4);
      desired = rv.h + (l > r ? -0.6 : 0.6);
    }
    void fx;
    void fy;
    return { thr: 1, steer: clamp(angDiff(rv.h, desired) * 2.2, -1, 1) };
  }

  updateDrive(dt: number, ai: boolean) {
    const rv = this.rv;
    const inp = this.input;
    let thr = 0,
      steer = 0;
    if (ai) {
      const a = this.aiControl();
      thr = a.thr;
      steer = a.steer;
      rv.speed = Math.max(rv.speed, 120);
    } else {
      const mv = inp.moveVec();
      thr = -mv.y;
      steer = mv.x;
    }
    const eng = this.upgrades.engine || 0;
    const tires = this.upgrades.tires || 0;
    const rain = this.weather.cur.rain;
    // fuel
    if (rv.fuel <= 0.01 && !ai) {
      if ((this.inv.fuel || 0) > 0) {
        this.inv.fuel--;
        rv.fuel = Math.min(rv.maxFuel, rv.fuel + 32);
        rv.outOfFuel = false;
        this.toast('⛽ Refuelled from a fuel can (+32)', '#ffd9a0');
        this.emit();
      } else if (!rv.outOfFuel) {
        rv.outOfFuel = true;
        this.toast('OUT OF FUEL — park (E) and search cars, pumps & jerry cans!', '#ff9a6a', 5);
      }
    }
    const noFuel = rv.fuel <= 0.01 && !ai;
    if (!ai && inp.consume('dodge') && rv.boostCd <= 0 && !noFuel) {
      rv.boostT = 1.2;
      rv.boostCd = 6.5;
      audio.boost();
      this.shake(0.25);
      this.fx.ring(rv.x, rv.y, 90, 'rgba(160,220,255,0.7)', 0.4);
    }
    rv.boostT = Math.max(0, rv.boostT - dt);
    rv.boostCd = Math.max(0, rv.boostCd - dt);
    const offroad = Math.abs(rv.x - roadX(rv.y)) > ROAD_W / 2 + 6;
    let maxSpd = 310 * (1 + 0.12 * eng) * (1 - 0.06 * rain);
    if (offroad) maxSpd *= 0.58 + tires * 0.13;
    if (rv.boostT > 0) maxSpd *= 1.45;
    const accel = (210 + eng * 30) * (rv.boostT > 0 ? 1.9 : 1);
    if (thr > 0.05 && !noFuel) {
      if (rv.speed < maxSpd) rv.speed = Math.min(maxSpd, rv.speed + accel * thr * dt);
      else rv.speed = Math.max(maxSpd, rv.speed - 150 * dt);
    } else if (thr < -0.05) {
      rv.speed -= (rv.speed > 0 ? 560 : 160) * -thr * dt;
      if (rv.speed < -95) rv.speed = -95;
    } else {
      const f = Math.min(Math.abs(rv.speed), (noFuel ? 120 : 80) * dt);
      rv.speed -= Math.sign(rv.speed) * f;
    }
    if (offroad && Math.abs(rv.speed) > maxSpd) rv.speed -= Math.sign(rv.speed) * 200 * dt;
    const turn = (1.6 + 0.12 * tires) / (1 + Math.abs(rv.speed) / 500);
    rv.steer += (steer - rv.steer) * Math.min(1, dt * 10);
    rv.h += rv.steer * turn * dt * clamp(rv.speed / 110, -1, 1);
    const fx = Math.sin(rv.h),
      fy = -Math.cos(rv.h);
    const grip = (5.4 + tires * 0.9) * (1 - rain * 0.28);
    const gk = Math.min(1, grip * dt);
    rv.vx += (fx * rv.speed - rv.vx) * gk;
    rv.vy += (fy * rv.speed - rv.vy) * gk;
    rv.x += rv.vx * dt;
    rv.y += rv.vy * dt;
    // collisions
    this.rvCollide(dt);
    this.clampWorld(rv, 30);
    // fuel use
    const travelled = Math.hypot(rv.vx, rv.vy) * dt;
    if (!ai) {
      const perM = (1 / 36) * (1 - 0.1 * eng) * (rv.boostT > 0 ? 1.8 : 1);
      rv.fuel = Math.max(0, rv.fuel - (travelled / PX_PER_M) * perM);
    }
    ramZombies(this);
    // effects
    const sp = Math.abs(rv.speed);
    rv.smokeT -= dt;
    if (rv.smokeT <= 0 && sp > 30) {
      rv.smokeT = offroad ? 0.03 : rv.boostT > 0 ? 0.03 : 0.12;
      const bx = rv.x - fx * 56,
        by = rv.y - fy * 56;
      if (offroad) this.fx.dust(bx + (Math.random() - 0.5) * 30, by, 1, 'rgba(110,100,85,');
      else if (rv.boostT > 0) this.fx.add({ x: bx, y: by, vx: -fx * 60, vy: -fy * 60, life: 0.35, max: 0.35, size: 7, color: 'rgba(140,210,255,0.8)', kind: 1, drag: 3, grow: -14 });
      else this.fx.smoke(bx, by, 1, 4, 'rgba(120,125,135,', 0.5);
    }
    const lat = Math.abs(rv.vx * Math.cos(rv.h) + rv.vy * Math.sin(rv.h));
    if (lat > 55 && sp > 120 && Math.random() < dt * 20) addDecal(this, rv.x - fx * 30, rv.y - fy * 30, 3, 'rgba(10,10,10,0.35)', 1, 2);
    if (!ai) {
      audio.engine(clamp(sp / 400, 0, 1.2), !noFuel, rv.boostT > 0);
      if (inp.consume('honk')) {
        audio.honk();
        noise(this, rv.x, rv.y, 500);
      }
      // gate auto-open
      this.tryGate(rv.x + fx * 40, rv.y + fy * 40, 150);
      // park
      this.prompt = sp < 70 ? { text: 'Park & get out', kind: 'park' } : null;
      if (inp.consume('interact')) {
        if (sp < 70) this.parkAndExit();
        else this.toast('Slow down to park (hold S / brake)', '#ffb27a');
      }
    }
  }

  rvCollide(_dt: number) {
    const rv = this.rv;
    const w = this.world;
    const tmp = { x: 0, y: 0 };
    const offs = [-37, 0, 37];
    for (let i = 0; i < 3; i++) {
      const fx = Math.sin(rv.h),
        fy = -Math.cos(rv.h);
      tmp.x = rv.x + fx * offs[i];
      tmp.y = rv.y + fy * offs[i];
      const ox = tmp.x,
        oy = tmp.y;
      if (w.resolve(tmp, 27)) {
        const nx = w.normal.x,
          ny = w.normal.y;
        rv.x += tmp.x - ox;
        rv.y += tmp.y - oy;
        const vn = rv.vx * nx + rv.vy * ny;
        if (vn < -20) {
          const impact = -vn;
          rv.vx -= 1.25 * vn * nx;
          rv.vy -= 1.25 * vn * ny;
          rv.speed *= impact > 100 ? 0.4 : 0.8;
          // find collider kinds
          const near = w.near(ox, oy, 33);
          let ram = false;
          for (const c of near) {
            if (!c.on) continue;
            if (c.kind === 'wreck' && c.ref && Math.abs(c.x + c.w / 2 - ox) < c.w) {
              const bull = this.upgrades.bullbar || 0;
              const dmg = Math.max(0, Math.min(impact, 340) - 50) * [0.1, 0.42, 0.78][bull];
              if (rv.hitCd <= 0) damageBlockade(this, c.ref, dmg);
              ram = true;
            } else if (c.kind === 'barrel' && c.ref) {
              damageBarrel(this, c.ref, 999);
            }
          }
          if (rv.hitCd <= 0) {
            rv.hitCd = 0.2;
            if (impact > 90) {
              hurtRv(this, (impact - 90) * 0.075, ox, oy);
              this.shake(Math.min(0.75, impact / 380));
              this.fx.spark(ox, oy, Math.atan2(ny, nx), 8, '#ffd58a', 1.6);
              this.glitch = Math.max(this.glitch, 0.35);
              audio.thud();
              if (ram) this.freeze = Math.max(this.freeze, 0.05);
            }
          }
        }
      }
    }
  }

  parkAndExit() {
    const rv = this.rv;
    rv.parked = true;
    rv.speed = 0;
    rv.vx = 0;
    rv.vy = 0;
    audio.engine(0, false);
    audio.door();
    const d = rvDoor(this);
    const side = Math.cos(rv.h),
      sideY = Math.sin(rv.h);
    this.p.x = d.x + side * 12;
    this.p.y = d.y + sideY * 12;
    this.p.vx = this.p.vy = 0;
    this.world.resolve(this.p, this.p.r);
    this.mode = 'foot';
    this.fade = 0.7;
    this.prompt = null;
    this.autosaveSoon();
    this.emit();
  }

  enterDrive() {
    const rv = this.rv;
    if (rv.fuel <= 0.01 && (this.inv.fuel || 0) <= 0) {
      this.toast('Tank is empty and no fuel cans — scavenge for fuel first!', '#ff9a6a', 4);
      return;
    }
    rv.parked = false;
    rv.speed = 0;
    rv.outOfFuel = false;
    this.mode = 'drive';
    this.fade = 0.8;
    audio.door();
    audio.setScene('out', this.isNight());
    this.autosaveSoon();
    this.emit();
  }

  enterRv() {
    this.mode = 'interior';
    this.fade = 0.9;
    this.int.x = DOOR_POS.x;
    this.int.y = DOOR_POS.y - 36;
    this.int.vx = this.int.vy = 0;
    this.int.arrange = false;
    this.int.held = null;
    this.search = null;
    this.prompt = null;
    audio.door();
    audio.lock();
    this.toasts.length = 0;
    this.intT = 0;
    this.threatT = -1;
    const th0 = this.rvThreat();
    this.calmWas = th0.near > 0;
    if (th0.near > 0) {
      this.toast('🔒 Doors locked — they cannot get in', '#ffd9a0', 2.4);
      this.siegeWarnT = 12;
    }
    audio.setScene('in', this.isNight());
    if (!this.tutorial.inside) {
      this.tutorial.inside = true;
      this.toast('Workbench = upgrades · Bed = sleep · B = decor', '#ffd9a0', 3.5);
    }
    this.autosaveSoon();
    this.emit();
  }

  exitRv() {
    const d = rvDoor(this);
    this.p.x = d.x + Math.cos(this.rv.h) * 14;
    this.p.y = d.y + Math.sin(this.rv.h) * 14;
    this.world.resolve(this.p, this.p.r);
    this.p.vx = this.p.vy = 0;
    this.mode = 'foot';
    this.fade = 0.9;
    audio.door();
    audio.setScene('out', this.isNight());
    this.emit();
  }

  // ------------------------------------------------------------------------------------------ interior
  updateInterior(dt: number) {
    const s = this.int;
    const inp = this.input;
    s.thump = Math.max(0, s.thump - dt);
    // the RV is a safe place: you slowly recover while at home
    const pl = this.p;
    if (this.state === 'playing') {
      pl.safeT = Math.max(0, pl.safeT - dt);
      const cap = pl.safeT > 0 ? pl.maxHp : pl.maxHp * 0.7;
      if (pl.hp < cap) pl.hp = Math.min(cap, pl.hp + (pl.safeT > 0 ? 3.2 : 1.6) * dt);
      pl.stamina = Math.min(100, pl.stamina + 30 * dt);
    }
    if (this.sleep) {
      this.updateSleep(dt);
      return;
    }
    // zoom / camera
    const ww = IW + WS * 2 + 60;
    const fit = Math.min(this.W / ww, (this.H * 0.55) / (IH + WALLH + 80));
    const normal = Math.min(this.W / (IW * 0.5), (this.H * 0.8) / (IH + WALLH + WB + 20));
    const zt = s.arrange ? fit : normal;
    s.zoom += (zt - s.zoom) * Math.min(1, dt * 7);
    s.offY += ((s.arrange ? -this.H * 0.12 : this.H * 0.03) - s.offY) * Math.min(1, dt * 7);
    const cx = s.arrange ? IW / 2 : s.x,
      cy = s.arrange ? IH / 2 - 10 : s.y;
    s.camx += (cx - s.camx) * Math.min(1, dt * (s.arrange ? 7 : 8));
    s.camy += (cy - s.camy) * Math.min(1, dt * (s.arrange ? 7 : 8));
    if (inp.consume('arrange')) this.toggleArrange(!s.arrange);
    if (s.arrange) {
      if (inp.consume('reload') && s.held) this.rotateHeld();
      return;
    }
    const mv = inp.moveVec();
    const speed = 128;
    const ax = Math.min(1, dt * 12);
    s.vx += (mv.x * speed - s.vx) * ax;
    s.vy += (mv.y * speed - s.vy) * ax;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    resolveRects(s, 9, floorBlockers(this.placed));
    const sp = Math.hypot(s.vx, s.vy);
    s.moving = sp > 20;
    s.phase += sp * dt * 0.1;
    if (sp > 15) s.a += angDiff(s.a, Math.atan2(s.vy, s.vx)) * Math.min(1, dt * 12);
    s.near = nearestStation(s.x, s.y);
    const thd = s.near && s.near.id === 'door' ? this.rvThreat() : null;
    this.prompt = s.near ? { text: s.near.label + (thd && thd.near > 0 ? ` — ⚠ ${thd.near} outside` : ''), kind: 'station' } : null;
    if (inp.consume('interact') && s.near) this.useStation(s.near.id);
    if (inp.consume('dodge') && s.near?.id === 'seat') this.useStation('seat');
    if (inp.consume('inv')) this.openPanel('supplies');
    if (inp.consume('heal')) this.useHeal();
  }

  useStation(id: string) {
    audio.ui();
    switch (id) {
      case 'seat':
        this.enterDrive();
        break;
      case 'door':
        this.exitRv();
        break;
      case 'bed':
        this.startSleep();
        break;
      case 'bench':
        this.openPanel('bench');
        break;
      case 'rack':
        this.openPanel('rack');
        break;
      case 'locker':
        this.openPanel('supplies');
        break;
      case 'tv': {
        this.p.safeT = Math.max(this.p.safeT, 30);
        this.p.hp = Math.min(this.p.maxHp, this.p.hp + 4);
        this.toast('☕ Feels calm — cozy 30s (+4 HP)', '#ffd9a0', 2.6);
        this.startBroadcast();
        break;
      }
      case 'fridge':
        if ((this.inv.canned || 0) > 0 && (this.p.hp < this.p.maxHp || this.p.safeT <= 0)) {
          this.inv.canned--;
          this.p.hp = Math.min(this.p.maxHp, this.p.hp + 12);
          this.p.safeT = Math.max(this.p.safeT, 20);
          this.toast('Cold beans. +12 HP · cozy 20s', '#ffd9a0');
          audio.uiOk();
        } else this.toast((this.inv.canned || 0) > 0 ? 'Not hungry.' : 'The fridge is empty. Find food!', '#ffd9a0');
        break;
      case 'stove':
        if ((this.inv.canned || 0) > 0 && (this.p.hp < this.p.maxHp || this.p.safeT <= 0)) {
          this.inv.canned--;
          this.p.hp = Math.min(this.p.maxHp, this.p.hp + 30);
          this.p.safeT = Math.max(this.p.safeT, 60);
          this.toast('Hot meal! +30 HP · cozy 60s (full rest at home)', '#ffd9a0', 3.4);
          audio.uiOk();
          this.fx.confetti(this.p.x, this.p.y, '#ffd9a0', 5);
        } else this.toast((this.inv.canned || 0) > 0 ? 'Not hungry.' : 'Nothing to cook. Find canned food.', '#ffd9a0');
        break;
      case 'sink':
        this.p.stamina = 100;
        this.toast('Splashed some water. Feeling fresh.', '#b8d6ee');
        break;
      case 'counter':
        this.toast('A mug of cold coffee. Home.', '#ffd9a0');
        break;
      case 'seat2':
        this.toast('Nobody sits here anymore...', '#b8c0cc');
        break;
    }
    this.emit();
  }

  startSleep() {
    if (this.sleep) return;
    this.sleep = { t: 0, done: false, msg: '' };
    audio.bell();
    this.emit();
  }
  updateSleep(dt: number) {
    const s = this.sleep!;
    s.t += dt;
    if (!s.done && s.t > 1.5) {
      s.done = true;
      const before = this.hours;
      this.hours = (this.hours + 8) % 24;
      if (this.hours < before) this.day++;
      const p = this.p;
      let msg = '';
      if ((this.inv.canned || 0) > 0) {
        this.inv.canned--;
        p.hp = p.maxHp;
        msg = 'Well rested after a meal. HP restored.';
      } else {
        p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.4);
        msg = 'Slept hungry — only partly rested. (Canned food gives a full rest.)';
      }
      p.stamina = 100;
      // siege
      const f = this.rv;
      let n = 0;
      for (const z of this.zombies) if (!z.dead && Math.hypot(z.x - f.x, z.y - f.y) < 220) n++;
      if (n > 0) {
        const dmg = Math.min(8, n * 1.5) * this.armorMul();
        f.hp = Math.max(1, f.hp - dmg);
        msg += ` Something scratched at the hull (-${Math.round(dmg)}).`;
        for (const z of this.zombies) if (!z.dead && Math.hypot(z.x - f.x, z.y - f.y) < 300 && Math.random() < 0.5) z.dead = true;
      }
      this.weather.timer = 0;
      this.rollWeather();
      s.msg = msg;
      this.save();
    }
    if (s.t > 3.3) {
      this.toast(`☀ Day ${this.day} — ${s.msg}`, '#ffd9a0', 5);
      this.sleep = null;
      this.emit();
    }
  }

  togglePip() {
    this.pipBig = !this.pipBig;
    audio.ui();
    this.emit();
  }

  toggleArrange(on: boolean) {
    const s = this.int;
    if (!on && s.held) this.storeHeld();
    s.arrange = on;
    s.hover = null;
    audio.ui();
    if (on) this.toast('Tap decor to lift it, tap a cell to place.', '#ffd9a0', 3);
    this.emit();
  }
  rotateHeld() {
    const h = this.int.held;
    if (!h) return;
    if (DECOR[h.id].w === DECOR[h.id].h || DECOR[h.id].kind === 'wall') return;
    h.rot = h.rot ? 0 : 1;
    audio.ui();
    this.emit();
  }
  storeHeld() {
    const h = this.int.held;
    if (!h) return;
    this.stock[h.id] = (this.stock[h.id] || 0) + 1;
    this.int.held = null;
    audio.ui();
    this.emit();
  }
  selectDecor(id: string) {
    if ((this.stock[id] || 0) <= 0) return;
    if (this.int.held) this.storeHeld();
    this.stock[id]--;
    this.int.held = { id, rot: 0 };
    audio.ui();
    this.emit();
  }
  intToWorld(sx: number, sy: number) {
    const s = this.int;
    const k = this.W / this.cssW;
    return { x: s.camx + (sx * k - this.W / 2) / s.zoom, y: s.camy + (sy * k - this.H / 2 - s.offY) / s.zoom };
  }
  cellFromPoint(px: number, py: number, held: { id: string; rot: number } | null) {
    let cx = Math.floor(px / CELL),
      cy = Math.floor(py / CELL);
    if (py < 0 && py > -WALLH - 6) cy = 0;
    if (held) {
      const [w, h] = dims(held.id, held.rot);
      cx -= Math.floor((w - 1) / 2);
      cy -= Math.floor((h - 1) / 2);
      if (DECOR[held.id].kind === 'wall') cy = 0;
    }
    return { cx, cy };
  }
  onPointer(kind: 'down' | 'move' | 'up', sx: number, sy: number, right: boolean) {
    if (this.state !== 'playing' || this.mode !== 'interior' || !this.int.arrange) return;
    const s = this.int;
    const w = this.intToWorld(sx, sy);
    const held = s.held;
    const c = this.cellFromPoint(w.x, w.y, held);
    s.hover = c;
    if (held) s.valid = canPlace(this.placed, { id: held.id, x: c.cx, y: c.cy, rot: held.rot });
    if (kind !== 'down') return;
    if (right) {
      if (held) this.rotateHeld();
      return;
    }
    if (held) {
      if (s.valid) {
        this.placed.push({ uid: ++this.uidN, id: held.id, x: c.cx, y: c.cy, rot: held.rot });
        s.held = null;
        audio.place();
        this.fx.confetti(0, 0, '#ffd9a0', 0);
        this.score += 5;
        this.emit();
        this.autosaveSoon();
      } else {
        audio.uiBad();
        this.toast("Can't place it there (blocked, or it would trap the way to something).", '#ff9a8a');
      }
    } else {
      const cx = Math.floor(w.x / CELL),
        cy = Math.floor(w.y / CELL);
      let hit: Placed | undefined;
      for (let i = this.placed.length - 1; i >= 0; i--) {
        const pl = this.placed[i];
        const d = DECOR[pl.id];
        if (d.kind === 'wall') {
          if (w.y < 0 && w.y > -WALLH - 6 && cx >= pl.x && cx < pl.x + d.w) {
            hit = pl;
            break;
          }
        } else {
          const [pw, ph] = dims(pl.id, pl.rot);
          if (cx >= pl.x && cx < pl.x + pw && cy >= pl.y && cy < pl.y + ph && w.y >= 0) {
            if (d.kind === 'floor') {
              hit = pl;
              break;
            }
            if (!hit) hit = pl;
          }
        }
      }
      if (hit) {
        this.placed = this.placed.filter((p) => p !== hit);
        s.held = { id: hit.id, rot: hit.rot };
        audio.ui();
        this.emit();
      }
    }
  }

  // ------------------------------------------------------------------------------------------ panels
  openPanel(name: string) {
    this.panel = name;
    this.input.reset();
    audio.ui();
    this.emit();
  }
  closePanel() {
    this.panel = null;
    audio.ui();
    this.emit();
  }

  canAfford(cost: Record<string, number>) {
    return Object.entries(cost).every(([k, v]) => (this.inv[k] || 0) >= v);
  }
  pay(cost: Record<string, number>) {
    for (const [k, v] of Object.entries(cost)) this.inv[k] = (this.inv[k] || 0) - v;
  }
  buildUpgrade(id: string) {
    const def = UPGRADES.find((u) => u.id === id);
    if (!def) return;
    const lvl = this.upgrades[id] || 0;
    if (lvl >= def.max) return;
    if (!this.blueprints.has(def.bp)) {
      this.toast('You need the blueprint first — search safes & toolboxes.', '#ff9a8a');
      audio.uiBad();
      return;
    }
    const cost = def.cost(lvl + 1);
    if (!this.canAfford(cost)) {
      this.toast('Not enough materials.', '#ff9a8a');
      audio.uiBad();
      return;
    }
    this.pay(cost);
    this.upgrades[id] = lvl + 1;
    const oldMax = this.rv.maxHp;
    this.applyUpgradeStats();
    if (id === 'armor') this.rv.hp += this.rv.maxHp - oldMax;
    if (id === 'tank') this.rv.fuel += 35;
    this.rv.fuel = Math.min(this.rv.fuel, this.rv.maxFuel);
    audio.uiOk();
    audio.bell();
    this.score += 120;
    this.toast(`${def.icon} ${def.name} upgraded to level ${lvl + 1}!`, '#7bffb0', 4);
    this.shake(0.15);
    this.stats.upgrades = (this.stats.upgrades || 0) + 1;
    this.autosaveSoon();
    this.emit();
  }
  craft(id: string) {
    const r = RECIPES.find((x) => x.id === id);
    if (!r) return;
    if (!this.canAfford(r.cost)) {
      audio.uiBad();
      return;
    }
    this.pay(r.cost);
    this.inv[r.give] = (this.inv[r.give] || 0) + r.qty;
    audio.uiOk();
    this.emit();
  }
  repairRv() {
    if (this.rv.hp >= this.rv.maxHp) {
      this.toast('RV is in perfect shape.', '#9fb4cc');
      return;
    }
    if ((this.inv.scrap || 0) < 3) {
      audio.uiBad();
      this.toast('Need 3 scrap to patch the RV.', '#ff9a8a');
      return;
    }
    this.inv.scrap -= 3;
    this.rv.hp = Math.min(this.rv.maxHp, this.rv.hp + 25);
    audio.uiOk();
    this.emit();
  }
  refuelManual() {
    if ((this.inv.fuel || 0) <= 0 || this.rv.fuel >= this.rv.maxFuel - 1) return;
    this.inv.fuel--;
    this.rv.fuel = Math.min(this.rv.maxFuel, this.rv.fuel + 32);
    audio.uiOk();
    this.emit();
  }
  paintRv(color: string) {
    if (color === this.rv.paint) return;
    if ((this.inv.spray_can || 0) <= 0) {
      this.toast('A Spray Can is needed for a paint job 🎨', '#ff9a8a');
      audio.uiBad();
      return;
    }
    this.inv.spray_can--;
    this.rv.paint = color;
    audio.spray();
    this.score += 20;
    this.emit();
  }
  toggleLoadout(id: string) {
    const i = this.loadout.indexOf(id);
    if (i >= 0) {
      if (this.loadout.length <= 1) {
        this.toast('Keep at least one weapon equipped.', '#ff9a8a');
        return;
      }
      this.loadout.splice(i, 1);
      this.wi = Math.min(this.wi, this.loadout.length - 1);
    } else {
      if (this.loadout.length >= 4) {
        this.toast('Loadout full (4). Unequip something first.', '#ff9a8a');
        audio.uiBad();
        return;
      }
      this.loadout.push(id);
    }
    audio.ui();
    this.emit();
  }

  // ------------------------------------------------------------------------------------------ camera
  camUpdate(dt: number) {
    const c = this.cam;
    const f = this.focus();
    let tx = f.x,
      ty = f.y;
    let zt = this.baseZoom();
    if (this.mode === 'drive') {
      const rv = this.rv;
      tx = rv.x + rv.vx * 0.42;
      ty = rv.y + rv.vy * 0.42;
      zt *= 0.8 - Math.min(0.14, Math.abs(rv.speed) / 2600);
    } else if (this.mode === 'foot') {
      const p = this.p;
      const i = this.input;
      if (i.isTouch) {
        if (i.stickR.on) {
          tx += i.stickR.x * 70;
          ty += i.stickR.y * 70;
        }
      } else if (i.mouse.inside) {
        tx += (this.aimX - p.x) * 0.2;
        ty += (this.aimY - p.y) * 0.2;
      }
      tx += p.vx * 0.12;
      ty += p.vy * 0.12;
    }
    const k = 1 - Math.exp(-dt * (this.mode === 'drive' ? 9 : 7));
    c.x += (tx - c.x) * k;
    c.y += (ty - c.y) * k;
    c.zoom += (zt - c.zoom) * (1 - Math.exp(-dt * 4));
    c.kx *= Math.exp(-dt * 9);
    c.ky *= Math.exp(-dt * 9);
    c.trauma = Math.max(0, c.trauma - dt * 1.7);
    const t2 = c.trauma * c.trauma;
    this.shakeX = (Math.random() - 0.5) * 30 * t2 * this.dpr + c.kx;
    this.shakeY = (Math.random() - 0.5) * 30 * t2 * this.dpr + c.ky;
    this.shakeR = (Math.random() - 0.5) * 0.04 * t2;
  }

  // ------------------------------------------------------------------------------------------ hints & hud
  objective(): string {
    if (this.attract) return '';
    const nb = this.nextStop();
    if (this.rv.fuel < this.rv.maxFuel * 0.18 && (this.inv.fuel || 0) <= 0) return '⛽ Low fuel — search cars, gas stations and jerry cans';
    if (nb < 0) return `🏙 Haven City is ${Math.max(0, Math.floor(GOAL_M - this.distM(this.rv.y)))} m ahead — keep driving!`;
    const bl = this.world.blockade(nb);
    const d = STOPS_M[nb] - this.distM(this.rv.y);
    if (d > 140) return `➤ Next checkpoint in ${Math.floor(d)} m`;
    if (!bl) return `➤ Checkpoint ${Math.floor(d)} m ahead`;
    if (bl.kind === 'wreck') {
      const bull = this.upgrades.bullbar || 0;
      return `💥 Wreck pile blocks the road — blast it (grenade, spray can, red barrels)${bull < 2 ? ' or build Bull Bar II' : ' or ram it!'}`;
    }
    if ((this.inv.keycard || 0) > 0) return '🔑 You have the keycard — drive up to the gate';
    return '🔑 Gate is locked — find the keycard (locked locker in a nearby building)';
  }

  updateHints(dt: number) {
    this.hintT -= dt;
    if (this.attract || this.state !== 'playing') return;
    if (this.hintT > 0) return;
    this.hintT = 2;
    const t = this.tutorial;
    if (this.mode === 'drive' && !t.park) {
      const nb = this.nextStop();
      const bl = nb >= 0 ? this.world.blockade(nb) : null;
      if (bl && Math.abs(this.rv.y - bl.y) < 320 && Math.abs(this.rv.speed) < 60) {
        t.park = true;
        this.toast('Roadblock! Press E to park and find a way through.', '#ffcf6a', 4);
      }
    }
    if (this.mode === 'foot' && !t.cont && this.prompt?.kind === 'cont') {
      t.cont = true;
      this.toast('E = search · tap E in the gold zone for bonus loot', '#ffd24a', 3.5);
    }
  }

  refreshHud() {
    this.hudT = 0.1;
    const w = this.weapon();
    const rv = this.rv;
    const f = (k: string) => this.inv[k] || 0;
    const tdef = ITEMS[this.throwSel];
    const bl = this.world.chunks.size ? null : null;
    void bl;
    const wd = WEATHER[this.weather.type];
    const th = this.rvThreat();
    this.hud = {
      state: this.state, mode: this.mode, attract: this.attract,
      hp: Math.max(0, this.p.hp), maxHp: this.p.maxHp, stamina: this.p.stamina, rvHp: Math.max(0, rv.hp), rvMax: rv.maxHp, fuel: rv.fuel, fuelMax: rv.maxFuel,
      score: Math.floor(this.score), combo: this.combo, comboT: clamp(this.comboT / 3.2, 0, 1), kills: this.kills, distM: Math.floor(this.distM(rv.y)), bestDist: this.bestDist,
      stops: STOPS_M.map((m, i) => ({ m, cleared: this.cleared.has(i) })),
      weapon: { name: w.name, icon: w.icon, kind: w.kind, mag: this.mags[w.id] || 0, magMax: w.mag, reserve: w.ammo ? f(w.ammo) : 0, reload: this.p.reload > 0 ? 1 - this.p.reload / this.p.reloadMax : 0 },
      hotbar: this.loadout.map((id, i) => ({ id, icon: WEAPONS[id].icon, name: WEAPONS[id].name, active: i === this.wi })),
      throwIcon: tdef?.icon || '💣', throwCount: f(this.throwSel), throwName: tdef?.name || '',
      prompt: this.prompt ? this.prompt.text : null, objective: this.objective(), hours: this.hours, day: this.day, weatherName: wd.name, weatherIcon: this.weather.type === 'clear' ? (this.isNight() ? '🌙' : '❄️') : wd.icon, night: this.isNight(),
      speed: Math.round(Math.abs(rv.speed) * 0.45), boost: rv.boostCd <= 0 ? 1 : 1 - rv.boostCd / 6.5, dodge: this.p.dodgeCd <= 0 ? 1 : 1 - this.p.dodgeCd / 0.7, dmg: this.hudDmg,
      toasts: this.toasts.map((t) => ({ ...t })), medCount: f('bandage') + f('medkit') + f('canned') + f('pills'), fuelCans: f('fuel'),
      panel: this.panel, arrange: this.int.arrange, held: this.int.held ? this.int.held.id : null, searching: !!this.search, sleeping: !!this.sleep, fade: this.fade,
      canPark: this.mode === 'drive' && Math.abs(rv.speed) < 70, nearStation: this.int.near ? this.int.near.id : null, paused: this.state === 'paused', keycard: f('keycard') > 0,
      saved: this.time - this.savedAt < 4,
      resting: this.mode === 'interior' && this.p.hp < (this.p.safeT > 0 ? this.p.maxHp : this.p.maxHp * 0.7),
      cozy: Math.ceil(this.p.safeT), pipBig: this.pipBig, outNear: th.near, outAtk: th.attacking,
      radio: this.radio ? { src: this.radio.src, text: this.radio.text.slice(0, Math.max(0, Math.floor(this.radio.chars))), pct: Math.min(1, this.radio.t / this.radio.dur) } : null,
    };
    this.emit();
  }

  // ------------------------------------------------------------------------------------------ end states
  die(cause: string) {
    if (this.state !== 'playing') return;
    this.state = 'dead';
    this.deadT = 0;
    audio.lose();
    audio.engine(0, false);
    this.shake(1);
    this.glitch = 1;
    this.freeze = 0.2;
    const res = recordScore({ dist: Math.floor(this.maxDist), score: Math.floor(this.score), kills: this.kills, days: this.day, win: false, date: Date.now(), cause });
    this.over = { cause, rank: res.rank, win: false };
    this.bestDist = Math.max(this.bestDist, Math.floor(this.maxDist));
    clearSave();
    this.hasSave = false;
    this.panel = null;
    this.refreshHud();
  }
  win() {
    if (this.state !== 'playing') return;
    this.state = 'win';
    this.deadT = 0;
    audio.victory();
    audio.engine(0, false);
    const bonus = 2000 + Math.floor(this.rv.hp) * 10 + Math.floor(this.rv.fuel) * 5 + Object.values(this.upgrades).reduce((a, b) => a + b, 0) * 100;
    this.score += bonus;
    const res = recordScore({ dist: GOAL_M, score: Math.floor(this.score), kills: this.kills, days: this.day, win: true, date: Date.now(), cause: 'Reached Haven City' });
    this.over = { cause: 'Reached Haven City', rank: res.rank, win: true };
    this.bestDist = GOAL_M;
    clearSave();
    this.hasSave = false;
    this.panel = null;
    this.refreshHud();
  }

  // ------------------------------------------------------------------------------------------ saving
  serialize(): SaveData {
    return {
      v: 1, seed: this.seed, diff: this.diff,
      rv: { x: this.rv.x, y: this.rv.y, h: this.rv.h, hp: this.rv.hp, fuel: this.rv.fuel },
      p: { x: this.p.x, y: this.p.y, hp: this.p.hp, stamina: this.p.stamina },
      mode: this.mode, inv: { ...this.inv }, owned: [...this.owned], loadout: [...this.loadout], mags: { ...this.mags },
      upgrades: { ...this.upgrades }, blueprints: [...this.blueprints], stock: { ...this.stock }, placed: this.placed.map((p) => ({ ...p })),
      looted: [...this.looted], cleared: [...this.cleared], time: this.hours, day: this.day, weather: this.weather.type, score: this.score, kills: this.kills,
      stats: { ...this.stats }, paint: this.rv.paint, tags: this.tags.slice(-40).map((t) => ({ ...t })), paintCharges: this.paintCharges, uidN: this.uidN,
      playSec: this.playSec, maxDist: this.maxDist, gotKey: { ...this.gotKey },
    };
  }
  save() {
    if (this.attract || this.state === 'dead' || this.state === 'win' || this.state === 'menu') return;
    const d = this.serialize();
    (d.rv as any).paint = this.rv.paint;
    writeSave(d);
    this.hasSave = true;
    this.savedAt = this.time;
  }
}

void IW;
void IH;
void startReload;
void rr;
void RV_L;
