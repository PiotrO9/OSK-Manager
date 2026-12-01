import { createError, type H3Event } from 'h3';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { upstreamRequest } from '../utils/upstream/upstreamRequest';
import { handleLessonPracticeNote } from '../utils/lessons/lessonPracticeNoteBff';

vi.mock('../utils/upstream/upstreamRequest');
const lessonId = '11111111-1111-4111-8111-111111111111';
const event = { context: { params: { lessonId } } } as unknown as H3Event;
const base = 'https://api.example.test';
const note = {
    text: 'Parkowanie',
    authorName: 'Anna',
    updatedAt: '2026-12-01T10:00:00Z',
    lessonStartTime: '2026-11-30T12:00:00Z',
};
const data = { mode: 'edit', courseName: 'Kategoria B', note };

beforeEach(() => {
    vi.stubGlobal('useRuntimeConfig', () => ({
        bffAdapter: 'upstream',
        apiUpstream: base,
    }));
    vi.stubGlobal('setResponseHeader', vi.fn());
    vi.stubGlobal('createError', createError);
});
afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
});
it('returns only allowed lesson fields and prevents caching', async () => {
    vi.mocked(upstreamRequest).mockResolvedValue({
        response: new Response(),
        envelope: { success: true },
        data: {
            ...data,
            phone: 'private',
            note: { ...note, authorId: 'private' },
        },
    });
    await expect(handleLessonPracticeNote(event, 'GET')).resolves.toEqual({
        success: true,
        data,
    });
    expect(setResponseHeader).toHaveBeenCalledWith(
        event,
        'Cache-Control',
        'private, no-store',
    );
});
it('sends only trimmed text to the upstream lesson', async () => {
    vi.stubGlobal('readBody', async () => ({
        text: '  ',
        authorName: 'spoofed',
    }));
    vi.mocked(upstreamRequest).mockResolvedValue({
        response: new Response(),
        envelope: { success: true },
        data: { ...data, note: null },
    });
    await expect(handleLessonPracticeNote(event, 'PUT')).resolves.toMatchObject(
        { data: { note: null } },
    );
    expect(upstreamRequest).toHaveBeenCalledWith(
        event,
        base,
        expect.objectContaining({
            path: `/lessons/${lessonId}/practice-note`,
            method: 'PUT',
            body: { text: '' },
        }),
    );
});
it.each([{}, { text: null }, { text: 'x'.repeat(501) }])(
    'rejects invalid text before forwarding',
    async (input) => {
        vi.stubGlobal('readBody', async () => input);
        await expect(
            handleLessonPracticeNote(event, 'PUT'),
        ).rejects.toMatchObject({ statusCode: 400 });
        expect(upstreamRequest).not.toHaveBeenCalled();
    },
);
it('rejects malformed detail data rather than enabling a blank editor', async () => {
    vi.mocked(upstreamRequest).mockResolvedValue({
        response: new Response(),
        envelope: { success: true },
        data: { ...data, note: { text: 'wrong' } },
    });
    await expect(handleLessonPracticeNote(event, 'GET')).rejects.toMatchObject({
        statusCode: 502,
    });
});
