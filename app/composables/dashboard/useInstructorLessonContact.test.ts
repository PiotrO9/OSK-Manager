import { afterEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, shallowRef } from 'vue';
import type { ScheduleLessonItem } from '~/types/schedule/schedule';
import { useInstructorLessonContact } from './useInstructorLessonContact';

const lesson: ScheduleLessonItem = {
    id: 'lesson-a',
    kind: 'lesson',
    type: 'PRACTICE',
    status: 'SCHEDULED',
    startTime: '2026-12-01T08:00:00Z',
    endTime: '2026-12-01T09:00:00Z',
    student: { id: 'student-a', firstName: 'Anna', lastName: 'Testowa' },
};

const request = vi.fn();
let scope = effectScope();

function setup(item: ScheduleLessonItem | null = lesson) {
    vi.stubGlobal('requestBffData', request);
    const nextItem = shallowRef(item);
    const phoneHref = scope.run(() =>
        useInstructorLessonContact(() => nextItem.value),
    )!;

    return { nextItem, phoneHref };
}

afterEach(() => {
    scope.stop();
    scope = effectScope();
    vi.unstubAllGlobals();
    request.mockReset();
});

describe('useInstructorLessonContact', () => {
    it.each([
        [null],
        [{ ...lesson, kind: 'instructor_event' }],
        [{ ...lesson, type: 'THEORY' }],
        [{ ...lesson, status: 'CANCELLED' }],
        [{ ...lesson, student: undefined }],
    ])('skips entries without one eligible lesson student', (item) => {
        const { phoneHref } = setup(item);

        expect(phoneHref.value).toBeNull();
        expect(request).not.toHaveBeenCalled();
    });

    it.each([
        ['+44 (20) 7123-4567', 'tel:+442071234567'],
        ['500 100 200', 'tel:500100200'],
        ['', null],
        [null, null],
        ['javascript:123', null],
        ['---', null],
    ])(
        'uses the dialable number for the lesson (%s)',
        async (phone, expected) => {
            request.mockResolvedValue({ phone });
            const { phoneHref } = setup();

            await nextTick();
            expect(request).toHaveBeenCalledWith(
                'GET',
                '/api/lessons/lesson-a/student-contact',
                expect.objectContaining({ signal: expect.any(AbortSignal) }),
            );
            expect(phoneHref.value).toBe(expected);
        },
    );

    it('clears a previous contact and ignores a delayed response for an older card', async () => {
        const delayed = Promise.withResolvers<{ phone: string }>();

        request
            .mockResolvedValueOnce({ phone: '123456789' })
            .mockReturnValueOnce(delayed.promise)
            .mockRejectedValueOnce(new Error('Forbidden'));
        const { nextItem, phoneHref } = setup();

        await nextTick();
        expect(phoneHref.value).toBe('tel:123456789');

        nextItem.value = { ...lesson, id: 'lesson-b' };
        await nextTick();
        expect(phoneHref.value).toBeNull();
        const secondSignal = request.mock.calls[1]![2].signal as AbortSignal;

        nextItem.value = { ...lesson, id: 'lesson-c' };
        await nextTick();
        expect(secondSignal.aborted).toBe(true);
        delayed.resolve({ phone: '987654321' });
        await nextTick();
        expect(phoneHref.value).toBeNull();
    });
});
