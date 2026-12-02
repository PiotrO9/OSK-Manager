import { effectScope, ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useManagerLessonReschedule } from './useManagerLessonReschedule';
import type { ManagerLessonDetail } from '~/types/lessons/managerLesson';

const fetchLesson = vi.fn();
const updateLesson = vi.fn();
const reload = vi.fn();
const recheck = vi.fn();
const moved = vi.fn();

vi.mock('./useManagerLessonsApi', () => ({
    useManagerLessonsApi: () => ({ fetchLesson, updateLesson }),
}));
vi.mock('~/composables/schedule/useScheduleAvailabilityOptions', () => ({
    useScheduleAvailabilityOptions: () => ({
        status: ref('ready'),
        result: ref({ options: [{ startTime: '13:00', endTimes: ['14:00'] }] }),
        reload,
    }),
}));
vi.mock('~/composables/schedule/useScheduleAvailabilityCheck', () => ({
    useScheduleAvailabilityCheck: () => ({
        message: ref('Termin zajęty'),
        recheck,
    }),
}));

const original: ManagerLessonDetail = {
    id: 'lesson',
    courseId: 'course',
    studentId: 'student',
    instructorId: 'instructor',
    vehicleId: 'vehicle',
    lessonType: 'PRACTICE',
    status: 'SCHEDULED',
    startTime: '2030-01-10T08:00:00.000Z',
    endTime: '2030-01-10T09:00:00.000Z',
};
const target = {
    startTime: '2030-01-10T12:00:00.000Z',
    endTime: '2030-01-10T13:00:00.000Z',
};
let scope: ReturnType<typeof effectScope>;

function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((done) => {
        resolve = done;
    });

    return { promise, resolve };
}

function openPanel() {
    const id = ref<string | null>(original.id);
    const panel = scope.run(() =>
        useManagerLessonReschedule(() => id.value, moved),
    )!;

    return { id, panel };
}

async function selectTime() {
    const { id, panel } = openPanel();

    await Promise.resolve();
    panel.selectedStart.value = '13:00';
    expect(panel.selected.value).toMatchObject(target);

    return { id, panel };
}

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2030-01-01T08:00:00Z'));
    scope = effectScope();
    fetchLesson.mockResolvedValue(original);
    recheck.mockResolvedValue('available');
});

afterEach(() => {
    scope.stop();
    vi.useRealTimers();
});

describe('manager lesson reschedule', () => {
    it.each(['unavailable', 'error'])(
        'blocks the write on %s preflight',
        async (status) => {
            recheck.mockResolvedValue(status);
            const { panel } = await selectTime();

            await panel.save();
            expect(updateLesson).not.toHaveBeenCalled();
            expect(moved).not.toHaveBeenCalled();
            expect(panel.message.value).toBeTruthy();
            expect(panel.saving.value).toBe(false);

            if (status === 'unavailable') {
                expect(panel.selected.value).toBeUndefined();
                expect(reload).toHaveBeenCalledOnce();
            }
        },
    );

    it('submits one guarded write for a double click', async () => {
        const pending = deferred<undefined>();

        updateLesson.mockReturnValue(pending.promise);
        const { panel } = await selectTime();
        const first = panel.save();

        await panel.save();
        expect(recheck).toHaveBeenCalledOnce();
        expect(updateLesson).toHaveBeenCalledExactlyOnceWith(original.id, {
            ...target,
            expectedLessonState: {
                startTime: original.startTime,
                endTime: original.endTime,
                vehicleId: original.vehicleId,
                instructorId: original.instructorId,
            },
        });
        pending.resolve(undefined);
        await first;
        expect(moved).toHaveBeenCalledExactlyOnceWith({
            lessonId: original.id,
            oldStartTime: original.startTime,
            oldEndTime: original.endTime,
            ...target,
        });
    });

    it('replaces the stale snapshot after a 409', async () => {
        const { panel } = await selectTime();
        const fresh = {
            ...original,
            startTime: '2030-01-11T09:00:00Z',
            endTime: '2030-01-11T10:00:00Z',
        };

        updateLesson.mockRejectedValue({ statusCode: 409 });
        fetchLesson.mockResolvedValue(fresh);
        await panel.save();
        expect(panel.lesson.value).toEqual(fresh);
        expect(panel.day.value).toBe('2030-01-11');
        expect(panel.selected.value).toBeUndefined();
        expect(reload).toHaveBeenCalledOnce();
        expect(moved).not.toHaveBeenCalled();
    });

    it('recognizes a committed move after a lost PATCH response', async () => {
        const { panel } = await selectTime();

        updateLesson.mockRejectedValue(new Error('network'));
        fetchLesson.mockResolvedValue({ ...original, ...target });
        await panel.save();
        expect(moved).toHaveBeenCalledOnce();
        expect(fetchLesson).toHaveBeenCalledTimes(2);
        expect(updateLesson).toHaveBeenCalledOnce();
    });

    it.each([
        {
            title: 'the original period',
            fresh: original,
            message: 'Nadal ma poprzedni termin.',
        },
        {
            title: 'the requested period on another vehicle',
            fresh: { ...original, ...target, vehicleId: 'different' },
            message: 'Dane jazdy zmieniły się.',
        },
        {
            title: 'the original period with a changed status',
            fresh: { ...original, status: 'CANCELLED' },
            message: 'Dane jazdy zmieniły się.',
        },
    ])(
        'checks the fresh snapshot after a lost response with $title',
        async ({ fresh, message }) => {
            const { panel } = await selectTime();

            updateLesson.mockRejectedValue(new Error('network'));
            fetchLesson.mockResolvedValue(fresh);
            await panel.save();
            expect(moved).not.toHaveBeenCalled();
            expect(updateLesson).toHaveBeenCalledOnce();
            expect(panel.lesson.value).toEqual(fresh);
            expect(panel.message.value).toContain(message);
            expect(panel.selected.value).toBeUndefined();
            expect(reload).toHaveBeenCalledOnce();
        },
    );
    it.each([false, true])(
        'retries only the read after an unconfirmed write (conflict=%s)',
        async (conflict) => {
            const { panel } = await selectTime();

            updateLesson.mockRejectedValue(
                conflict ? { statusCode: 409 } : new Error('network'),
            );
            fetchLesson
                .mockRejectedValueOnce(new Error('offline'))
                .mockResolvedValue({ ...original, ...target });
            await panel.save();
            expect(panel.pendingRead.value).toBeTruthy();
            await panel.save();
            await panel.retryRead();
            expect(updateLesson).toHaveBeenCalledOnce();
            expect(recheck).toHaveBeenCalledOnce();
            expect(fetchLesson).toHaveBeenCalledTimes(3);
            expect(panel.pendingRead.value).toBeNull();
            expect(moved).toHaveBeenCalledTimes(conflict ? 0 : 1);

            if (conflict)
                expect(panel.message.value).toContain(
                    'Dane jazdy zmieniły się.',
                );
        },
    );

    it('discards lesson details arriving after another lesson was opened', async () => {
        const pending = deferred<ManagerLessonDetail>();

        fetchLesson.mockReturnValueOnce(pending.promise);
        const { panel, id } = openPanel();
        const other = { ...original, id: 'other' };

        fetchLesson.mockResolvedValue(other);
        id.value = other.id;
        await Promise.resolve();
        pending.resolve(original);
        await Promise.resolve();
        expect(panel.lesson.value).toEqual(other);
    });

    it('discards a late preflight after the panel closes', async () => {
        const { panel, id } = await selectTime();
        const pending = deferred<string>();

        recheck.mockReturnValue(pending.promise);
        const save = panel.save();

        id.value = null;
        pending.resolve('available');
        await save;
        expect(updateLesson).not.toHaveBeenCalled();
        expect(moved).not.toHaveBeenCalled();
        expect(panel.lesson.value).toBeNull();
    });
});
