import { onScopeDispose, shallowRef, watch, type Ref } from 'vue';
import { parseDate } from '@internationalized/date';
import type {
    LessonEditAvailabilityOptionsRequest,
    ScheduleAvailabilityOptionsResult,
} from '~/types/schedule/scheduleAvailability';

export function useNextLessonEditDay(
    candidate: Readonly<Ref<LessonEditAvailabilityOptionsRequest | null>>,
    maxDate: Readonly<Ref<string>>,
    hasTimes: (
        date: string,
        result: ScheduleAvailabilityOptionsResult,
    ) => boolean,
    selectionKey: () => unknown = () => null,
) {
    const nextDay = shallowRef<string | null>(null);
    const searchStatus = shallowRef<
        'idle' | 'loading' | 'found' | 'none' | 'error'
    >('idle');
    let activeSearch: AbortController | null = null;

    watch([candidate, maxDate, selectionKey], () => {
        activeSearch?.abort();
        activeSearch = null;
        nextDay.value = null;
        searchStatus.value = 'idle';
    });
    onScopeDispose(() => activeSearch?.abort());

    async function findNextDay() {
        const params = candidate.value;

        if (!params?.vehicleId || activeSearch) return;

        const controller = new AbortController();

        activeSearch = controller;
        nextDay.value = null;
        searchStatus.value = 'loading';

        try {
            const selectedDay = parseDate(params.date);

            for (let offset = 1; offset <= 14; offset++) {
                const date = selectedDay.add({ days: offset }).toString();

                if (date > maxDate.value) break;

                const result =
                    await requestBffData<ScheduleAvailabilityOptionsResult>(
                        'POST',
                        '/api/schedule/availability-options',
                        {
                            body: { ...params, date },
                            signal: controller.signal,
                            fallbackMessage:
                                'Nie udało się znaleźć kolejnego terminu.',
                        },
                    );

                if (controller.signal.aborted) return;

                if (hasTimes(date, result)) {
                    nextDay.value = date;
                    searchStatus.value = 'found';

                    return;
                }
            }

            searchStatus.value = 'none';
        } catch {
            if (!controller.signal.aborted) searchStatus.value = 'error';
        } finally {
            if (activeSearch === controller) activeSearch = null;
        }
    }

    return { nextDay, searchStatus, findNextDay };
}
