import { describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref } from 'vue';
import {
    loadDaySlotPages,
    useManagerSchoolScheduleDay,
} from './useManagerSchoolScheduleDay';
import type { SchoolDaySchedule } from '~/utils/schedule/managerSchoolScheduleDay';
import type { useSchoolAvailabilitySlotsApi } from '~/composables/schools/useSchoolAvailabilitySlotsApi';

vi.mock('vue', async (actual) => ({
    ...(await actual<typeof import('vue')>()),
    onMounted: vi.fn(),
    onBeforeUnmount: vi.fn(),
}));
const { fetchSlots } = vi.hoisted(() => ({
    fetchSlots: vi
        .fn<ReturnType<typeof useSchoolAvailabilitySlotsApi>['fetchSlots']>()
        .mockResolvedValue({ slots: [], total: 0 }),
}));

vi.mock('~/composables/schools/useSchoolAvailabilitySlotsApi', () => ({
    useSchoolAvailabilitySlotsApi: () => ({
        fetchSlots,
    }),
}));
const slot = {
    instructorId: 'i',
    instructorFirstName: 'Jan',
    instructorLastName: 'Test',
    date: '2026-07-13',
    startTime: '09:00',
    endTime: '10:00',
};

describe('school day availability pagination', () => {
    it('requests the selected course and student on every page in planning mode', async () => {
        vi.stubGlobal(
            'requestBffData',
            vi.fn().mockResolvedValue({
                instructors: [],
                items: [],
                failedInstructorIds: [],
            }),
        );
        fetchSlots.mockClear();
        fetchSlots
            .mockResolvedValueOnce({ slots: [slot], total: 2 })
            .mockResolvedValueOnce({
                slots: [{ ...slot, startTime: '10:00' }],
                total: 2,
            });
        const scope = effectScope();

        try {
            const model = scope.run(() =>
                useManagerSchoolScheduleDay(
                    () => 'school',
                    () => slot.date,
                    () => ({ courseId: 'other-course', studentUserId: 'user' }),
                    () => 60,
                ),
            )!;

            await model.reload();
            expect(fetchSlots.mock.calls.map((args) => args[3])).toEqual(
                [0, 1].map((offset) =>
                    expect.objectContaining({
                        offset,
                        courseId: 'other-course',
                        studentUserId: 'user',
                    }),
                ),
            );
        } finally {
            scope.stop();
            vi.unstubAllGlobals();
        }
    });
    it('keeps the latest school when a previous response arrives late', async () => {
        const firstResult = Promise.withResolvers<SchoolDaySchedule>();
        const makeSchedule = (id: string) => ({
            items: [],
            failedInstructorIds: [],
            instructors: [{ id, firstName: id, lastName: 'Nowak' }],
        });
        const request = vi
            .fn()
            .mockReturnValueOnce(firstResult.promise)
            .mockResolvedValue(makeSchedule('B'));

        vi.stubGlobal('requestBffData', request);
        const scope = effectScope();

        try {
            const school = ref('A');
            const model = scope.run(() =>
                useManagerSchoolScheduleDay(
                    () => school.value,
                    () => slot.date,
                ),
            )!;
            const firstLoad = model.reload();

            school.value = 'B';
            await nextTick();
            await vi.waitFor(() =>
                expect(model.day.value.columns[0]?.instructor.id).toBe('B'),
            );
            expect(request.mock.calls[0]?.[2].signal.aborted).toBe(true);
            firstResult.resolve(makeSchedule('A'));
            await firstLoad;
            expect(model.day.value.columns.map((c) => c.instructor.id)).toEqual(
                ['B'],
            );
        } finally {
            scope.stop();
            vi.unstubAllGlobals();
        }
    });
    it('retrieves all pages at the actual returned offsets', async () => {
        const next = vi
            .fn()
            .mockResolvedValueOnce({ slots: [slot], total: 2 })
            .mockResolvedValueOnce({
                slots: [{ ...slot, startTime: '11:00' }],
                total: 2,
            });
        const all = await loadDaySlotPages(next, new AbortController().signal);

        expect(all).toHaveLength(2);
        expect(next.mock.calls).toEqual([[0], [1]]);
    });
    it('reports an incomplete page without guessing availability', async () => {
        await expect(
            loadDaySlotPages(
                async () => ({ total: 3, slots: [] }),
                new AbortController().signal,
            ),
        ).rejects.toThrow('Niepełna');
    });
    it('drops obsolete work before loading another page', async () => {
        const controller = new AbortController();
        const next = vi.fn(async () => {
            controller.abort();

            return { slots: [slot], total: 2 };
        });

        await expect(
            loadDaySlotPages(next, controller.signal),
        ).rejects.toThrow();
        expect(next).toHaveBeenCalledOnce();
    });
});
