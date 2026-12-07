import { describe, expect, it, vi } from 'vitest';
import { LruTtlCache } from '../../src/services/cache.js';

describe('LruTtlCache', () => {
  it('evicts oldest entries and respects TTL', () => {
    vi.useFakeTimers();
    const cache = new LruTtlCache<string>(2, 1000);
    cache.set('a', '1');
    cache.set('b', '2');
    expect(cache.get('a')).toBe('1'); // refreshes 'a'
    cache.set('c', '3'); // evicts 'b'
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe('1');

    vi.advanceTimersByTime(1500);
    expect(cache.get('a')).toBeUndefined();
    vi.useRealTimers();
  });
});
