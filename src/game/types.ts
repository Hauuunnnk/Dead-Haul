export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export type Mode = 'drive' | 'foot' | 'interior';
export type Difficulty = 'normal' | 'hard' | 'training';
export type GState = 'menu' | 'playing' | 'paused' | 'dead' | 'win';
export type ZType = 'walker' | 'runner' | 'crawler' | 'brute' | 'spitter' | 'bloater' | 'screamer' | 'riot';
export type WeatherType = 'clear' | 'overcast' | 'fog' | 'rain' | 'storm';

export const RARITY_COLOR: Record<Rarity, string> = {
  common: '#aab4c0',
  uncommon: '#5fd38d',
  rare: '#4aa8ff',
  epic: '#c07bff',
  legendary: '#ffb84a',
};
export const RARITY_ORDER: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

export interface ItemDef {
  id: string;
  name: string;
  icon: string;
  cat: 'ammo' | 'med' | 'material' | 'fuel' | 'throw' | 'blueprint' | 'key' | 'misc';
  rarity: Rarity;
  desc: string;
  heal?: number;
  buff?: 'speed' | 'regen';
}

export interface WeaponDef {
  id: string;
  name: string;
  icon: string;
  kind: 'melee' | 'gun' | 'flame';
  rarity: Rarity;
  dmg: number;
  rate: number; // attacks per second
  mag: number;
  reload: number;
  ammo: string; // item id
  per: number; // rounds per ammo item
  spread: number;
  pellets: number;
  speed: number;
  range: number;
  pierce: number;
  knock: number;
  noise: number;
  auto: boolean;
  arc: number; // melee arc
  shake: number;
  desc: string;
}

export interface ZombieDef {
  name: string;
  hp: number;
  speed: number;
  r: number;
  dmg: number;
  reach: number;
  windup: number;
  cd: number;
  score: number;
  skin: string;
  cloth: string;
  knock: number;
  minM: number;
  weight: number;
  night: number;
  desc: string;
}

export interface UpgradeDef {
  id: string;
  name: string;
  icon: string;
  bp: string;
  max: number;
  desc: string;
  cost: (lvl: number) => Record<string, number>;
  effect: (lvl: number) => string;
}

export interface DecorDef {
  id: string;
  name: string;
  icon: string;
  w: number;
  h: number;
  kind: 'floor' | 'rug' | 'wall';
  rarity: Rarity;
  light?: string;
}

export interface Collider {
  t: 'c' | 'r';
  x: number;
  y: number;
  r: number;
  w: number;
  h: number;
  on: boolean;
  pass?: boolean; // bullets pass through
  kind?: string;
  ref?: any;
}

export interface Prop {
  kind: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rot: number;
  v: number;
  col?: Collider;
  hp?: number;
  dead?: boolean;
}

export interface Door {
  side: 'n' | 's' | 'e' | 'w';
  pos: number;
  w: number;
}

export interface Building {
  id: string;
  kind: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  doors: Door[];
  walls: Collider[];
  roof: string;
  floor: string;
  alpha: number;
  lit: boolean;
  floorCv?: HTMLCanvasElement;
  roofCv?: HTMLCanvasElement;
  furn: Prop[];
  seed: number;
}

export interface LootEntry {
  item: string;
  qty: number;
}

export interface Container {
  id: string;
  kind: string;
  x: number;
  y: number;
  w: number;
  h: number;
  face: number;
  locked: boolean;
  looted: boolean;
  loot: LootEntry[];
  ambush: boolean;
  special?: string;
  open: number;
  col?: Collider;
  shake: number;
}

export interface Blockade {
  idx: number;
  kind: 'wreck' | 'gate';
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  open: number; // gate 0..1
  opening: boolean;
  cols: Collider[];
  cleared: boolean;
  hitT: number;
}

export interface LightSrc {
  x: number;
  y: number;
  r: number;
  color: string;
  kind: 'lamp' | 'window' | 'fire';
}

export interface Chunk {
  c: number;
  top: number;
  bottom: number;
  props: Prop[];
  buildings: Building[];
  containers: Container[];
  colliders: Collider[];
  grid: Map<number, Collider[]>;
  lights: LightSrc[];
  spawns: { x: number; y: number; type: ZType; idle: boolean }[];
  blockade: Blockade | null;
  zone: number;
}

export type ZState = 'idle' | 'wander' | 'chase' | 'investigate' | 'windup' | 'recover' | 'stun' | 'flee' | 'scream';

export interface Zombie {
  id: number;
  type: ZType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  hp: number;
  maxHp: number;
  r: number;
  state: ZState;
  t: number;
  tx: number;
  ty: number;
  cd: number;
  flash: number;
  burn: number;
  phase: number;
  spd: number;
  dmgMul: number;
  stuck: number;
  special: number;
  dead: boolean;
  spawnT: number;
  groan: number;
  kx: number;
  ky: number;
  ramCd: number;
  senseT: number;
  los: boolean;
  losT: number;
}

export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  life: number;
  pierce: number;
  knock: number;
  kind: 'bullet' | 'flame' | 'acid' | 'turret';
  hostile: boolean;
  hit: number[];
  r: number;
}

export interface Pickup {
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  item: string;
  qty: number;
  age: number;
  delay: number;
}

export interface Thrown {
  kind: 'grenade' | 'molotov' | 'spray_can';
  x: number;
  y: number;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  t: number;
  dur: number;
  fuse: number;
  landed: boolean;
  rot: number;
}

export interface FireP {
  x: number;
  y: number;
  r: number;
  life: number;
  max: number;
  dps: number;
  kind: 'fire' | 'acid' | 'gas';
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  kind: number; // 0 square 1 circle 2 streak 3 smoke 4 ring
  drag: number;
  grow: number;
  rot: number;
  vr: number;
}

export interface FloatText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  max: number;
  size: number;
  vy: number;
}

export interface Decal {
  x: number;
  y: number;
  r: number;
  rot: number;
  color: string;
  a: number;
  kind: number;
}

export interface Tag {
  x: number;
  y: number;
  rot: number;
  design: number;
  color: string;
  t: number;
}

export interface Placed {
  uid: number;
  id: string;
  x: number;
  y: number;
  rot: number;
}

export interface SearchState {
  cont: Container;
  progress: number;
  time: number;
  zoneAt: number;
  zoneW: number;
  needle: number;
  perfect: boolean;
  missed: boolean;
  phase: 'lock' | 'search' | 'reveal';
  lockStage: number;
  lockPos: number;
  lockDir: number;
  lockZone: number;
  lockW: number;
  revealT: number;
  revealIdx: number;
  bonus: number;
  flash: number;
}

export interface SaveData {
  v: number;
  seed: number;
  diff?: Difficulty;
  rv: { x: number; y: number; h: number; hp: number; fuel: number };
  p: { x: number; y: number; hp: number; stamina: number };
  mode: Mode;
  inv: Record<string, number>;
  owned: string[];
  loadout: string[];
  mags: Record<string, number>;
  upgrades: Record<string, number>;
  blueprints: string[];
  stock: Record<string, number>;
  placed: Placed[];
  looted: string[];
  cleared: number[];
  time: number;
  day: number;
  weather: WeatherType;
  score: number;
  kills: number;
  stats: Record<string, number>;
  paint: string;
  tags: Tag[];
  paintCharges: number;
  uidN: number;
  playSec: number;
  maxDist: number;
  gotKey: Record<number, boolean>;
}

export interface ScoreEntry {
  dist: number;
  score: number;
  kills: number;
  days: number;
  win: boolean;
  date: number;
  cause: string;
}
