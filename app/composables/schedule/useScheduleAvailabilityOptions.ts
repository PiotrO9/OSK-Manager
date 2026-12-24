import { computed, type MaybeRefOrGetter } from 'vue';
import { getApiErrorStatusCode } from '~/utils/api/apiEnvelope';
import { getApiFetchErrorMessage } from '~/utils/api/apiFetchErrorMessage';
import type {
    ScheduleAvailabilityOptionsRequest,
    ScheduleAvailabilityOptionsResult,
} from '~/types/schedule/scheduleAvailability';
import { useDebouncedAbortableRequest } from './useDebouncedAbortableRequest';

type OptionsFetcher = (
    candidate: ScheduleAvailabilityOptionsRequest,
    signal: AbortSignal,
) => Promise<ScheduleAvailabilityOptionsResult>;

interface UseScheduleAvailabilityOptionsOptions {
    candidate: MaybeRefOrGetter<ScheduleAvailabilityOptionsRequest | null>;
    debounceMs?: number;
    fetcher?: OptionsFetcher;
}

async function defaultFetcher(
    candidate: ScheduleAvailabilityOptionsRequest,
    signal: AbortSignal,
): Promise<ScheduleAvailabilityOptionsResult> {
    return await requestBffData<ScheduleAvailabilityOptionsResult>(
        'POST',
        '/api/schedule/availability-options',
        {
            body: candidate,
            signal,
            fallbackMessage: 'Nie udało się pobrać dostępnych godzin.',
        },
    );
}

export function useScheduleAvailabilityOptions(
    options: UseScheduleAvailabilityOptionsOptions,
) {
    const request = useDebouncedAbortableRequest<
        ScheduleAvailabilityOptionsRequest,
        ScheduleAvailabilityOptionsResult
    >({
        candidate: options.candidate,
        debounceMs: options.debounceMs ?? 150,
        fetcher: options.fetcher ?? defaultFetcher,
    });

    return {
        status: request.status,
        vehicleUnavailable: computed(() => {
            const error = request.error.value;

            if (getApiErrorStatusCode(error) !== 400) return false;

            const { data } = error as {
                data?: { code?: unknown; data?: { code?: unknown } };
            };
            const code = data?.data?.code ?? data?.code;

            return code
                ? code === 'VEHICLE_UNAVAILABLE'
                : getApiFetchErrorMessage(error, '') ===
                      'Vehicle is unavailable';
        }),
        result: request.result,
        reload: request.execute,
    };
}
