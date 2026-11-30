import type { SchoolDaySchedule } from '~/utils/schedule/managerSchoolScheduleDay';

export function useSchoolScheduleApi() {
    const isLoading = ref(false);

    async function fetchSchoolScheduleData(
        schoolId: string,
        dateFrom: string,
        dateTo: string,
        options: {
            signal?: AbortSignal;
            includeInstructorDetails?: boolean;
        } = {},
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

        if (options.includeInstructorDetails)
            params.set('includeInstructorDetails', 'true');

        isLoading.value = true;

        try {
            return await requestBffData<SchoolDaySchedule>(
                'GET',
                `/api/driving-schools/${encodeURIComponent(trimmedSchoolId)}/schedule?${params.toString()}`,
                {
                    fallbackMessage: 'Nie udaĹ‚o siÄ™ pobraÄ‡ harmonogramu.',
                    signal: options.signal,
                },
            );
        } finally {
            isLoading.value = false;
        }
    }

    return {
        fetchSchoolScheduleData,
        isLoading: readonly(isLoading),
    };
}
