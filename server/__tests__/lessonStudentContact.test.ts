import type { H3Event } from 'h3';
import { afterEach, expect, it, vi } from 'vitest';
import { requireInstructorFromCookie } from '../utils/auth/requireInstructorFromCookie';
import { upstreamRequest } from '../utils/upstream/upstreamRequest';

vi.mock('../utils/upstream/upstreamRequest');
vi.mock('../utils/auth/requireInstructorFromCookie');

const lessonId = '11111111-1111-4111-8111-111111111111';
const event = { context: { params: { lessonId } } } as unknown as H3Event;

async function callRoute(mode: 'mock' | 'upstream') {
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler);
    vi.stubGlobal('setResponseHeader', vi.fn());
    vi.stubGlobal('useRuntimeConfig', () => ({
        bffAdapter: mode,
        apiUpstream: 'https://api.example.test',
    }));

    const { default: handler } =
        await import('../api/lessons/[lessonId]/student-contact.get');

    return handler(event);
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
});

it('returns only the phone from the selected lesson and prevents caching', async () => {
    vi.mocked(upstreamRequest).mockResolvedValue({
        response: new Response(),
        envelope: { success: true },
        data: { phone: '+48500100200', email: 'unused@example.test' },
    });

    await expect(callRoute('upstream')).resolves.toEqual({
        success: true,
        data: { phone: '+48500100200' },
    });
    expect(upstreamRequest).toHaveBeenCalledWith(
        event,
        'https://api.example.test',
        expect.objectContaining({
            path: `/lessons/${lessonId}/student-contact`,
        }),
    );
    expect(setResponseHeader).toHaveBeenCalledWith(
        event,
        'Cache-Control',
        'private, no-store',
    );
});

it('checks the instructor role before serving the demo response', async () => {
    const denied = new Error('Forbidden');

    vi.mocked(requireInstructorFromCookie).mockRejectedValue(denied);
    await expect(callRoute('mock')).rejects.toBe(denied);
    expect(upstreamRequest).not.toHaveBeenCalled();
});
