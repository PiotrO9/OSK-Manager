import { useSessionStorage } from '@vueuse/core';

export function useManagerSchedulePeriod() {
    const { session } = useAuthSession();

    return useSessionStorage<{ view: 'day' | 'week'; date: string }>(
        computed(
            () => `manager-schedule-period:${session.value?.userId ?? ''}`,
        ),
        { view: 'week', date: '' },
        { initOnMounted: true },
    );
}
