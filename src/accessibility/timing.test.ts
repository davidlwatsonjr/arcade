import { expect, it, vi } from 'vitest';
import { computerDelay } from './preferences';

it('varies computer moves while preserving trick review time', () => {
  const random = vi.spyOn(Math, 'random');
  try {
    random.mockReturnValueOnce(0).mockReturnValueOnce(.9);
    expect(computerDelay(330)).toBe(550);
    expect(computerDelay(330)).toBe(1072);
    expect(computerDelay(900, 'trick')).toBe(900);
  } finally {
    random.mockRestore();
  }
});
