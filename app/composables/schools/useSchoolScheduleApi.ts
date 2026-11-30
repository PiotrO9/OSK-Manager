import type { ScheduleLessonItem } from '~/types/schedule/schedule';

import type { SchoolDaySchedule } from '~/utils/schedule/managerSchoolScheduleDay';

export function useSchoolScheduleApi() {
    const isLoading = ref(false);

    async function fetchSchoolScheduleData(
        schoolId: string,
        dateFrom: string,
        dateTo: string,
        options: { signal?: AbortSignal } = {},
    ): Promise<SchoolDaySchedule> {
        const trimmedSchoolId = schoolId.trim();
        const from = dateFrom.trim();
        const to = dateTo.trim();

        if (!trimmedSchoolId || !from || !to) {
            return { items: [], instructors: [], failedInstructorIds: [] };
        }

        const params = new URLSearchParams({
            dateFrom: from,
            dateTo: to,
        });

        isLoading.value = true;

        try {
            return await requestBffData<SchoolDaySchedule>(
                'GET',
                `/api/driving-schools/${encodeURIComponent(trimmedSchoolId)}/schedule?${params.toString()}`,
                {
                    fallbackMessage: 'Nie udało się pobrać harmonogramu.',
                    signal: options.signal,
                },
            );
        } finally {
            isLoading.value = false;
        }
    }

    async function fetchSchoolSchedule(
        ...args: Parameters<typeof fetchSchoolScheduleData>
    ): Promise<ScheduleLessonItem[]> {
        return (await fetchSchoolScheduleData(...args)).items;
    }

    return {
        fetchSchoolScheduleData,
        isLoading: readonly(isLoading),
        fetchSchoolSchedule,
    };
}
