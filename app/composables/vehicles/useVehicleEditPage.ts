import { appPaths } from '~~/shared/routing/appPaths';
import type {
    VehicleDetail,
    VehicleWritePayload,
} from '~/types/vehicles/vehicle';
import { isVehicleRegistrationConflict } from '~/utils/vehicles/vehicleForm';
import { useVehicleEditPhoto } from './useVehicleEditPhoto';

export const VEHICLE_EDIT_FORM_ID = 'vehicle-edit-form';

export function useVehicleEditPage() {
    const route = useRoute();
    const {
        fetchVehicleById,
        updateVehicle,
        uploadVehiclePhoto,
        isUpdateLoading,
        isPhotoUploadLoading,
    } = useVehiclesApi();
    const { addToast } = useAppToast();

    const vehicleId = computed(() => {
        const rawVehicleIdParam = route.params.id;
        const vehicleIdParam = Array.isArray(rawVehicleIdParam)
            ? rawVehicleIdParam[0]
            : rawVehicleIdParam;

        if (typeof vehicleIdParam !== 'string') return null;

        const trimmedVehicleId = vehicleIdParam.trim();

        return trimmedVehicleId.length > 0 ? trimmedVehicleId : null;
    });

    const vehicleDetail = ref<VehicleDetail | null>(null);
    const {
        canRetryPhotoUpload,
        clearPendingPhoto,
        handlePhotoFileInputChange,
        hasPendingPhoto,
        pendingPhotoFileName,
        pendingPhotoFileSize,
        photoUploadError,
        previewPhotoSrc,
        uploadPendingPhoto,
    } = useVehicleEditPhoto(vehicleDetail, uploadVehiclePhoto);
    const loadError = ref<string | null>(null);
    const isDetailLoading = ref(false);
    const apiError = ref<string | null>(null);
    const registrationNumberError = ref<string | null>(null);
    const isSaveNavigationAllowed = ref(false);
    let detailLoadSequence = 0;

    const initialVehicle = computed(() => vehicleDetail.value);

    const vehicleTitle = computed(() => {
        const name = initialVehicle.value?.name.trim();

        return name && name.length > 0 ? name : 'Edytuj pojazd';
    });

    const isSaveBusy = computed(
        () => isUpdateLoading.value || isPhotoUploadLoading.value,
    );

    const vehiclesListRoute = appPaths.vehicles();

    function clearRegistrationNumberError(): void {
        registrationNumberError.value = null;
    }

    async function loadVehicleDetail() {
        const id = vehicleId.value;
        const requestSequence = ++detailLoadSequence;

        if (!id) {
            vehicleDetail.value = null;

            return;
        }

        isDetailLoading.value = true;
        loadError.value = null;

        try {
            const detail = await fetchVehicleById(id);

            if (requestSequence !== detailLoadSequence) return;

            vehicleDetail.value = detail;
        } catch (err) {
            if (requestSequence !== detailLoadSequence) return;

            loadError.value =
                err instanceof Error
                    ? err.message
                    : 'Nie udało się wczytać pojazdu.';
            vehicleDetail.value = null;
        } finally {
            if (requestSequence === detailLoadSequence) {
                isDetailLoading.value = false;
            }
        }
    }

    async function navigateToListAfterSave(message: string) {
        isSaveNavigationAllowed.value = true;
        addToast({ title: message, variant: 'success' });

        await navigateTo(appPaths.vehicles());
    }

    async function handleVehicleSubmit(payload: VehicleWritePayload) {
        const id = vehicleId.value;

        if (!id || isSaveBusy.value) return;

        apiError.value = null;
        registrationNumberError.value = null;
        photoUploadError.value = null;

        try {
            const { inspectionDate, insuranceDate, ...otherFields } = payload;
            const original = vehicleDetail.value;
            const updatedVehicle = await updateVehicle(id, {
                ...otherFields,
                ...(inspectionDate !== original?.inspectionDate && {
                    inspectionDate,
                }),
                ...(insuranceDate !== original?.insuranceDate && {
                    insuranceDate,
                }),
            });

            vehicleDetail.value = {
                ...updatedVehicle,
                photoUrl: vehicleDetail.value?.photoUrl ?? null,
            };

            const photoUploaded = await uploadPendingPhoto(id);

            if (!photoUploaded) {
                addToast({
                    title: 'Dane pojazdu zostały zapisane',
                    description:
                        'Zdjęcie nie zostało przesłane. Możesz spróbować ponownie.',
                    variant: 'error',
                });

                return;
            }

            await navigateToListAfterSave('Zmiany pojazdu zostały zapisane');
        } catch (err) {
            const message =
                err instanceof Error
                    ? err.message
                    : 'Nie udało się zapisać pojazdu.';

            if (isVehicleRegistrationConflict(message)) {
                registrationNumberError.value =
                    'Pojazd z tym numerem rejestracyjnym już istnieje w tej szkole.';

                return;
            }

            apiError.value = message;
        }
    }

    async function retryPhotoUpload() {
        const id = vehicleId.value;

        if (!id || isSaveBusy.value || !canRetryPhotoUpload.value) return;

        photoUploadError.value = null;

        const uploaded = await uploadPendingPhoto(id);

        if (uploaded) {
            await navigateToListAfterSave('Zdjęcie pojazdu zostało przesłane');
        }
    }

    onMounted(() => {
        watch(
            vehicleId,
            () => {
                isSaveNavigationAllowed.value = false;
                apiError.value = null;
                registrationNumberError.value = null;
                clearPendingPhoto();
                void loadVehicleDetail();
            },
            { immediate: true },
        );
    });

    onUnmounted(() => {
        detailLoadSequence += 1;
    });

    return {
        apiError,
        canRetryPhotoUpload,
        clearPendingPhoto,
        clearRegistrationNumberError,
        formId: VEHICLE_EDIT_FORM_ID,
        handlePhotoFileInputChange,
        handleVehicleSubmit,
        hasPendingPhoto,
        initialVehicle,
        isDetailLoading,
        isSaveBusy,
        isSaveNavigationAllowed,
        loadError,
        loadVehicleDetail,
        pendingPhotoFileName,
        pendingPhotoFileSize,
        photoUploadError,
        previewPhotoSrc,
        registrationNumberError,
        retryPhotoUpload,
        vehicleId,
        vehicleTitle,
        vehiclesListRoute,
    };
}
