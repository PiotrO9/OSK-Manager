import { afterEach, expect, it, vi } from 'vitest';
import { computed, effectScope, nextTick, ref, watch } from 'vue';
import type { InstructorEvent } from '~/types/events/instructorEvent';
import type { Vehicle } from '~/types/vehicles/vehicle';
import { useManagerEventEditData } from './useManagerEventEditData';

afterEach(() => vi.unstubAllGlobals());

it('clears vehicles and stops loading when changing a drive to theory before the fleet arrives', async () => {
    const request = Promise.withResolvers<Vehicle[]>();
    const fetchList = vi.fn().mockReturnValue(request.promise);

    vi.stubGlobal('useVehiclesApi', () => ({ fetchList }));
    vi.stubGlobal('useInstructorEventsApi', () => ({}));
    vi.stubGlobal('useInstructorsApi', () => ({
        fetchList: vi.fn().mockResolvedValue([]),
    }));
    vi.stubGlobal('useCoursesApi', () => ({}));
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('computed', computed);
    const loadedEvent = ref<InstructorEvent | null>(null);
    const formType = ref<'DRIVE' | 'THEORY'>('DRIVE');
    const scope = effectScope();
    const data = scope.run(() =>
        useManagerEventEditData({
            eventId: computed(() => ''),
            schoolId: computed(() => 'school-1'),
            loadedEvent,
            formType,
            formInstructorId: ref(''),
            applyPrefill: vi.fn(),
        }),
    )!;

    try {
        loadedEvent.value = {
            id: 'event-1',
            instructorId: 'instructor-1',
            type: 'DRIVE',
            startTime: '2026-01-01T10:00:00Z',
            endTime: '2026-01-01T11:00:00Z',
            createdAt: '2026-01-01T00:00:00Z',
            vehicleId: null,
        };
        await nextTick();
        expect(data.isVehiclesLoading.value).toBe(true);
        expect(fetchList).toHaveBeenCalledWith('school-1');
        formType.value = 'THEORY';
        await nextTick();
        expect(data.isVehiclesLoading.value).toBe(false);
        request.reject(new Error('Stale fleet failure'));
        await request.promise.catch(() => undefined);
        await nextTick();
        expect(data.vehicles.value).toEqual([]);
        expect(data.vehiclesError.value).toBeNull();
        expect(fetchList).toHaveBeenCalledTimes(1);
    } finally {
        scope.stop();
    }
});
