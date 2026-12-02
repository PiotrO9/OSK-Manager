import { ref, watch } from 'vue';
import type { Vehicle } from '~/types/vehicles/vehicle';
import { getApiFetchErrorMessage } from '~/utils/api/apiFetchErrorMessage';

export function useSchoolVehicles(getSchoolId: () => string) {
    const { fetchList } = useVehiclesApi();
    const vehicles = ref<Vehicle[]>([]);
    const vehiclesError = ref<string | null>(null);
    const isVehiclesLoading = ref(false);
    let loadSequence = 0;

    function reset() {
        loadSequence++;
        vehicles.value = [];
        vehiclesError.value = null;
        isVehiclesLoading.value = false;
    }

    watch(getSchoolId, reset, { flush: 'sync' });

    async function loadVehicles(): Promise<void> {
        reset();
        const schoolId = getSchoolId().trim();

        if (!schoolId) return;

        const requestSequence = loadSequence;

        isVehiclesLoading.value = true;

        try {
            const items = await fetchList(schoolId);

            if (requestSequence === loadSequence) vehicles.value = items;
        } catch (error) {
            if (requestSequence === loadSequence)
                vehiclesError.value = getApiFetchErrorMessage(
                    error,
                    'Nie udało się pobrać listy pojazdów.',
                );
        } finally {
            if (requestSequence === loadSequence)
                isVehiclesLoading.value = false;
        }
    }

    return { vehicles, vehiclesError, isVehiclesLoading, loadVehicles };
}
