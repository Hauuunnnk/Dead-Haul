import type { DecorDef, Difficulty, ItemDef, Rarity, UpgradeDef, WeaponDef, WeatherType, ZType, ZombieDef } from './types';
import type { Rng } from './util';
import { wpick } from './util';

export const CH = 640; // chunk height
export const PX_PER_M = 8;
export const GOAL_M = 12000;
export const STOPS_M = [760, 2600, 4300, 6000, 7800, 9600, 11200];
export const ROAD_W = 300;
export const HALF_W = 880;
export const SOUTH_LIMIT = 380;
export const DAY_SECONDS = 480; // real seconds per in-game day
export const BP_ORDER = ['bp_bullbar', 'bp_engine', 'bp_armor', 'bp_tank', 'bp_turret', 'bp_tires', 'bp_lights'];
export const PAINTS = ['#e6e1d3', '#c0392b', '#3b82d6', '#2e9e5b', '#e8b93a', '#2a2f38', '#e67e22', '#9b59b6'];

export function roadX(y: number): number {
  const t = Math.min(1, Math.max(0, -y / 1600));
  const k = t * t * (3 - 2 * t);
  return k * (110 * Math.sin(y / 2100) + 70 * Math.sin(y / 830 + 1.3));
}

const I = (id: string, name: string, icon: string, cat: ItemDef['cat'], rarity: Rarity, desc: string, extra: Partial<ItemDef> = {}): ItemDef => ({
  id,
  name,
  icon,
  cat,
  rarity,
  desc,
  ...extra,
});

export const ITEMS: Record<string, ItemDef> = {
  ammo_light: I('ammo_light', '9mm Rounds', '🔸', 'ammo', 'common', 'Pistol & SMG ammunition.'),
  ammo_shell: I('ammo_shell', 'Shotgun Shells', '🟥', 'ammo', 'common', 'Twelve-gauge shells.'),
  ammo_heavy: I('ammo_heavy', 'Heavy Rounds', '🔶', 'ammo', 'uncommon', 'Revolver & rifle ammunition.'),
  propane: I('propane', 'Propane Tank', '🧯', 'ammo', 'uncommon', 'Fuel for the Blowtorch Flamer.'),
  bandage: I('bandage', 'Bandage', '🩹', 'med', 'common', 'Restores 25 HP.', { heal: 25 }),
  medkit: I('medkit', 'Medkit', '🧰', 'med', 'uncommon', 'Restores 70 HP.', { heal: 70 }),
  canned: I('canned', 'Canned Food', '🥫', 'med', 'common', 'Restores 18 HP. Needed for a good sleep.', { heal: 18 }),
  energy: I('energy', 'Energy Drink', '🥤', 'med', 'uncommon', 'Speed boost for 20 seconds.', { heal: 5, buff: 'speed' }),
  pills: I('pills', 'Painkillers', '💊', 'med', 'rare', 'Regenerate HP over time.', { heal: 10, buff: 'regen' }),
  adrenaline: I('adrenaline', 'Adrenaline', '💉', 'med', 'epic', 'Heal 30 HP, speed + regen.', { heal: 30, buff: 'speed' }),
  scrap: I('scrap', 'Scrap Metal', '🔩', 'material', 'common', 'Crafting & repairs.'),
  parts: I('parts', 'Engine Parts', '⚙️', 'material', 'uncommon', 'Better components for the RV.'),
  electronics: I('electronics', 'Electronics', '🔌', 'material', 'uncommon', 'Circuit boards and wiring.'),
  fuel: I('fuel', 'Fuel Can', '⛽', 'fuel', 'uncommon', 'Refuels the RV (+32). Used automatically.'),
  grenade: I('grenade', 'Frag Grenade', '💣', 'throw', 'rare', 'Big blast. Clears wreck piles.'),
  molotov: I('molotov', 'Molotov', '🍾', 'throw', 'uncommon', 'Burning pool of fire.'),
  spray_can: I('spray_can', 'Spray Can', '🎨', 'throw', 'common', 'Tag walls (F) or throw it — it explodes!'),
  keycard: I('keycard', 'Checkpoint Keycard', '🔑', 'key', 'epic', 'Opens a locked checkpoint gate.'),
  bp_bullbar: I('bp_bullbar', 'Blueprint: Bull Bar', '📜', 'blueprint', 'rare', 'Unlocks the Bull Bar upgrade.'),
  bp_engine: I('bp_engine', 'Blueprint: Engine', '📜', 'blueprint', 'rare', 'Unlocks Engine upgrades.'),
  bp_armor: I('bp_armor', 'Blueprint: Armor', '📜', 'blueprint', 'rare', 'Unlocks Armor plating.'),
  bp_tank: I('bp_tank', 'Blueprint: Fuel Tank', '📜', 'blueprint', 'rare', 'Unlocks Fuel Tank upgrades.'),
  bp_turret: I('bp_turret', 'Blueprint: Roof Turret', '📜', 'blueprint', 'epic', 'Unlocks the automatic Roof Turret.'),
  bp_tires: I('bp_tires', 'Blueprint: Tires', '📜', 'blueprint', 'rare', 'Unlocks Off-road Tires.'),
  bp_lights: I('bp_lights', 'Blueprint: Headlights', '📜', 'blueprint', 'rare', 'Unlocks Long-range Headlights.'),
};

export const WEAPONS: Record<string, WeaponDef> = {
  fists: W('fists', 'Fists', '👊', 'melee', 'common', { dmg: 8, rate: 2.5, arc: 1.4, range: 34, knock: 120, noise: 60, desc: 'Better than nothing.' }),
  crowbar: W('crowbar', 'Crowbar', '🔧', 'melee', 'common', { dmg: 26, rate: 2.0, arc: 1.7, range: 46, knock: 170, noise: 110, desc: 'Fast, reliable, quiet-ish.' }),
  bat: W('bat', 'Spiked Bat', '🏏', 'melee', 'uncommon', { dmg: 32, rate: 1.7, arc: 1.9, range: 50, knock: 460, noise: 130, desc: 'Sends them flying.' }),
  axe: W('axe', 'Fire Axe', '🪓', 'melee', 'rare', { dmg: 70, rate: 1.0, arc: 2.4, range: 56, knock: 260, noise: 150, shake: 0.35, desc: 'Heavy cleaving arcs.' }),
  pistol: W('pistol', 'M9 Pistol', '🔫', 'gun', 'common', { dmg: 20, rate: 3.6, mag: 12, reload: 1.0, ammo: 'ammo_light', spread: 0.04, speed: 1300, range: 560, noise: 380, desc: 'Dependable sidearm.' }),
  revolver: W('revolver', 'Magnum Revolver', '🤠', 'gun', 'rare', { dmg: 78, rate: 1.5, mag: 6, reload: 1.9, ammo: 'ammo_heavy', spread: 0.03, speed: 1600, range: 640, pierce: 1, knock: 320, noise: 520, shake: 0.3, desc: 'Hits like a truck. Pierces.' }),
  smg: W('smg', 'Mac-10 SMG', '🔫', 'gun', 'uncommon', { dmg: 11, rate: 13, mag: 32, reload: 1.5, ammo: 'ammo_light', spread: 0.14, speed: 1250, range: 480, noise: 440, auto: true, desc: 'A hail of lead.' }),
  shotgun: W('shotgun', 'Pump Shotgun', '💥', 'gun', 'uncommon', { dmg: 12, rate: 1.15, mag: 6, reload: 2.1, ammo: 'ammo_shell', spread: 0.34, pellets: 8, speed: 1150, range: 340, knock: 260, noise: 560, shake: 0.4, desc: 'Close range devastation.' }),
  rifle: W('rifle', 'Hunting Rifle', '🎯', 'gun', 'epic', { dmg: 105, rate: 0.95, mag: 5, reload: 2.2, ammo: 'ammo_heavy', spread: 0.006, speed: 2400, range: 960, pierce: 3, knock: 380, noise: 640, shake: 0.35, desc: 'Long range, punches through lines.' }),
  flamer: W('flamer', 'Blowtorch Flamer', '🔥', 'flame', 'epic', { dmg: 5, rate: 15, mag: 80, reload: 1.6, ammo: 'propane', per: 80, spread: 0.2, speed: 430, range: 170, pierce: 99, knock: 20, noise: 200, auto: true, desc: 'Improvised flamethrower. Burns everything.' }),
};

function W(id: string, name: string, icon: string, kind: WeaponDef['kind'], rarity: Rarity, o: Partial<WeaponDef>): WeaponDef {
  return {
    id,
    name,
    icon,
    kind,
    rarity,
    dmg: 10,
    rate: 2,
    mag: 0,
    reload: 1,
    ammo: '',
    per: 1,
    spread: 0,
    pellets: 1,
    speed: 0,
    range: 40,
    pierce: 0,
    knock: 100,
    noise: 100,
    auto: kind === 'melee',
    arc: 1.5,
    shake: 0.12,
    desc: '',
    ...o,
  };
}
export const WEAPON_TIERS = ['bat', 'pistol', 'smg', 'shotgun', 'revolver', 'axe', 'rifle', 'flamer'];
export const ZONE_WEAPON = ['shotgun', 'smg', 'axe', 'revolver', 'rifle', 'flamer', 'rifle'];

export const ZOMBIES: Record<ZType, ZombieDef> = {
  walker: { name: 'Shambler', hp: 46, speed: 54, r: 11, dmg: 10, reach: 20, windup: 0.45, cd: 1.1, score: 10, skin: '#7f9a78', cloth: '#4b5563', knock: 1, minM: 0, weight: 100, night: 1, desc: 'Slow, stubborn, everywhere.' },
  crawler: { name: 'Crawler', hp: 24, speed: 76, r: 8, dmg: 9, reach: 18, windup: 0.3, cd: 0.9, score: 15, skin: '#8da683', cloth: '#6b4e3d', knock: 1.3, minM: 300, weight: 22, night: 1, desc: 'Low and fast — hard to hit.' },
  runner: { name: 'Runner', hp: 30, speed: 132, r: 10, dmg: 7, reach: 19, windup: 0.25, cd: 0.7, score: 20, skin: '#a5b78f', cloth: '#7f2f2f', knock: 1.2, minM: 800, weight: 26, night: 1.7, desc: 'Sprints straight at you.' },
  spitter: { name: 'Spitter', hp: 40, speed: 54, r: 10, dmg: 0, reach: 0, windup: 0.6, cd: 2.4, score: 45, skin: '#a4d06b', cloth: '#3d5a3a', knock: 1, minM: 1800, weight: 16, night: 1.2, desc: 'Lobs acid from a distance.' },
  bloater: { name: 'Bloater', hp: 105, speed: 36, r: 16, dmg: 12, reach: 26, windup: 0.6, cd: 1.5, score: 55, skin: '#b7b36a', cloth: '#5d6b3a', knock: 0.5, minM: 3000, weight: 9, night: 1, desc: 'Bursts into a toxic blast.' },
  screamer: { name: 'Howler', hp: 34, speed: 66, r: 10, dmg: 6, reach: 18, windup: 0.4, cd: 1.0, score: 65, skin: '#c9d1c0', cloth: '#6f4a7a', knock: 1.2, minM: 4600, weight: 3.5, night: 1.25, desc: 'Screams to call the horde.' },
  brute: { name: 'Brute', hp: 290, speed: 44, r: 18, dmg: 32, reach: 32, windup: 0.75, cd: 1.7, score: 95, skin: '#708a6c', cloth: '#3a2f2f', knock: 0.15, minM: 5400, weight: 5, night: 1.1, desc: 'A walking wall of muscle.' },
  riot: { name: 'Riot Zed', hp: 150, speed: 50, r: 13, dmg: 17, reach: 24, windup: 0.5, cd: 1.3, score: 80, skin: '#7f9a78', cloth: '#2c3e57', knock: 0.5, minM: 6200, weight: 6, night: 1, desc: 'Armored front. Flank it.' },
};

export function pickZType(r: Rng, distM: number, night: boolean): ZType {
  const list = (Object.keys(ZOMBIES) as ZType[]).filter((k) => distM >= ZOMBIES[k].minM);
  return wpick(r, list, (k) => ZOMBIES[k].weight * (night ? ZOMBIES[k].night : 1));
}

const costs = (arr: Record<string, number>[]) => (l: number) => arr[l];
export const UPGRADES: UpgradeDef[] = [
  {
    id: 'bullbar', name: 'Bull Bar', icon: '🐂', bp: 'bp_bullbar', max: 2,
    desc: 'Reinforced front plow. Smash zombies and wreck piles.',
    cost: costs([{}, { scrap: 8, parts: 2 }, { scrap: 14, parts: 3 }]),
    effect: (l) => (l ? `Ram damage x${[1, 1.8, 3][l]}${l >= 2 ? ', smashes wrecks' : ''}` : 'No bull bar'),
  },
  {
    id: 'engine', name: 'Engine', icon: '🏎️', bp: 'bp_engine', max: 3,
    desc: 'More top speed, better acceleration and thriftier fuel use.',
    cost: costs([{}, { scrap: 6, parts: 2 }, { scrap: 10, parts: 3, electronics: 2 }, { scrap: 14, parts: 4, electronics: 3 }]),
    effect: (l) => `+${l * 12}% speed, -${l * 10}% fuel use`,
  },
  {
    id: 'armor', name: 'Armor Plating', icon: '🛡️', bp: 'bp_armor', max: 3,
    desc: 'Steel plates bolted over the body.',
    cost: costs([{}, { scrap: 8, parts: 1 }, { scrap: 12, parts: 2 }, { scrap: 18, parts: 3 }]),
    effect: (l) => `+${l * 40} max HP, -${l * 10}% damage`,
  },
  {
    id: 'tank', name: 'Fuel Tank', icon: '⛽', bp: 'bp_tank', max: 3,
    desc: 'Bigger tank, longer legs.',
    cost: costs([{}, { scrap: 5, parts: 1 }, { scrap: 8, parts: 2 }, { scrap: 12, parts: 3 }]),
    effect: (l) => `Capacity ${100 + l * 35}`,
  },
  {
    id: 'turret', name: 'Roof Turret', icon: '🎯', bp: 'bp_turret', max: 2,
    desc: 'Automatic gun that defends the RV. Uses 9mm rounds.',
    cost: costs([{}, { scrap: 8, parts: 2, electronics: 3 }, { scrap: 12, parts: 3, electronics: 4 }]),
    effect: (l) => (l ? ['', 'Single barrel, 5 shots/s', 'Twin barrel, 9 shots/s, more damage'][l] : 'No turret'),
  },
  {
    id: 'tires', name: 'Off-road Tires', icon: '🛞', bp: 'bp_tires', max: 2,
    desc: 'Grip, steering and less speed lost on dirt.',
    cost: costs([{}, { scrap: 6, parts: 2 }, { scrap: 10, parts: 3, electronics: 1 }]),
    effect: (l) => `+${l * 18}% grip, better off-road`,
  },
  {
    id: 'lights', name: 'Headlights', icon: '💡', bp: 'bp_lights', max: 2,
    desc: 'Long-range beams for night driving.',
    cost: costs([{}, { scrap: 4, electronics: 2 }, { scrap: 6, electronics: 3 }]),
    effect: (l) => `Beam range +${l * 30}%`,
  },
];

export interface Recipe {
  id: string;
  name: string;
  icon: string;
  cost: Record<string, number>;
  give: string;
  qty: number;
}
export const RECIPES: Recipe[] = [
  { id: 'r_light', name: '9mm Handloads', icon: '🔸', cost: { scrap: 3 }, give: 'ammo_light', qty: 12 },
  { id: 'r_shell', name: 'Shell Reload', icon: '🟥', cost: { scrap: 4 }, give: 'ammo_shell', qty: 6 },
  { id: 'r_heavy', name: 'Heavy Rounds', icon: '🔶', cost: { scrap: 4, parts: 1 }, give: 'ammo_heavy', qty: 6 },
  { id: 'r_grenade', name: 'Pipe Grenade', icon: '💣', cost: { scrap: 3, electronics: 1 }, give: 'grenade', qty: 1 },
  { id: 'r_medkit', name: 'Field Medkit', icon: '🧰', cost: { bandage: 2, scrap: 1 }, give: 'medkit', qty: 1 },
];

const D = (id: string, name: string, icon: string, w: number, h: number, kind: DecorDef['kind'], rarity: Rarity, light?: string): DecorDef => ({ id, name, icon, w, h, kind, rarity, light });
export const DECOR: Record<string, DecorDef> = {
  couch: D('couch', 'Plaid Couch', '🛋️', 2, 1, 'floor', 'common'),
  table: D('table', 'Fold-out Table', '🍽️', 2, 1, 'floor', 'common'),
  plant: D('plant', 'Potted Fern', '🪴', 1, 1, 'floor', 'common'),
  armchair: D('armchair', 'Armchair', '💺', 1, 1, 'floor', 'uncommon'),
  floorlamp: D('floorlamp', 'Floor Lamp', '🛋', 1, 1, 'floor', 'uncommon', '#ffcf8a'),
  guitar: D('guitar', 'Acoustic Guitar', '🎸', 1, 1, 'floor', 'rare'),
  beanbag: D('beanbag', 'Bean Bag', '🟠', 1, 1, 'floor', 'uncommon'),
  catbed: D('catbed', 'Cat Bed', '🐈', 1, 1, 'floor', 'rare'),
  boombox: D('boombox', 'Boombox', '📻', 1, 1, 'floor', 'rare', '#ff9acb'),
  cooler: D('cooler', 'Cooler Box', '🧊', 1, 1, 'floor', 'common'),
  rug_red: D('rug_red', 'Red Rug', '🟥', 2, 2, 'rug', 'common'),
  rug_blue: D('rug_blue', 'Navy Runner', '🟦', 3, 1, 'rug', 'uncommon'),
  rug_round: D('rug_round', 'Round Rug', '🟢', 2, 2, 'rug', 'rare'),
  poster_map: D('poster_map', 'Road Map', '🗺️', 2, 1, 'wall', 'common'),
  poster_band: D('poster_band', 'Band Poster', '🎤', 1, 1, 'wall', 'uncommon'),
  photo: D('photo', 'Family Photo', '🖼️', 1, 1, 'wall', 'common'),
  pennant: D('pennant', 'Pennant Flags', '🚩', 2, 1, 'wall', 'uncommon'),
  string_lights: D('string_lights', 'String Lights', '✨', 3, 1, 'wall', 'rare', '#ffd9a0'),
  clock: D('clock', 'Wall Clock', '🕰️', 1, 1, 'wall', 'common'),
  dreamcatcher: D('dreamcatcher', 'Dreamcatcher', '🪶', 1, 1, 'wall', 'rare'),
  trophy: D('trophy', 'Trophy Shelf', '🏆', 2, 1, 'wall', 'epic'),
  neon: D('neon', 'Neon "OPEN"', '💡', 2, 1, 'wall', 'epic', '#ff5fa2'),
};
export const DECOR_IDS = Object.keys(DECOR);

export function itemDef(id: string): ItemDef {
  if (ITEMS[id]) return ITEMS[id];
  if (id.startsWith('w:')) {
    const w = WEAPONS[id.slice(2)];
    return { id, name: w.name, icon: w.icon, cat: 'misc', rarity: w.rarity, desc: w.desc };
  }
  if (id.startsWith('d:')) {
    const d = DECOR[id.slice(2)];
    return { id, name: d.name, icon: d.icon, cat: 'misc', rarity: d.rarity, desc: 'Interior decoration for the RV.' };
  }
  return { id, name: id, icon: '❓', cat: 'misc', rarity: 'common', desc: '' };
}

export type LootRow = [string, number, number, number];
export const LOOT: Record<string, LootRow[]> = {
  general: [['scrap', 18, 1, 3], ['ammo_light', 12, 6, 14], ['bandage', 9, 1, 2], ['canned', 11, 1, 2], ['ammo_shell', 5, 3, 6], ['fuel', 4, 1, 1], ['electronics', 6, 1, 2], ['molotov', 3, 1, 1], ['spray_can', 6, 1, 1], ['decor', 5, 1, 1], ['parts', 4, 1, 1], ['propane', 2, 1, 1], ['bp_any', 1.2, 1, 1], ['weapon', 1.6, 1, 1], ['energy', 5, 1, 1], ['ammo_heavy', 3, 3, 5], ['grenade', 1.5, 1, 1], ['medkit', 2, 1, 1]],
  med: [['bandage', 25, 1, 3], ['medkit', 12, 1, 1], ['pills', 10, 1, 1], ['canned', 5, 1, 1], ['energy', 4, 1, 1], ['adrenaline', 2, 1, 1]],
  ammo: [['ammo_light', 25, 10, 24], ['ammo_shell', 14, 4, 8], ['ammo_heavy', 12, 4, 8], ['grenade', 4, 1, 1], ['propane', 3, 1, 1], ['scrap', 4, 1, 2]],
  mech: [['scrap', 28, 2, 4], ['parts', 14, 1, 2], ['electronics', 12, 1, 2], ['fuel', 6, 1, 1], ['propane', 3, 1, 1], ['spray_can', 4, 1, 1]],
  food: [['canned', 30, 1, 3], ['energy', 12, 1, 1], ['pills', 3, 1, 1], ['bandage', 4, 1, 1], ['decor', 2, 1, 1]],
  junk: [['scrap', 20, 1, 3], ['canned', 8, 1, 1], ['spray_can', 8, 1, 1], ['decor', 5, 1, 1], ['bandage', 4, 1, 1], ['ammo_light', 6, 4, 8], ['electronics', 4, 1, 1]],
  car: [['fuel', 14, 1, 1], ['scrap', 14, 1, 3], ['ammo_light', 8, 5, 10], ['canned', 5, 1, 1], ['parts', 6, 1, 1], ['electronics', 5, 1, 1], ['spray_can', 3, 1, 1], ['decor', 2, 1, 1], ['energy', 3, 1, 1]],
  rare: [['parts', 10, 1, 2], ['electronics', 10, 1, 3], ['medkit', 8, 1, 1], ['ammo_heavy', 8, 4, 8], ['grenade', 8, 1, 2], ['decor', 12, 1, 1], ['weapon', 6, 1, 1], ['adrenaline', 5, 1, 1]],
  survivor: [['ammo_light', 14, 5, 12], ['bandage', 12, 1, 2], ['canned', 10, 1, 2], ['spray_can', 8, 1, 1], ['molotov', 8, 1, 1], ['weapon', 4, 1, 1], ['decor', 6, 1, 1], ['energy', 5, 1, 1]],
  mil: [['ammo_light', 12, 12, 24], ['ammo_shell', 12, 6, 10], ['ammo_heavy', 12, 6, 10], ['grenade', 10, 1, 2], ['medkit', 6, 1, 1], ['weapon', 5, 1, 1], ['propane', 5, 1, 1]],
  fuelt: [['fuel', 30, 1, 2], ['propane', 6, 1, 1], ['scrap', 6, 1, 2]],
};

export interface ContDef {
  w: number;
  h: number;
  slots: [number, number];
  table: string;
  lock: number;
  ambush: number;
  name: string;
}
export const CONTAINERS: Record<string, ContDef> = {
  crate: { w: 34, h: 26, slots: [1, 3], table: 'general', lock: 0.04, ambush: 0.04, name: 'Wooden Crate' },
  locker: { w: 26, h: 38, slots: [1, 3], table: 'general', lock: 0.3, ambush: 0.08, name: 'Metal Locker' },
  toolbox: { w: 32, h: 18, slots: [1, 3], table: 'mech', lock: 0, ambush: 0, name: 'Toolbox' },
  medcab: { w: 32, h: 22, slots: [1, 3], table: 'med', lock: 0.1, ambush: 0, name: 'Medicine Cabinet' },
  ammobox: { w: 34, h: 22, slots: [1, 2], table: 'ammo', lock: 0.15, ambush: 0, name: 'Ammo Box' },
  fridge: { w: 30, h: 34, slots: [1, 3], table: 'food', lock: 0, ambush: 0.1, name: 'Fridge' },
  suitcase: { w: 32, h: 20, slots: [1, 2], table: 'general', lock: 0.1, ambush: 0, name: 'Suitcase' },
  trunk: { w: 34, h: 20, slots: [1, 3], table: 'car', lock: 0, ambush: 0.05, name: 'Car Trunk' },
  dumpster: { w: 58, h: 34, slots: [2, 4], table: 'junk', lock: 0, ambush: 0.3, name: 'Dumpster' },
  safe: { w: 28, h: 28, slots: [1, 2], table: 'rare', lock: 1, ambush: 0, name: 'Heavy Safe' },
  backpack: { w: 22, h: 22, slots: [1, 2], table: 'survivor', lock: 0, ambush: 0.12, name: 'Dropped Backpack' },
  wardrobe: { w: 42, h: 24, slots: [1, 3], table: 'general', lock: 0, ambush: 0.15, name: 'Wardrobe' },
  milcrate: { w: 42, h: 28, slots: [2, 3], table: 'mil', lock: 0.3, ambush: 0, name: 'Military Crate' },
  jerry: { w: 22, h: 22, slots: [1, 2], table: 'fuelt', lock: 0, ambush: 0, name: 'Jerry Cans' },
};

export const WEATHER: Record<WeatherType, { name: string; icon: string; rain: number; fog: number; dark: number; weight: number }> = {
  clear: { name: 'Clear & Cold', icon: '🌙', rain: 0, fog: 0, dark: 0, weight: 4 },
  overcast: { name: 'Overcast', icon: '☁️', rain: 0, fog: 0.15, dark: 0.12, weight: 3 },
  fog: { name: 'Dense Fog', icon: '🌫️', rain: 0, fog: 1, dark: 0.1, weight: 2 },
  rain: { name: 'Rain', icon: '🌧️', rain: 0.65, fog: 0.2, dark: 0.2, weight: 3 },
  storm: { name: 'Thunderstorm', icon: '⛈️', rain: 1, fog: 0.15, dark: 0.32, weight: 1.6 },
};

export interface Broadcast {
  src: string;
  text: string;
  w: number;
}

export const RADIO: Broadcast[] = [
  // Haven official
  { src: 'HAVEN NET', text: 'Haven City Broadcast — walls holding, lights on, gate open for anyone who can still drive. Keep north.', w: 6 },
  { src: 'HAVEN NET', text: 'Curfew reminder: the north gate closes at 22:00. Miss it and you sleep in the ditch.', w: 4 },
  { src: 'HAVEN NET', text: 'Population update: 4,112 souls behind the wall. 96 arrived this week. 40 left and did not come back.', w: 4 },
  { src: 'HAVEN NET', text: 'Scrap drive: engines, batteries, canned food. We trade ammunition for parts. No haggling.', w: 4 },
  { src: 'HAVEN NET', text: 'Someone painted a smiley face on the north wall. Whoever you are: thank you. We needed it.', w: 3 },
  { src: 'HAVEN NET', text: 'Radio check, radio check... if you can hear this, you are not alone. Say something nice.', w: 3 },
  // Military
  { src: 'MILITARY', text: 'Checkpoint orders: gates stay locked until keycards are presented. Police lockers. Do not ask again.', w: 5 },
  { src: 'MILITARY', text: 'Do not engage Howlers at night. Their scream brings friends. Shoot them first, shoot them fast.', w: 5 },
  { src: 'MILITARY', text: 'Riot units are armoured front. Flank them, or use a shotgun and aim for the legs. That is all.', w: 4 },
  { src: 'MILITARY', text: 'Roadblocks on this route are your problem, civilian. Explosives are authorised. Have a nice day.', w: 4 },
  { src: 'MILITARY', text: 'Convoy seven never reported in. If you find a yellow bus with the doors open: do not look inside.', w: 3 },
  // Weather desk
  { src: 'WEATHER DESK', text: 'Storm cell tracking east — expect rain, reduced visibility, and very motivated dead.', w: 4 },
  { src: 'WEATHER DESK', text: 'Fog bank on the highway. Zombies lose you in it. So do your headlights. Slow down.', w: 4 },
  { src: 'WEATHER DESK', text: 'Cold front tonight. Dress warm, drive slow, and for heaven\'s sake keep the engine running.', w: 3 },
  { src: 'WEATHER DESK', text: 'Clear skies tomorrow — rare, beautiful, and a fine day to run out of fuel in the open.', w: 3 },
  // Survivor net (personal stories)
  { src: 'SURVIVOR NET', text: 'This is Marta on channel six. We got to the gas station at kilometre two. There were four of us. There is one of me.', w: 4 },
  { src: 'SURVIVOR NET', text: 'If anyone finds a red toolbox with a wrench inside: it was my dad\'s. Keep the wrench. Sorry, dad.', w: 3 },
  { src: 'SURVIVOR NET', text: 'My kid keeps asking when we reach the city with the lights. I keep saying soon. Please make "soon" true.', w: 4 },
  { src: 'SURVIVOR NET', text: 'To the driver of the white RV: you honked at me on the bridge. I honked back. Thank you. It was a good day.', w: 3 },
  { src: 'SURVIVOR NET', text: 'We buried what was left of the dog under the big pine. He was a good boy, and he was faster than all of us.', w: 3 },
  { src: 'SURVIVOR NET', text: 'Somebody left canned food at the crossroads for strangers. Whoever you are: I paid it forward twice.', w: 3 },
  { src: 'SURVIVOR NET', text: 'Day 61. The rain washed the blood off the road and for one hour it looked like home again.', w: 3 },
  // Traffic / humour
  { src: 'TRAFFIC', text: 'Traffic report: northbound lanes are clear except for eleven thousand parked cars. Expect delays.', w: 4 },
  { src: 'TRAFFIC', text: 'Road conditions: asphalt, corpses, occasionally both. Recommend a bumper. That is all from us.', w: 4 },
  { src: 'TRAFFIC', text: 'Now playing: a song nobody remembers the name of. Static follows. You are welcome.', w: 3 },
  { src: 'RECIPES', text: 'Recipe of the day: cold beans, warm memories. Serves one, or four, depending on who is still around.', w: 3 },
  // Strange signals
  { src: '???', text: '...if you can hear the knocking, it is not the pipes. It is never the pipes...', w: 2 },
  { src: '???', text: 'Signal fading... someone is humming on this channel... hum along if you are still alive...', w: 2 },
];

export const WEATHER_TIPS = ['Rain masks your footsteps.', 'Fog hides zombies — and you.', 'Lightning shows the horde.'];

export interface DiffDef {
  id: Difficulty;
  name: string;
  icon: string;
  target: number; // ambient spawn target multiplier
  horde: number; // horde size multiplier
  gap: number; // horde interval multiplier (lower = more often)
  density: number; // world / building / checkpoint spawn multiplier
  hp: number;
  dmg: number;
  speed: number;
  cap: number; // simultaneous zombie cap
}

export const DIFFS: Record<Difficulty, DiffDef> = {
  normal: {
    id: 'normal', name: 'Normal', icon: '🚐',
    target: 1, horde: 1, gap: 1, density: 1, hp: 1, dmg: 1, speed: 1, cap: 90,
  },
  hard: {
    id: 'hard', name: 'Hard', icon: '🧟',
    target: 1.45, horde: 1.5, gap: 0.8, density: 1.35, hp: 1, dmg: 1, speed: 1, cap: 110,
  },
  training: {
    id: 'training', name: 'Training For Leon Kennedy', icon: '🎖️',
    target: 1.9, horde: 2, gap: 0.6, density: 1.7, hp: 1.15, dmg: 1.2, speed: 1.05, cap: 130,
  },
};

export const DIFF_ORDER: Difficulty[] = ['normal', 'hard', 'training'];
