import { createError, type H3Event } from 'h3';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { upstreamRequest } from '../utils/upstream/upstreamRequest';

vi.mock('../utils/upstream/upstreamRequest');

const lessonId = '11111111-1111-4111-8111-111111111111';
const period = {
    expectedStartTime: '2026-11-30T09:00:00.000Z',
    expectedEndTime: '2026-11-30T10:30:00.000Z',
};
const confirmed = {
    id: lessonId,
    status: 'NO_SHOW',
    noShowConfirmedAt: '2026-11-30T11:00:00.000Z',
};
const event = { context: { params: { lessonId } } } as unknown as H3Event;
const upstreamBase = 'https://api.example.test';

async function confirm(body: unknown = period) {
    vi.stubGlobal('readBody', vi.fn().mockResolvedValue(body));
    const { default: handler } =
        await import('../api/lessons/[lessonId]/no-show.patch');

    return handler(event);
}

function upstreamData(data: unknown) {
    vi.mocked(upstreamRequest).mockResolvedValue({
        response: new Response(),
        envelope: { success: true },
        data,
    });
}

beforeEach(() => {
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler);
    vi.stubGlobal('createError', createError);
    vi.stubGlobal('useRuntimeConfig', () => ({
        bffAdapter: 'upstream',
        apiUpstream: upstreamBase,
    }));
});
afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
});

it('forwards only the displayed period and returns the confirmation for the requested lesson', async () => {
    upstreamData({
        ...confirmed,
        confirmedByUserId: 'private',
        phone: 'unused',
    });
    await expect(
        confirm({ ...period, minutes: 0, managerId: 'spoofed' }),
    ).resolves.toEqual({ success: true, data: confirmed });
    expect(upstreamRequest).toHaveBeenCalledWith(
        event,
        upstreamBase,
        expect.objectContaining({
            path: `/lessons/${lessonId}/no-show`,
            method: 'PATCH',
            body: period,
        }),
    );
});

it('preserves the upstream stale lesson conflict for the schedule UI', async () => {
    const conflict = createError({
        statusCode: 409,
        data: { code: 'LESSON_NO_SHOW_CONFLICT' },
    });

    vi.mocked(upstreamRequest).mockRejectedValue(conflict);
    await expect(confirm()).rejects.toBe(conflict);
});

it.each([
    undefined,
    { ...confirmed, id: 'wrong' },
    { ...confirmed, status: 'SCHEDULED' },
    { ...confirmed, noShowConfirmedAt: 'invalid' },
    { ...confirmed, noShowConfirmedAt: 0 },
])('rejects a malformed upstream confirmation', async (data) => {
    upstreamData(data);
    await expect(confirm()).rejects.toMatchObject({ statusCode: 502 });
});

it('rejects an inverted period before it reaches the backend', async () => {
    await expect(
        confirm({ ...period, expectedStartTime: period.expectedEndTime }),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(upstreamRequest).not.toHaveBeenCalled();
});
