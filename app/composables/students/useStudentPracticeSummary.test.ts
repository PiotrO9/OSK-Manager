import { describe, it, expect, vi, afterEach } from 'vitest';
import { effectScope, nextTick } from 'vue';
import type { StudentDetail } from '~/types/students/student';
import { useStudentPracticeSummary } from './useStudentPracticeSummary';

const student: StudentDetail = {
    id: 'profile',
    userId: 'user',
    schoolId: 'school',
    firstName: 'Anna',
    lastName: 'Nowak',
    email: 'anna@example.test',
    pkkNumber: null,
    notes: null,
    courses: ['first', 'second'].map((id) => ({
        id,
        name: id,
        status: 'ACTIVE',
        category: 'B',
    })),
};

afterEach(() => vi.unstubAllGlobals());

describe('useStudentPracticeSummary', () => {
    it('keeps the second course when its request finishes before the aborted first request', async () => {
        let releaseFirst!: (result: unknown) => void;
        const fetch = vi
            .fn()
            .mockReturnValueOnce(
                new Promise((resolve) => {
                    releaseFirst = resolve;
                }),
            )
            .mockResolvedValueOnce({
                courseId: 'second',
                remainingMinutes: 75,
            });

        vi.stubGlobal('requestBffData', fetch);
        const scope = effectScope();
        const state = scope.run(() =>
            useStudentPracticeSummary(() => student, null),
        )!;

        state.courseId.value = 'second';
        await nextTick();
        await vi.waitFor(() =>
            expect(state.summary.value?.remainingMinutes).toBe(75),
        );
        expect(fetch.mock.calls[0]![2].signal.aborted).toBe(true);
        releaseFirst({ courseId: 'first', remainingMinutes: 900 });
        await Promise.resolve();
        expect(state.summary.value?.courseId).toBe('second');
        expect(state.isLoading.value).toBe(false);
        expect(state.hasError.value).toBe(false);
        scope.stop();
    });
    it('loads the restored course and distinguishes a failed read from zero hours', async () => {
        vi.stubGlobal(
            'requestBffData',
            vi.fn().mockRejectedValue(new Error('unavailable')),
        );
        const scope = effectScope();
        const state = scope.run(() =>
            useStudentPracticeSummary(() => student, 'second'),
        )!;

        await vi.waitFor(() => expect(state.hasError.value).toBe(true));
        expect(state.courseId.value).toBe('second');
        expect(state.summary.value).toBeNull();
        scope.stop();
    });
    it('skips the balance request when there are no courses', () => {
        const fetch = vi.fn();

        vi.stubGlobal('requestBffData', fetch);
        const scope = effectScope();
        const state = scope.run(() =>
            useStudentPracticeSummary(
                () => ({ ...student, courses: [] }),
                null,
            ),
        )!;

        expect(state.courseId.value).toBe('');
        expect(state.isLoading.value).toBe(false);
        expect(fetch).not.toHaveBeenCalled();
        scope.stop();
    });
    it('refreshes the same course after a booking and can retry a failed read', async () => {
        const fetch = vi
            .fn()
            .mockResolvedValueOnce({ courseId: 'second', remainingMinutes: 90 })
            .mockRejectedValueOnce(new Error('unavailable'))
            .mockResolvedValueOnce({ courseId: 'second', remainingMinutes: 0 });

        vi.stubGlobal('requestBffData', fetch);
        const scope = effectScope();

        try {
            const state = scope.run(() =>
                useStudentPracticeSummary(() => student, 'second'),
            )!;

            await vi.waitFor(() =>
                expect(state.summary.value?.remainingMinutes).toBe(90),
            );
            state.refresh();
            await vi.waitFor(() => expect(state.hasError.value).toBe(true));
            expect(state.summary.value).toBeNull();
            state.refresh();
            await vi.waitFor(() =>
                expect(state.summary.value?.remainingMinutes).toBe(0),
            );
            expect(state.hasError.value).toBe(false);
            expect(
                fetch.mock.calls.map(([method, path]) => [method, path]),
            ).toEqual(
                Array(3).fill([
                    'GET',
                    '/api/students/user/courses/second/practice-summary',
                ]),
            );
        } finally {
            scope.stop();
        }
    });
});
