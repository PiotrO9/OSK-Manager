import { effectScope, ref } from 'vue';
import { onTestFinished, expect, it, vi } from 'vitest';
import { normalizeVehicle } from '~/types/vehicles/vehicle';
import { useVehicleDeletion } from './useVehicleDeletion';

const vehicle = normalizeVehicle({ id: 'selected', name: 'Toyota' }, 0)!;

function setup() {
    const scope = effectScope();
    const schoolId = ref('school-a');
    const actions = {
        schoolId,
        deleteVehicle: vi
            .fn<() => Promise<void>>()
            .mockResolvedValue(undefined),
        reloadVehicles: vi.fn().mockResolvedValue(undefined),
        addToast: vi.fn(),
    };
    const deletion = scope.run(() => useVehicleDeletion(actions))!;

    onTestFinished(() => scope.stop());

    return { ...actions, ...deletion };
}

it.each([
    ['DEFAULT', 'domyślnego pojazdu'],
    ['SCHEDULED_LESSONS', 'zaplanowanymi lekcjami'],
] as const)(
    'explains why %s vehicles cannot be deleted',
    async (deletionBlockReason, reason) => {
        const state = setup();

        state.handleRequestDeleteVehicle({ ...vehicle, deletionBlockReason });
        expect(state.vehiclePendingDelete.value).toBeNull();
        expect(state.deleteActionError.value).toContain(reason);
        await state.handleConfirmDeleteVehicle();
        expect(state.deleteVehicle).not.toHaveBeenCalled();
    },
);

it.each([404, 409])(
    'refreshes fleet after HTTP %i during deletion',
    async (statusCode) => {
        const state = setup();

        state.deleteVehicle.mockRejectedValueOnce(
            Object.assign(new Error('Pojazd niedostępny'), { statusCode }),
        );
        state.handleRequestDeleteVehicle(vehicle);
        await state.handleConfirmDeleteVehicle();
        expect(state.deleteVehicle).toHaveBeenCalledWith(vehicle.id);
        expect(state.reloadVehicles).toHaveBeenCalledTimes(1);
        expect(state.deleteActionError.value).toBe(
            statusCode === 404 ? null : 'Pojazd niedostępny',
        );
        expect(state.addToast).not.toHaveBeenCalled();
    },
);

it('closes the confirmation and suppresses an old conflict after changing school', async () => {
    const state = setup();
    const request = Promise.withResolvers<undefined>();

    state.deleteVehicle.mockReturnValueOnce(request.promise);
    state.handleRequestDeleteVehicle(vehicle);
    const pending = state.handleConfirmDeleteVehicle();

    state.handleRequestDeleteVehicle(vehicle);
    state.schoolId.value = 'school-b';
    expect(state.vehiclePendingDelete.value).toBeNull();
    request.reject(
        Object.assign(new Error('Old conflict'), { statusCode: 409 }),
    );
    await pending;
    expect(state.deleteActionError.value).toBeNull();
    expect(state.addToast).not.toHaveBeenCalled();
});
