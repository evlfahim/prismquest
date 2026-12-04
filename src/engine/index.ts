export const ENGINE_VERSION = '0.1.0';

export function createGame(seed: number) {
  return { seed, floor: 1, score: 0 };
}
