import { describe, expect, it } from 'vitest';
import {
    getManagerScheduleLessonAction,
    canRescheduleLesson,
    isManagerLessonCancellable,
} from './managerLessonEditability';

describe('isManagerLessonCancellable', () => {
    const now = Date.parse('2026-10-14T08:00:00.000Z');

    it('allows only a scheduled lesson that has not started', () => {
        expect(
            isManagerLessonCancellable(
                'SCHEDULED',
                '2026-10-19T08:00:00.000Z',
                now,
            ),
        ).toBe(true);
        expect(
            isManagerLessonCancellable(
                'SCHEDULED',
                '2026-10-14T08:00:00.000Z',
                now,
            ),
        ).toBe(false);
        expect(
            isManagerLessonCancellable(
                'CANCELLED',
                '2026-10-19T08:00:00.000Z',
                now,
            ),
        ).toBe(false);
    });
});

describe('canRescheduleLesson', () => {
    const now = Date.parse('2026-10-14T08:00:00Z');
    const lesson = {
        id: 'practice',
        kind: 'lesson',
        type: 'PRACTICE',
        status: 'SCHEDULED',
        startTime: '2026-10-14T09:00:00Z',
        endTime: '2026-10-14T10:00:00Z',
    };

    it('supports future scheduled lessons including older responses without a kind', () => {
        expect(canRescheduleLesson(lesson, now)).toBe(true);
        expect(canRescheduleLesson({ ...lesson, kind: undefined }, now)).toBe(
            true,
        );
    });

    it.each([
        { kind: 'instructor_event' },
        { type: 'THEORY' },
        { status: 'CANCELLED' },
        { status: 'COMPLETED' },
        { startTime: new Date(now).toISOString() },
        { startTime: 'invalid' },
    ])('excludes ineligible entries %o', (overrides) => {
        expect(canRescheduleLesson({ ...lesson, ...overrides }, now)).toBe(
            false,
        );
    });
});

describe('manager no-show eligibility', () => {
    const lesson = {
        id: 'practice',
        kind: 'lesson',
        type: 'PRACTICE',
        status: 'SCHEDULED',
        startTime: '2026-12-07T09:00Z',
        endTime: '2026-12-07T10:30Z',
    };
    const end = Date.parse(lesson.endTime);

    it('switches from ongoing to confirmable at the end instant', () => {
        expect(getManagerScheduleLessonAction(lesson, end - 1)).toBeNull();
        expect(getManagerScheduleLessonAction(lesson, end)).toBe('no-show');
    });
    it.each([
        { kind: 'instructor_event' },
        { type: 'THEORY' },
        { status: 'NO_SHOW' },
        { status: 'COMPLETED' },
        { status: 'CANCELLED' },
        { endTime: 'invalid' },
    ])('excludes %o', (overrides) => {
        expect(
            getManagerScheduleLessonAction({ ...lesson, ...overrides }, end),
        ).toBeNull();
    });
});
