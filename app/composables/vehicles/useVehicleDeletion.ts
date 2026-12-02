import { onScopeDispose, shallowRef, watch, type Ref } from 'vue';
import type { AddToastInput } from '~/types/toast';
import type { Vehicle } from '~/types/vehicles/vehicle';
import { getApiErrorStatusCode } from '~/utils/api/apiEnvelope';
import { vehicleDeletionBlockMessage } from '~/utils/vehicles/deletion';

export function useVehicleDeletion(options: {
    schoolId: Readonly<Ref<string | null>>;
    deleteVehicle: (vehicleId: string) => Promise<void>;
    reloadVehicles: () => Promise<void>;
    addToast: (input: AddToastInput) => void;
}) {
    const vehiclePendingDelete = shallowRef<Vehicle | null>(null);
    const deleteActionError = shallowRef<string | null>(null);
    let disposed = false;

    function handleCancelDeleteVehicle() {
        vehiclePendingDelete.value = null;
    }

    function handleVehicleDeleteDialogOpen(open: boolean) {
        if (!open) handleCancelDeleteVehicle();
    }

    function handleRequestDeleteVehicle(vehicle: Vehicle) {
        deleteActionError.value = vehicleDeletionBlockMessage(vehicle);
        vehiclePendingDelete.value = deleteActionError.value ? null : vehicle;
    }

    async function handleConfirmDeleteVehicle() {
        const target = vehiclePendingDelete.value;
        const schoolId = options.schoolId.value;

        if (!target || !schoolId || disposed) return;

        handleCancelDeleteVehicle();
        deleteActionError.value = vehicleDeletionBlockMessage(target);

        if (deleteActionError.value) return;

        try {
            await options.deleteVehicle(target.id);
        } catch (error) {
            if (disposed) return;

            const status = getApiErrorStatusCode(error);

            if (status === 404 || status === 409)
                await options.reloadVehicles();

            if (
                status !== 404 &&
                !disposed &&
                options.schoolId.value === schoolId
            ) {
                deleteActionError.value =
                    error instanceof Error
                        ? error.message
                        : 'Nie udało się usunąć pojazdu.';
            }

            return;
        }

        if (disposed) return;

        await options.reloadVehicles();

        if (!disposed && options.schoolId.value === schoolId)
            options.addToast({
                title: 'Pojazd usunięty',
                description: `${target.name} został usunięty z floty.`,
                variant: 'success',
            });
    }

    watch(
        options.schoolId,
        () => {
            handleCancelDeleteVehicle();
            deleteActionError.value = null;
        },
        { flush: 'sync' },
    );
    onScopeDispose(() => {
        disposed = true;
    });

    return {
        deleteActionError,
        vehiclePendingDelete,
        handleRequestDeleteVehicle,
        handleVehicleDeleteDialogOpen,
        handleCancelDeleteVehicle,
        handleConfirmDeleteVehicle,
    };
}
