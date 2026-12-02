import { afterEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { useManagerInstructorAvailabilityPage } from './useManagerInstructorAvailabilityPage';

const api = vi.hoisted(() => ({
    fetchWeekly: vi.fn(),
    saveDay: vi.fn(),
    deleteDay: vi.fn(),
}));
const addToast = vi.hoisted(() => vi.fn());

vi.mock('vue-router', () => ({ onBeforeRouteLeave: vi.fn() }));
vi.mock('~/composables/core/useAppToast', () => ({
    useAppToast: () => ({ addToast }),
}));
vi.mock('~/composables/instructors/useInstructorAvailabilityApi', () => ({
    useInstructorAvailabilityApi: () => ({
        ...api,
        isLoading: ref(false),
        isSaving: ref(false),
    }),
}));

describe('weekly instructor availability', () => {
    afterEach(() => {
        vi.resetAllMocks();
        vi.unstubAllGlobals();
    });

    it('retries only the failed day after a partial save and refreshes the calendar after each write', async () => {
        vi.stubGlobal('onMounted', vi.fn());
        api.fetchWeekly.mockResolvedValue([
            {
                id: 'monday',
                dayOfWeek: 1,
                startTime: '08:00',
                endTime: '16:00',
            },
            {
                id: 'tuesday',
                dayOfWeek: 2,
                startTime: '09:00',
                endTime: '17:00',
            },
        ]);
        api.saveDay.mockResolvedValue({ id: 'updated-monday' });
        api.deleteDay
            .mockRejectedValueOnce(new Error('Tuesday delete failed'))
            .mockResolvedValueOnce(undefined);
        const page = useManagerInstructorAvailabilityPage(() => 'instructor');

        await page.loadAvailability();
        expect(page.canSave.value).toBe(false);
        page.updateStartTime(1, '10:00');
        page.updateEndTime(1, '18:00');
        page.updateDayEnabled(2, false);
        expect(page.dirtyDayCount.value).toBe(2);
        await page.saveChanges();
        expect(api.saveDay).toHaveBeenCalledExactlyOnceWith(
            1,
            '10:00',
            '18:00',
        );
        expect(api.deleteDay).toHaveBeenCalledExactlyOnceWith(2);
        expect(api.saveDay).toHaveBeenCalledBefore(api.deleteDay);
        expect(
            page.rows.value.find((row) => row.dayOfWeek === 1),
        ).toMatchObject({
            entryId: 'updated-monday',
            startTime: '10:00',
            endTime: '18:00',
        });
        expect(
            page.rows.value.find((row) => row.dayOfWeek === 2),
        ).toMatchObject({
            entryId: 'tuesday',
            enabled: false,
        });
        expect(page.formError.value).toBe('Tuesday delete failed');
        expect(page.dirtyDayCount.value).toBe(1);
        expect(page.canSave.value).toBe(true);
        expect(page.calendarRefreshKey.value).toBe(1);
        expect(addToast).not.toHaveBeenCalled();

        await page.saveChanges();
        expect(api.saveDay).toHaveBeenCalledTimes(1);
        expect(api.deleteDay.mock.calls).toEqual([[2], [2]]);
        expect(
            page.rows.value.find((row) => row.dayOfWeek === 2),
        ).toMatchObject({
            entryId: null,
            enabled: false,
        });
        expect(page.dirtyDayCount.value).toBe(0);
        expect(page.canSave.value).toBe(false);
        expect(page.formError.value).toBeNull();
        expect(page.calendarRefreshKey.value).toBe(2);
        expect(addToast).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({ variant: 'success' }),
        );
    });
    it('keeps the calendar unchanged when a write fails or an unsaved day stays disabled', async () => {
        vi.stubGlobal('onMounted', vi.fn());
        api.fetchWeekly.mockResolvedValue([]);
        api.saveDay.mockRejectedValue(new Error('Save failed'));
        const page = useManagerInstructorAvailabilityPage(() => 'instructor');

        await page.loadAvailability();
        page.updateDayEnabled(1, true);
        page.updateEndTime(1, '19:00');
        await page.saveChanges();
        expect(page.calendarRefreshKey.value).toBe(0);
        expect(page.hasDirtyChanges.value).toBe(true);
        expect(page.formError.value).toBe('Save failed');

        page.updateDayEnabled(1, false);
        await page.saveChanges();
        expect(api.saveDay).toHaveBeenCalledTimes(1);
        expect(api.deleteDay).not.toHaveBeenCalled();
        expect(page.calendarRefreshKey.value).toBe(0);
    });
});
