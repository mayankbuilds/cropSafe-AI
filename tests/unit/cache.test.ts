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

  it('updates existing keys and hashes deterministic cache keys', () => {
    const cache = new LruTtlCache<number>(2, 5000);
    cache.set('x', 10);
    cache.set('x', 20);
    expect(cache.get('x')).toBe(20);
    const h1 = LruTtlCache.hashKey({ a: 1, b: 'two' });
    const h2 = LruTtlCache.hashKey({ a: 1, b: 'two' });
    expect(h1).toBe(h2);
    expect(h1).toHaveLength(64);
  });
});
