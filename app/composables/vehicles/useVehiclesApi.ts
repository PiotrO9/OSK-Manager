import type { Ref } from 'vue';
import { getApiFetchErrorMessage } from '~/utils/api/apiFetchErrorMessage';
import { normalizeBffPhotoUrl } from '~/utils/api/bffPhotoUpload';
import {
    buildDefaultVehiclePath,
    buildVehiclePath,
    buildVehiclePhotoPath,
    buildVehiclesListPath,
    buildVehicleStatusPath,
    normalizeVehicleDetailResponse,
    normalizeVehicleListResponse,
    normalizeVehicleResponse,
    VEHICLE_INVALID_RESPONSE,
} from '~/utils/vehicles/vehicleApiRequests';
import type {
    Vehicle,
    VehicleDetail,
    VehicleStatus,
    VehicleWritePayload,
} from '~/types/vehicles/vehicle';
import { parseVehicleUpdatedAt } from '~/types/vehicles/vehicle';

export type VehicleCreateBody = VehicleWritePayload & { schoolId: string };

type DocumentFields = 'inspectionDate' | 'insuranceDate';
export type VehicleUpdateBody = Omit<VehicleWritePayload, DocumentFields> &
    Partial<Pick<VehicleWritePayload, DocumentFields>>;

export interface VehicleStatusUpdateBody {
    status: VehicleStatus;
    unavailableUntil?: string | null;
}

export function useVehiclesApi() {
    const isListLoading = ref(false);
    const isCreateLoading = ref(false);
    const isUpdateLoading = ref(false);
    const isStatusUpdateLoading = ref(false);
    const isDeleteLoading = ref(false);
    const isSetDefaultLoading = ref(false);
    const isDetailLoading = ref(false);
    const isPhotoUploadLoading = ref(false);
    const deleteError = ref<Error | null>(null);

    async function runWithLoading<T>(
        loading: Ref<boolean>,
        request: () => Promise<T>,
    ): Promise<T> {
        loading.value = true;

        try {
            return await request();
        } finally {
            loading.value = false;
        }
    }

    async function fetchList(schoolId: string): Promise<Vehicle[]> {
        return await runWithLoading(isListLoading, () =>
            requestBffData<Vehicle[]>('GET', buildVehiclesListPath(schoolId), {
                fallbackMessage: 'Nie udało się pobrać listy pojazdów.',
                normalize: normalizeVehicleListResponse,
            }),
        );
    }

    async function createVehicle(body: VehicleCreateBody): Promise<void> {
        await runWithLoading(isCreateLoading, () =>
            requestBffSuccess('POST', '/api/vehicles', {
                body,
                headers: { Prefer: 'return=minimal' },
                fallbackMessage: 'Nie udało się dodać pojazdu.',
            }),
        );
    }

    async function updateVehicle(
        id: string,
        body: VehicleUpdateBody,
    ): Promise<Vehicle> {
        const vehicleId = id.trim();

        return await runWithLoading(isUpdateLoading, () =>
            requestBffData<Vehicle>('PATCH', buildVehiclePath(vehicleId), {
                body,
                fallbackMessage: 'Nie udało się zapisać pojazdu.',
                invalidMessage: VEHICLE_INVALID_RESPONSE,
                normalize: normalizeVehicleResponse,
            }),
        );
    }

    async function updateVehicleStatus(
        id: string,
        statusOrBody: VehicleStatus | VehicleStatusUpdateBody,
    ): Promise<Vehicle> {
        const vehicleId = id.trim();
        const body =
            typeof statusOrBody === 'string'
                ? { status: statusOrBody }
                : statusOrBody;

        return await runWithLoading(isStatusUpdateLoading, () =>
            requestBffData<Vehicle>(
                'PATCH',
                buildVehicleStatusPath(vehicleId),
                {
                    body,
                    fallbackMessage: 'Nie udało się zmienić statusu pojazdu.',
                    invalidMessage: VEHICLE_INVALID_RESPONSE,
                    normalize: normalizeVehicleResponse,
                },
            ),
        );
    }

    async function deleteVehicle(id: string): Promise<void> {
        const vehicleId = id.trim();

        deleteError.value = null;

        try {
            await runWithLoading(isDeleteLoading, () =>
                requestBffSuccess('DELETE', buildVehiclePath(vehicleId), {
                    fallbackMessage: 'Nie udało się usunąć pojazdu.',
                }),
            );
        } catch (err) {
            deleteError.value =
                err instanceof Error
                    ? err
                    : new Error('Nie udało się usunąć pojazdu.');
            throw err;
        }
    }

    async function setVehicleAsDefault(
        schoolId: string,
        vehicleId: string,
    ): Promise<void> {
        const trimmedSchoolId = schoolId.trim();

        await runWithLoading(isSetDefaultLoading, () =>
            requestBffSuccess(
                'PATCH',
                buildDefaultVehiclePath(trimmedSchoolId),
                {
                    body: { vehicleId },
                    fallbackMessage:
                        'Nie udało się ustawić domyślnego pojazdu.',
                },
            ),
        );
    }

    async function fetchVehicleById(id: string): Promise<VehicleDetail> {
        const vehicleId = id.trim();

        return await runWithLoading(isDetailLoading, () =>
            requestBffData<VehicleDetail>('GET', buildVehiclePath(vehicleId), {
                fallbackMessage: 'Nie udało się pobrać pojazdu.',
                invalidMessage: VEHICLE_INVALID_RESPONSE,
                normalize: normalizeVehicleDetailResponse,
            }),
        );
    }

    async function uploadVehiclePhoto(
        id: string,
        file: File,
    ): Promise<{ photoUrl: string; updatedAt: string | null }> {
        isPhotoUploadLoading.value = true;

        try {
            const body = new FormData();

            body.append('file', file);

            return await requestBffData<{
                photoUrl: string;
                updatedAt: string | null;
            }>('POST', buildVehiclePhotoPath(id), {
                body,
                fallbackMessage: 'Nie udało się przesłać zdjęcia.',
                invalidMessage: VEHICLE_INVALID_RESPONSE,
                normalize: (data: unknown) => {
                    const photoUrl = normalizeBffPhotoUrl(data);

                    if (!photoUrl) return null;

                    const updatedAt =
                        data && typeof data === 'object'
                            ? parseVehicleUpdatedAt(
                                  (data as { updatedAt?: unknown }).updatedAt,
                              )
                            : null;

                    return { photoUrl, updatedAt };
                },
            });
        } catch (err) {
            throw new Error(
                getApiFetchErrorMessage(err, 'Nie udało się przesłać zdjęcia.'),
                { cause: err },
            );
        } finally {
            isPhotoUploadLoading.value = false;
        }
    }

    return {
        isListLoading: readonly(isListLoading),
        isCreateLoading: readonly(isCreateLoading),
        isUpdateLoading: readonly(isUpdateLoading),
        isStatusUpdateLoading: readonly(isStatusUpdateLoading),
        isDeleteLoading: readonly(isDeleteLoading),
        isSetDefaultLoading: readonly(isSetDefaultLoading),
        isDetailLoading: readonly(isDetailLoading),
        isPhotoUploadLoading: readonly(isPhotoUploadLoading),
        deleteError: readonly(deleteError),
        fetchList,
        fetchVehicleById,
        createVehicle,
        updateVehicle,
        updateVehicleStatus,
        deleteVehicle,
        setVehicleAsDefault,
        uploadVehiclePhoto,
    };
}
