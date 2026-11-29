import { useSessionStorage } from '@vueuse/core';

export function useManagerScheduleSchoolSelection() {
    const { session } = useAuthSession();

    return useSessionStorage(
        computed(
            () => `manager-schedule-school:${session.value?.userId ?? ''}`,
        ),
        '',
    );
}
