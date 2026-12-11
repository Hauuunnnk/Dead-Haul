import { useSyncExternalStore } from 'react';
import { Game } from '../game/game';

export const game = new Game();

export function useGame(): Game {
  useSyncExternalStore(game.subscribe, game.getVersion);
  return game;
}

if (typeof window !== 'undefined') (window as any).__game = game;
