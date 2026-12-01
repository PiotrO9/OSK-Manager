import type { SchoolAvailabilitySlotsQueryFilters } from '~/types/schools/schoolAvailabilityFilters';
import type { SchoolAvailabilitySlot } from '~/types/schools/schoolAvailabilitySlots';

interface SchoolAvailabilitySlotsResult {
    slots: SchoolAvailabilitySlot[];
    total: number;
}

function buildSchoolSlotsSearchParams(
    dateFrom: string,
    dateTo: string,
    filters?: SchoolAvailabilitySlotsQueryFilters,
): URLSearchParams {
    const params = new URLSearchParams({
        dateFrom,
        dateTo,
    });

    if (!filters) {
        return params;
    }

    if (filters.instructorIds?.length) {
        for (const id of filters.instructorIds) {
            const trimmed = id.trim();

            if (trimmed) {
                params.append('instructorIds', trimmed);
            }
        }
    }

    if (filters.timeFrom?.trim()) {
        params.set('timeFrom', filters.timeFrom.trim());
    }

    if (filters.timeTo?.trim()) {
        params.set('timeTo', filters.timeTo.trim());
    }

    if (filters.weekdays?.length) {
        params.set('weekdays', filters.weekdays.join(','));
    }

    if (filters.slotDurationMinutes !== undefined) {
        params.set('slotDurationMinutes', String(filters.slotDurationMinutes));
    }

    if (filters.includeVehicleConflicts) {
        params.set('includeVehicleConflicts', 'true');
    }

    if (filters.courseId?.trim()) {
        params.set('courseId', filters.courseId.trim());
    }

    if (filters.studentUserId?.trim()) {
        params.set('studentUserId', filters.studentUserId.trim());
    }

    if (filters.lessonType) {
        params.set('lessonType', filters.lessonType);
    }

    if (filters.sort) {
        params.set('sort', filters.sort);
    }

    if (filters.limit !== undefined) {
        params.set('limit', String(filters.limit));
    }

    if (filters.offset !== undefined) {
        params.set('offset', String(filters.offset));
    }

    if (filters.excludeMyLessons !== undefined) {
        params.set('excludeMyLessons', String(filters.excludeMyLessons));
    }

    return params;
}

function buildSchoolSlotsPath(
    schoolId: string,
    dateFrom: string,
    dateTo: string,
    filters?: SchoolAvailabilitySlotsQueryFilters,
): string {
    const query = buildSchoolSlotsSearchParams(dateFrom, dateTo, filters);

    return `/api/driving-schools/${encodeURIComponent(schoolId)}/availability/slots?${query.toString()}`;
}

function normalizeSlotsResult(
    data: unknown,
    includeConflicts: boolean,
): SchoolAvailabilitySlotsResult {
    const payload = data as { slots?: unknown; total?: unknown } | null;
    const slots = Array.isArray(payload?.slots)
        ? (payload.slots as SchoolAvailabilitySlot[])
        : [];
    const total =
        typeof payload?.total === 'number' ? payload.total : slots.length;

    if (
        includeConflicts &&
        (!Array.isArray(payload?.slots) ||
            slots.some(
                (slot) =>
                    slot?.availability !== 'available' &&
                    !(
                        slot?.availability === 'blocked' &&
                        slot.reasonCode === 'NO_VEHICLE_FOR_FULL_SLOT'
                    ),
            ))
    ) {
        throw new Error('Nieprawidłowa odpowiedź dostępności pojazdów.');
    }

    return { slots, total };
}

export function useSchoolAvailabilitySlotsApi() {
    const isLoading = ref(false);

    async function fetchSlots(
        schoolId: string,
        dateFrom: string,
        dateTo: string,
        filters?: SchoolAvailabilitySlotsQueryFilters,
        options: { signal?: AbortSignal; retry?: number } = {},
    ): Promise<SchoolAvailabilitySlotsResult> {
        const trimmedSchoolId = schoolId.trim();

        if (!trimmedSchoolId) {
            return { slots: [], total: 0 };
        }

        const from = dateFrom.trim();
        const to = dateTo.trim();

        if (!from || !to) {
            return { slots: [], total: 0 };
        }

        isLoading.value = true;

        try {
            return await requestBffData<SchoolAvailabilitySlotsResult>(
                'GET',
                buildSchoolSlotsPath(trimmedSchoolId, from, to, filters),
                {
                    fallbackMessage: 'Nie udało się pobrać dostępnych slotów.',
                    normalize: (data) =>
                        normalizeSlotsResult(
                            data,
                            filters?.includeVehicleConflicts === true,
                        ),
                    signal: options.signal,
                    retry: options.retry,
                },
            );
        } finally {
            isLoading.value = false;
        }
    }

    return {
        isLoading: readonly(isLoading),
        fetchSlots,
    };
}
