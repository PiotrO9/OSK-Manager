import { onScopeDispose, ref, shallowRef } from 'vue';
import {
    vehicleHistoryPageSchema,
    type VehicleHistoryDocuments,
    type VehicleHistoryEntry,
} from '~~/shared/contracts/vehicleHistory';
import { requestBffData } from '~/composables/core/useApi';
import { buildVehiclePath } from '~/utils/vehicles/vehicleApiRequests';

export function useVehicleHistoryList(
    vehicleId: string,
    onDocumentsChanged: (documents: VehicleHistoryDocuments) => void,
) {
    const entries = shallowRef<VehicleHistoryEntry[]>([]);
    const nextCursor = ref<string | null>(null);
    const loading = ref(false);
    const error = ref('');
    let failedCursor: string | null = null;
    let ctrl: AbortController | undefined;

    async function load(cursor: string | null = null) {
        ctrl?.abort();
        const request = new AbortController();

        ctrl = request;
        loading.value = true;
        error.value = '';

        try {
            const path = `${buildVehiclePath(vehicleId)}/history${
                cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''
            }`;
            const page = await requestBffData('GET', path, {
                signal: request.signal,
                normalize: (raw) => vehicleHistoryPageSchema.parse(raw),
                fallbackMessage: 'Nie udało się wczytać historii pojazdu.',
            });

            if (request.signal.aborted) return;

            const entriesById = new Map(
                (cursor ? entries.value : []).map((entry) => [entry.id, entry]),
            );

            for (const entry of page.entries) entriesById.set(entry.id, entry);

            entries.value = [...entriesById.values()];
            nextCursor.value = page.nextCursor;
            onDocumentsChanged(page.documents);
        } catch (err) {
            if (!request.signal.aborted) {
                failedCursor = cursor;
                error.value =
                    err instanceof Error
                        ? err.message
                        : 'Nie udało się wczytać historii pojazdu.';
            }
        } finally {
            if (!request.signal.aborted) loading.value = false;
        }
    }

    function reload() {
        return load();
    }

    function retry() {
        if (error.value) return load(failedCursor);
    }

    function loadMore() {
        if (nextCursor.value && !loading.value) return load(nextCursor.value);
    }

    onScopeDispose(() => ctrl?.abort());

    return { entries, nextCursor, loading, error, reload, loadMore, retry };
}
