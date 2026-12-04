import { describe, it, expect } from 'vitest';
import { createGame, ENGINE_VERSION } from './index';

describe('engine scaffold', () => {
  it('creates a game with a seed', () => {
    const g = createGame(42);
    expect(g.seed).toBe(42);
    expect(g.floor).toBe(1);
  });
  it('exposes a version', () => {
    expect(ENGINE_VERSION).toBeTruthy();
  });
});
