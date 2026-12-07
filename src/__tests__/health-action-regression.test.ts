import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET, dynamic } from '../app/api/health/route';
import { middleware } from '../middleware';

afterEach(() => vi.useRealTimers());

describe('Health response freshness', () => {
  it('executes dynamically and returns the current time without caching', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-05T04:00:00Z'));
    const first = await GET();
    const firstBody = await first.json();
    vi.setSystemTime(new Date('2026-09-05T04:01:00Z'));
    const second = await GET();
    const secondBody = await second.json();
    expect(dynamic).toBe('force-dynamic');
    expect(first.headers.get('cache-control')).toContain('no-store');
    expect(firstBody.timestamp).toBe('2026-09-05T04:00:00.000Z');
    expect(secondBody.timestamp).toBe('2026-09-05T04:01:00.000Z');
  });
});

describe('Malformed Server Action requests', () => {
  it.each(['x', '', 'g'.repeat(40), 'a'.repeat(41)])('rejects invalid ID %s', async (id) => {
    const response = await middleware(new NextRequest('http://localhost/', {
      method: 'POST', headers: { 'next-action': id },
    }));
    expect(response.status).toBe(400);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
  it('passes correctly formatted IDs to the framework', async () => {
    const response = await middleware(new NextRequest('http://localhost/', {
      method: 'POST', headers: { 'next-action': 'a'.repeat(40) },
    }));
    expect(response.headers.get('x-middleware-next')).toBe('1');
  });
  it('preserves ordinary page requests', async () => {
    const response = await middleware(new NextRequest('http://localhost/'));
    expect(response.headers.get('x-middleware-next')).toBe('1');
  });
});
