import type { Ref } from 'vue';
import type { VehicleDetail } from '~/types/vehicles/vehicle';
import type { useVehiclesApi } from './useVehiclesApi';
import { validateVehiclePhotoFile } from '~/utils/vehicles/vehicleForm';

function formatPhotoFileSize(size: number): string {
    const formatter = new Intl.NumberFormat('pl-PL', {
        maximumFractionDigits: 1,
    });

    if (size >= 1024 * 1024) {
        return `${formatter.format(size / (1024 * 1024))} MB`;
    }

    return `${formatter.format(Math.max(1, size / 1024))} kB`;
}

export function useVehicleEditPhoto(
    vehicleDetail: Ref<VehicleDetail | null>,
    uploadVehiclePhoto: ReturnType<typeof useVehiclesApi>['uploadVehiclePhoto'],
) {
    const photoFileInput = ref<HTMLInputElement | null>(null);
    const photoUploadError = ref<string | null>(null);
    const pendingPhotoFile = ref<File | null>(null);
    const pendingPhotoObjectUrl = ref<string | null>(null);

    const previewPhotoSrc = computed(() => {
        if (pendingPhotoObjectUrl.value) {
            return pendingPhotoObjectUrl.value;
        }

        const url = vehicleDetail.value?.photoUrl?.trim();

        return url && url.length > 0 ? url : null;
    });

    const pendingPhotoFileName = computed(
        () => pendingPhotoFile.value?.name ?? 'Nie wybrano pliku',
    );
    const pendingPhotoFileSize = computed(() =>
        pendingPhotoFile.value
            ? formatPhotoFileSize(pendingPhotoFile.value.size)
            : null,
    );
    const hasPendingPhoto = computed(() => pendingPhotoFile.value !== null);
    const canRetryPhotoUpload = computed(
        () => hasPendingPhoto.value && photoUploadError.value !== null,
    );

    function revokePendingPhotoPreview() {
        if (pendingPhotoObjectUrl.value) {
            URL.revokeObjectURL(pendingPhotoObjectUrl.value);
            pendingPhotoObjectUrl.value = null;
        }
    }

    function clearPendingPhoto(clearError = true): void {
        revokePendingPhotoPreview();
        pendingPhotoFile.value = null;

        if (photoFileInput.value) {
            photoFileInput.value.value = '';
        }

        if (clearError) {
            photoUploadError.value = null;
        }
    }

    function handlePhotoFileInputChange(event: Event) {
        const input =
            event.target instanceof HTMLInputElement ? event.target : null;
        const file = input?.files?.[0] ?? null;

        clearPendingPhoto();

        if (!input) return;

        photoFileInput.value = input;
        input.value = '';

        if (!file) return;

        const validationError = validateVehiclePhotoFile(file);

        if (validationError) {
            photoUploadError.value = validationError;

            return;
        }

        pendingPhotoFile.value = file;
        pendingPhotoObjectUrl.value = URL.createObjectURL(file);
    }

    async function uploadPendingPhoto(id: string): Promise<boolean> {
        const file = pendingPhotoFile.value;

        if (!file) return true;

        try {
            const { photoUrl, updatedAt } = await uploadVehiclePhoto(id, file);

            if (vehicleDetail.value) {
                vehicleDetail.value = {
                    ...vehicleDetail.value,
                    photoUrl,
                    updatedAt,
                };
            }

            clearPendingPhoto();

            return true;
        } catch (err) {
            const reason =
                err instanceof Error && err.message.trim().length > 0
                    ? ` ${err.message.trim()}`
                    : '';

            photoUploadError.value =
                `Dane pojazdu zostały zapisane, ale nie udało się przesłać zdjęcia.${reason}`.trim();

            return false;
        }
    }

    onUnmounted(revokePendingPhotoPreview);

    return {
        canRetryPhotoUpload,
        clearPendingPhoto,
        handlePhotoFileInputChange,
        hasPendingPhoto,
        pendingPhotoFileName,
        pendingPhotoFileSize,
        photoUploadError,
        previewPhotoSrc,
        uploadPendingPhoto,
    };
}
