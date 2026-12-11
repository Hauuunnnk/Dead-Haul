import type { Difficulty, SaveData, ScoreEntry } from './types';

const SAVE_KEY = 'deadhaul_save_v1';
const SCORE_KEY = 'deadhaul_scores_v1';
const DIFF_KEY = 'deadhaul_diff_v1';

export function loadSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as SaveData;
    if (!d || d.v !== 1) return null;
    return d;
  } catch {
    return null;
  }
}
export function writeSave(d: SaveData) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(d));
  } catch {
    /* storage full / blocked */
  }
}
export function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
}

export function loadScores(): ScoreEntry[] {
  try {
    const raw = localStorage.getItem(SCORE_KEY);
    if (!raw) return [];
    const a = JSON.parse(raw) as ScoreEntry[];
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
}
export function addScore(e: ScoreEntry): { list: ScoreEntry[]; rank: number } {
  const list = loadScores();
  list.push(e);
  list.sort((a, b) => b.dist - a.dist || b.score - a.score);
  const top = list.slice(0, 8);
  const rank = top.indexOf(e);
  try {
    localStorage.setItem(SCORE_KEY, JSON.stringify(top));
  } catch {
    /* ignore */
  }
  return { list: top, rank };
}
export function bestDistance(): number {
  const l = loadScores();
  return l.length ? l[0].dist : 0;
}

export function loadDifficulty(): Difficulty {
  try {
    const v = localStorage.getItem(DIFF_KEY);
    return v === 'hard' || v === 'training' ? v : 'normal';
  } catch {
    return 'normal';
  }
}
export function storeDifficulty(d: Difficulty) {
  try {
    localStorage.setItem(DIFF_KEY, d);
  } catch {
    /* ignore */
  }
}
